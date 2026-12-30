#!/usr/bin/env node
/**
 * 開本機 MIDI 檔時照 GM 樂器播放（site/js/hymnal.js，vendor_hymnal.py 加的修改）的測試：
 * program change → 音色（沒有取樣先找同一家族，再退回鋼琴）、第 10 聲道 → 鼓組、定音鼓、人聲照「音色」選單、
 * 軌名寫 Soprano／Alto／Tenor／Bass 的軌用詩班，
 * 以及沒有標 gm 的 MIDI（詩歌本、彌賽亞、MusicXML 轉出的）讀法完全照舊。
 * 測試用的 MIDI 都在這裡用程式寫出來（幾個音），不用任何現成的曲子。
 * hymnal.js 是瀏覽器的程式：這裡在 node 的 vm 裡用假的 document／window 跑它，只取出要測的函式。
 *
 * 用法：node tools/test_midi_gm.mjs
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
// 表情與時間軸（flatten 與打擊樂的修改）在 expression.js（2026-12-19 起），boot.js 在載入 hymnal.js 前把它放在 window.HymnalExpression
import * as HymnalExpression from '../site/js/expression.js';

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
        AudioContext: undefined, webkitAudioContext: undefined, HymnalAPI: stub, HymnalSampleTune: undefined, HymnalExpression, innerWidth: 400, innerHeight: 800,
        ResizeObserver: function () { return stub; }, IntersectionObserver: function () { return stub; }, MutationObserver: function () { return stub; },
        performance: { now: () => 0 }, queueMicrotask: () => {}, fetch: () => new Promise(() => {}), Blob: function () {}, Image: function () { return stub; },
    };
    g.window = g; g.globalThis = g; g.self = g;
    const ctx = vm.createContext(g);
    vm.runInContext(readFileSync(site + 'catalog.js', 'utf8'), ctx, { filename: 'catalog.js' });
    let js = readFileSync(site + 'js/hymnal.js', 'utf8');
    const at = js.indexOf('/* ---------- boot ---------- */');
    if (at < 0) throw new Error('hymnal.js 找不到 boot 區段');
    js = js.slice(0, at) + 'globalThis.__T={isPianoPart,parseMidi,prepareScore,flatten,gmInst,gmSing,gmFile,gmUses,instLabel,instOptions,P,S,getScore,DRUM_KIT,SAMPLE_ENV,SAMPLE_SETS};\n' + js.slice(at);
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
const cases = [[0, 'piano'], [6, 'piano'], [10, 'piano'], [19, 'organ'], [20, 'organ_soft'], [21, 'organ'], [25, 'piano'], [33, 'piano'],
    [40, 'violin'], [41, 'viola'], [42, 'cello'], [43, 'contrabass'], [44, 'strings'], [45, 'piano'], [46, 'piano'], [47, 'timpani'], [48, 'strings'],
    [52, ''], [53, ''], [54, ''], [55, 'strings'], [56, 'trumpet'], [57, 'trombone'], [58, 'tuba'], [59, 'trumpet'], [60, 'horn'], [61, 'brass'], [63, 'brass'],
    [65, 'clarinet'], [68, 'oboe'], [69, 'oboe'], [70, 'bassoon'], [71, 'clarinet'], [72, 'flute'], [73, 'flute'], [79, 'flute'], [80, 'piano'], [118, 'piano']];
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

/* 軌名寫人聲的軌：照檔案時用詩班，聲部照軌名分；樂器名裡的 Alto、Bass 不算 */
const sing = (nm, gm = 0, drum = false) => T.gmSing({ name: nm, gm, drum, notes: [] });
const singCases = [['01 Soprano - Flute', 73, 's'], ['02 Alto - Oboe', 68, 'a'], ['03 Tenor - Clarinet', 71, 't'], ['04 Bass - Bassoon', 70, 'b'],
    ['SOPRANO', 0, 's'], ['Soprano 2', 0, 's'], ['Mezzo-soprano', 0, 'a'], ['Contralto', 0, 'a'], ['Countertenor', 0, 'a'], ['Baritone', 0, 'b'],
    ['S', 0, 's'], ['A1', 0, 'a'], ['3 T', 0, 't'], ['B.', 0, 'b'], ['女高音', 0, 's'], ['女中音', 0, 'a'], ['女低音', 0, 'a'], ['男高音', 0, 't'], ['男中音', 0, 'b'], ['男低音', 0, 'b'],
    ['Alto Sax', 65, ''], ['Tenor Saxophone', 66, ''], ['Alto Flute', 73, ''], ['Bass Clarinet', 71, ''], ['Bass Trombone', 57, ''], ['Bass Drum', 0, ''], ['Tenor Drum', 0, ''],
    ['Soprano Recorder', 74, ''], ['Bass Guitar', 33, ''], ['Electric Bass', 0, ''], ['Double Bass', 0, ''], ['Bass', 33, ''], ['Bass', 43, ''], ['Contrabass', 43, ''],
    ['Bassoon', 70, ''], ['Basso continuo', 0, ''], ['Piano RH', 0, ''], ['Alt', 0, ''], ['Bari Sax', 67, ''], ['Violin', 40, ''], ['低音管', 70, ''], ['', 0, '']];
eq(singCases.map(([nm, gm]) => sing(nm, gm)), singCases.map(c => c[2]), '軌名認得的人聲（後面接樂器名、貝斯、低音提琴的不算）');
eq(sing('Soprano', 0, true), '', '打擊樂的軌不算人聲');

const fileV = smf([
    [name('01 Soprano - Flute'), pc(0, 0, 73), ...notes(0, [[0, 2, 62], [2, 2, 64]])],
    [name('02 Alto - Oboe'), pc(0, 1, 68), ...notes(1, [[0, 2, 66], [2, 2, 67]])],
    [name('03 Tenor - Clarinet'), pc(0, 2, 71), ...notes(2, [[0, 2, 55], [2, 2, 57]])],
    [name('04 Bass - Bassoon'), pc(0, 3, 70), ...notes(3, [[0, 2, 43], [2, 2, 45]])],
    [name('09 Piano RH'), pc(0, 4, 0), ...notes(4, [[0, 1, 74], [1, 1, 72], [2, 2, 71]])],
    [name('10 Piano LH'), pc(0, 5, 0), ...notes(5, [[0, 2, 36], [2, 2, 38]])],
]);
const songV = { id: 'local-v', midi: b64(fileV), gm: true, title: { eng: 'v' }, lyrics: {} };
ok(T.gmFile(songV), '聲部配了木管的檔案照檔案的樂器');
P.song = songV; P.pinst = Array(6).fill(''); P.enabled = Array(6).fill(true);
eq(T.getScore(songV).parts.map(p => p.name), ['01 Soprano - Flute', '02 Alto - Oboe', '03 Tenor - Clarinet', '04 Bass - Bassoon', '09 Piano RH', '10 Piano LH'], '各軌名稱');
S.settings.inst = 'organ';
eq([0, 1, 2, 3, 4, 5].map(i => P.partInst(i)), ['choir', 'choir', 'choir', 'choir', 'piano', 'piano'], '軌名是人聲的四軌用詩班（啊），鋼琴照檔案，用完整的鋼琴');
eq([0, 1, 2, 3].map(i => P.choirSec('choir', i, T.getScore(songV).parts[i].notes[0].p)), ['choir_s', 'choir_a', 'choir_t', 'choir_b'],
    '聲部照軌名分（女低音的音比女高音高也是女低音）');
S.settings.inst = 'oo';
eq([0, 1, 2, 3, 4].map(i => P.partInst(i)), ['oo', 'oo', 'oo', 'oo', 'piano'], '「音色」選單是詩班（嗚）就用那一組');
P.pinst[1] = 'clarinet';
eq(P.partInst(1), 'clarinet', '自己在混音裡選的音色優先');
P.pinst[1] = '';
songV.gmUse = false; S.settings.inst = 'organ';
eq([0, 1, 2, 3, 4].map(i => P.partInst(i)), ['organ', 'organ', 'organ', 'organ', 'organ'], '選單改選別的樂器：全部照選單');
songV.gmUse = true;

// 只有四部人聲、女低音的音比女高音高：照檔案時照軌名；沒標 gm 的歌（詩歌本、彌賽亞、MusicXML 轉的）照舊（這種軌名依音高排）
const fileV4 = smf([
    [name('1 Soprano - Flute'), pc(0, 0, 73), ...notes(0, [[0, 2, 62], [2, 2, 64]])],
    [name('2 Alto - Oboe'), pc(0, 1, 68), ...notes(1, [[0, 2, 66], [2, 2, 67]])],
    [name('3 Tenor - Clarinet'), pc(0, 2, 71), ...notes(2, [[0, 2, 55], [2, 2, 57]])],
    [name('4 Bass - Bassoon'), pc(0, 3, 70), ...notes(3, [[0, 2, 43], [2, 2, 45]])],
]);
S.settings.inst = 'choir';
const songV4 = { id: 'local-v4', midi: b64(fileV4), gm: true, title: { eng: 'v4' }, lyrics: {} };
P.song = songV4; P.pinst = Array(4).fill(''); P.enabled = Array(4).fill(true); P.choirFor = null;
eq([0, 1].map(i => P.choirSec('choir', i, 64)), ['choir_s', 'choir_a'], '照檔案：軌名有 Alto 的一部是女低音');
const songW = { id: 'w', midi: b64(fileV4), title: { eng: 'w' }, lyrics: {} };
P.song = songW; P.choirFor = null;
ok(!T.gmFile(songW) && P.partInst(1) === 'choir', '沒標 gm 的歌照選單');
eq([0, 1].map(i => P.choirSec('choir', i, 64)), ['choir_a', 'choir_s'], '沒標 gm 的歌：照舊依音高，音比較高的一部當女高音');
P.choirFor = null;

/* 伴奏聲部：和聲詩歌本照軌名認伴奏、壓在人聲下面。本機檔案沒有人聲時不套用；沒附的伴奏音色改用鋼琴 */
const named = (list, gm) => ({ id: 'local-' + list.length + gm, gm, title: { eng: 'x' }, lyrics: {},
    midi: b64(smf(list.map(([nm, g], i) => [name(nm), ...(gm ? [pc(0, i, g)] : []), ...notes(i, [[0, 1, 76 - i * 4], [1, 1, 74 - i * 4], [2, 2, 72 - i * 4]])]))) });
const backing = s => { const x = T.getScore(s).parts; return x.map((_, i) => T.isPianoPart(x, i)); };
const orch = named([['Flute', 73], ['Violin', 40], ['Oboe', 68], ['Strings', 48], ['Brass', 61]], true);
eq(backing(orch), [false, false, false, false, false], '沒有人聲的本機檔案：長笛、弦樂不當伴奏');
eq(new Set(T.flatten(T.getScore(orch), true).notes.filter(n => n.s === 0).map(n => n.g ?? null)).size, 1, '各部寫一樣大聲就一樣大聲，長笛沒有被壓小');
const satb = [['Soprano', 0], ['Alto', 0], ['Tenor', 0], ['Bass', 0]];
eq(backing(named([...satb, ['Piano', 0]], true)), [false, false, false, false, true], '有人聲的本機檔案：鋼琴是伴奏');
S.settings.inst = 'choir';
const songG = named([...satb, ['Guitar', 0], ['Flute', 0]], false);
P.song = songG; P.pinst = Array(6).fill(''); P.enabled = Array(6).fill(true); P.choirFor = null;
eq([4, 5].map(i => P.partInst(i)), ['piano_lite', 'flute'], '沒附吉他的取樣：吉他伴奏改用鋼琴；有附的長笛照長笛');
P.choirFor = null;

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
    /* 定音鼓的音準（2026-12-30）：TUNED 是五個錄音量到的主音比檔名高多少音分，播放後主音要在 20 音分以內。
       hymnal.js 的 KEY_CENTS 是從和聲詩歌本來的，同步到舊版時會不見，這裡擋下來 */
    const TUNED = { 42: -54, 46: 82, 49: 49, 52: 42, 54: 56 };
    eq((T.SAMPLE_SETS.timpani || []).map(Number), Object.keys(TUNED).map(Number), '定音鼓的五個錄音都量過音準');
    for (const [k, c] of Object.entries(TUNED)) {
        P.samples.timpani = { [k]: buf(+k, 5) }; P.sampleKeys.timpani = [+k]; P.sampleTune.timpani = { [k]: { offset: 0, gain: 1, loop: null } };
        started.length = 0; P.voice({ ...tn, p: +k }, 1, .2);
        const s = started.find(x => x.buffer), off = s ? 1200 * Math.log2(s.playbackRate.value) + c : NaN;
        ok(Math.abs(off) <= 20, `定音鼓 ${k}：播出來的主音在 20 音分以內（${off.toFixed(0)}）`);
    }
    P.stopVoices();
    ok(kick.until <= .12 + 1e-9 && ts[0].until <= .12 + 1e-9, '按停止時鼓與定音鼓的聲音也停');
} catch (e) { console.log('FAIL 排音時出錯：' + (e && e.stack || e)); failed++; }

if (failed) { console.log(`${failed} 項沒通過`); process.exit(1); }
console.log('全部通過');
