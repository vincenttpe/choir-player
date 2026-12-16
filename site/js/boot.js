/**
 * 獨立版開機：不需要伺服器或金鑰。曲目、MIDI 與音色清單在 catalog.js（tools/build_site.py 產生），
 * 音色檔在 samples/{樂器}/{音高}.mp3。播放引擎 hymnal.js 取自和聲詩歌本（tools/vendor_hymnal.py），
 * 啟動時同步讀 window.HYMNAL_CATALOG，所以設定好之後才插入它的 <script>。
 */
const VERSION = new URL(import.meta.url).searchParams.get('v') || '';
const base = new URL('..', import.meta.url).href;   // 網站根目錄（GitHub Pages 的網址不在網域根目錄）

window.HYMNAL_BASE = base;
window.HYMNAL_ACCESS = { export: true, print: true, home: false };
window.HYMNAL_ABOUT = '韓德爾《彌賽亞》合唱曲的分部練唱：每個聲部可以單獨聽、把自己的聲部放大，播放時帶有力度起伏、樂句與速度的表情。';
window.HYMNAL_CREDIT_SHORT = '樂譜：Nicolas Sceaux 依 Chrysander 版（1902）打譜，Mutopia Project，CC BY 4.0。';
window.HYMNAL_CREDIT = '樂譜取自 Mutopia Project 的《彌賽亞》（Nicolas Sceaux 依 Friedrich Chrysander 的德國韓德爾協會版第 45 冊〔1902〕打譜），'
    + '授權 CC BY 4.0；本站把它轉成分部 MIDI，並加上表情（力度、樂句、速度）。歌詞為 Charles Jennens 的原文（1741，公共領域）。'
    + '人聲取樣：epic-choir（thepok），改作自 VocalSet（Wilkins、Seetharaman、Wahl、Pardo，2018），CC BY 4.0。其餘取樣與授權見 NOTICE.md。';

window.HymnalAPI = {
    async sampleSet(inst, version = '') {
        // 每個音一個 mp3：全部讀進來，再組成和聲詩歌本的打包格式（"BSGS"＋標頭長度＋標頭 JSON＋串接的 MP3）
        const keys = (window.HYMNAL_SAMPLES || {})[inst];
        if (!keys || !keys.length) throw new Error(`沒有音色 ${inst}`);
        const q = version ? `?v=${encodeURIComponent(version)}` : '';
        const blobs = await Promise.all(keys.map(async k => {
            const r = await fetch(`${base}samples/${encodeURIComponent(inst)}/${encodeURIComponent(k)}.mp3${q}`);
            if (!r.ok) throw new Error(`音色 ${inst} 讀取失敗（${r.status}）`);
            return new Uint8Array(await r.arrayBuffer());
        }));
        const head = new TextEncoder().encode(JSON.stringify({ keys, sizes: blobs.map(b => b.length) }));
        const out = new Uint8Array(8 + head.length + blobs.reduce((a, b) => a + b.length, 0));
        out.set([66, 83, 71, 83]);
        new DataView(out.buffer).setUint32(4, head.length, true);
        out.set(head, 8);
        let at = 8 + head.length;
        for (const b of blobs) { out.set(b, at); at += b.length; }
        return out.buffer;
    },
    // 只有投影片範本放在網站裡（site/templates/，tools/make_ppt_template.py 產生）；其他媒體這個版本沒有附
    async media(kind, name, version = '') {
        if (kind !== 'templates') throw new Error(`這個版本沒有附 ${kind}/${name}`);
        const q = version ? `?v=${encodeURIComponent(version)}` : '';
        const r = await fetch(`${base}templates/${encodeURIComponent(name)}${q}`);
        if (!r.ok) throw new Error(`範本讀取失敗（${r.status}）`);
        return r.arrayBuffer();
    },
    sheetURL() {
        return Promise.reject(new Error('這個版本沒有附歌譜圖片'));
    },
};

async function start() {
    try {
        window.HymnalSampleTune = await import(`./sample-tune.js?v=${encodeURIComponent(VERSION)}`);
    } catch (_e) {
        window.HymnalSampleTune = null;   // 校正載不到就照原樣播
    }
    const s = document.createElement('script');
    s.src = `${base}js/hymnal.js?v=${encodeURIComponent(VERSION)}`;
    s.onerror = () => {
        document.getElementById('main').innerHTML = '<div class="boot-msg"><h2>沒有載入</h2><p class="muted">程式檔讀取失敗，請確認網路連線後重新整理。</p></div>';
    };
    s.onload = () => { document.getElementById('dock').hidden = false; };
    document.body.appendChild(s);
}

start();
