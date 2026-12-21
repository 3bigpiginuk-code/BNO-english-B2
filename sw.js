// 版本：v2026-12-21-a（底稿：sw.js / bno-b2-cache-v2）
// 變更摘要（快取策略重構）：
// 1. 改採 Network-First（含 2.5 秒逾時退回快取，cache: "no-cache"）取代原本不等待寫入的 SWR，解決發佈新版後卡舊檔與 HTML/JS 版本錯配，同時確保弱網 3 秒內可開啟、離線秒開。
// 2. install 改以 no-cache 原子預快取 5 個核心檔（全部成功且 Content-Type 正確才 skipWaiting；失敗則刪除半套快取，保留舊版 SW）。
// 3. 補齊 putCleanResponse() 清除 redirected／content-encoding／content-length 標頭（修正 Cloudflare Pages /index.html → / 導轉在 Safari/Chromium 離線報錯）。
// 4. activate 僅清理 bno-b2-cache- 前綴的舊快取，避免誤刪同源其他快取；補上 SKIP_WAITING 訊息支援。
// 5. fetch 僅攔截同源 HTTP/HTTPS 非 Range 的 GET 請求，略過 sw.js 本身；以 event.waitUntil 保護背景快取更新，防止 SW 提早休眠中斷寫入；離線且無快取時回傳 503 而非 undefined。

const CACHE_PREFIX = "bno-b2-cache-";
const CACHE_NAME = "bno-b2-cache-v2026-12-21-a";
const NETWORK_TIMEOUT_MS = 2500;

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./manifest.json"
];

function isExpectedContentType(pathOrKey, res) {
  const ct = (res.headers.get("content-type") || "").toLowerCase();
  if (!ct) return true;
  const clean = pathOrKey.split("?")[0].split("#")[0].toLowerCase();
  if (clean.endsWith(".js")) return ct.includes("javascript") || ct.includes("ecmascript");
  if (clean.endsWith(".css")) return ct.includes("css");
  if (clean.endsWith(".json")) return ct.includes("json");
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

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        await Promise.all(CORE_ASSETS.map((url) => precacheOne(cache, url)));
      } catch (err) {
        // 避免留下不完整的半套快取；讓瀏覽器保留舊版 SW 等待下次重試
        await caches.delete(CACHE_NAME);
        throw err;
      }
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
    await putCleanResponse(cache, req, resClone);
  } catch {
    // 快取寫入失敗不中斷前景回應
  }
}

function buildOfflineResponse(isNavigate) {
  if (isNavigate) {
    const html = `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>離線狀態</title></head><body style="font-family:sans-serif;padding:24px;line-height:1.6;color:#1e293b;background:#f1f5f9;"><h1 style="font-size:20px;margin:0 0 8px;">目前處於離線狀態</h1><p style="margin:0 0 16px;">裝置尚未完成快取，請連線後重新開啟頁面。</p><button onclick="location.reload()" style="padding:10px 18px;border:none;border-radius:8px;background:#1e3a8a;color:#fff;font-size:15px;">重新載入</button></body></html>`;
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

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  if (req.headers.has("range")) return;

  const url = new URL(req.url);
  if (url.protocol !== "http:" && url.protocol !== "https:") return;
  if (url.origin !== self.location.origin) return;
  if (url.pathname === self.location.pathname) return;

  const isNavigate = req.mode === "navigate" || req.destination === "document";
  const checkTarget = isNavigate ? "./index.html" : url.pathname;
  const fetchInit = {
    cache: "no-cache",
    credentials: "same-origin",
    redirect: "follow"
  };

  // 同步註冊 waitUntil，確保即使逾時先退回快取，背景更新仍會寫入完成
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
      // 網路異常、非 200 或 Content-Type 不符（如 Wi-Fi 認證頁）時，優先退回有效快取
      return cached;
    })()
  );
});
