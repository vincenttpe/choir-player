/**
 * 「看音準」（site/js/pitch.js）在整個播放器頁面裡走一遍：假的時鐘、假的麥克風、假的歌手。
 * 歌手照聽到的音樂唱譜上的音，故意唱偏，看畫面說的對不對。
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

/* ---------- 歌手 ---------- */
const q = x => d.querySelector(x), press = x => { const e = q(x); if (!e) throw new Error(`畫面上沒有 ${x}`); e.click(); }, msg = () => q('#tuneMsg').textContent, word = () => q('#tuneWord').textContent;
let fed = 0, ph = 0, sing = () => null, seen = [], tr = 0;
function step(dt) {
    clock += dt;
    const n = nodes.at(-1);
    while (n && !n.off && n.port.onmessage && (fed + 2048) / SR <= clock) {
        const pcm = new Float32Array(2048), mus = P.playing ? P.now() - (clock - (fed + 1024) / SR + OUT + IN) * S.settings.tempo : -1, x = mus >= 0 ? sing(mus) : null;
        if (x) for (let i = 0; i < 2048; i++) { ph += 2 * Math.PI * 440 * 2 ** ((x.p + tr + (x.c || 0) / 100 - 69) / 12) / SR; for (let h = 1; h < 7; h++) pcm[i] += .05 / h * Math.sin(h * ph); }
        n.port.onmessage({ data: { at: fed, pcm } });
        fed += 2048; seen.push({ mus, x, w: word() });
    }
    if (P.playing) P.tick();
}
async function go(sec) { const end = clock + sec; for (let k = 1; clock < end; k++) { step(.03); if (k % 60 === 0) await rest(1); } await rest(130); }
async function started() { for (let i = 0; i < 40 && !P.playing; i++) await rest(10); clearInterval(P.timer); }
async function start() { seen = []; fed = Math.floor(clock * SR / 2048) * 2048; press('[data-tune=go]'); await started(); }
const part = i => P.fl.notes.filter(n => n.part === i), at = (l, s) => l.find(n => n.s <= s && n.e > s);
const words = () => { const m = {}; for (const k of seen) if (k.x) m[k.w] = (m[k.w] || 0) + 1; return m; };

/* ---------- 走一遍 ---------- */
press('[data-id]'); await rest(100);
press('[data-act=stab][data-k=score]'); await rest(200);
ok(!!q('[data-act=tunesong]') && /看音準/.test(q('[data-act=tunesong]').textContent), '歌曲頁看得到「看音準」');
press('[data-act=tunesong]'); await rest(50);
ok(q('#dock').firstElementChild.id === 'tune' && d.body.classList.contains('tuning'), '面板在播放列上面');
console.log([...q('#tunePart').options].map(o=>o.textContent).join(' ')); ok(q('#tunePart').options.length === P.enabled.length, '可以選聲部', q('#tunePart').options.length);
for (let i = 0; i < P.enabled.length; i++) for (const [c, w] of [[-38, '準'], [-70, '偏低'], [70, '偏高']]) {
    const l = part(i); q('#tunePart').value = String(i); q('#tunePart').onchange();
    sing = s => { const n = at(l, s); return n && { p: n.p, c }; }; P.pos = Math.max(0, l[0].s - .3); await start(); await go(9);
    const m = words(), bad = Object.keys(m).filter(k => k !== w && k !== '…' && k !== '');
    press('[data-tune=go]'); await rest(30);
    ok(m[w] > 20 && !bad.length && new RegExp(`音：${w} \\d+ 個。`).test(msg()) && mic.open === mic.stopped, `第 ${i + 1} 部唱${c}音分：說「${w}」`, JSON.stringify(m) + msg());
}
const l0 = part(0); q('#tunePart').value = '0'; q('#tunePart').onchange();
sing = s => { const n = at(l0, s); return n && { p: n.p, c: -70 }; };
w.eval(`document.querySelector('[data-act=qtr][data-d="1"]').click()`); tr = 1; await rest(50); P.pos = Math.max(0, l0[0].s - .3); await start(); await go(6);
ok(words()['偏低'] > 15 && !words()['不是這個音'], '移調之後照樣對', JSON.stringify(words()));
seen = []; press('[data-act=qtempo][data-d="-1"]'); await started(); await go(14);
ok(P.playing && words()['偏低'] > 40 && !words()['不是這個音'], '唱到一半換速度也不中斷', JSON.stringify(words()));
press('[data-tune=go]'); await rest(30); ok(/整體偏低約 (65|70|75) 音分/.test(msg()), '大多唱低時說整體偏低多少', msg()); ok(/最偏的是第 \d+ 小節偏低/.test(msg()), '結果說出是哪幾小節', msg());

q('#loopA').value = '16'; q('#loopB').value = '17'; press('[data-act=loop]'); await rest(30);
const L = P.loopSec(); P.pos = L.a; notes.length = 0; await start(); await go((L.b - L.a) / S.settings.tempo * 2.6 + 2);
ok(P.playing && words()['偏低'] > 30 && !words()['不是這個音'] && !words()['偏高'], '反覆的那一段一輪一輪練，接頭不會說錯', JSON.stringify(words()));
press('[data-tune=close]'); await rest(50);
ok(!q('#tune') && !P.playing && P.take === null && mic.open === mic.stopped && !d.body.classList.contains('tuning'), '關掉：音樂停、麥克風關、畫面照舊');
P.play(); await started(); await go(1); ok(P.playing, '之後照常播放'); P.pause();
press('[data-act=tunesong]'); await rest(30); await start(); press('[data-act=recsong]'); await rest(50);
ok(!q('#tune') && !!q('[data-rec=go]') && mic.open === mic.stopped, '打開「錄下自己」時先收起來');
press('[data-rec=close]'); await rest(150); ok(!errors.length, '頁面沒有錯誤', errors[0]);
w.close();

/* ---------- 英文版：畫面上的每句話與使用說明都有翻譯 ---------- */
const en = new JSDOM('<!doctype html><body></body>', { url: 'https://site.test/?lang=en', runScripts: 'outside-only' }).window;
en.eval(readFileSync(`${SITE}js/i18n.js`, 'utf8'));
const src = readFileSync(`${SITE}js/pitch.js`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/ {2,}\/\/ .*$/gm, '');
const help = /<b>看音準<\/b>([^<]+)<\/li>/.exec(readFileSync(`${SITE}js/hymnal.js`, 'utf8'));
/* 結果的句子在程式裡是拼起來的，這裡寫出拼好的樣子 */
const words2 = new Set(['聽到 5 個音：準 3 個、偏高 1 個、唱到別的音 1 個。最偏的是第 3 小節偏高、弱起小節偏低。', '聽到 1 個音：準 1 個。', '聽到 9 個音：準 2 個、偏低 7 個。整體偏低約 65 音分（一個半音是 100）。最偏的是第 3 小節偏低。', '從你進來之前幾秒開始。跟著唱，線落在橫條上就是準。', '跟著伴奏唱，馬上看到偏高還是偏低', '打開', help ? help[1] : '（沒有使用說明）']);
for (const m of src.matchAll(/'([^'\n]*[㐀-鿿][^'\n]*)'|>([^<>$`\n]*[㐀-鿿][^<>$`\n]*)<|"([^"\n<>]*[㐀-鿿][^"\n<>]*)"/g)) { const t = m[1] ?? m[2] ?? m[3]; if (!/[`${]/.test(t)) words2.add(t); }   // 跨過樣板字串的不是一句話
words2.delete('唱到別的音');   // 只在結果的句子裡
const left = [...words2].filter(t => /[㐀-鿿]/.test(en.HYMNAL_T(t)));
ok(words2.size > 18 && !left.length, `英文版翻得到（${words2.size} 句）`, left.join('／'));
en.close();
process.exit(fails ? 1 : 0);
