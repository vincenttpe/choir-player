/**
 * 獨立版開機：不需要伺服器或金鑰。曲目、MIDI 與音色清單在 catalog.js（tools/build_site.py 產生），
 * 音色檔在 samples/{樂器}/{音高}.mp3。播放引擎 hymnal.js 取自和聲詩歌本（tools/vendor_hymnal.py），
 * 啟動時同步讀 window.HYMNAL_CATALOG，所以設定好之後才插入它的 <script>。
 */
const VERSION = new URL(import.meta.url).searchParams.get('v') || '';
const base = new URL('..', import.meta.url).href;   // 網站根目錄（GitHub Pages 的網址不在網域根目錄）

/* 中英文切換（js/i18n.js，index.html 先載入）：語言鍵放在畫面上方；英文版的經文換成欽定本 */
if (window.choirCatalog) window.choirCatalog(window.HYMNAL_CATALOG);
if (window.choirLangButton) document.querySelector('.top .wrap').appendChild(window.choirLangButton());

window.HYMNAL_BASE = base;
// 輸出投影片只放中文歌詞，英文版不顯示
window.HYMNAL_ACCESS = { export: window.CHOIR_LANG !== 'en', print: true, home: false };
window.HYMNAL_ABOUT = '韓德爾《彌賽亞》合唱曲的分部練唱：每個聲部可以單獨聽、把自己的聲部放大，播放時帶有力度起伏、樂句與速度的表情。'
    + '畫面右上角可以換詮釋（預設、練唱版、古樂版、室內合唱版、大型合唱版、抒情版），每一套的力度、速度與連音做法不同；換了馬上生效，記在這台裝置。'
    + '在「詩歌」頁按「開啟樂譜檔」，可以開自己電腦或手機上的 MusicXML（.musicxml、.mxl，例如用 MuseScore 匯出的）或 MIDI（.mid）來分部練唱：'
    + '檔案只在這台裝置的瀏覽器裡讀，不上傳、也不存起來，重新整理頁面後要再開一次。';
window.HYMNAL_CREDIT_SHORT = '樂譜：Nicolas Sceaux 依 Chrysander 版（1902）打譜，Mutopia Project，CC BY 4.0。';
window.HYMNAL_CREDIT = '樂譜取自 Mutopia Project 的《彌賽亞》（Nicolas Sceaux 依 Friedrich Chrysander 的德國韓德爾協會版第 45 冊〔1902〕打譜），'
    + '授權 CC BY 4.0；本站把它轉成分部 MIDI，並加上表情（力度、樂句、速度）。歌詞為 Charles Jennens 的原文（1741，公共領域）。'
    + '人聲取樣：epic-choir（thepok），改作自 VocalSet（Wilkins、Seetharaman、Wahl、Pardo，2018），CC BY 4.0。其餘取樣與授權見 NOTICE.md。';

window.HymnalAPI = {
    // 一個音的錄音。播放引擎只下載這首用得到的音（2026-12-24）；校音量要整套每個音的響度，在 catalog.js 的 HYMNAL_SAMPLES_LEVEL
    async sampleKey(inst, key, version = '') {
        const q = version ? `?v=${encodeURIComponent(version)}` : '';
        const r = await fetch(`${base}samples/${encodeURIComponent(inst)}/${encodeURIComponent(key)}.mp3${q}`);
        if (!r.ok) throw new Error(`音色 ${inst} 讀取失敗（${r.status}）`);
        return r.arrayBuffer();
    },
    async sampleSet(inst, version = '') {
        // 每個音一個 mp3：全部讀進來，再組成和聲詩歌本的打包格式（"BSGS"＋標頭長度＋標頭 JSON＋串接的 MP3）
        const keys = (window.HYMNAL_SAMPLES || {})[inst];
        if (!keys || !keys.length) throw new Error(`沒有音色 ${inst}`);
        const blobs = await Promise.all(keys.map(async k => new Uint8Array(await this.sampleKey(inst, k, version))));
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

/* 開啟本機樂譜檔（2026-12-17，Vincent「做開檔功能」）：「詩歌」頁的「開啟樂譜檔」按鈕（vendor_hymnal.py 加的）呼叫
 * HymnalLocal.pick。用 File API 在瀏覽器裡讀使用者選的檔，local-score.js 把 MusicXML 轉成 MIDI（MIDI 直接用），
 * 交給播放引擎的 HymnalPlayer.openLocal：這首歌只在這個分頁的記憶體，不上傳、不存進 IndexedDB／localStorage。
 * 不設 accept：iPhone 不認得 .musicxml、.mxl 的檔案類型，設了反而選不到；不是樂譜的檔案由 local-score.js 說明 */
const toB64 = buf => {
    const u = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
    return btoa(s);
};
window.HymnalLocal = {
    pick() {
        const P = window.HymnalPlayer;
        if (!P || !P.openLocal) return;
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.hidden = true;
        inp.setAttribute('aria-label', '選擇樂譜檔（MusicXML 或 MIDI）');
        const done = () => inp.remove();
        inp.addEventListener('cancel', done, { once: true });
        inp.addEventListener('change', async () => {
            const f = inp.files && inp.files[0];
            done();
            if (!f) return;
            try {
                const { readScoreFile } = await import(`./local-score.js?v=${encodeURIComponent(VERSION)}`);
                const r = await readScoreFile(f);
                // gm：直接開的 MIDI 檔照檔案裡每個聲道的樂器（GM 編號）與第 10 聲道的打擊樂播；MusicXML 轉出的 MIDI 照原本的音色選單
                const parts = P.openLocal({ title: r.title, file: f.name, midi: toB64(r.midi), meter: r.meter, key: r.key, gm: !!r.gm });
                window.HymnalLocal.opened = true;   // 換語言會重新載入，這首就要再開一次（i18n.js 先問）
                P.toast(`已開啟「${r.title}」：${parts.join('、')}${r.warnings.length ? `（${r.warnings.join('；')}）` : ''}`);
            } catch (e) {
                P.toast((e && e.message) || '這個檔案讀不出來');
            }
        }, { once: true });
        document.body.appendChild(inp);
        inp.click();
    },
};

/* 詮釋（2026-12-16）：預設詮釋的 MIDI 在 catalog.js；其他詮釋是 interp/{id}.json（tools/build_interpretations.py 產生），
 * 使用者在畫面右上角選了才下載。啟動時在 hymnal.js 讀曲目之前換掉每首的 MIDI；之後換詮釋（2026-12-16 外部評估 P4、
 * Vincent「P4+P1」）不重新載入頁面，交給播放引擎換 MIDI（HymnalPlayer.swapMidi），正在播的歌從同一拍接著播，
 * 聲部開關、音量、移調、速度都不動。每套詮釋同時換播放器同名的那一套表情參數（HymnalPlayer.setInterp）：
 * 練唱版速度不變、收尾不漸慢；預設詮釋用播放器的預設。 */
const INTERP_KEY = 'choir-interp';
const storedInterp = () => { try { return localStorage.getItem(INTERP_KEY) || 'default'; } catch (_e) { return 'default'; } };
const saveInterp = id => { try { if (id === 'default') localStorage.removeItem(INTERP_KEY); else localStorage.setItem(INTERP_KEY, id); } catch (_e) { /* 無痕模式：只這次有效 */ } };
const interpURL = name => `${base}interp/${encodeURIComponent(name)}.json?v=${encodeURIComponent(VERSION)}`;

const DEFAULT_MIDI = Object.fromEntries((window.HYMNAL_CATALOG || []).map(s => [s.id, s.midi]));
const engineInterp = id => (id === 'default' ? '' : id);

/* 一套詮釋每首的 MIDI；讀不到或缺曲目回傳 null */
async function interpMidi(id) {
    if (id === 'default') return DEFAULT_MIDI;
    try {
        const r = await fetch(interpURL(id));
        if (!r.ok) throw new Error(String(r.status));
        const midi = (await r.json()).midi || {};
        const songs = window.HYMNAL_CATALOG || [];
        return songs.every(s => typeof midi[s.id] === 'string') ? midi : null;
    } catch (_e) {
        return null;
    }
}

async function applyInterp(id) {
    const midi = await interpMidi(id);
    if (!midi) {
        saveInterp('default');   // 讀不到（離線、檔案換了名字）就用預設，不擋播放器
        return 'default';
    }
    for (const s of window.HYMNAL_CATALOG || []) s.midi = midi[s.id];
    return id;
}

function interpPicker(list, current) {
    const wrap = document.querySelector('.top .wrap');
    if (!wrap || list.length < 2) return;
    const lab = document.createElement('label');
    lab.className = 'interp';
    const sel = document.createElement('select');
    sel.id = 'interpSel';
    sel.setAttribute('aria-label', '詮釋');
    for (const it of list) {
        const o = document.createElement('option');
        o.value = it.id;
        o.textContent = it.id === 'default' ? '預設詮釋' : it.name;
        o.title = it.description || '';
        o.selected = it.id === current;
        sel.appendChild(o);
    }
    const cur = list.find(it => it.id === current);
    sel.title = cur ? cur.description || '' : '';
    let shown = current;
    sel.onchange = async () => {
        const id = sel.value, P = window.HymnalPlayer;
        if (!P) { saveInterp(id); location.reload(); return; }   // 播放引擎還沒準備好：照舊重新載入
        sel.disabled = true;
        const midi = await interpMidi(id);
        sel.disabled = false;
        if (!midi) { sel.value = shown; return; }   // 下載失敗（離線）：留在原來那一套
        shown = id;
        saveInterp(id);
        P.swapMidi(midi);
        P.setInterp(engineInterp(id));
        const it = list.find(x => x.id === id);
        sel.title = it ? it.description || '' : '';
    };
    lab.appendChild(sel);
    wrap.insertBefore(lab, document.getElementById('langBtn'));
}

/* 聲部專用網址（?part=A，my-part.js）：播放引擎啟動時會把網址的 ? 拿掉，所以先記下來 */
const SEARCH = location.search;

async function start() {
    const index = fetch(`${base}interp/index.json?v=${encodeURIComponent(VERSION)}`).then(r => (r.ok ? r.json() : [])).catch(() => []);
    const current = await applyInterp(storedInterp());
    // 播放引擎準備好之後套上這套詮釋的表情參數（引擎自己記的那一套可能是別的）
    window.addEventListener('hymnal-ready', () => window.HymnalPlayer.setInterp(engineInterp(current)), { once: true });
    index.then(list => interpPicker(Array.isArray(list) ? list : [], current));
    try {
        window.HymnalSampleTune = await import(`./sample-tune.js?v=${encodeURIComponent(VERSION)}`);
    } catch (_e) {
        window.HymnalSampleTune = null;   // 校正載不到就照原樣播
    }
    // 復古電玩音色（chip.js，2026-12-23）：即時合成，不用下載；載不到時這幾種音色照合成預設音播，不擋播放器
    try {
        window.HymnalChip = await import(`./chip.js?v=${encodeURIComponent(VERSION)}`);
    } catch (_e) {
        window.HymnalChip = null;
    }
    // 背景播放與做成音檔（audio-file.js，2026-12-23）：載不到時這兩項不出現，不擋播放器
    try {
        window.HymnalAudioFile = await import(`./audio-file.js?v=${encodeURIComponent(VERSION)}`);
    } catch (_e) {
        window.HymnalAudioFile = null;
    }
    // 錄下自己（record.js，2026-12-24）：載不到時按鈕不出現，不擋播放器
    try {
        window.HymnalRecorder = await import(`./record.js?v=${encodeURIComponent(VERSION)}`);
    } catch (_e) {
        window.HymnalRecorder = null;
    }
    // 看音準（pitch.js，2026-12-24）：載不到時按鈕不出現，不擋播放器
    try {
        window.HymnalPitch = await import(`./pitch.js?v=${encodeURIComponent(VERSION)}`);
    } catch (_e) {
        window.HymnalPitch = null;
    }
    // 投影片輸出（slides.js，2027-01-01 和聲詩歌本自 hymnal.js 拆出）：載不到時「輸出投影片」不出現，不擋播放器
    try {
        window.HymnalSlides = await import(`./slides.js?v=${encodeURIComponent(VERSION)}`);
    } catch (_e) {
        window.HymnalSlides = null;
    }
    // 離線使用（offline.js 與 sw.js，2026-12-23）：載不到時說明頁沒有這一段，不擋播放器
    try {
        window.HymnalOffline = await import(`./offline.js?v=${encodeURIComponent(VERSION)}`);
        window.HymnalOffline.setup(base, VERSION);
    } catch (_e) {
        window.HymnalOffline = null;
    }
    // 一打開就選聲部（my-part.js，2026-12-29）：載不到時不問，播放器裡照樣能選，不擋播放器
    try {
        const part = await import(`./my-part.js?v=${encodeURIComponent(VERSION)}`);
        window.addEventListener('hymnal-ready', () => part.setup(window.HymnalPlayer, part.partFromUrl(SEARCH)), { once: true });
    } catch (_e) { /* 同上 */ }
    // 表情與時間軸（expression.js，2026-12-19 和聲詩歌本自 hymnal.js 拆出）：hymnal.js 一開始就要用，載不到就不能播
    try {
        window.HymnalExpression = await import(`./expression.js?v=${encodeURIComponent(VERSION)}`);
    } catch (_e) {
        document.getElementById('main').innerHTML = '<div class="boot-msg"><h2>沒有載入</h2><p class="muted">程式檔讀取失敗，請確認網路連線後重新整理。</p></div>';
        return;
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
