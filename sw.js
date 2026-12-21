// 版本：v2026-12-21-m（底稿：v2026-12-21-l）— 升級快取至 v2026-12-21-m（儲存失敗回滾、離線提示條、下載/匯入 .json 備份檔、漏日友善進度，連 26 粒純音 MP3）
const CACHE_PREFIX = "bno-b2-cache-";
const CACHE_NAME = "bno-b2-cache-v2026-12-21-m";
const NETWORK_TIMEOUT_MS = 2500;
const PHONICS_MANIFEST_URL = "./audio/phonics/manifest.json";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=2026-12-21-m",
  "./app.js?v=2026-12-21-m",
  "./manifest.json?v=2026-12-21-m"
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
  // Best-effort：未上傳音檔時唔會導致 SW install 失敗；已上傳則離線即時播得到
  try {
    const res = await fetch(`${PHONICS_MANIFEST_URL}?v=2026-12-21-m`, { cache: "no-cache" });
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
      data.letters.forEach((item) => {
        if (typeof item === "string" && item.trim()) {
          targets.push(`${baseUrl}/${letterPrefix}${item.trim().toLowerCase()}.mp3`);
        }
      });
    }
    if (Array.isArray(data.words)) {
      data.words.forEach((item) => {
        if (typeof item === "string" && item.trim()) {
          targets.push(`${baseUrl}/${wordPrefix}${item.trim().toLowerCase()}.mp3`);
        }
      });
    }

    const BATCH_SIZE = 6;
    for (let i = 0; i < targets.length; i += BATCH_SIZE) {
      const slice = targets.slice(i, i + BATCH_SIZE);
      await Promise.allSettled(slice.map((url) => precacheOne(cache, url)));
    }
  } catch {
    // 無 manifest 或離線時靜默略過
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        await Promise.all(CORE_ASSETS.map((url) => precacheOne(cache, url)));
      } catch (err) {
        await caches.delete(CACHE_NAME);
        throw err;
      }
      await precacheOptionalPhonics(cache);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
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

async function persistResponse(req, url, isNavigate, resClone) {
  try {
    const cache = await caches.open(CACHE_NAME);
    if (isNavigate) {
      const scopePath = new URL(self.registration.scope).pathname;
      const basePath = scopePath.endsWith("/") ? scopePath : `${scopePath}/`;
      if (url.pathname === basePath || url.pathname === `${basePath}index.html`) {
        const body = await resClone.arrayBuffer();
        await cache.put("./index.html", createCleanResponseFromBuffer(body.slice(0), resClone));
        await cache.put("./", createCleanResponseFromBuffer(body, resClone));
      }
      return;
    }
    if (url.pathname.toLowerCase().endsWith("/audio/phonics/manifest.json")) {
      await putCleanResponse(cache, PHONICS_MANIFEST_URL, resClone);
      return;
    }
    await putCleanResponse(cache, req, resClone);
  } catch {
  }
}

function buildOfflineResponse(isNavigate) {
  if (isNavigate) {
    const html = `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>離線狀態</title><style>body{font-family:sans-serif;padding:24px;line-height:1.6;color:#1e293b;background:#f1f5f9;}button{padding:12px 18px;min-height:44px;border:none;border-radius:10px;background:#1e3a8a;color:#fff;font-size:15px;font-weight:600;cursor:pointer;}@media (prefers-color-scheme:dark){body{color:#e2e8f0;background:#0b1120;}button{background:#2563eb;}}</style></head><body><h1 style="font-size:20px;margin:0 0 8px;">目前處於離線狀態</h1><p style="margin:0 0 16px;">裝置尚未完成快取，請連線後重新開啟頁面。</p><button onclick="location.reload()">重新載入</button></body></html>`;
    return new Response(html, {
      status: 503,
      statusText: "Offline",
      headers: { "content-type": "text/html; charset=utf-8" }
    });
  }
  return new Response("Offline", {
    status: 503,
    statusText: "Offline",
    headers: { "content-type": "text/plain; charset=utf-8" }
  });
}

async function handleAudioRangeRequest(req) {
  const rangeHeader = req.headers.get("range") || "";
  const cache = await caches.open(CACHE_NAME);
  const cached = (await cache.match(req.url)) || (await cache.match(req.url, { ignoreSearch: true }));
  if (!cached) {
    try {
      return await fetch(req);
    } catch {
      return buildOfflineResponse(false);
    }
  }

  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) {
    return cached;
  }

  const buf = await cached.arrayBuffer();
  const total = buf.byteLength;
  const startStr = match[1];
  const endStr = match[2];
  let start;
  let end;

  if (startStr === "" && endStr === "") {
    return cached;
  }
  if (startStr === "") {
    const suffixLen = Number(endStr);
    start = Math.max(0, total - suffixLen);
    end = total - 1;
  } else {
    start = Number(startStr);
    end = endStr ? Math.min(Number(endStr), total - 1) : total - 1;
  }

  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= total || start > end) {
    return new Response(null, {
      status: 416,
      statusText: "Range Not Satisfiable",
      headers: { "content-range": `bytes */${total}` }
    });
  }

  const sliced = buf.slice(start, end + 1);
  const headers = new Headers();
  headers.set("content-type", cached.headers.get("content-type") || "audio/mpeg");
  headers.set("content-length", String(sliced.byteLength));
  headers.set("content-range", `bytes ${start}-${end}/${total}`);
  headers.set("accept-ranges", "bytes");
  return new Response(sliced, {
    status: 206,
    statusText: "Partial Content",
    headers
  });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.protocol !== "http:" && url.protocol !== "https:") return;
  if (url.origin !== self.location.origin) return;
  if (url.pathname === self.location.pathname) return;

  const isAudioMp3 = url.pathname.toLowerCase().endsWith(".mp3");

  // 處理 iOS Safari / Android Chrome 對 MP3 的 Range 請求，離線依然可播
  if (req.headers.has("range")) {
    if (isAudioMp3) {
      event.respondWith(handleAudioRangeRequest(req));
    }
    return;
  }

  // 靜態 MP3 採用 Cache-First：離線或弱網免等 2.5s timeout
  if (isAudioMp3) {
    event.respondWith(
      (async () => {
        const cached = await matchCached(req, false);
        if (cached) return cached;
        try {
          const res = await fetch(url.href, { cache: "no-cache", credentials: "same-origin", redirect: "follow" });
          if (isUsableResponse(url.pathname, res)) {
            const cloneForCache = res.clone();
            event.waitUntil(persistResponse(req, url, false, cloneForCache));
            return res;
          }
          return res;
        } catch {
          return buildOfflineResponse(false);
        }
      })()
    );
    return;
  }

  const isNavigate = req.mode === "navigate" || req.destination === "document";
  const checkTarget = isNavigate ? "./index.html" : url.pathname;
  const fetchInit = {
    cache: "no-cache",
    credentials: "same-origin",
    redirect: "follow"
  };

  let resolveBg;
  const bgPromise = new Promise((resolve) => {
    resolveBg = resolve;
  });
  event.waitUntil(bgPromise);

  const networkAttempt = (async () => {
    try {
      const res = await fetch(url.href, fetchInit);
      if (isUsableResponse(checkTarget, res)) {
        const cloneForCache = res.clone();
        const writeJob = persistResponse(req, url, isNavigate, cloneForCache);
        const cleanRes = isNavigate && res.redirected ? await makeCleanResponse(res) : res;
        writeJob.then(() => resolveBg(), () => resolveBg());
        return { ok: true, response: cleanRes };
      }
      resolveBg();
      return { ok: false, response: res };
    } catch {
      resolveBg();
      return { ok: false, response: null };
    }
  })();

  event.respondWith(
    (async () => {
      const cached = await matchCached(req, isNavigate);
      if (!cached) {
        const result = await networkAttempt;
        return result.response || buildOfflineResponse(isNavigate);
      }

      let timerId = null;
      const timeoutFallback = new Promise((resolve) => {
        timerId = setTimeout(() => resolve({ timedOut: true }), NETWORK_TIMEOUT_MS);
      });

      const winner = await Promise.race([
        networkAttempt.then((r) => ({ timedOut: false, result: r })),
        timeoutFallback
      ]);

      if (timerId !== null) clearTimeout(timerId);

      if (winner.timedOut) {
        return cached;
      }
      if (winner.result.ok && winner.result.response) {
        return winner.result.response;
      }
      return cached;
    })()
  );
});
