#!/usr/bin/env node
/**
 * 離線使用的測試：site/sw.js（存檔、核對、換版本、沒有網路時開頁）與 site/js/offline.js（說明頁的下載音色）。
 * 都是瀏覽器的程式：這裡在 node 裡給它們假的快取、網路與畫面。真的瀏覽器裡的安裝流程要另外用手機試。
 *
 * 用法：node tools/test_offline.mjs
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const site = fileURLToPath(new URL('../site/', import.meta.url)), ROOT = 'https://site.test/choir-player/';
let failed = 0;
const ok = (cond, msg) => { if (cond) console.log('ok   ' + msg); else { failed++; console.log('FAIL ' + msg); } };
const src = readFileSync(site + 'sw.js', 'utf8'), html = readFileSync(site + 'index.html', 'utf8');
const V = html.match(/js\/boot\.js\?v=([^"]+)"/)[1];
const FILES = JSON.parse(src.match(/\nconst FILES = (.*);\n/)[1]);

/* ---------- sw.js ---------- */
const stores = new Map();   // 快取：跨版本共用
const caches = {
    async open(n) {
        if (!stores.has(n)) stores.set(n, new Map());
        const m = stores.get(n);
        return { async put(u, r) { if (caches.full) throw new Error('QuotaExceededError'); m.set(String(u), r); }, async match(u) { const r = m.get(String(u.url || u)); return r && r.clone(); } };
    },
    async keys() { return [...stores.keys()]; },
    async delete(n) { return stores.delete(n); },
};
/** net：{ up 有沒有網路, slow 毫秒, index 首頁內容, patch 改掉某個檔案的內容（只有快取裡是舊的就寫 stale）} */
function worker(v, net) {
    const on = {}, asked = [];
    const g = {
        URL, Response, crypto: globalThis.crypto, Uint8Array, Promise, Object, JSON, Error, Map, Set, Array, encodeURIComponent, decodeURIComponent, console,
        setTimeout: (f, ms) => setTimeout(f, ms / 30), clearTimeout, caches,   // 3 秒的等待縮成 0.1 秒
        async fetch(req, opt = {}) {
            const url = String(req.url || req), u = new URL(url), path = (u.origin + u.pathname).slice(ROOT.length);
            asked.push(`${opt.cache || ''} ${path}`);
            if (net.slow) await new Promise(r => setTimeout(r, net.slow));
            if (!net.up) throw new TypeError('Failed to fetch');
            if (path === '' || path === 'index.html') return new Response(net.index ?? html, { status: net.status || 200 });
            if (net.stale === path && opt.cache !== 'reload') return new Response('舊的');
            if (net.bad === path) return new Response('別的版本');
            try { return new Response(readFileSync(site + path)); } catch (_e) { return new Response('', { status: 404 }); }
        },
    };
    g.self = { location: { href: `${ROOT}sw.js?v=${v}` }, addEventListener: (t, f) => { on[t] = f; }, skipWaiting: async () => { g.skipped = true; }, clients: { claim: async () => { g.claimed = true; } } };
    vm.runInContext(src, vm.createContext(g), { filename: 'sw.js' });
    const life = async t => { let p; on[t]({ waitUntil: x => { p = x; } }); await p; };
    /** 頁面要一個網址：回傳 Response；sw.js 不處理時回傳 null */
    const get = async (path, mode = 'cors', method = 'GET') => { let p = null; on.fetch({ request: { url: path.startsWith('http') ? path : ROOT + path, mode, method }, respondWith: x => { p = x; } }); return p && await p; };
    return { g, asked, install: () => life('install'), activate: () => life('activate'), get };
}
const fails = async p => { try { await p; return false; } catch (_e) { return true; } };

{
    const net = { up: true }, w = worker(V, net);
    await w.install();
    ok(w.g.skipped, '裝好就換上，不等分頁關掉');
    await w.activate();
    const kept = stores.get('choir-shell-' + V);
    ok(kept && kept.size === Object.keys(FILES).length + 1, `存了 ${Object.keys(FILES).length} 個檔案和首頁`);
    ok(![...kept.keys()].some(k => k.includes('/samples/') || k.includes('share.png')), '音色和分享預覽圖不存');
    for (const need of ['catalog.js', 'hymnal.css', 'js/boot.js', 'js/hymnal.js', 'js/expression.js', 'js/audio-file.js', 'js/record.js', 'js/pitch.js', 'js/slides.js', 'js/offline.js', 'js/i18n.js', 'interp/rehearsal.json', 'room-ir.mp3', 'fonts/NotoMusic-Regular.ttf'])
        if (!FILES[need]) ok(false, `離線清單少了 ${need}`);
    // 頁面會要的每個檔案都在清單裡
    const refs = [...html.matchAll(/(?:src|href)="([^"?:]+\.(?:js|css))\?v=/g)].map(m => m[1]);
    ok(refs.length >= 5 && refs.every(r => FILES[r]), 'index.html 用到的程式檔都在離線清單裡');

    net.up = false;
    const home = await w.get('?lang=en', 'navigate');
    ok(home && (await home.text()) === html, '沒有網路時開得了首頁（網址帶 ?lang= 也可以）');
    ok((await w.get('index.html', 'navigate')).ok, '沒有網路時 index.html 也開得了');
    let all = true;
    for (const f of Object.keys(FILES)) { const r = await w.get(`${f}?v=${V}`); if (!r || !Buffer.from(await r.arrayBuffer()).equals(readFileSync(site + f))) { all = false; ok(false, `離線時 ${f} 不對`); } }
    ok(all, '沒有網路時每個檔案都讀得到，內容和發布的一樣');
    ok((await w.get('fonts/NotoMusic-Regular.ttf')).ok, '沒有帶版本號的（字型）也讀得到');
    ok(await w.get('samples/piano/60.mp3?v=abc') === null, '音色不經過 sw.js');
    ok(await w.get('js/hymnal.js?v=other') === null, '別的版本的頁面要檔案時不給它這一版的');
    ok(await w.get('https://elsewhere.test/js/hymnal.js') === null && await w.get('js/hymnal.js', 'cors', 'POST') === null, '別的網站、不是讀取的要求都不管');

    Object.assign(net, { up: true, index: '<!-- 新版 -->' });
    ok((await (await w.get('', 'navigate')).text()) === '<!-- 新版 -->', '有網路時開到的是線上的新版');
    net.slow = 400;
    ok((await (await w.get('', 'navigate')).text()) === html, '網路很慢時先用存下的');
    Object.assign(net, { slow: 0, status: 503 });
    ok((await (await w.get('', 'navigate')).text()) === html, '伺服器出錯時用存下的');
}
{
    // 換版本：新的裝好、換上之後才刪舊的
    stores.set('choir-shell-old', new Map([[ROOT, new Response('舊首頁')]]));
    stores.set('someone-else', new Map());
    const w = worker(V, { up: true });
    await w.install();
    ok(stores.has('choir-shell-old'), '新的還沒換上之前，舊的還在');
    await w.activate();
    ok(!stores.has('choir-shell-old') && stores.has('someone-else') && w.g.claimed, '換上之後刪掉舊版，不動別人的快取');
}
{
    stores.clear();
    const w = worker(V, { up: true, bad: 'js/hymnal.js' });
    ok(await fails(w.install()) && !w.g.skipped && !stores.has('choir-shell-' + V), '有一個檔案不是這一版：整份不存');
    const x = worker(V, { up: true, index: html.replaceAll(V, 'zzzz') });
    ok(await fails(x.install()) && !stores.has('choir-shell-' + V), '首頁不是這一版：整份不存');
    const y = worker(V, { up: true, stale: 'js/hymnal.js' });
    await y.install();
    ok(y.asked.includes('reload js/hymnal.js'), '瀏覽器快取裡是舊檔時，再向網路要一次就好');
    stores.clear();
    caches.full = true;
    const z = worker(V, { up: true });
    ok(await fails(z.install()) && !stores.has('choir-shell-' + V), '空間不夠：不留半份');
    caches.full = false;
    const n = worker(V, { up: true });
    ok((await (await n.get('', 'navigate')).text()) === html, '還沒存好時照平常向網路拿');
}

/* ---------- offline.js：說明頁 ---------- */
{
    const el = () => ({ hidden: false, textContent: '', value: 0 });
    const ids = Object.fromEntries(['offline', 'offShell', 'offSounds', 'offProg', 'offBar', 'offNote'].map(k => [k, el()]));
    const btn = Object.fromEntries(['get', 'stop', 'drop'].map(k => [k, { ...el(), dataset: { off: k }, closest() { return this; } }]));
    let click = null;
    const disk = new Map([['gone', 1]]), calls = [];   // 每套存了多少（1＝整套）；播過的歌只存了用到的那幾個音，不到 1
    let limit = 99, broken = false;
    const S = {
        ok: () => true, label: () => '詩班（啊）', all: () => ['a', 'b', 'c', 'other'], sets: () => S.now, now: ['a', 'b', 'c'],
        left: async ks => Object.fromEntries(ks.map(k => [k, 1 - (disk.get(k) || 0)])),
        prune: async () => { for (const k of [...disk.keys()]) if (!S.all().includes(k)) disk.delete(k); }, drop: async k => { disk.delete(k); },
        fetch: async k => { calls.push(k); if (broken) throw new Error('net'); await new Promise(r => setTimeout(r, 5)); if (disk.has(k) || disk.size < limit) disk.set(k, 1); },
    };
    const ready = [];
    globalThis.window = { HymnalPlayer: { sounds: S }, HYMNAL_SAMPLES_SIZE: { a: 1.2e6, b: 1.3e6, c: 12e6, other: 1e6 }, isSecureContext: false, addEventListener: (_t, f) => ready.push(f) };
    globalThis.document = { getElementById: k => ids[k] || null, querySelector: q => btn[q.match(/=(\w+)/)[1]], addEventListener: (_t, f) => { click = f; } };
    globalThis.confirm = () => true;
    const O = await import('../site/js/offline.js'), rest = (ms = 60) => new Promise(r => setTimeout(r, ms));
    O.setup(ROOT, V);
    const markup = O.card();
    ok(Object.keys(ids).every(k => markup.includes(`id="${k}"`)) && Object.keys(btn).every(k => markup.includes(`data-off="${k}"`)), '說明頁有這一格和三個按鈕');
    await rest();
    ok(btn.get.textContent === '下載音色（約 15 MB）' && !btn.get.hidden && btn.stop.hidden && btn.drop.hidden, `下載前先說大小（${btn.get.textContent}）`);
    disk.set('c', .75);
    O.card();
    await rest();
    ok(btn.get.textContent === '下載音色（約 5.5 MB）' && !btn.drop.hidden, `播過的歌存下的音不再算進下載量（${btn.get.textContent}）`);
    disk.delete('c');
    O.card();
    await rest();
    ok(/打不開/.test(ids.offShell.textContent), '不能存網頁的瀏覽器會說明');
    click({ target: btn.get });
    await rest(3);
    ok(!btn.stop.hidden && btn.get.hidden && !ids.offProg.hidden, '下載中有進度和停止');
    click({ target: btn.stop });
    await rest();
    ok(disk.has('a') && !disk.has('c') && /已停止/.test(ids.offNote.textContent), '停止後，存好的留著');
    click({ target: btn.get });
    await rest(200);
    ok(calls.filter(k => k === 'a').length === 1 && disk.has('c') && /已經存好/.test(ids.offSounds.textContent) && btn.get.hidden && !btn.drop.hidden, '再按一次從剩下的接著下載，全部存好後不再要求下載');
    S.now = [];
    O.card();
    await rest();
    ok(/即時合成/.test(ids.offSounds.textContent) && btn.get.hidden, '即時合成的音色不用下載');
    S.now = ['a', 'b', 'c'];
    click({ target: btn.drop });
    await rest();
    ok(!['a', 'b', 'c'].some(k => disk.has(k)) && btn.drop.hidden && !btn.get.hidden, '可以刪除存下的音色');
    broken = true;
    click({ target: btn.get });
    await rest();
    ok(/中斷/.test(ids.offNote.textContent) && !btn.get.hidden, '下載中斷會說明，可以再按');
    broken = false;
    limit = 2;
    click({ target: btn.get });
    await rest(2600);
    ok(/空間不夠/.test(ids.offNote.textContent), '裝置空間不夠會說明，不會說存好了');
}

console.log(failed ? `\n${failed} 項失敗` : '\n全部通過');
process.exit(failed ? 1 : 0);
