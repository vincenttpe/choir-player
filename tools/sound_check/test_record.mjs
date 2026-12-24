/**
 * 「錄下自己」（site/js/record.js）在整個播放器頁面裡走一遍：假的時鐘、假的麥克風、假的歌手。
 * 歌手每聽到音樂的整秒就唱一個短脈衝；重聽時量那些脈衝落在音樂的哪一刻，就知道人聲有沒有對齊。
 * 不碰真的音效裝置，所以量不到真正耳機的延遲。
 */
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import { SITE, openPlayer } from './render.mjs';

const SR = 44100, OUT = .05, IN = .03, EXTRA = .1;   // 瀏覽器回報的輸出、輸入延遲，與它沒有報的（藍牙耳機）
let fails = 0, clock = 0, extra = 0;
const ok = (c, t, x = '') => { console.log(c ? '✓' : '✗', t, c ? '' : x); if (!c) fails++; };
const rest = (ms = 30) => new Promise(r => setTimeout(r, ms));

/* ---------- 假的麥克風與收音程式 ---------- */
const mic = { open: 0, stopped: 0, refuse: '' }, nodes = [], played = [], clicks = [], notes = [];
globalThis.AudioWorkletNode = class {
    constructor(c) { this.context = c; this.port = { onmessage: null }; nodes.push(this); }
    connect() { return this; }
    disconnect() { this.off = true; }
};
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { audioSession: { type: 'playback' }, mediaDevices: { async getUserMedia() {
    if (mic.refuse) throw Object.assign(new Error('refused'), { name: mic.refuse });
    mic.open++;
    const t = { stop() { mic.stopped++; }, getSettings: () => ({ latency: IN }), onended: null };
    return { getTracks: () => [t], getAudioTracks: () => [t] };
} } } });

const { w, P, S, errors } = await openPlayer(), d = w.document, AP = w.AudioContext.prototype;
Object.defineProperty(AP, 'currentTime', { configurable: true, get: () => clock });
Object.defineProperty(AP, 'outputLatency', { configurable: true, get: () => OUT });
Object.defineProperty(AP, 'audioWorklet', { configurable: true, get: () => ({ addModule: async () => {} }) });
AP.createMediaStreamSource = () => ({ connect() {}, disconnect() {} });
const make = AP.createBufferSource;
AP.createBufferSource = function () {
    const s = make.call(this);
    s.start = (when, off) => { if (s.buffer && s.buffer.numberOfChannels === 1 && s.buffer.duration > 1) played.push({ when, off, buf: s.buffer }); };
    s.stop = () => {};
    return s;
};
P.voice = (n, when) => { notes.push({ sec: n.s, when }); };
P.needsSamples = () => []; P.loadSamples = async () => {}; P.click = t => clicks.push(t);

/* ---------- 走時間 ---------- */
const q = x => d.querySelector(x), press = x => { const e = q(x); if (!e) throw new Error(`畫面上沒有 ${x}`); e.click(); }, msg = () => q('#recMsg').textContent;
let fed = 0;
function step(dt) {
    clock += dt;
    const n = nodes.at(-1);
    while (n && !n.off && n.port.onmessage && (fed + 2048) / SR <= clock) {
        const pcm = new Float32Array(2048);
        for (let i = 0; i < 2048; i++) { const T = (fed + i) / SR - OUT - IN - extra - P.t0, k = Math.round(T); if (k >= 0 && Math.abs(T - k) < .01) pcm[i] = .5; }
        n.port.onmessage({ data: { at: fed, pcm } });
        fed += 2048;
    }
    if (P.playing) P.tick();
}
async function go(sec) { const end = clock + sec; for (let k = 1; clock < end; k++) { step(.03); if (k % 60 === 0) await rest(1); } await rest(130); }
async function started() { for (let i = 0; i < 40 && !P.playing; i++) await rest(10); clearInterval(P.timer); }
async function record(b = 'go') { fed = Math.floor(clock * SR / 2048) * 2048; press(`[data-rec=${b}]`); await started(); }
async function listen() { press('[data-rec=go]'); await started(); }
/** 重聽時每個脈衝離音樂整秒多遠（毫秒）；開頭被切掉一半的那個不算 */
function off() {
    const p = played.at(-1), a = p.buf.getChannelData(0), from = Math.round(p.off * SR), out = [];
    for (let i = from; i < a.length; i++) if (a[i] > .1) {
        let j = i; while (a[j] > .1) j++;
        const T = p.when + (i + j) / 2 / SR - p.off - P.t0 + (P.startSec - P.leadIn()) / S.settings.tempo;
        if (i > from) out.push((T - Math.round(T)) * 1000);
        i = j;
    }
    return out;
}
const near = (list, ms) => list.length > 1 && list.every(x => Math.abs(x - ms) < 3);

/* ---------- 走一遍 ---------- */
press('[data-id]'); await rest(100);
press('[data-act=stab][data-k=score]'); await rest(200);
press('[data-act=playsong]'); await rest(30); clearInterval(P.timer);
press('#miniTitle'); await rest(50); press('[data-pa=rec]'); await rest(30);
ok(!P.active(), '打開視窗先停下音樂');
P.pos = 0;

mic.refuse = 'NotAllowedError'; press('[data-rec=go]'); await rest(30);
ok(/權限/.test(msg()) && !P.playing && globalThis.navigator.audioSession.type === 'playback', '不准用麥克風時說清楚，也不播', msg());
mic.refuse = '';

for (extra of [0, EXTRA]) {
    const t = extra ? '（藍牙多慢 0.1 秒）' : '';
    clicks.length = 0; S.settings.recAdj = 0; await record(extra ? 'again' : 'go');
    ok(P.playing && clicks.length > 0, `沒選預備拍也先敲一小節${t}`);
    await go(6); ok(/^錄音中/.test(msg()), `顯示錄了多久${t}`, msg());
    press('[data-rec=go]'); await rest(150);
    ok(!q('#recBack').hidden && mic.open === mic.stopped, `停止後可以重聽，麥克風關掉${t}`, msg());
    clicks.length = 0; await listen();
    ok(P.playing && !clicks.length, `重聽不敲預備拍${t}`);
    ok(near(off(), extra * 1000), `人聲落在唱的那一刻${t}`, off().join());
    await go(1.5); for (let i = 0; i < extra * 1000 / 20; i++) press('[data-rec=early]');
    ok(near(off(), 0), `調整後對齊${t}`, off().join());
    P.pause(); await listen(); const s = q('#recSeek'); s.value = 500; s.oninput(); s.onchange(); await started();
    ok(near(off(), 0), `拖到中間還是對齊${t}`, off().join());
    await go(8); ok(!P.playing && Math.abs(P.pos - P.leadIn()) < .2, `錄到哪裡就重聽到哪裡${t}`, P.pos);
}
press('[data-rec=close]'); await rest(150); ok(P.take === null, '關掉視窗後播放器照舊');

q('#loopA').value = '1'; q('#loopB').value = '2'; press('[data-act=loop]'); P.play(); await rest(30); P.pause();
press('#miniTitle'); await rest(50); press('[data-pa=rec]');
const L = P.loopSec(), len = L.b - L.a;
extra = 0; await record(); notes.length = 0; await go(len + 6);
ok(!P.playing && !q('#recBack').hidden && notes.every(n => n.sec < L.b), '反覆的那一段唱一次就停', msg());
await record('again'); await go(3); press('[data-rec=close]'); await rest(200);
ok(!P.playing && P.take === null && mic.open === mic.stopped, '錄到一半關掉視窗：音樂停、麥克風關');
notes.length = 0; P.play(); await started(); await go(len * 2 + 1);
ok(P.playing && notes.filter(n => n.sec === notes[0].sec).length > 1, '之後的反覆練唱照常'); P.pause();

/* 歌曲頁「播放」旁邊的那一顆：正在播的這一首、和正在播別首時開另一首，都打開這一頁的歌 */
P.play(); await started(); press('[data-act=recsong]'); await rest(30);
ok(!P.active() && !q('[data-rec=go]').disabled && !q('#np'), '歌曲頁按「錄下自己」直接打開視窗，音樂先停'); press('[data-rec=close]'); await rest(30);
const first = P.song.id; P.play(); await started(); press('#backBtn'); await rest(100);
press(`#slist [data-act=open]:not([data-id="${first}"])`); await rest(100); press('[data-act=recsong]'); await rest(30);
ok(!P.active() && P.song.id !== first && q('#recWhat').textContent.includes(q('.songhead h2').textContent), '別首正在播時，錄的是這一頁的歌', q('#recWhat').textContent);
await record(); await go(10); press('[data-rec=go]'); await rest(150);
ok(!q('#recBack').hidden && mic.open === mic.stopped, '從歌曲頁打開也能錄、能重聽', msg()); press('[data-rec=close]'); await rest(150);
ok(P.take === null, '關掉後播放器照舊');
ok(!errors.length, '頁面沒有錯誤', errors[0]);
w.close();

/* ---------- 英文版：這個視窗的每句話都有翻譯 ---------- */
const en = new JSDOM('<!doctype html><body></body>', { url: 'https://site.test/?lang=en', runScripts: 'outside-only' }).window;
en.eval(readFileSync(`${SITE}js/i18n.js`, 'utf8'));
const src = readFileSync(`${SITE}js/record.js`, 'utf8').split('/* ---------- 接上播放引擎')[1].replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/ {2,}\/\/ .*$/gm, '');
/* 帶歌名、時間的句子在程式裡是拼起來的，這裡寫出拼好的樣子；拼之前的半句不單獨出現 */
const whole = ['錄音中 0:07', '−120 毫秒', '0 毫秒', '《奇異恩典》從頭開始，唱到哪裡都可以停。', '《奇異恩典》從 1:05 開始，唱到哪裡都可以停。', '《奇異恩典》反覆的那一段，唱一次。'], words = new Set(whole);
for (const m of src.matchAll(/'([^'\n]*[㐀-鿿][^'\n]*)'|>([^<>$`\n]*[㐀-鿿][^<>$`\n]*)<|"([^"\n<>]*[㐀-鿿][^"\n<>]*)"/g)) words.add(m[1] ?? m[2] ?? m[3]);
const left = [...words].filter(t => !whole.some(x => x !== t && x.endsWith(t)) && /[㐀-鿿]/.test(en.HYMNAL_T(t).replace('奇異恩典', '')));
ok(words.size > 30 && !left.length, `英文版翻得到（${words.size} 句）`, left.join('／'));
en.close();
process.exit(fails ? 1 : 0);
