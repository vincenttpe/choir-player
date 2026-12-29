/**
 * 一打開就選聲部（site/js/my-part.js）：用真的瀏覽器走一遍。發布前檢查（check_site.py）不跑這支。
 *
 * 用法：NODE_PATH=$(npm root -g) node tools/test_my_part.mjs [截圖資料夾]
 */
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const SITE = fileURLToPath(new URL('../site', import.meta.url)), shots = process.argv[2];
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
let failed = 0;
const ok = (cond, msg) => { if (!cond) failed++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); };

/** 開一個全新的使用者（沒有存過東西） */
async function visit(name, search, f, opt = {}) {
    const ctx = await browser.newContext({ locale: 'zh-TW', viewport: { width: 390, height: 844 }, ...opt });
    const page = await ctx.newPage(), errors = [];
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => errors.push(e.message));
    try {
        await page.goto(url + search);
        await page.waitForSelector('.songrow, .songhead', { timeout: 15000 });
        await f(page, { mine: () => page.evaluate(() => window.HymnalPlayer.mine()), line: async () => (await page.locator('.partline').innerText()).replace(/\s+/g, ''),
            shot: n => shots && page.screenshot({ path: path.join(shots, `${n}.png`) }) });
    } catch (e) { ok(false, `${name}：${e.message.split('\n')[0]}`); }
    ok(!errors.length, `${name}：頁面沒有錯誤 ${errors.join('；')}`);
    await ctx.close();
}

await Promise.all([
    visit('第一次打開', '', async (page, t) => {
        ok(await page.locator('.partask-grid button').count() === 4 && await t.mine() === '', '第一次打開就問，還沒選之前照舊播全部');
        await t.shot('zh-ask');
        await page.getByRole('button', { name: '女低音', exact: true }).click();
        ok(await t.mine() === 'A' && await t.line() === '我的聲部：女低音更換', '選了女低音：收成一行，播放引擎也換了');
        await t.shot('zh-line');
        await page.locator('.songrow').nth(16).click();
        await page.locator('[data-act="playsong"]:visible').click();
        await page.waitForFunction(() => /我的聲部：女低音/.test(document.querySelector('#miniSub').textContent), null, { timeout: 10000 });
        ok(true, '再按兩下（選歌、播放）就用女低音播');
        await page.locator('#miniOpen').click();
        ok(await page.locator('[data-pa="mine-A"]').getAttribute('aria-checked') === 'true', '播放器裡的「我的聲部」也是女低音');
        await page.locator('[data-pa="mine-T"]').click();
        await page.keyboard.press('Escape');
        await page.locator('#backBtn').click();
        ok(await t.line() === '我的聲部：男高音更換', '在播放器裡換成男高音，列表也跟著換');
        await page.waitForTimeout(300);
        await page.reload();
        await page.waitForSelector('.partline');
        ok(await t.mine() === 'T' && !await page.locator('.partask').count(), '重新打開：記得男高音，不再問');
        await page.getByRole('button', { name: '更換' }).click();
        ok(await page.locator('.partask [aria-pressed="true"]').innerText() === '男高音', '按「更換」再選，標出現在這一部');
        await page.fill('#q', 'lamb');
        ok(await page.locator('.partask, .partline').count() === 1, '搜尋時不會多出一份');
        await page.locator('[data-tab="help"]').click();
        ok(!await page.locator('.partask, .partline').count(), '其他頁不出現');
    }),
    visit('先不選', '', async (page, t) => {
        await page.getByRole('button', { name: '先不選，聽全部' }).click();
        ok(await t.mine() === '' && await t.line() === '我的聲部：不指定選聲部', '先不選：照舊播全部，留一行可以再選');
        await page.reload();
        await page.waitForSelector('.partline');
        ok(!await page.locator('.partask').count(), '先不選之後不再問');
    }),
    visit('專用網址', '?part=b#s-m17', async (page, t) => {
        ok(await page.locator('.songhead').count() === 1 && await t.mine() === 'B', '?part=b#s-m17：直接開那一首，聲部是男低音');
        await page.locator('#backBtn').click();
        ok(await t.line() === '我的聲部：男低音更換', '回到列表不再問');
    }),
    visit('不認得的網址', '?part=x', async (page, t) => {
        ok(await page.locator('.partask').count() === 1 && await t.mine() === '', '?part=x 不認得：照常問');
    }),
    visit('英文版', '?lang=en', async (page, t) => {
        ok(!/[\u4e00-\u9fff]/.test(await page.locator('.partask').innerText()), '英文版的卡片沒有中文');
        await t.shot('en-ask');
        await page.getByRole('button', { name: 'Tenor', exact: true }).click();
        ok(await t.line() === 'Mypart:TenorChange', '英文版選好之後的一行');
        await t.shot('en-line');
    }, { locale: 'en-US' }),
    visit('電腦與深色', '', async (page, t) => { ok(await page.locator('.partask').isVisible(), '電腦寬度、深色模式'); await t.shot('pc-dark'); }, { viewport: { width: 1280, height: 800 }, colorScheme: 'dark' }),
]);
await browser.close();
server.close();
console.log(failed ? `\n${failed} 項沒過` : '\n全部通過');
process.exit(failed ? 1 : 0);
