/**
 * 離線使用（2026-12-23）：把網頁、程式、曲目、詮釋存在這台裝置，沒有網路也能開。
 *
 * - 由 js/offline.js 註冊成 sw.js?v=<版本號>；index.html 的版本號一變，就會裝新的一份、刪掉舊的。
 * - 每個檔案存之前先核對內容雜湊（FILES，tools/stamp_version.py 產生），對不上就整份不存：
 *   剛發布時各地的快取可能新舊混在一起，寧可下次再存，也不要把混在一起的檔案留在裝置上。
 * - 開網頁時先問網路（有新版就用新版），3 秒沒回應或沒有網路才用存下的。程式檔版本號相同才用存下的。
 * - 音色不在這裡：播過的、按「下載音色」的，由播放引擎存在 IndexedDB。
 */
const VERSION = new URL(self.location.href).searchParams.get('v') || '';
const CACHE = 'choir-shell-' + VERSION, OLD = /^choir-shell-/;
const ROOT = new URL('./', self.location.href).href;
const WAIT = 3000;
/* 由 tools/stamp_version.py 產生，請勿手改 */
const FILES = {"catalog.js": "40cda676c7784ef9", "fonts/NotoMusic-Regular.ttf": "ddf01b886031f561", "hymnal.css": "8cd07399aea22d8b", "interp/chamber.json": "db412a9ded5aed3e", "interp/grand.json": "45029d530615932c", "interp/index.json": "c06d282c861564fe", "interp/lyrical.json": "fe0df32a7b1bc5fe", "interp/period.json": "b8cdaa245157057f", "interp/rehearsal.json": "7d796bc508da28ad", "js/audio-file.js": "a07da45c6818dbc4", "js/boot.js": "ac2f9b8d53d1290b", "js/chip.js": "82f0ebb462569597", "js/expression.js": "0419b8e025a1fa55", "js/hymnal.js": "31db40c54b6dbf23", "js/i18n.js": "4d19aa2da8058f6f", "js/local-score.js": "2089df5366d350b3", "js/my-part.js": "cebcc0ee930a6436", "js/offline.js": "e0512c96b3de19df", "js/pitch.js": "dd30defc40ce78b2", "js/record.js": "3d2233e3d088c974", "js/sample-tune.js": "45fed906aa48a0fd", "js/slides.js": "e3b29fc1391f4878", "js/theme-early.js": "2af3b844ecd65f59", "room-chapel.mp3": "fec34e000770a652", "room-ir.mp3": "4e957e1441981f62", "templates/ppt-template.pptx": "3407f59d00f765a0"};
/* FILES 結束 */

const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

/** 抓一個檔案並核對；先用瀏覽器快取裡的（剛才開網頁時下載過），對不上再向網路要一次 */
async function fresh(path) {
    const url = `${ROOT}${path}?v=${encodeURIComponent(VERSION)}`;
    for (const cache of ['default', 'reload']) {
        const r = await fetch(url, { cache });
        if (!r.ok) continue;
        const buf = await r.arrayBuffer();
        if (hex(await crypto.subtle.digest('SHA-256', buf)).startsWith(FILES[path])) {
            return new Response(buf, { headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream' } });
        }
    }
    throw new Error(`${path} 不是這一版的內容`);
}

async function page() {
    const r = await fetch(ROOT, { cache: 'no-cache' });
    const html = r.ok ? await r.text() : '';
    if (!html.includes(`?v=${VERSION}"`)) throw new Error('index.html 不是這一版');
    return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

self.addEventListener('install', e => e.waitUntil((async () => {
    if (!VERSION) throw new Error('沒有版本號');
    const paths = Object.keys(FILES), got = [];
    // 一次四個，不和正在載入的頁面搶；全部核對過才寫進去
    let i = 0;
    await Promise.all(Array.from({ length: 4 }, async () => { while (i < paths.length) { const p = paths[i++]; got.push([p, await fresh(p)]); } }));
    const html = await page();
    try {
        const c = await caches.open(CACHE);
        for (const [p, r] of got) await c.put(ROOT + p, r);
        await c.put(ROOT, html);   // 首頁最後寫：有首頁就代表整份都在
    } catch (err) {
        await caches.delete(CACHE);   // 空間不夠：不留半份
        throw err;
    }
    await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
    for (const k of await caches.keys()) if (OLD.test(k) && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
})()));

/** 開網頁：網路優先，3 秒沒回應、連不上或伺服器出錯時用存下的 */
async function open(req) {
    const kept = await (await caches.open(CACHE)).match(ROOT);
    const net = fetch(req);
    if (!kept) return net;
    let timer;
    const late = new Promise(res => { timer = setTimeout(() => res(null), WAIT); });
    try {
        const r = await Promise.race([net, late]);
        if (r && (r.ok || r.type === 'opaqueredirect')) return r;
    } catch (_e) { /* 沒有網路 */ } finally { clearTimeout(timer); }
    net.catch(() => {});
    return kept;
}

async function shell(req, path) {
    return (await (await caches.open(CACHE)).match(ROOT + path)) || fetch(req);
}

self.addEventListener('fetch', e => {
    const req = e.request;
    if (req.method !== 'GET' || !req.url.startsWith(ROOT)) return;
    const u = new URL(req.url), path = decodeURIComponent((u.origin + u.pathname).slice(ROOT.length));
    if (req.mode === 'navigate') {
        if (path === '' || path === 'index.html') e.respondWith(open(req));
        return;
    }
    if (!Object.hasOwn(FILES, path)) return;
    const v = u.searchParams.get('v');
    if (v && v !== VERSION) return;   // 別的版本的頁面要的：照平常向網路拿
    e.respondWith(shell(req, path));
});
