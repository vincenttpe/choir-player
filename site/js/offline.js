/**
 * 離線使用（2026-12-23）：註冊 sw.js（存網頁與曲目），以及「說明」頁的「離線使用」：按了才下載音色。
 *
 * 音色很大（全部約 70 MB），所以不自動下載。平常播過的歌，用到的那幾個音播放引擎本來就會存在這台裝置；
 * 這裡是把「現在選的音色」在全部曲目會用到的錄音一次存好。存在播放引擎的同一個地方（IndexedDB，HymnalPlayer.sounds），
 * 所以離線時播放引擎照平常的方式讀，不必另外處理。
 * boot.js 載入；載不到就沒有這一段，其他功能不受影響。
 */
let base = '', version = '', shell = 'none', job = null, note = '';
const $ = id => document.getElementById(id);
const sounds = () => window.HymnalPlayer && window.HymnalPlayer.sounds;
const MB = n => (n > 0 && n < 1e5 ? '0.1' : n < 1e7 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') : String(Math.round(n / 1e6)));
const size = k => (window.HYMNAL_SAMPLES_SIZE || {})[k] || 0;
/** left 是 {音色: 還差的比例}：還要下載多少 */
const sum = left => Object.keys(left).reduce((a, k) => a + size(k) * left[k], 0);

/** 網頁的部分：none 不能用、busy 正在存、ready 存好了、fail 這次沒存成（下次開會再試） */
async function register() {
    const sw = navigator.serviceWorker;
    if (!sw || !window.isSecureContext || !version) return;
    if (navigator.connection && navigator.connection.saveData) { shell = 'save'; return; }
    shell = 'busy';
    try {
        const reg = await sw.register(`${base}sw.js?v=${encodeURIComponent(version)}`, { scope: base, updateViaCache: 'none' });
        const mine = [reg.installing, reg.waiting, reg.active].find(w => w && new URL(w.scriptURL).searchParams.get('v') === version);
        if (!mine) throw new Error('沒有裝起來');
        if (mine.state !== 'activated') await new Promise((ok, no) => {
            const see = () => { if (mine.state === 'activated') ok(); else if (mine.state === 'redundant') no(new Error('沒有存成')); };
            mine.addEventListener('statechange', see);
            see();
        });
        shell = 'ready';
    } catch (e) {
        shell = 'fail';
        console.warn('offline', e);
    }
    paint();
}

const SHELL = {
    none: '這個瀏覽器不能把網頁存下來，沒有網路時打不開。',
    save: '手機開著「省流量」，所以沒有把網頁存下來；關掉後再開一次，就會存好。',
    busy: '正在把網頁和曲目存到這台裝置…',
    ready: '網頁、曲目和詮釋已經存在這台裝置，沒有網路也能打開。',
    fail: '這次沒有把網頁存好，下次有網路時打開會再試一次。',
};

/** 這幾套裡，哪些還沒存完整（或存的是舊版），各差多少 */
async function missing(ks) {
    const left = await sounds().left(ks);
    return Object.fromEntries(Object.entries(left).filter(([, x]) => x > 0));
}
const kept = async k => !(await sounds().left([k]))[k];

/** 說明頁的那一格。先放空的，讀完這台裝置存了哪些再填 */
export function card() {
    setTimeout(paint, 0);
    return ' <h3>離線使用</h3><div class="card" id="offline"><p class="mt-0" id="offShell"></p><p id="offSounds"></p>'
        + '<div class="prog" id="offProg" hidden><progress id="offBar" max="100" value="0" aria-label="下載進度"></progress></div>'
        + '<div class="row"><button class="btn" data-off="get" hidden></button><button class="btn" data-off="stop" hidden>停止下載</button><button class="btn danger" data-off="drop" hidden>刪除存下的音色</button></div>'
        + '<p class="muted small" id="offNote" role="status"></p>'
        + '<p class="hint">播過的歌，用到的音會自動存下來。想要每一首都能離線播放，請按上面的下載；換了音色要再下載一次。iPhone 的 Safari 如果很多天沒開這個網站，可能會清掉存下的東西，練唱前請先開一次確認。</p></div>\n';
}

let turn = 0;
async function paint() {
    if (!$('offline')) return;
    const me = ++turn, S = sounds();
    $('offShell').textContent = SHELL[shell];
    const get = document.querySelector('[data-off=get]'), stop = document.querySelector('[data-off=stop]'), drop = document.querySelector('[data-off=drop]');
    if (!S || !S.ok()) {   // 無痕模式等沒有儲存空間的情況
        $('offSounds').textContent = '這個瀏覽器不能存音色，播放時要有網路。';
        return;
    }
    const ks = S.sets(), left = await missing(ks), full = !Object.keys(left).length, any = Object.values(await S.left(S.all())).some(x => x < 1);
    if (me !== turn || !$('offline')) return;   // 等的時候又重畫了、或離開了這一頁
    $('offSounds').textContent = !ks.length ? `音色「${S.label()}」是即時合成，不用下載。`
        : full ? `音色「${S.label()}」已經存好，每一首都能離線播放。`
            : `音色「${S.label()}」：要讓每一首都能離線播放，還要下載約 ${MB(sum(left))} MB。`;
    get.hidden = !!job || full;
    get.textContent = `下載音色（約 ${MB(sum(left))} MB）`;
    stop.hidden = !job;
    drop.hidden = !!job || !any;
    $('offProg').hidden = !job;
    if (job) $('offBar').value = job.pct;
    $('offNote').textContent = note;
}

async function download() {
    const S = sounds();
    if (job || !S) return;
    const me = job = { pct: 0, stop: false }, label = S.label();
    note = '';
    paint();
    try {
        const left = await missing(S.sets()), total = sum(left) || 1;
        let done = 0;
        for (const k of Object.keys(left)) {
            if (me.stop) break;
            await S.fetch(k);
            // 引擎存檔時不回報失敗（空間不夠也照播），所以讀回來確認
            for (let i = 0; i < 20 && !await kept(k); i++) await new Promise(r => setTimeout(r, 100));
            if (!await kept(k)) throw new Error('full');
            done += size(k) * left[k];
            me.pct = Math.round(done / total * 100);
            if ($('offBar')) $('offBar').value = me.pct;
        }
        note = me.stop ? '已停止。存好的部分會留著，下次從這裡接著下載。' : `「${label}」存好了。`;
    } catch (e) {
        note = e && e.message === 'full' ? '這台裝置的空間不夠，沒有全部存好。' : '下載中斷了。存好的部分會留著，有網路時再按一次就會接著下載。';
    }
    job = null;
    paint();
}

async function drop() {
    const S = sounds();
    if (job || !S || !confirm(window.CHOIR_LANG === 'en' ? 'Delete the sounds saved on this device? You will need the internet to play until they are downloaded again.'
        : '刪除這台裝置存下的音色？之後要有網路才能播放，或再下載一次。')) return;
    for (const k of S.all()) await S.drop(k);
    note = '已刪除存下的音色。';
    paint();
}

/** 目錄裡已經沒有的音色、換過版本的舊錄音：清掉，不佔空間 */
async function prune() {
    const S = sounds();
    if (S && S.ok()) await S.prune();
}

export function setup(root, v) {
    base = root;
    version = v;
    document.addEventListener('click', e => {
        const b = e.target.closest && e.target.closest('[data-off]');
        if (!b) return;
        if (b.dataset.off === 'get') download();
        else if (b.dataset.off === 'stop') { if (job) job.stop = true; b.hidden = true; }
        else drop();
    });
    const go = () => { prune().catch(() => {}); register(); };
    // 等頁面忙完再存，不和開頁、第一次播放搶網路
    window.addEventListener('hymnal-ready', () => setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 10000 }) : go()), 3000), { once: true });
}
