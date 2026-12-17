#!/usr/bin/env node
/**
 * 開本機 MIDI 檔時照 GM 樂器播放（site/js/hymnal.js，vendor_hymnal.py 加的修改）的測試：
 * program change → 音色（沒有取樣先找同一家族，再退回鋼琴）、第 10 聲道 → 鼓組、定音鼓、人聲照「音色」選單，
 * 以及沒有標 gm 的 MIDI（詩歌本、彌賽亞、MusicXML 轉出的）讀法完全照舊。
 * 測試用的 MIDI 都在這裡用程式寫出來（幾個音），不用任何現成的曲子。
 * hymnal.js 是瀏覽器的程式：這裡在 node 的 vm 裡用假的 document／window 跑它，只取出要測的函式。
 *
 * 用法：node tools/test_midi_gm.mjs
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const site = fileURLToPath(new URL('../site/', import.meta.url));
let failed = 0;
const ok = (cond, msg) => { if (cond) console.log('ok   ' + msg); else { failed++; console.log('FAIL ' + msg); } };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}${JSON.stringify(a) === JSON.stringify(b) ? '' : `：得到 ${JSON.stringify(a)}，應為 ${JSON.stringify(b)}`}`);

/* ---------- 在 vm 裡載入 catalog.js 與 hymnal.js ---------- */
function load() {
    // 什麼都接受的假物件：讀任何屬性、呼叫、new 都回傳自己（頁面的 DOM、音訊、儲存在這個測試用不到）
    const stub = new Proxy(function () {}, {
        get: (_t, k) => (k === Symbol.iterator ? function* () {} : k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : stub),
        apply: () => stub, construct: () => stub, set: () => true,
    });
    const doc = new Proxy({ currentScript: null }, { get: (o, k) => (k in o ? o[k] : stub) });
    const g = {
        console, Math, JSON, Date, Promise, Map, Set, WeakMap, WeakSet, Symbol, Object, Array, Number, String, Boolean, RegExp, Error,
        DataView, ArrayBuffer, Uint8Array, Int16Array, Float32Array, TextDecoder, TextEncoder, URL, encodeURIComponent, decodeURIComponent,
        atob: s => Buffer.from(s, 'base64').toString('binary'), btoa: s => Buffer.from(s, 'binary').toString('base64'),
        setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {}, requestAnimationFrame: () => 0,
        document: doc, navigator: { language: 'zh-TW', userAgent: 'node', storage: null }, location: { hash: '', pathname: '/', search: '', href: 'https://example.invalid/' },
        history: stub, localStorage: stub, sessionStorage: stub, indexedDB: stub, matchMedia: () => stub, getComputedStyle: () => stub,
        addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => {}, Event: function () {}, CustomEvent: function () {},
        AudioContext: undefined, webkitAudioContext: undefined, HymnalAPI: stub, HymnalSampleTune: undefined, innerWidth: 400, innerHeight: 800,
        ResizeObserver: function () { return stub; }, IntersectionObserver: function () { return stub; }, MutationObserver: function () { return stub; },
        performance: { now: () => 0 }, queueMicrotask: () => {}, fetch: () => new Promise(() => {}), Blob: function () {}, Image: function () { return stub; },
    };
    g.window = g; g.globalThis = g; g.self = g;
    const ctx = vm.createContext(g);
    vm.runInContext(readFileSync(site + 'catalog.js', 'utf8'), ctx, { filename: 'catalog.js' });
    let js = readFileSync(site + 'js/hymnal.js', 'utf8');
    const at = js.indexOf('/* ---------- boot ---------- */');
    if (at < 0) throw new Error('hymnal.js 找不到 boot 區段');
    js = js.slice(0, at) + 'globalThis.__T={parseMidi,prepareScore,flatten,gmInst,gmFile,gmUses,instLabel,instOptions,P,S,getScore,DRUM_KIT,SAMPLE_ENV,SAMPLE_SETS};\n' + js.slice(at);
    process.on('unhandledRejection', () => {});   // 開機流程在假的 DOM 上會中途停下，不影響要測的函式
    vm.runInContext(js, ctx, { filename: 'hymnal.js' });
    return g.__T;
}

/* ---------- 自己寫的小 MIDI ---------- */
const vlq = n => { const out = [n & 0x7f]; while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80); return out; };
/** tracks：每軌是 [絕對 tick, ...事件位元組] 的陣列；回傳 ArrayBuffer */
function smf(tracks, div = 480) {
    const chunks = tracks.map(evs => {
        const sorted = evs.slice().sort((a, b) => a[0] - b[0]);
        const data = []; let last = 0;
        for (const [t, ...b] of sorted) { data.push(...vlq(t - last), ...b); last = t; }
        data.push(0, 0xff, 0x2f, 0);
        return [0x4d, 0x54, 0x72, 0x6b, (data.length >>> 24) & 255, (data.length >>> 16) & 255, (data.length >>> 8) & 255, data.length & 255, ...data];
    });
    const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length, (div >> 8) & 255, div & 255];
    return new Uint8Array([...head, ...chunks.flat()]).buffer;
}
const name = s => [0, 0xff, 0x03, s.length, ...[...s].map(c => c.charCodeAt(0))];
const pc = (t, ch, pg) => [t, 0xc0 | ch, pg];
/** 一串音：[起拍, 拍數, 音高]，力度 80 */
const notes = (ch, list) => list.flatMap(([b, d, p]) => [[b * 480, 0x90 | ch, p, 80], [(b + d) * 480, 0x80 | ch, p, 0]]);
const b64 = buf => Buffer.from(buf).toString('base64');

const T = load();
ok(T && typeof T.parseMidi === 'function', '載入 hymnal.js');

/* 檔案 A：小提琴（40）、定音鼓（47）、合唱（52）、鼓（第 10 聲道），各軌自己的名字 */
const fileA = smf([
    [name('Violin'), pc(0, 0, 40), ...notes(0, [[0, 1, 76], [1, 1, 74], [2, 2, 72]])],
    [name('Timp'), pc(0, 1, 47), ...notes(1, [[0, 1, 45], [2, 1, 40]])],
    [name('Choir'), pc(0, 2, 52), ...notes(2, [[0, 4, 60]])],
    [name('Drums'), ...notes(9, [[0, .5, 36], [1, .5, 38], [2, .5, 42], [3, .5, 49]])],
]);

// 沒有標 gm：和以前一樣（第 10 聲道丟掉、沒有 gm／drum）
const plain = T.parseMidi(fileA);
eq(plain.parts.map(p => p.name), ['Violin', 'Timp', 'Choir'], '沒有標 gm：第 10 聲道照舊不讀');
ok(plain.parts.every(p => p.gm === undefined && p.drum === undefined), '沒有標 gm：聲部不帶樂器編號');

const m = T.parseMidi(fileA, true);
eq(m.parts.map(p => [p.name, p.gm ?? null, !!p.drum]), [['Violin', 40, false], ['Timp', 47, false], ['Choir', 52, false], ['Drums', null, true]], '標了 gm：每軌的 GM 編號與打擊樂');
eq(m.parts[3].notes.map(n => n.p), [36, 38, 42, 49], '打擊樂的音高都留著（沒有取樣的 42 播放時才不出聲）');

// GM 編號 → 音色
const cases = [[0, 'piano_lite'], [6, 'piano_lite'], [10, 'piano_lite'], [19, 'organ'], [20, 'organ_soft'], [21, 'organ'], [25, 'piano_lite'], [33, 'piano_lite'],
    [40, 'violin'], [41, 'viola'], [42, 'cello'], [43, 'contrabass'], [44, 'strings'], [45, 'piano_lite'], [46, 'piano_lite'], [47, 'timpani'], [48, 'strings'],
    [52, ''], [53, ''], [54, ''], [55, 'strings'], [56, 'trumpet'], [57, 'trombone'], [58, 'tuba'], [59, 'trumpet'], [60, 'horn'], [61, 'brass'], [63, 'brass'],
    [65, 'clarinet'], [68, 'oboe'], [69, 'oboe'], [70, 'bassoon'], [71, 'clarinet'], [72, 'flute'], [73, 'flute'], [79, 'flute'], [80, 'piano_lite'], [118, 'piano_lite']];
eq(cases.map(([pg]) => T.gmInst(pg)), cases.map(c => c[1]), 'GM 編號對到的音色（沒有取樣的家族退回鋼琴，人聲照選單）');
eq(T.gmInst(undefined), '', '沒寫 program change：照選單');
eq([...new Set(Object.values(T.DRUM_KIT))].map(String).sort(), [...(T.SAMPLE_SETS.drums || [])].map(String).sort(), '鼓組對照表用到的音高都有取樣，取樣也都用得到');
ok((T.SAMPLE_SETS.timpani || []).length > 0, '定音鼓有取樣');

// prepareScore：打擊樂不拆、不參加 S/A/T/B 命名
const sc = T.prepareScore(T.parseMidi(fileA, true));
eq(sc.parts.map(p => p.name), ['Violin', 'Timp', 'Choir', 'Drums'], 'prepareScore 保留各軌名稱');
ok(sc.parts[3].drum && sc.parts[3].notes.length === 4, '打擊樂留在一個聲部');

// 鋼琴（和弦）＋鼓：鋼琴依音高拆聲部時，拆出來的聲部帶著 GM 編號；鼓不拆、名字是「打擊樂」
const fileB = smf([
    [pc(0, 0, 0), ...notes(0, [[0, 1, 72], [0, 1, 67], [0, 1, 64], [1, 1, 74], [1, 1, 67], [1, 1, 62], [2, 1, 72], [2, 1, 64], [2, 1, 60]])],
    [...notes(9, [[0, 1, 36], [0, 1, 49], [1, 1, 38], [2, 1, 36]])],
]);
const scB = T.prepareScore(T.parseMidi(fileB, true));
ok(scB.parts.filter(p => !p.drum).length === 3 && scB.parts.filter(p => !p.drum).every(p => p.gm === 0), '鋼琴拆成 3 部，都帶 GM 0');
eq(scB.parts.filter(p => p.drum).map(p => [p.name, p.notes.length]), [['打擊樂', 4]], '沒命名的鼓軌叫「打擊樂」，不拆');
const scB0 = T.prepareScore(T.parseMidi(fileB));
ok(scB0.parts.every(p => !p.drum), '沒有標 gm：沒有打擊樂聲部');

// 同一聲道中途換樂器：分成兩個聲部
const fileC = smf([[name('Str'), pc(0, 0, 48), ...notes(0, [[0, 1, 60], [1, 1, 62]]), pc(960, 0, 73), ...notes(0, [[2, 1, 72], [3, 1, 74]])]]);
const mC = T.parseMidi(fileC, true);
eq(mC.parts.map(p => [p.name, p.gm, p.notes.length]), [['Str（音色 49）', 48, 2], ['Str（音色 74）', 73, 2]], '同一聲道換樂器分成兩部');

// 播放器：檔案的樂器是預設，打擊樂一直是鼓組，選了別的音色就照選單
const P = T.P, S = T.S;
const song = { id: 'local-test', midi: b64(fileA), gm: true, title: { eng: 't' }, lyrics: {} };
ok(T.gmFile(song), '有小提琴、定音鼓、鼓的檔案照檔案的樂器');
P.song = song; P.pinst = ['', '', '', '']; P.enabled = [true, true, true, true];
S.settings.inst = 'organ';
eq([0, 1, 2, 3].map(i => P.partInst(i)), ['violin', 'timpani', 'organ', 'drums'], '各部的音色：小提琴、定音鼓、合唱照選單（風琴）、鼓組');
eq([0, 1, 2, 3].map(i => T.instLabel(P.partInst(i))), ['小提琴', '定音鼓', '風琴', '鼓組'], '音色名稱');
ok(P.wantedSets().has('drums') && P.wantedSets().has('timpani'), '會載入鼓組與定音鼓的取樣');
P.pinst[0] = 'flute';
eq(P.partInst(0), 'flute', '自己替一部選的音色優先');
P.pinst[0] = '';
song.gmUse = false;
eq([0, 1, 2, 3].map(i => P.partInst(i)), ['organ', 'organ', 'organ', 'drums'], '選單改選別的樂器：除了鼓都照選單');
ok(/value="gm"/.test(T.instOptions(S.settings.inst, song)) && !/value="gm" selected/.test(T.instOptions(S.settings.inst, song)), '選單裡有「照檔案裡的樂器」可以選回來');
song.gmUse = true;
ok(/value="gm" selected/.test(T.instOptions(S.settings.inst, song)), '照檔案時選單停在「照檔案裡的樂器」');
ok(!/value="gm"/.test(T.instOptions(S.settings.inst, null)), '其他詩歌的選單沒有這一項');

// 全部是鋼琴（或沒寫）的檔案：照選單，和以前一樣
const fileD = smf([[pc(0, 0, 0), ...notes(0, [[0, 1, 72], [1, 1, 74]])], [...notes(1, [[0, 1, 48], [1, 1, 50]])]]);
const songD = { id: 'local-d', midi: b64(fileD), gm: true, title: { eng: 'd' }, lyrics: {} };
ok(!T.gmFile(songD), '全部是鋼琴或沒寫樂器的檔案照選單');
P.song = songD; P.pinst = ['', '']; P.enabled = [true, true];
eq([0, 1].map(i => P.partInst(i)), ['organ', 'organ'], '這樣的檔案各部照選單');

// 沒標 gm 的歌（詩歌本、彌賽亞）就算 MIDI 裡有 program change 也照選單
const songE = { id: 'e', midi: b64(fileA), title: { eng: 'e' }, lyrics: {} };
P.song = songE; P.pinst = ['', '', '']; P.enabled = [true, true, true];
ok(!T.gmFile(songE) && [0, 1, 2].every(i => P.partInst(i) === 'organ'), '沒標 gm 的歌照選單');
ok(T.getScore(songE).parts.length === 3, '沒標 gm 的歌不讀第 10 聲道');

// 表情：打擊樂不進表情，時間照檔案
const fl = T.flatten(T.getScore(song), true);
const dn = fl.notes.filter(n => n.drum);
eq(dn.map(n => n.p), [36, 38, 42, 49], '打擊樂的音排進播放');
ok(dn.every(n => n.g === undefined && n.sw === undefined && n.lean === undefined), '打擊樂沒有加上表情（力度、漸強弱、傾向）');
ok(fl.notes.every((n, i) => !i || fl.notes[i - 1].s <= n.s), '播放順序照時間');
const flNo = T.flatten(T.getScore(songE), true);
ok(flNo.notes.every(n => !n.drum), '沒標 gm 的歌沒有打擊樂');

ok(T.SAMPLE_ENV.timpani && T.SAMPLE_ENV.timpani.ring > 0, '定音鼓打下去會響一會兒');

/* 排音：用假的 AudioContext 記下每個聲音用了哪個取樣、從哪裡開始、播到什麼時候 */
const started = [];
const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {}, cancelAndHoldAtTime() {} });
const node = () => ({ gain: param(), frequency: param(), Q: param(), pan: param(), playbackRate: param(), detune: param(), type: '', buffer: null, onended: null,
    connect(x) { return x; }, disconnect() {}, start(t, o) { this.at = [t, o || 0]; started.push(this); }, stop(t) { this.until = t; } });
const ctx = { currentTime: 0, createGain: node, createBufferSource: node, createBiquadFilter: node, createStereoPanner: node, createOscillator: node };
const buf = (k, dur) => ({ key: k, duration: dur, sampleRate: 44100, numberOfChannels: 1, getChannelData: () => new Float32Array(16) });
P.ctx = ctx; P.song = song; P.pinst = ['', '', '', '']; P.enabled = [true, true, true, true]; P.fl = fl; P.voices = new Set();
P.gains = [0, 1, 2, 3].map(() => node());
P.samples.drums = { 36: buf(36, 2), 38: buf(38, 1.5), 49: buf(49, 5) };
P.sampleTune.drums = { 36: { offset: .01, gain: 9 }, 38: { offset: 0, gain: 9 }, 49: { offset: 0, gain: 9 } };
P.samples.timpani = { 42: buf(42, 5), 46: buf(46, 5) }; P.sampleKeys.timpani = [42, 46];
P.sampleTune.timpani = { 42: { offset: 0, gain: 1, loop: null }, 46: { offset: 0, gain: 1, loop: null } };
const drumAt = p => fl.notes.find(n => n.drum && n.p === p);
try {
    started.length = 0; P.voice(drumAt(36), 1, .25);
    eq(started.map(s => [s.buffer.key, s.at[0], s.at[1], Math.round(s.until * 100) / 100]), [[36, 1, .01, 2.99]], '大鼓：用 36 的取樣，從起音播到取樣結束');
    const kick = started[0];
    started.length = 0; P.voice(drumAt(42), 1, .25);
    eq(started.length, 0, '沒有取樣的音高（42 腳踏鈸）不出聲，也不改用鋼琴');
    const tn = fl.notes.find(n => n.part === 1 && n.p === 45);
    started.length = 0; P.voice(tn, 1, .2);
    const ts = started.filter(s => s.buffer);
    ok(ts.length >= 1 && ts[0].buffer.key === 46 && ts[0].until > 1 + T.SAMPLE_ENV.timpani.ring, '定音鼓：用最近的取樣，短音也響到 ring 之後');
    P.stopVoices();
    ok(kick.until <= .12 + 1e-9 && ts[0].until <= .12 + 1e-9, '按停止時鼓與定音鼓的聲音也停');
} catch (e) { console.log('FAIL 排音時出錯：' + (e && e.stack || e)); failed++; }

if (failed) { console.log(`${failed} 項沒通過`); process.exit(1); }
console.log('全部通過');
