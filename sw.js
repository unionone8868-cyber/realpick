/* 리얼픽 서비스워커
 * - 데이터(JSON)는 저장본을 바로 보여주고 뒤에서 새로 받아요(빠른 첫 화면). 화면(HTML)은 1.5초 안에 오면 새 것, 늦으면 저장본.
 * - 아이콘처럼 잘 안 바뀌는 파일만 먼저 저장본을 써요.
 * - 로그인·AI·서버 기능(Supabase)은 절대 저장하지 않아요. 예외: 법원경매 가림 썸네일(공개 보관함의 t.webp)은 저장해 두고 바로 보여줘요.
 */
const VERSION = "rp-v4";
const ASSET = "rp-asset-v1"; // 화면 코드(js/·css/): 주소에 내용 지문(?v=)이 붙어 있어, 같은 주소는 내용이 같으므로 저장본을 바로 쓴다
const IMG = "rp-img-v1";   // 법원경매 가림 썸네일 (한 번 받으면 다음부터 바로)
const SHELL = ["./", "./index.html", "./config.js", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png", "./offline.html"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== IMG && k !== ASSET).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin.endsWith(".supabase.co") && url.pathname.includes("/storage/v1/object/public/court-photos/") && url.pathname.endsWith("/t.webp")) {
    e.respondWith(caches.open(IMG).then(async (c) => {
      const hit = await c.match(req.url); if (hit) return hit;
      // 정상(200)인 것만 저장한다: 아직 처리 전(없음)인 사진을 저장해 버리면 나중에 처리돼도 안 보이므로
      const res = await fetch(req.url, { mode: "cors", credentials: "omit" }).catch(() => fetch(req));
      if (res.ok) { c.put(req.url, res.clone()); c.keys().then((ks) => { if (ks.length > 600) ks.slice(0, ks.length - 500).forEach((k) => c.delete(k)); }); }
      return res;
    }));
    return;
  }
  if (url.origin !== location.origin) return;            // Supabase·지도·사진 등 외부 요청은 손대지 않음
  if (/\/(js|css)\/[\w.-]+\.(js|css)$/.test(url.pathname) && url.searchParams.has("v")) {
    e.respondWith(caches.open(ASSET).then(async (c) => {
      const hit = await c.match(req); if (hit) return hit;   // 지문까지 같은 주소만 (ignoreSearch 안 씀)
      const res = await fetch(req);
      if (res.ok) { c.put(req, res.clone()); c.keys().then((ks) => { const seen = {}; ks.reverse().forEach((k) => { const p = new URL(k.url).pathname; if (seen[p]) c.delete(k); else seen[p] = 1; }); }); }
      return res;
    }));
    return;
  }
  const isPage = req.mode === "navigate";
  const isData = url.pathname.endsWith(".json") || url.pathname.endsWith("config.js") || url.pathname.endsWith("index.html") || isPage;
  if (isData) {
    const save = (res) => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); } return res; };
    const net = fetch(req).then(save);
    if (isPage) {
      // 화면: 인터넷이 1.5초 안에 오면 새 화면, 늦으면 저장본을 먼저 보여주고 새 화면은 다음 방문 때
      e.respondWith((async () => {
        const hit = await caches.match(req, { ignoreSearch: true }) || await caches.match("./index.html");
        if (!hit) return net.catch(() => caches.match("./offline.html"));
        const t = new Promise((r) => setTimeout(() => r(null), 1500));
        return (await Promise.race([net.catch(() => null), t])) || hit;
      })());
      return;
    }
    // 데이터(JSON): 저장본이 있으면 바로 보여주고 뒤에서 새로 받아 둔다 (하루 한 번 바뀌는 자료라 다음 화면부터 새 자료)
    e.respondWith((async () => {
      const hit = await caches.match(req, { ignoreSearch: true });
      const age = hit ? Date.now() - new Date(hit.headers.get("date") || 0).getTime() : Infinity;
      if (hit && age < 6 * 3600e3) { e.waitUntil(net.catch(() => null)); return hit; }
      if (hit) return net.catch(() => hit);   // 6시간 넘은 저장본은 새로 받은 뒤 보여준다
      return net.catch(() => Response.error());
    })());
    return;
  }
  // 아이콘 등: 저장본 먼저
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok && url.pathname.includes("/icons/")) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
    return res;
  })));
});
