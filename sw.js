// 版本：v2027-01-01-a（底稿：v2026-12-29-d）— 新增 t2–t6 任務獨立倒數計時器 task-timers.js，全套升版 v2027-01-01-a
const CACHE_PREFIX = "bno-b2-cache-";
const CACHE_NAME = "bno-b2-cache-v2027-01-01-a";
const NETWORK_TIMEOUT_MS = 2500;
const PHONICS_MANIFEST_URL = "./audio/phonics/manifest.json";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=2027-01-01-a",
  "./roadmap-data.js?v=2027-01-01-a",
  "./app.js?v=2027-01-01-a",
  "./batch2.js?v=2027-01-01-a",
  "./batch3.js?v=2027-01-01-a",
  "./task-timers.js?v=2027-01-01-a",
  "./manifest.json?v=2027-01-01-a"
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
}

async function precacheOptionalPhonics(cache) {
  try {
    const mUrl = `${PHONICS_MANIFEST_URL}?v=2027-01-01-a`;
    const mRes = await fetch(mUrl, { cache: "no-cache" });
    if (!isUsableResponse(PHONICS_MANIFEST_URL, mRes)) return;
    await putCleanResponse(cache, PHONICS_MANIFEST_URL, mRes.clone());

    const data = await mRes.json();
    if (!data || typeof data !== "object") return;

    const baseUrl = (typeof data.baseUrl === "string" && data.baseUrl.trim())
      ? data.baseUrl.trim().replace(/\/+$/, "")
      : "./audio/phonics";
    const letterPrefix = typeof data.letterPrefix === "string" ? data.letterPrefix.trim() : "";
    const wordPrefix = typeof data.wordPrefix === "string" ? data.wordPrefix.trim() : "word-";

    const urls = [];
    if (Array.isArray(data.letters)) {
      data.letters.forEach((ch) => {
        if (typeof ch === "string" && ch.trim()) {
          urls.push(`${baseUrl}/${letterPrefix}${ch.trim().toLowerCase()}.mp3`);
        }
      });
    }
    if (Array.isArray(data.words)) {
      data.words.forEach((w) => {
        if (typeof w === "string" && /^[a-z]+$/i.test(w.trim())) {
          urls.push(`${baseUrl}/${wordPrefix}${w.trim().toLowerCase()}.mp3`);
        }
      });
    }

    await Promise.allSettled(
      urls.map(async (audioUrl) => {
        try {
          const res = await fetch(audioUrl, { cache: "no-cache" });
          if (isUsableResponse(audioUrl, res)) {
            await putCleanResponse(cache, audioUrl, res.clone());
          }
        } catch (err) {
          // 單一音檔暫缺不阻斷 SW 安裝
        }
      })
    );
  } catch (err) {
    // manifest 缺失或離線時靜默退回 TTS 模式
  }
}

function fetchWithTimeout(request, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("network timeout")), timeoutMs);
    fetch(request).then(
      (res) => {
        clearTimeout(timer);
        resolve(res);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      try {
        for (const assetUrl of CORE_ASSETS) {
          await precacheOne(cache, assetUrl);
        }
      } catch (err) {
        await caches.delete(CACHE_NAME);
        throw err;
      }
      await precacheOptionalPhonics(cache);
    })
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // 嚴格放行跨網域請求（如日後 Firebase / gstatic / googleapis），絕不攔截快取
  if (url.origin !== self.location.origin) return;

  const cleanPath = url.pathname.toLowerCase();

  // 導航請求（含 PWA shortcut ./index.html?tab=tab-phonics）：網路優先，離線回退 ./index.html
  if (req.mode === "navigate") {
    event.respondWith(
      fetchWithTimeout(req, NETWORK_TIMEOUT_MS)
        .then(async (netRes) => {
          if (isUsableResponse("./index.html", netRes)) {
            const cache = await caches.open(CACHE_NAME);
            await putCleanResponse(cache, "./index.html", netRes.clone());
          }
          return netRes;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const hit = (await cache.match("./index.html")) ||
            (await cache.match("./")) ||
            (await cache.match(req, { ignoreSearch: true })) ||
            (await caches.match("./index.html"));
          return hit || new Response("離線中，請連線後再開啟。", { status: 503, headers: { "Content-Type": "text/plain;charset=utf-8" } });
        })
    );
    return;
  }

  // MP3 音檔：快取優先，未命中再抓網並存入快取
  if (cleanPath.endsWith(".mp3")) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req, { ignoreSearch: true });
        if (cached) return cached;
        try {
          const netRes = await fetch(req);
          if (isUsableResponse(cleanPath, netRes)) {
            await putCleanResponse(cache, url.pathname, netRes.clone());
          }
          return netRes;
        } catch (err) {
          return cached || Response.error();
        }
      })
    );
    return;
  }

  // manifest.json（主 PWA manifest 與 phonics manifest）：網路優先，離線讀快取
  if (cleanPath.endsWith("manifest.json")) {
    event.respondWith(
      fetchWithTimeout(req, NETWORK_TIMEOUT_MS)
        .then(async (netRes) => {
          if (isUsableResponse(cleanPath, netRes)) {
            const cache = await caches.open(CACHE_NAME);
            await putCleanResponse(cache, req, netRes.clone());
          }
          return netRes;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (await cache.match(req)) || (await cache.match(req, { ignoreSearch: true })) || Response.error();
        })
    );
    return;
  }

  // 其餘同源靜態檔（CSS / JS）：快取優先（帶 ?v= 版號精準對應）
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req);
      if (cached) return cached;
      try {
        const netRes = await fetch(req);
        if (isUsableResponse(cleanPath, netRes)) {
          await putCleanResponse(cache, req, netRes.clone());
        }
        return netRes;
      } catch (err) {
        return (await cache.match(req, { ignoreSearch: true })) || Response.error();
      }
    })
  );
});
