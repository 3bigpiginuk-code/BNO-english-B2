// 版本：v2026-12-29-a（底稿：v2026-12-21-o / v2026-12-21-n）— Batch 1（F01/F02）：統一讀取 ./audio/phonics/manifest.json、全專案快取升版至 v2026-12-29-a
const CACHE_PREFIX = "bno-b2-cache-";
const CACHE_NAME = "bno-b2-cache-v2026-12-29-a";
const NETWORK_TIMEOUT_MS = 2500;
const PHONICS_MANIFEST_URL = "./audio/phonics/manifest.json";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=2026-12-29-a",
  "./roadmap-data.js?v=2026-12-29-a",
  "./app.js?v=2026-12-29-a",
  "./manifest.json?v=2026-12-29-a"
];

function isExpectedContentType(pathOrKey, res) {
  const ct = (res.headers.get("content-type") || "").toLowerCase();
  if (!ct) return true;
  const clean = pathOrKey.split("?")[0].split("#")[0].toLowerCase();
  if (clean.endsWith(".js")) return ct.includes("javascript") || ct.includes("ecmascript");
  if (clean.endsWith(".css")) return ct.includes("css");
  if (clean.endsWith(".json")) return ct.includes("json");
  if (clean.endsWith(".mp3")) return ct.includes("audio") || ct.includes("octet-stream");
  if (clean.endsWith("/") || clean.endsWith(".html")) return ct.includes("html");
  return true;
}

function isUsableResponse(pathOrKey, res) {
  return Boolean(res && res.status === 200 && res.type === "basic" && isExpectedContentType(pathOrKey, res));
}

function createCleanResponseFromBuffer(body, sourceRes) {
  const headers = new Headers(sourceRes.headers);
  headers.delete("content-encoding");
  headers.delete("content-length");
  return new Response(body, {
    status: sourceRes.status,
    statusText: sourceRes.statusText,
    headers
  });
}

async function makeCleanResponse(sourceRes) {
  const body = await sourceRes.arrayBuffer();
  return createCleanResponseFromBuffer(body, sourceRes);
}

async function putCleanResponse(cache, key, responseClone) {
  if (!responseClone || responseClone.status !== 200 || responseClone.type !== "basic") return false;
  if (responseClone.redirected) {
    const clean = await makeCleanResponse(responseClone);
    await cache.put(key, clean);
  } else {
    await cache.put(key, responseClone);
  }
  return true;
}

async function precacheOne(cache, url) {
  const res = await fetch(url, { cache: "no-cache" });
  if (!isUsableResponse(url, res)) {
    throw new Error(`預快取失敗：${url}（HTTP ${res ? res.status : "無回應"}）`);
  }
  await putCleanResponse(cache, url, res.clone());
  return res;
}

async function precacheOptionalPhonics(cache) {
  try {
    const res = await fetch(`${PHONICS_MANIFEST_URL}?v=2026-12-29-a`, { cache: "no-cache" });
    if (!isUsableResponse(PHONICS_MANIFEST_URL, res)) return;
    const data = await res.clone().json();
    await putCleanResponse(cache, PHONICS_MANIFEST_URL, res.clone());
    if (!data || typeof data !== "object") return;

    const baseUrl = (typeof data.baseUrl === "string" && data.baseUrl.trim())
      ? data.baseUrl.trim().replace(/\/+$/, "")
      : "./audio/phonics";
    const letterPrefix = (typeof data.letterPrefix === "string") ? data.letterPrefix.trim() : "";
    const wordPrefix = (typeof data.wordPrefix === "string") ? data.wordPrefix.trim() : "word-";

    const targets = [];
    if (Array.isArray(data.letters)) {
      data.letters.forEach(item => {
        if (typeof item === "string" && item.trim()) {
          targets.push(`${baseUrl}/${letterPrefix}${item.trim().toLowerCase()}.mp3`);
        }
      });
    }
    if (Array.isArray(data.words)) {
      data.words.forEach(item => {
        if (typeof item === "string" && item.trim()) {
          targets.push(`${baseUrl}/${wordPrefix}${item.trim().toLowerCase()}.mp3`);
        }
      });
    }

    const BATCH_SIZE = 6;
    for (let i = 0; i < targets.length; i += BATCH_SIZE) {
      const slice = targets.slice(i, i + BATCH_SIZE);
      await Promise.allSettled(slice.map(url => precacheOne(cache, url)));
    }
  } catch {
    // 無 manifest 或離線時靜默略過
  }
}

self.addEventListener("install", event => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        await Promise.all(CORE_ASSETS.map(url => precacheOne(cache, url)));
      } catch (err) {
        await caches.delete(CACHE_NAME);
        throw err;
      }
      await precacheOptionalPhonics(cache);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
          .map(k => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", event => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

async function matchCached(req, isNavigate) {
  const cache = await caches.open(CACHE_NAME);
  const exact = await cache.match(req);
  if (exact) return exact;
  const ignoreSearch = await cache.match(req, { ignoreSearch: true });
  if (ignoreSearch) return ignoreSearch;
  if (isNavigate) {
    return (await cache.match("./index.html")) || (await cache.match("./")) || null;
  }
  return null;
}

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // 嚴格保留跨網域放行規則（未來 F15 Firebase Auth / Firestore / CDN 請求不會被快取攔截）
  if (url.origin !== self.location.origin) return;

  const isNavigate = req.mode === "navigate" || req.destination === "document";
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const timer = new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), NETWORK_TIMEOUT_MS));
      try {
        const fresh = await Promise.race([
          fetch(isNavigate ? req.url : req, { cache: "no-cache" }),
          timer
        ]);
        if (isUsableResponse(req.url, fresh)) {
          await putCleanResponse(cache, isNavigate ? "./index.html" : req, fresh.clone());
        }
        return fresh;
      } catch {
        const cached = await matchCached(req, isNavigate);
        return cached || Response.error();
      }
    })()
  );
});
