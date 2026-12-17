#!/usr/bin/env node
/**
 * site/js/local-score.js（開啟本機樂譜檔）的測試：MusicXML → MIDI、.mxl、反覆記號、聲部名稱、母音。
 * 不需要安裝套件（node 沒有 DOMParser，這裡附一個只夠讀 MusicXML 的小剖析器）。
 * 測試樂譜 tools/fixtures/old-hundredth.musicxml 是公共領域的曲調與歌詞，和聲自寫。
 *
 * 用法：node tools/test_local_score.mjs
 */
import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { readScoreFile, musicXmlToMidi, playOrder, guessVowel, voiceTokens } from '../site/js/local-score.js';

const here = fileURLToPath(new URL('.', import.meta.url));
let failed = 0;
const ok = (cond, msg) => { if (cond) console.log('ok   ' + msg); else { failed++; console.log('FAIL ' + msg); } };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}${JSON.stringify(a) === JSON.stringify(b) ? '' : `：得到 ${JSON.stringify(a)}，應為 ${JSON.stringify(b)}`}`);

/* ---------- 小 XML 剖析器（元素、屬性、文字、註解、DOCTYPE、CDATA、實體） ---------- */
function parseXml(src) {
    const ent = s => s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (_, e) => e[0] === '#'
        ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10))
        : { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[e.toLowerCase()]);
    const mk = (name, attrs) => ({ nodeType: 1, localName: name.replace(/^.*:/, ''), nodeName: name, attrs, children: [], parts: [],
        getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
        get textContent() { return this.parts.map(p => typeof p === 'string' ? p : p.textContent).join(''); } });
    const doc = { documentElement: null, getElementsByTagName: () => [] };
    const stack = [];
    const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<!\[CDATA\[([\s\S]*?)\]\]>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
    let m;
    while ((m = re.exec(src))) {
        const top = stack[stack.length - 1];
        if (m[1] != null) { if (top) top.parts.push(m[1]); }
        else if (m[2]) { const el = stack.pop(); if (!el || el.nodeName !== m[2]) throw new Error('XML 標籤不成對：' + m[2]); }
        else if (m[3]) {
            const attrs = {};
            for (const a of m[4].matchAll(/([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) attrs[a[1]] = ent(a[3] ?? a[4]);
            const el = mk(m[3], attrs);
            if (top) { top.children.push(el); top.parts.push(el); } else doc.documentElement = el;
            if (!m[5]) stack.push(el);
        } else if (m[6] != null && top) top.parts.push(ent(m[6]));
    }
    if (stack.length) throw new Error('XML 沒有結束');
    return doc;
}

/* ---------- 讀回 MIDI（驗證用） ---------- */
function readMidi(buf) {
    const u8 = new Uint8Array(buf), d = new DataView(buf);
    const str = (a, n) => String.fromCharCode(...u8.slice(a, a + n));
    if (str(0, 4) !== 'MThd') throw new Error('not midi');
    const ntr = d.getUint16(10), div = d.getUint16(12);
    let p = 14;
    const tracks = [];
    for (let t = 0; t < ntr; t++) {
        if (str(p, 4) !== 'MTrk') throw new Error('bad track');
        const len = d.getUint32(p + 4), end = p + 8 + len;
        p += 8;
        const tr = { name: '', notes: [], lyrics: [], tempo: [], ts: [], ks: [] }, open = {};
        let tick = 0, rs = 0;
        const vlq = () => { let v = 0, b; do { b = u8[p++]; v = v * 128 + (b & 127); } while (b & 128); return v; };
        while (p < end) {
            tick += vlq();
            let st = u8[p];
            if (st < 0x80) st = rs; else { p++; if (st < 0xF0) rs = st; }
            if (st === 0xFF) {
                const type = u8[p++], l = vlq(), body = u8.slice(p, p + l);
                const text = new TextDecoder().decode(body);
                if (type === 3) tr.name = text;
                if (type === 5) tr.lyrics.push({ tick, text });
                if (type === 0x51) tr.tempo.push({ tick, bpm: Math.round(6e7 / ((body[0] << 16) | (body[1] << 8) | body[2])) });
                if (type === 0x58) tr.ts.push({ tick, n: body[0], d: 1 << body[1] });
                if (type === 0x59) tr.ks.push({ tick, sf: (body[0] << 24) >> 24, mi: body[1] });
                p += l;
            } else {
                const hi = st & 0xF0, a = u8[p++], b = u8[p++];
                if (hi === 0x90 && b > 0) (open[a] = open[a] || []).push({ tick, v: b });
                else if (hi === 0x80 || hi === 0x90) { const o = open[a].shift(); tr.notes.push({ p: a, t0: o.tick, t1: tick, v: o.v }); }
            }
        }
        tr.notes.sort((x, y) => x.t0 - y.t0 || y.p - x.p);
        tracks.push(tr);
        p = end;
    }
    return { div, tracks };
}

/* ---------- 測試 ---------- */
const fixture = readFileSync(here + 'fixtures/old-hundredth.musicxml', 'utf8');
const r = musicXmlToMidi(fixture, { fileName: 'old-hundredth.musicxml', parse: parseXml });
eq(r.title, 'Old Hundredth (test)', '曲名取自 work-title');
eq(r.tracks, ['Soprano', 'Alto', 'Tenor', 'Bass', 'Piano'], '「Soprano, Alto」「Tenor & Bass」拆成四個人聲軌，鋼琴一軌');
eq(r.measures, 5, '反覆記號展開：1 2 1 2 3');
eq([r.meter, r.key], ['4/4', 'G 大調'], '拍號、調號');

const m = readMidi(r.midi);
eq(m.div, 480, 'PPQ 480');
eq(m.tracks[0].tempo, [{ tick: 0, bpm: 96 }], '速度 96');
eq(m.tracks[0].ts, [{ tick: 0, n: 4, d: 4 }], '拍號事件');
eq(m.tracks[0].ks, [{ tick: 0, sf: 1, mi: 0 }], '調號事件');
const [S, A, T, B, Pf] = m.tracks.slice(1);
eq(m.tracks.slice(1).map(t => t.name), ['Soprano', 'Alto', 'Tenor', 'Bass', 'Piano'], '音軌名稱');
eq(S.notes.slice(0, 3).map(n => [n.p, n.t0, n.t1]), [[67, 0, 960], [67, 960, 1440], [66, 1440, 1920]], '女高音前三個音（升 F）');
eq(S.notes.length, 15, '女高音 15 個音（兩小節反覆兩次＋最後一小節）');
eq(S.notes.slice(7, 10).map(n => n.t0), [3840, 4800, 5280], '反覆回到開頭');
eq(S.notes[S.notes.length - 1].t1 - S.notes[S.notes.length - 1].t0, 1920, '最後一個全音符');
eq(A.notes[0].p, 62, '女低音第一個音 D4');
eq(B.notes[0].p, 43, '男低音第一個音 G2');
ok(S.notes[0].v === 80 && S.notes[S.notes.length - 1].v === 96, '力度：mf 80，最後一小節 f 96');
eq(S.lyrics.map(l => l.text), ['Praise|eh|', 'God|oh|,', 'from|oh|', 'whom|oh|', 'all|ah|', 'bless|eh|-', 'ings|ee|',
    'Praise|eh|', 'God|oh|,', 'from|oh|', 'whom|oh|', 'all|ah|', 'bless|eh|-', 'ings|ee|', 'flow|oh|.'], '歌詞事件：音節|母音|記號（反覆沒有第 2 段，再唱第 1 段）');
eq(S.lyrics[0].tick, 0, '歌詞在音的起點');
eq(A.lyrics.length, 0, '第二聲部沒有歌詞，不借第一聲部的');
eq(Pf.notes.length, 60, '鋼琴：右手兩音＋左手兩音的和弦，反覆兩遍');

/* 第 2 段歌詞在反覆的第二遍 */
const v2 = fixture.replace('<text>Praise</text></lyric>', '<text>Praise</text></lyric><lyric number="2"><syllabic>single</syllabic><text>All</text></lyric>');
const l2 = readMidi(musicXmlToMidi(v2, { parse: parseXml }).midi).tracks[1].lyrics;
eq([l2[0].text, l2[7].text], ['Praise|eh|', 'All|ah|'], '反覆第二遍唱第 2 段歌詞');

/* 連結線 */
const tied = fixture.replace('<measure number="3">', '<measure number="3">').replace(
    /(<part id="P1">[\s\S]*?<measure number="2">[\s\S]*?)<note><pitch><step>A<\/step><octave>4<\/octave><\/pitch><duration>2<\/duration><voice>1<\/voice>/,
    '$1<note><pitch><step>A</step><octave>4</octave></pitch><duration>2</duration><tie type="start"/><voice>1</voice>');
const tiedMeasure3 = tied.replace(/(<part id="P1">[\s\S]*?<measure number="3">[\s\S]*?)<note><pitch><step>B<\/step><octave>4<\/octave><\/pitch><duration>8<\/duration><voice>1<\/voice>/,
    '$1<note><pitch><step>A</step><octave>4</octave></pitch><duration>8</duration><tie type="stop"/><voice>1</voice>');
const rt = readMidi(musicXmlToMidi(tiedMeasure3, { parse: parseXml }).midi).tracks[1];
const last = rt.notes[rt.notes.length - 1];
eq([last.p, last.t1 - last.t0], [69, 480 + 1920], '連結線：A4 四分音符連到全音符，併成一個音');

/* 移調樂器、倚音、休止符、和弦 */
const tiny = (body, extra = '') => `<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>${extra || 'Voice'}</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes>${body}</measure></part></score-partwise>`;
const n1 = readMidi(musicXmlToMidi(tiny('<attributes><transpose><chromatic>-2</chromatic></transpose></attributes><note><grace/><pitch><step>D</step><octave>5</octave></pitch><voice>1</voice></note><note><rest/><duration>1</duration></note><note><pitch><step>C</step><octave>5</octave></pitch><duration>1</duration></note><note><chord/><pitch><step>E</step><octave>5</octave></pitch><duration>1</duration></note>', 'Clarinet in Bb'), { parse: parseXml }).midi).tracks[1];
eq(n1.notes.map(n => [n.p, n.t0]), [[74, 480], [70, 480]], '移調（-2）、倚音略過、休止符佔時間、和弦同時');

/* 結尾（第一、第二結尾）與反覆三次 */
eq(playOrder([{ fwd: true }, {}, { ending: [1], bwd: 2, endingStop: true }, { ending: [2], endingStop: true }, {}], 5), [0, 1, 2, 0, 1, 3, 4], '第一、第二結尾');
eq(playOrder([{}, { bwd: 3 }, {}], 3), [0, 1, 0, 1, 0, 1, 2], '沒有開頭反覆記號、反覆三次');
eq(playOrder([{}, { fwd: true }, { bwd: 2 }, { fwd: true }, { bwd: 2 }], 5), [0, 1, 2, 1, 2, 3, 4, 3, 4], '兩段反覆');

/* 聲部名稱 */
eq(voiceTokens('SATB'), ['Soprano', 'Alto', 'Tenor', 'Bass'], 'SATB');
eq(voiceTokens('Soprano I'), ['Soprano 1'], 'Soprano I');
eq(voiceTokens('S. A.'), ['Soprano', 'Alto'], 'S. A.');
eq(voiceTokens('Women'), ['Soprano', 'Alto'], 'Women');
eq(voiceTokens('男高 男低'), ['Tenor', 'Bass'], '男高 男低');
eq(voiceTokens('Baritone'), ['Bass'], 'Baritone');
eq(voiceTokens('Choir'), [], '認不出的名稱不猜');

/* 母音 */
eq(['quod', 'lu', 'na', 've', 'sem', 'per', 'scis', 'lin', 'guae', 'Fau', '主', 'é'].map(guessVowel),
    ['oh', 'oo', 'ah', 'eh', 'eh', 'eh', 'ee', 'ee', 'eh', 'ah', '', 'eh'], '母音（拉丁文、qu／gu、重音符號、中文）');

/* 認不出的聲部名稱：照順序叫「名稱 1／2」 */
const choir = fixture.replace('<part-name>Soprano, Alto</part-name>', '<part-name>Choir</part-name>');
eq(musicXmlToMidi(choir, { parse: parseXml }).tracks.slice(0, 2), ['Choir 1', 'Choir 2'], '「Choir」一行兩聲部');

/* .mxl：zip（deflate）＋ META-INF/container.xml */
function zip(files) {
    const enc = new TextEncoder(), locals = [], central = [];
    let off = 0;
    for (const [name, text, store] of files) {
        const nm = enc.encode(name), raw = enc.encode(text), data = store ? raw : deflateRawSync(raw);
        const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(store ? 0 : 8, 8);
        lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nm.length, 26);
        const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(store ? 0 : 8, 10);
        ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
        locals.push(lh, nm, data); central.push(ch, nm);
        off += 30 + nm.length + data.length;
    }
    const cd = Buffer.concat(central), e = Buffer.alloc(22);
    e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10);
    e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
    const b = Buffer.concat([...locals, cd, e]);
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
}
const fileOf = (name, buf) => ({ name, arrayBuffer: async () => buf });
const mxl = zip([['mimetype', 'application/vnd.recordare.musicxml', true],
    ['META-INF/container.xml', '<?xml version="1.0"?><container><rootfiles><rootfile full-path="score/hundred.xml" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>'],
    ['score/hundred.xml', fixture]]);
const rz = await readScoreFile(fileOf('hundred.mxl', mxl), parseXml);
eq([rz.title, rz.tracks.length, rz.measures], ['Old Hundredth (test)', 5, 5], '.mxl 依 container.xml 找到樂譜');

/* .mid 原封不動交給播放器 */
const mid = r.midi;
const rm = await readScoreFile(fileOf('我的譜.mid', mid), parseXml);
ok(rm.midi === mid && rm.title === '我的譜', '.mid 直接用，曲名取檔名');

/* 不是樂譜 */
let err = '';
try { await readScoreFile(fileOf('x.pdf', new TextEncoder().encode('%PDF-1.7').buffer), parseXml); } catch (e) { err = e.message; }
ok(/不是 MusicXML/.test(err), 'PDF 之類的檔案說明不能讀：' + err);

console.log(failed ? `\n${failed} 項失敗` : '\n全部通過');
process.exit(failed ? 1 : 0);
