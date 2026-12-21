// 版本：v2026-12-21-h（底稿：v2026-12-21-g）— 升級快取版本並同步 ?v=2026-12-21-h
const CACHE_PREFIX = "bno-b2-cache-";
const CACHE_NAME = "bno-b2-cache-v2026-12-21-h";
const NETWORK_TIMEOUT_MS = 2500;

const CORE_ASSETS = [
 "./",
 "./index.html",
 "./style.css?v=2026-12-21-h",
 "./app.js?v=2026-12-21-h",
 "./manifest.json?v=2026-12-21-h"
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
