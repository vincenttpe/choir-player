/**
 * 英文版介面走一遍：在瀏覽器裡打開每個畫面、按過每種按鈕，列出還是中文的字（site/js/i18n.js 漏翻的）。
 * 用真的瀏覽器跑，發布前檢查（check_site.py）不跑這支；改了介面文字之後自己跑：
 *   NODE_PATH=$(npm root -g) node tools/test_english_ui.mjs [--zh]
 * --zh：改走中文版，確認中文版的字沒有被動到（畫面上不該出現英文版的介面字）。
 */
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(ROOT, 'site');
const zhMode = process.argv.includes('--zh');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.mp3': 'audio/mpeg' };
const server = http.createServer((q, r) => {
    const f = path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!f.startsWith(SITE) || !fs.existsSync(f)) { r.writeHead(404).end(); return; }
    r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(r);
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const context = async () => {
    const ctx = await browser.newContext({ locale: zhMode ? 'zh-TW' : 'en-US', viewport: { width: 390, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] });
await ctx.addInitScript(() => {
    // 每一段出現過的字（含一閃而過的提示、朗讀用的字、滑鼠提示）都記下來
    const seen = window.__seen = new Set(), at = ['aria-label', 'title', 'placeholder', 'alt', 'aria-valuetext', 'label'];
    const add = (s, w) => { s = (s || '').trim(); if (s) seen.add(`${w}\t${s}`); };
    const el = e => { for (const a of at) if (e.hasAttribute(a)) add(e.getAttribute(a), a); };
    const node = n => {
        if (n.nodeType === 3) { const p = n.parentElement; if (p && !p.closest('script,style')) add(n.data, p.closest('textarea') ? 'textarea' : 'text'); return; }
        if (n.nodeType !== 1) return;
        el(n);
        n.childNodes.forEach(node);
    };
    // 等 i18n.js 換完再記（同一批變動，微任務排在它後面）
    new MutationObserver(ms => queueMicrotask(() => ms.forEach(m => {
        if (m.type === 'attributes') el(m.target); else if (m.type === 'characterData') node(m.target); else m.addedNodes.forEach(node);
    }))).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: at });
    });
    return ctx;
};
const all = new Set(), problems = [], steps = [];
/* 每一段各開一個分頁，同時跑（各段都從詩歌列表開始） */
const step = (name, f) => steps.push((async () => {
    const page = await (await context()).newPage();
    page.setDefaultTimeout(2500);
    page.on('pageerror', e => problems.push(`${name}：程式錯誤：${e.message}`));
    page.on('dialog', d => { all.add(`dialog\t${d.message()}`); d.accept(); });
    const wait = ms => page.waitForTimeout(ms);
    const grab = async () => { for (const s of await page.evaluate(() => { const a = [...window.__seen, `title\t${document.title}`]; window.__seen.clear(); return a; })) all.add(s); };
    const tap = async (sel, nth = 0) => {
        try { await page.locator(sel).nth(nth).click(); } catch (_e) { problems.push(`${name}：按不到 ${sel} [${nth}]`); }
        await wait(120);
    };
    const act = (a, nth) => tap(`[data-act="${a}"]:visible`, nth), pa = a => tap(`[data-pa="${a}"]:visible`), cancel = () => tap('[data-no]:visible');
    const song = async () => { await tap('.songrow[data-id="m17"]'); await wait(300); };
    try {
        await page.goto(url);
        await page.waitForSelector('.songrow', { timeout: 15000 });
        await wait(400);
        await f({ page, wait, grab, tap, act, pa, cancel, song });
    } catch (e) { problems.push(`${name}：${e.message.split('\n')[0]}`); }
    await grab().catch(() => {});
})());

step('詩歌列表', async ({ page, wait, grab, tap, act, pa, cancel, song }) => {
    await page.fill('#q', 'lamb'); await wait(300);
    await page.fill('#q', 'zzzz'); await wait(300);
    await page.fill('#q', ''); await wait(300);
    await act('playall'); await wait(1500); await tap('#miniPlay'); await tap('#miniNext'); await tap('#miniStop');
});
step('歌曲頁', async ({ page, wait, grab, tap, act, pa, cancel, song }) => {
    await song();
    for (const k of ['lyrics', 'video', 'info', 'score']) { await tap(`[data-act="stab"][data-k="${k}"]`); await wait(200); }
    await act('qopen'); await act('qtr', 1); await act('qtr', 0); await act('qtr', 0); await act('qtempo', 0);
    await page.selectOption('#qinst', 'chip_duo'); await wait(200); await page.selectOption('#qinst', 'ens:strings4').catch(() => {}); await wait(300);
    await page.selectOption('#qinst', 'piano_lite'); await wait(200);
    await act('scolor'); await act('snums'); await act('zoom');
    await act('loop'); await act('loop'); await act('loop');
    await act('playsong'); await wait(2500); await act('playsong');
    await page.locator('#scorewrap').click({ position: { x: 200, y: 60 } }); await wait(200);
    await act('qtrreset'); await act('qbpmreset');
    await tap('[data-act="stab"][data-k="info"]');
    await tap('[data-act="stab"][data-k="lyrics"]'); await act('fs'); if (zhMode) { await act('lang', 0); await act('lang', 3); }
    await act('lyedit'); await page.fill('#lyedit', 'x'); if (zhMode) await act('lang', 0); await act('lysave'); await act('lyedit'); await act('lyreset'); await cancel();
    await act('lyreset'); await tap('[data-yes]:visible');
});
step('播放器', async ({ page, wait, grab, tap, act, pa, cancel, song }) => {
    await song(); await act('qopen'); await act('qmix'); await wait(300);
    await pa('mixadv'); await pa('sound'); await wait(200);
    for (const m of ['S', 'A', 'T', 'B']) { await pa(`mine-${m}`); await pa('minesolo'); await pa('minesolo'); }
    await pa('mine-'); await pa('solo'); await pa('solo'); await pa('soft1'); await pa('soft0'); await pa('expr0'); await pa('expr1');
    await pa('room-chapel'); await pa('room-church'); await pa('tr'); await pa('trreset'); await pa('tempo'); await pa('bpmreset');
    await tap('[data-part="0"]'); await grab(); await pa('allon');
    const b = await page.locator('[data-part="1"]').boundingBox();
    await page.mouse.move(b.x + 10, b.y + 10); await page.mouse.down(); await wait(700); await page.mouse.up(); await wait(200);
    await pa('mixreset'); await pa('repeat'); await pa('repeat');
    await page.selectOption('#ginst', 'choir'); await wait(1500); await page.selectOption('#ginst', 'piano_lite'); await wait(400);
    await pa('play'); await wait(1200); await grab(); await pa('play'); await pa('stop'); await pa('close');
});
step('加入歌單', async ({ page, wait, grab, tap, act, pa, cancel, song }) => {
    await song(); await act('addto'); await grab(); await tap('[data-pick="new"]'); await page.fill('#pv', ''); await tap('.sheet .btn.primary, #pf .btn.primary');
    await grab(); await page.fill('#pv', 'My list'); await tap('#pf .btn.primary'); await wait(300);
    await act('addto'); await grab(); await cancel();
});
step('歌單', async ({ page, wait, grab, tap, act, pa, cancel, song }) => {
    await tap('[data-tab="pls"]'); await wait(300); await grab();
    await act('newpl'); await page.fill('#pv', 'Empty'); await tap('#pf .btn.primary'); await wait(300); await grab();
    await act('pladd', 0); await page.fill('#pkq', 'zzz'); await wait(300); await grab(); await page.fill('#pkq', ''); await wait(300);
    await tap('[data-pk]', 0); await tap('[data-pk]', 1); await tap('[data-done]'); await wait(200);
    if (!(await page.locator('[data-act="pladd"][data-t="reading"]:visible').count())) await act('pledit');
    for (const t of zhMode ? ['reading', 'prayer', 'other'] : ['prayer', 'other']) {
        await tap(`[data-act="pladd"][data-t="${t}"]:visible`); await page.fill('#it-title', ''); await tap('#itf .btn.primary'); await grab();
        await page.fill('#it-title', `T ${t}`);
        if (t === 'reading') { await tap('#itf .btn.primary'); await grab(); await page.fill('#it-text', '啟：a\n應：b\n齊：c'); }
        await tap('#itf .btn.primary'); await wait(200);
    }
    await act('plmv', 1); await act('plrm', 0); await grab(); await act('plundo'); await act('itemedit'); await cancel(); await act('plrename'); await cancel();
    await act('pledit'); await wait(200);
    await act('openitem', 0); await wait(200); await grab(); await tap('#backBtn'); await wait(200);
    await act('openitem', 1); await wait(200); await grab(); await tap('#backBtn'); await wait(200);
    await act('plshare'); await wait(200); await grab();
    const share = await page.inputValue('#shtxt'); all.add(`share\t${share}`);
    await tap('[data-sh="copy"]'); all.add(`clip\t${await page.evaluate(() => navigator.clipboard.readText())}`);
    await tap('[data-sh="wechat"]'); await grab();
    await page.keyboard.press('Escape'); await wait(300);
    if (zhMode) {
    await act('plppt'); await wait(400); await grab();
    const dl = page.waitForEvent('download', { timeout: 6000 }).catch(() => null); await tap('[data-yes]:visible'); await dl; await wait(400); await grab();
    await page.keyboard.press('Escape'); await wait(300);
    }
    await act('plplay', 0); await wait(800); await grab(); await tap('#miniOpen'); await wait(300); await grab(); await page.keyboard.press('Escape'); await wait(300);
    await tap('#miniStop'); await tap('[data-tab="pls"]'); await wait(300);
    await act('importpl'); await page.fill('#impTxt', 'x'); await tap('[data-yes]:visible'); await grab();
    await page.fill('#impTxt', 'pl-7b'); await tap('[data-yes]:visible'); await grab();
    await page.fill('#impTxt', share); await tap('[data-yes]:visible'); await wait(300); await grab();
    await act('pldel'); await grab(); await tap('[data-yes]:visible'); await wait(300);
});
step('說明', async ({ page, wait, grab, tap, act, pa, cancel, song }) => {
    await tap('[data-tab="help"]'); await wait(300); await grab();
    await act('feedback'); await grab(); await tap('[data-yes]:visible'); await grab(); await cancel();
    await act('bkexport'); await grab(); await cancel();
    await act('bkimport'); await tap('[data-yes]:visible'); await grab(); await page.fill('#bki', '{"app":"x"}'); await tap('[data-yes]:visible'); await grab(); await cancel();
});
step('新增詩歌', async ({ page, wait, grab, tap, act, pa, cancel, song }) => {
    await tap('[data-tab="songs"]'); await wait(200); await act('newsong'); await wait(300); await grab();
    await tap('button[type="submit"]'); await grab();
    await page.setInputFiles('#f-midi', { name: 'x.mid', mimeType: 'audio/midi', buffer: Buffer.from('nope') }); await wait(300); await grab();
    const mid = await page.evaluate(() => window.HYMNAL_CATALOG[4].midi);
    await page.setInputFiles('#f-midi', { name: 'y.mid', mimeType: 'audio/midi', buffer: Buffer.from(mid, 'base64') }); await wait(400); await grab();
    await page.setInputFiles('#f-imgs', { name: 'p.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64') }); await wait(400); await grab();
    await page.fill('#f-teng', 'Mine'); await page.fill('#f-video', 'abc'); await tap('button[type="submit"]'); await grab();
    await page.fill('#f-video', 'https://example.com/v'); await tap('button[type="submit"]'); await wait(500); await grab();
    for (const k of ['score', 'video', 'info']) { await tap(`[data-act="stab"][data-k="${k}"]`); await wait(200); await grab(); }
    await act('qopen').catch(() => {}); await tap('[data-act="stab"][data-k="score"]'); await act('smode', 1); await grab();
    await act('delsong'); await grab(); await tap('[data-yes]:visible'); await wait(300);
});
step('開啟樂譜檔', async ({ page, wait, grab, tap, act, pa, cancel, song }) => {
    await tap('[data-tab="songs"]'); await wait(200);
    const open = async f => { const [c] = await Promise.all([page.waitForEvent('filechooser'), act('openlocal')]); await c.setFiles(f); await wait(600); await grab(); };
    await open({ name: 'bad.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
    await open(path.join(ROOT, 'tools/fixtures/old-hundredth.musicxml'));
    await tap('[data-act="stab"][data-k="info"]');
    // 一條旋律、沒有聲部名稱的 MIDI
    const ev = [0, 0x90, 64, 96, 0x83, 0x60, 0x80, 64, 0, 0, 0x90, 67, 96, 0x83, 0x60, 0x80, 67, 0, 0, 0xff, 0x2f, 0];
    const mid = Buffer.concat([Buffer.from('4d546864000000060000000101e04d54726b000000', 'hex'), Buffer.from([ev.length, ...ev])]);
    await tap('#backBtn'); await wait(200);
    await open({ name: 'one.mid', mimeType: 'audio/midi', buffer: mid });
    await page.selectOption('#interpSel', 'chamber'); await wait(800);
});
step('切換語言', async ({ page, wait, grab, tap, act, pa, cancel, song }) => {
    await tap('#langBtn'); await page.waitForSelector('.songrow, .songhead'); await wait(400);
    const other = await page.evaluate(() => [document.documentElement.lang, document.title, document.querySelector('#langBtn').textContent, localStorage.getItem('choir-lang')]);
    console.log('切換後：', other.join(' | '));
    if (other[0].startsWith('zh') === zhMode) problems.push('按語言鍵沒有切換');
    await page.evaluate(() => { window.__seen.clear(); document.title = ''; });   // 換過去的那一種語言不列入
});
await Promise.all(steps);
await browser.close();
server.close();

/* 語言名稱照各自的文字寫；中文鍵本身；測試自己打的中文 */
// 分頁標題在 i18n.js 載入前先讀到中文，隨即換掉（換好的另外記成 title）
const OK = /^(合唱分部練唱｜彌賽亞|繁|简|粵|台|中文|切換為中文|歌名（简体）|简体|繁體|啟|應|齊|啟：a\n應：b\n齊：c)$/;
const left = [...all].filter(s => (zhMode ? /^(text|aria-label|title|placeholder)\t(Songs|Playlists|Help|Play|Stop|Bar|Transpose|Sound|Tempo)\b/.test(s) : /[\u3040-\u30ff\u4e00-\u9fff]/.test(s) && (s.startsWith('title\t合唱') || !OK.test(s.split('\t').slice(1).join('\t')))));
console.log(`看過 ${all.size} 段字，${zhMode ? '中文版出現的英文介面字' : '還是中文的'} ${left.length} 段`);
left.forEach(s => console.log(`  ${JSON.stringify(s)}`));
problems.forEach(p => console.log(`  ⚠ ${p}`));
process.exit(left.length || problems.length ? 1 : 0);
