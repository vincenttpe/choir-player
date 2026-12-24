/**
 * 不開瀏覽器，把 site/ 的播放器頁面在 jsdom 裡開起來，用播放引擎自己的「做成音檔」（audio-file.js）算出聲音。
 * Web Audio 用 node-web-audio-api 的離線算圖。亂數換成固定的一串，同一版程式每次算出來都一樣。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';
import { OfflineAudioContext } from 'node-web-audio-api';

export const SITE = fileURLToPath(new URL('../../site/', import.meta.url));
const wait = ms => new Promise(r => setTimeout(r, ms));
const read = u => { const b = readFileSync(SITE + decodeURIComponent(new URL(u, 'https://site.test/').pathname).slice(1)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };

class Offline extends OfflineAudioContext {
    decodeAudioData(ab, ok, no) { const p = super.decodeAudioData(ab); if (ok) p.then(ok, no); return p; }
}
/** 播放器要一個 AudioContext 才肯開始；這裡不會真的播，只拿它解碼 */
class Live extends Offline {
    constructor() { super(2, 44100, 44100); }
    get state() { return 'running'; }
    resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
}

function seed(w) {
    let a = 12345;
    const f = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    Math.random = f; w.Math.random = f;
}

export async function openPlayer() {
    const errors = [], vc = new VirtualConsole();
    vc.on('jsdomError', e => { if (!/Not implemented/.test(e.message)) errors.push(e.message); });
    const html = readFileSync(SITE + 'index.html', 'utf8').replace(/<script[^>]*src=[^>]*><\/script>/g, '');
    const w = new JSDOM(html, { url: 'https://site.test/?lang=zh', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc }).window;
    Object.assign(w, { AudioContext: Live, OfflineAudioContext: Offline, Blob, Float32Array, MessageChannel, TextEncoder, TextDecoder, structuredClone, scrollTo() {},
        matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }) });
    w.ResizeObserver = w.IntersectionObserver = class { observe() {} disconnect() {} unobserve() {} };
    w.HTMLElement.prototype.scrollIntoView = () => {};
    w.fetch = async u => { try { const b = read(String(u)); return { ok: true, status: 200, arrayBuffer: async () => b, json: async () => JSON.parse(Buffer.from(b)) }; } catch (_e) { return { ok: false, status: 404 }; } };
    globalThis.window = { OfflineAudioContext: Offline };   // audio-file.js 是 ES module，讀的是 Node 的全域
    globalThis.document = w.document;
    w.eval(readFileSync(SITE + 'catalog.js', 'utf8'));
    w.HYMNAL_BASE = 'https://site.test/';
    w.HYMNAL_ACCESS = {};
    w.HymnalAPI = {
        sampleKey: async (inst, k) => read(`samples/${inst}/${k}.mp3`),
        async sampleSet(inst) {
            const keys = w.HYMNAL_SAMPLES[inst], packs = keys.map(k => Buffer.from(read(`samples/${inst}/${k}.mp3`)));
            const head = Buffer.from(JSON.stringify({ keys, sizes: packs.map(b => b.length) })), size = Buffer.alloc(4);
            size.writeUInt32LE(head.length);
            return Uint8Array.from(Buffer.concat([Buffer.from('BSGS'), size, head, ...packs])).buffer;
        },
    };
    for (const [name, file] of [['HymnalSampleTune', 'sample-tune'], ['HymnalChip', 'chip'], ['HymnalAudioFile', 'audio-file'], ['HymnalRecorder', 'record'], ['HymnalPitch', 'pitch'], ['HymnalExpression', 'expression']])
        w[name] = await import(pathToFileURL(`${SITE}js/${file}.js`).href);
    const src = readFileSync(SITE + 'js/hymnal.js', 'utf8'), mark = ' window.HymnalPlayer={';
    if (src.split(mark).length !== 2) throw new Error('hymnal.js 的 window.HymnalPlayer 找不到或不只一處，render.mjs 要跟著改');
    w.eval(src.replace(mark, ` window.__test={P,S,getSong,AF};${mark}`));
    for (let i = 0; i < 100 && !w.HymnalPlayer; i++) await wait(50);
    if (!w.__test) throw new Error('播放器沒有開起來：' + errors.join('；'));
    return { w, errors, ...w.__test };
}

/** 算一段：song、inst（音色）、from～to（譜上的秒數，原速）、mine（我的聲部）。回傳 [左, 右] */
export async function renderCase(player, { song, inst, from = 0, to = Infinity, mine = '' }) {
    const { w, P, S, AF, getSong } = player;
    if (!w.HYMNAL_INSTS.includes(inst)) throw new Error(`沒有音色 ${inst}`);
    Object.assign(S.settings, { inst, mine, expr: true, tempo: 1 });
    P.load(getSong(song));
    if (P.applyMine) P.applyMine();
    const o = AF.standIn(P.song), end = Math.min(to, o.fl.dur);
    o.fl = { ...o.fl, notes: o.fl.notes.filter(n => n.s >= from && n.s < end), dur: end };
    o.leadIn = () => from;
    seed(w);
    const r = await AF.render(o, null, { full: true });
    if (r.sr !== 44100) throw new Error(`取樣率是 ${r.sr}，不是 44100`);
    if (Object.keys(o.sampleFail).length) throw new Error('音色沒有載入：' + Object.keys(o.sampleFail).join('、'));
    const raw = Buffer.concat(await Promise.all(r.parts.map(async p => Buffer.from(await p.arrayBuffer())))), n = raw.length / 4;
    const L = new Float32Array(n), R = new Float32Array(n);
    for (let i = 0; i < n; i++) { L[i] = raw.readInt16LE(i * 4) / 32768; R[i] = raw.readInt16LE(i * 4 + 2) / 32768; }
    return [L, R];
}
