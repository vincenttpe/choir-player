/**
 * 開啟本機樂譜檔（2026-12-17，Vincent：「做開檔功能」）：把使用者自己電腦上的 MusicXML（.musicxml／.xml／.mxl）
 * 或 MIDI（.mid）讀成播放引擎吃的標準 MIDI，交給 HymnalPlayer.openLocal 播。
 *
 * 檔案只在這個分頁的記憶體裡：用瀏覽器的 File API 讀，不上傳、不寫進 IndexedDB 或 localStorage，關掉或重新整理頁面就沒了。
 * 這個檔案只做轉換（純函式，node 測試也能跑：tools/test_local_score.mjs）；按鈕與開檔在 boot.js。
 *
 * MusicXML 轉 MIDI 做的事：
 * - 每個人聲聲部一軌；一行譜上有兩個聲部（MuseScore 的「聲部 1／2」，例如「Soprano Alto」那行）拆成兩軌，
 *   名稱依聲部名稱的字（Soprano／Alto／Tenor／Bass、S A T B、女高／女低…、Women／Men）排，讓播放器認得是哪個聲部；
 *   認不出來的叫「聲部名稱 1／2」，播放器依音高排。鋼琴、風琴等伴奏（或兩行以上的大譜表）整個聲部一軌，用原名。
 * - 音高（含移調樂器的 <transpose>）、連結線、和弦、<backup>／<forward>、拍號、調號、速度（<sound tempo> 或節拍器記號）、
 *   力度記號（ppp–fff、<sound dynamics>）。倚音、提示音、打擊樂（沒有音高的音）略過。
 * - 反覆記號與第一、第二結尾照順序展開（D.C.、D.S.、Coda 不展開，照譜面順序播一次）。
 * - 歌詞寫成歌詞事件（反覆的第二遍唱第 2 段，沒有就唱第 1 段）「音節|母音|記號」（和 tools/add_lyric_vowels.py 同一個格式）：母音依字母猜
 *   （a 啊、e 欸、i／y 伊、o 喔、u 嗚，加上幾個常見的雙母音），拉丁文、義大利文最準，英文只是大致；
 *   記號 '-' 是字還沒唱完，','、'.' 是音節後面有標點，播放器在那裡換氣。
 */

const PPQ = 480;
const MAX_MEASURES = 5000;   // 展開反覆之後的上限（壞掉的反覆記號不會無限迴圈）

/* ---------- 讀檔 ---------- */

/** 讀一個 File（或 {name, arrayBuffer()}），回傳 {title, midi: ArrayBuffer, meter, key, tracks, notes, warnings}；
 *  直接開 MIDI 檔時另有 gm: true（播放器照檔案裡的 GM 樂器與第 10 聲道的打擊樂播） */
export async function readScoreFile(file, parse = defaultParser) {
    const name = String(file && file.name || '');
    const buf = await file.arrayBuffer();
    const u8 = new Uint8Array(buf);
    const magic = String.fromCharCode(...u8.slice(0, 4));
    if (magic === 'MThd') return { title: stripExt(name), midi: buf, meter: '', key: '', tracks: null, notes: null, warnings: [], gm: true };
    let xml;
    if (magic === 'PK\x03\x04') xml = await mxlScore(buf);
    else xml = decodeXml(u8);
    if (!/<score-(partwise|timewise)[\s>]/.test(xml)) {
        throw new Error('這不是 MusicXML（.musicxml、.xml、.mxl）或 MIDI（.mid）檔');
    }
    return musicXmlToMidi(xml, { fileName: name, parse });
}

const stripExt = n => String(n || '').replace(/\.(musicxml|xml|mxl|midi?|kar)$/i, '').trim();

function decodeXml(u8) {
    if (u8[0] === 0xFF && u8[1] === 0xFE) return new TextDecoder('utf-16le').decode(u8);
    if (u8[0] === 0xFE && u8[1] === 0xFF) return new TextDecoder('utf-16be').decode(u8);
    return new TextDecoder('utf-8').decode(u8);
}

const defaultParser = text => new DOMParser().parseFromString(text, 'application/xml');

/* ---------- .mxl（壓縮的 MusicXML：zip 檔，META-INF/container.xml 指出樂譜是哪個檔） ---------- */

export async function mxlScore(buf) {
    const files = unzipIndex(buf);
    const get = async name => {
        const f = files.find(x => x.name === name);
        return f ? decodeXml(await inflateEntry(buf, f)) : null;
    };
    let path = null;
    const container = await get('META-INF/container.xml');
    if (container) {
        const m = /<rootfile\b[^>]*\bfull-path\s*=\s*"([^"]+)"/.exec(container) || /<rootfile\b[^>]*\bfull-path\s*=\s*'([^']+)'/.exec(container);
        if (m) path = m[1];
    }
    if (!path || !files.some(x => x.name === path)) {
        const f = files.find(x => !/^META-INF\//i.test(x.name) && /\.(musicxml|xml)$/i.test(x.name));
        path = f ? f.name : null;
    }
    const xml = path ? await get(path) : null;
    if (!xml) throw new Error('這個 .mxl 檔裡找不到樂譜');
    return xml;
}

function unzipIndex(buf) {
    const d = new DataView(buf), n = buf.byteLength;
    let eocd = -1;
    for (let i = n - 22; i >= Math.max(0, n - 22 - 65535); i--) {
        if (d.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('這個 .mxl 檔壞了（不是完整的壓縮檔）');
    const count = d.getUint16(eocd + 10, true);
    let p = d.getUint32(eocd + 16, true);
    const out = [];
    for (let k = 0; k < count && p + 46 <= n; k++) {
        if (d.getUint32(p, true) !== 0x02014b50) break;
        const method = d.getUint16(p + 10, true), csize = d.getUint32(p + 20, true),
            nlen = d.getUint16(p + 28, true), elen = d.getUint16(p + 30, true), clen = d.getUint16(p + 32, true),
            local = d.getUint32(p + 42, true);
        const name = new TextDecoder('utf-8').decode(new Uint8Array(buf, p + 46, nlen));
        out.push({ name, method, csize, local });
        p += 46 + nlen + elen + clen;
    }
    return out;
}

async function inflateEntry(buf, f) {
    const d = new DataView(buf);
    if (d.getUint32(f.local, true) !== 0x04034b50) throw new Error('這個 .mxl 檔壞了');
    const at = f.local + 30 + d.getUint16(f.local + 26, true) + d.getUint16(f.local + 28, true);
    const raw = new Uint8Array(buf.slice(at, at + f.csize));
    if (f.method === 0) return raw;
    if (f.method !== 8) throw new Error('這個 .mxl 檔用了不支援的壓縮方式');
    if (typeof DecompressionStream === 'undefined') throw new Error('這個瀏覽器不能解開 .mxl，請在 MuseScore 改存成未壓縮的 MusicXML（.musicxml）');
    const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
}

/* ---------- 母音 ---------- */

/** 一個音節唱的母音（ah eh ee oh oo），依字母猜；沒有拉丁字母（例如中文）回傳 '' */
export function guessVowel(syl) {
    let w = String(syl || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
    w = w.replace(/^(.*?[qg])u(?=[aeiouy])/, '$1');   // qu、gu 的 u 是子音（quod、lingua）
    const m = /[aeiouy]+/.exec(w);
    if (!m) return '';
    const g = m[0];
    if (/^(oo|ou)/.test(g)) return 'oo';
    if (/^(ee|ea|ie)/.test(g)) return 'ee';
    if (/^(ai|ay|ei|ey|ae|oe|eu)/.test(g)) return 'eh';
    if (/^(au|aw)/.test(g)) return 'ah';
    if (/^(oa|ow)/.test(g)) return 'oh';
    return { a: 'ah', e: 'eh', i: 'ee', y: 'ee', o: 'oh', u: 'oo' }[g[0]];
}

/* ---------- MusicXML ---------- */

const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const DYN = { pppp: 20, ppp: 30, pp: 42, p: 55, mp: 68, mf: 80, f: 96, ff: 108, fff: 118, ffff: 124,
    fp: 96, sf: 105, sfz: 105, sffz: 112, sfp: 105, fz: 105, rf: 100, rfz: 100 };
const INSTR = /piano|klavier|pianoforte|organ|orgel|keyboard|harpsichord|cembalo|celesta|harp|violin|viola|cello|violoncello|contrabass|double bass|bassi\b|continuo|orchestra|strings|flute|oboe|clarinet|bassoon|horn|trumpet|trombone|tuba|timpani|percussion|guitar|accomp|伴奏|鋼琴|風琴|管風琴|琴/i;
const BEAT_Q = { whole: 4, half: 2, quarter: 1, eighth: .5, '16th': .25, '32nd': .125 };
const MAJ = ['C♭', 'G♭', 'D♭', 'A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯'];
const MIN = ['a♭', 'e♭', 'b♭', 'f', 'c', 'g', 'd', 'a', 'e', 'b', 'f♯', 'c♯', 'g♯', 'd♯', 'a♯'];

const kids = (el, name) => el ? Array.from(el.children || el.childNodes || []).filter(c => c.nodeType === 1 && (!name || localName(c) === name)) : [];
const kid = (el, name) => kids(el, name)[0] || null;
const localName = el => el.localName || String(el.nodeName || '').replace(/^.*:/, '');
const txt = el => (el && el.textContent || '').trim();
const num = (el, dflt = 0) => { const v = parseFloat(txt(el)); return Number.isFinite(v) ? v : dflt; };

/** MusicXML 文字轉 MIDI；opts.fileName 給沒有曲名時用，opts.parse 讓 node 測試換 XML 剖析器 */
export function musicXmlToMidi(text, opts = {}) {
    const parse = opts.parse || defaultParser;
    const doc = parse(text);
    const root = doc && doc.documentElement;
    if (!root || localName(root) === 'parsererror' || (doc.getElementsByTagName && doc.getElementsByTagName('parsererror').length)) {
        throw new Error('樂譜檔的內容壞了，讀不出來');
    }
    if (localName(root) === 'score-timewise') throw new Error('這個 MusicXML 是 timewise 格式，請在 MuseScore 重新匯出（檔案 → 匯出 → MusicXML）');
    if (localName(root) !== 'score-partwise') throw new Error('這不是 MusicXML 樂譜');
    const warnings = [];

    const title = txt(kid(kid(root, 'work'), 'work-title')) || txt(kid(root, 'movement-title'))
        || txt(kids(root, 'credit').map(c => kid(c, 'credit-words')).find(Boolean)) || stripExt(opts.fileName) || '本機樂譜';

    /* 聲部清單 */
    const info = {};
    for (const sp of kids(kid(root, 'part-list'), 'score-part')) {
        const id = sp.getAttribute('id');
        const pn = kid(sp, 'part-name');
        const name = (pn && pn.getAttribute('print-object') === 'no' ? '' : txt(pn)) || txt(kid(sp, 'part-abbreviation'))
            || txt(kid(kid(sp, 'score-instrument'), 'instrument-name'));
        info[id] = { name: name.replace(/\s+/g, ' '), inst: txt(kid(kid(sp, 'score-instrument'), 'instrument-name')) };
    }
    const parts = kids(root, 'part');
    if (!parts.length) throw new Error('這個樂譜裡沒有聲部');

    /* 第一輪：照譜面順序讀每一小節（divisions、移調、拍號會延續到後面的小節） */
    const read = parts.map((part, pi) => readPart(part, pi === 0, warnings));
    const nMeasures = Math.max(...read.map(r => r.measures.length));
    const len = Array.from({ length: nMeasures }, (_, i) => Math.max(0, ...read.map(r => r.measures[i] ? r.measures[i].len : 0)));

    /* 播放順序（反覆、結尾）以第一個聲部的記號為準 */
    const passes = [];
    const order = playOrder(read[0].measures, nMeasures, passes);
    const startQ = [];
    let at = 0;
    for (const i of order) { startQ.push(at); at += len[i]; }

    /* 指揮軌：速度、拍號、調號（任何聲部寫的都算，同一時間只留一個） */
    const tempo = new Map(), tsig = new Map(), ksig = new Map();
    order.forEach((i, k) => {
        for (const r of read) {
            const m = r.measures[i];
            if (!m) continue;
            for (const e of m.tempo) tempo.set(tick(startQ[k] + e.q), e.bpm);
            if (r === read[0]) {
                if (m.time) tsig.set(tick(startQ[k]), m.time);
                if (m.key) ksig.set(tick(startQ[k]), m.key);
            }
        }
    });

    /* 每個聲部的音：依播放順序排上時間軸，力度延續，連結線接起來 */
    const tracks = [];
    read.forEach((r, pi) => {
        const pid = parts[pi].getAttribute('id');
        const pinfo = info[pid] || { name: '', inst: '' };
        const streams = new Map();   // "staff/voice" → notes
        let vel = DYN.mf;
        order.forEach((i, k) => {
            const m = r.measures[i];
            if (!m) return;
            const evs = [...m.dyn.map(d => ({ q: d.q, dyn: d.v })), ...m.notes.map(n => ({ q: n.q, n }))]
                .sort((a, b) => a.q - b.q || (a.dyn != null ? -1 : 1));
            for (const e of evs) {
                if (e.dyn != null) { vel = e.dyn; continue; }
                const n = e.n, key = `${n.staff}/${n.voice}`;
                if (!streams.has(key)) streams.set(key, { staff: n.staff, voice: n.voice, notes: [] });
                streams.get(key).notes.push({ t0: tick(startQ[k] + n.q), t1: tick(startQ[k] + n.q + n.d), p: n.p,
                    v: n.vel || vel, tieStart: n.tieStart, tieStop: n.tieStop, lyric: n.lyric && (n.lyric[passes[k]] || n.lyric[1] || null) });
            }
        });
        const list = [...streams.values()].filter(s => s.notes.length)
            .sort((a, b) => a.staff - b.staff || voiceNum(a.voice) - voiceNum(b.voice));
        if (!list.length) return;
        const staves = r.staves;
        const name = pinfo.name || pinfo.inst || `聲部 ${pi + 1}`;
        const instrumental = INSTR.test(name) || INSTR.test(pinfo.inst) || (staves > 1 && !voiceTokens(name).length);
        if (instrumental || list.length === 1) {
            const notes = tie(list.flatMap(s => s.notes));
            tracks.push({ name: instrumental ? name : (voiceTokens(name)[0] || name), notes, lyrics: !instrumental });
        } else {
            const names = voiceTokens(name);
            list.forEach((s, j) => tracks.push({ name: names.length >= list.length ? names[j] : `${name} ${j + 1}`, notes: tie(s.notes), lyrics: true }));
        }
    });
    if (!tracks.length || !tracks.some(t => t.notes.length)) throw new Error('這個樂譜裡沒有可以播放的音符');

    const first = read[0].measures.find(m => m && m.time);
    const meter = first ? `${first.time.label}` : '';
    const firstKey = read[0].measures.find(m => m && m.key);
    const key = firstKey ? (firstKey.key.minor ? MIN : MAJ)[firstKey.key.fifths + 7] + (firstKey.key.minor ? ' 小調' : ' 大調') : '';
    const midi = writeMidi(title, tracks, tempo, tsig, ksig);
    return { title, midi, meter, key, tracks: tracks.map(t => t.name), notes: tracks.reduce((a, t) => a + t.notes.length, 0),
        measures: order.length, warnings: [...new Set(warnings)] };
}

const tick = q => Math.round(q * PPQ);
const voiceNum = v => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : 99; };

/* 聲部名稱裡的人聲（依出現順序）：「Soprano Alto」→ Soprano、Alto；「SATB」→ 四個；「Women」→ Soprano、Alto */
const VOICE_WORDS = [
    [/^(soprano|sopran|sop|s|女高音?|sopr)$/i, 'Soprano'], [/^(alto|alt|a|contralto|女低音?|女中音)$/i, 'Alto'],
    [/^(tenor|tenore|ten|t|男高音?)$/i, 'Tenor'], [/^(bass|basso|bas|b|baritone|bariton|bar|男低音?|男中音)$/i, 'Bass'],
];
export function voiceTokens(name) {
    const s = String(name || '').trim();
    if (/^(women|woman|female|ladies|treble|女聲)$/i.test(s)) return ['Soprano', 'Alto'];
    if (/^(men|male|gentlemen|男聲)$/i.test(s)) return ['Tenor', 'Bass'];
    if (/^[SATB]{2,4}$/.test(s.replace(/[.\s]/g, ''))) return [...s.replace(/[.\s]/g, '')].map(c => ({ S: 'Soprano', A: 'Alto', T: 'Tenor', B: 'Bass' })[c]);
    const out = [];
    const words = s.split(/[\s,，、/&+\-–.]+|(?=[女男][高低中])/).filter(Boolean);
    for (let k = 0; k < words.length; k++) {
        const w = words[k];
        const hit = VOICE_WORDS.find(([re]) => re.test(w));
        if (!hit) {
            if (/^(and|und|e|et|y|和|與)$/i.test(w)) continue;
            if (/^(i{1,3}|iv|[1-4])$/i.test(w) && out.length) {   // Soprano I／Soprano 2
                const n = /^\d$/.test(w) ? w : String({ i: 1, ii: 2, iii: 3, iv: 4 }[w.toLowerCase()]);
                out[out.length - 1] = out[out.length - 1].replace(/ \d$/, '') + ' ' + n;
                continue;
            }
            return [];   // 名稱裡有別的字（例如「Choir」「Voice」），不猜
        }
        out.push(hit[1]);
    }
    return out;
}

/* 一個聲部的每一小節（相對於小節開頭，以四分音符為單位） */
function readPart(part, isFirst, warnings) {
    let div = 1, chrom = 0, staves = 1, lastQ = 0;
    const measures = [];
    for (const m of kids(part, 'measure')) {
        const mm = { notes: [], dyn: [], tempo: [], len: 0, time: null, key: null, fwd: false, bwd: 0, ending: null, endingStop: false };
        let cur = 0, max = 0;
        const directionAt = (el, q) => {
            const snd = kid(el, 'sound');
            if (snd) {
                const t = parseFloat(snd.getAttribute('tempo'));
                if (t > 0) mm.tempo.push({ q, bpm: t });
                const dv = parseFloat(snd.getAttribute('dynamics'));
                if (dv >= 0) mm.dyn.push({ q, v: clampVel(dv * .9) });
            }
            for (const dt of kids(el, 'direction-type')) {
                for (const dy of kids(dt, 'dynamics')) {
                    const k = kids(dy)[0];
                    const v = k && DYN[localName(k)];
                    if (v && !(snd && snd.getAttribute('dynamics'))) mm.dyn.push({ q, v });
                }
                const mt = kid(dt, 'metronome');
                if (mt && !(snd && parseFloat(snd.getAttribute('tempo')) > 0)) {
                    const unit = BEAT_Q[txt(kid(mt, 'beat-unit'))], pm = num(kid(mt, 'per-minute'), NaN);
                    if (unit && pm > 0) mm.tempo.push({ q, bpm: pm * unit * (kids(mt, 'beat-unit-dot').length ? 1.5 : 1) });
                }
            }
        };
        let last = null;
        for (const el of kids(m)) {
            const nm = localName(el);
            if (nm === 'attributes') {
                const dv = num(kid(el, 'divisions'), 0);
                if (dv > 0) div = dv;
                const st = num(kid(el, 'staves'), 0);
                if (st > 0) staves = st;
                const tr = kid(el, 'transpose');
                if (tr) chrom = num(kid(tr, 'chromatic'), 0) + 12 * num(kid(tr, 'octave-change'), 0);
                const tm = kid(el, 'time');
                if (tm && kid(tm, 'beats')) {
                    const beats = txt(kid(tm, 'beats')).split('+').reduce((a, b) => a + (parseInt(b, 10) || 0), 0),
                        bt = parseInt(txt(kid(tm, 'beat-type')), 10) || 4;
                    if (beats > 0) mm.time = { n: Math.min(beats, 255), d: bt, label: `${txt(kid(tm, 'beats'))}/${bt}` };
                }
                const ky = kid(el, 'key');
                if (ky && kid(ky, 'fifths')) {
                    const f = Math.max(-7, Math.min(7, Math.round(num(kid(ky, 'fifths')))));
                    mm.key = { fifths: f, minor: txt(kid(ky, 'mode')).toLowerCase() === 'minor' };
                }
            } else if (nm === 'direction') {
                directionAt(el, cur / div + num(kid(el, 'offset'), 0) / div);
            } else if (nm === 'sound') {
                directionAt({ children: [el] }, cur / div);
            } else if (nm === 'backup') {
                cur = Math.max(0, cur - num(kid(el, 'duration')));
            } else if (nm === 'forward') {
                cur += num(kid(el, 'duration'));
                max = Math.max(max, cur);
            } else if (nm === 'barline') {
                const rp = kid(el, 'repeat');
                if (rp && rp.getAttribute('direction') === 'forward') mm.fwd = true;
                if (rp && rp.getAttribute('direction') === 'backward') mm.bwd = Math.max(2, parseInt(rp.getAttribute('times'), 10) || 2);
                const en = kid(el, 'ending');
                if (en) {
                    const type = en.getAttribute('type');
                    if (type === 'start') mm.ending = String(en.getAttribute('number') || '1').split(/[\s,]+/).map(Number).filter(Boolean);
                    else mm.endingStop = true;
                }
            } else if (nm === 'note') {
                const isChord = !!kid(el, 'chord'), dur = num(kid(el, 'duration'));
                if (kid(el, 'grace') || kid(el, 'cue')) continue;   // 倚音、提示音不佔時間，也不唱
                const start = isChord && last ? last.start : cur;
                if (!isChord) { cur += dur; max = Math.max(max, cur); }
                last = { start };
                const pitch = kid(el, 'pitch');
                if (!pitch) { if (kid(el, 'unpitched')) warnings.push('打擊樂（沒有音高的音）略過'); continue; }
                const step = STEP[txt(kid(pitch, 'step')).toUpperCase()];
                if (step == null) continue;
                const p = (num(kid(pitch, 'octave'), 4) + 1) * 12 + step + Math.round(num(kid(pitch, 'alter'), 0)) + chrom;
                if (p < 0 || p > 127 || dur <= 0) continue;
                const ties = kids(el, 'tie').map(t => t.getAttribute('type'));
                const nv = parseFloat(el.getAttribute('dynamics'));
                mm.notes.push({ q: start / div, d: dur / div, p, staff: parseInt(txt(kid(el, 'staff')), 10) || 1,
                    voice: txt(kid(el, 'voice')) || '1', tieStart: ties.includes('start'), tieStop: ties.includes('stop'),
                    vel: nv >= 0 ? clampVel(nv * .9) : 0, lyric: lyricOf(el) });
            }
        }
        mm.len = max / div;
        if (!mm.len && !mm.notes.length) mm.len = lastQ;   // 空的小節（只有屬性）沿用前一小節長度
        lastQ = mm.len || lastQ;
        measures.push(mm);
    }
    return { measures, staves, isFirst };
}

const clampVel = v => Math.max(1, Math.min(127, Math.round(v)));

/* 歌詞：{段數: "音節|母音|記號"}。反覆的第二遍唱第 2 段（沒有就唱第 1 段）；沒有編號或編號不是數字的算第 1 段 */
function lyricOf(note) {
    const out = {};
    for (const l of kids(note, 'lyric')) {
        const n = parseInt(l.getAttribute('number'), 10) || 1;
        const s = syllableOf(l);
        if (s && !out[n]) out[n] = s;
    }
    return Object.keys(out).length ? out : null;
}

/* 一個歌詞元素：音節、是否還沒唱完、後面的標點 */
function syllableOf(l) {
    const text = kids(l, 'text').map(txt).join(' ').trim();
    if (!text) return null;
    const syllabic = txt(kid(l, 'syllabic')) || 'single';
    const cont = syllabic === 'begin' || syllabic === 'middle' || /-$/.test(text);
    const mark = cont ? '-' : /[.!?。！？]["'”’)]*$/.test(text) ? '.' : /[,;:，；：、]["'”’)]*$/.test(text) ? ',' : '';
    const syl = text.replace(/[|]/g, ' ').replace(/^[\s"'“‘(¿¡]+|[\s"'”’),.;:!?，。；：！？、\-]+$/g, '');
    if (!syl) return null;
    return `${syl}|${guessVowel(syl)}|${mark}`;
}

/* 播放順序：反覆記號（forward／backward、times）與結尾（ending number）。passes（可省略）收到每一小節是第幾遍 */
export function playOrder(measures, n, passes = []) {
    const endingOf = [];
    let curEnding = null;
    for (let i = 0; i < n; i++) {
        const m = measures[i] || {};
        if (m.ending) curEnding = m.ending;
        endingOf[i] = curEnding;
        if (m.endingStop) curEnding = null;
    }
    const order = [], done = new Map();
    let pass = 1, start = 0, prevEnding = false;
    for (let i = 0, guard = 0; i < n && order.length < MAX_MEASURES && guard < MAX_MEASURES * 4; guard++) {
        const m = measures[i] || {}, e = endingOf[i];
        if (e && !e.includes(pass)) { i++; continue; }
        if (!e && prevEnding) pass = 1;
        prevEnding = !!e;
        if (m.fwd) start = i;
        order.push(i);
        passes.push(e ? Math.min(...e.filter(x => x >= pass)) : pass);
        if (m.bwd) {
            const k = done.get(i) || 1;
            if (k < m.bwd) { done.set(i, k + 1); pass = k + 1; i = start; prevEnding = false; continue; }
            done.delete(i);
            if (!e) pass = 1;
            start = i + 1;
        }
        i++;
    }
    return order;
}

/* 連結線：同一個音高、接在前一個音結束的地方開始的音併成一個長音 */
function tie(notes) {
    notes.sort((a, b) => a.t0 - b.t0 || b.p - a.p);
    const out = [], open = new Map();
    for (const n of notes) {
        const prev = n.tieStop ? open.get(n.p) : null;
        if (prev && Math.abs(prev.t1 - n.t0) <= 2) {
            prev.t1 = n.t1;
            if (!n.tieStart) open.delete(n.p);
            continue;
        }
        const x = { t0: n.t0, t1: n.t1, p: n.p, v: n.v, lyric: n.lyric };
        out.push(x);
        if (n.tieStart) open.set(n.p, x); else open.delete(n.p);
    }
    return out;
}

/* ---------- 寫標準 MIDI（type 1） ---------- */

function writeMidi(title, tracks, tempo, tsig, ksig) {
    const enc = new TextEncoder();
    const meta = (tk, type, bytes) => ({ tk, ord: 0, b: [0xFF, type, ...vlq(bytes.length), ...bytes] });
    const conductor = [meta(0, 3, [...enc.encode(title)])];
    /* 反覆回到開頭時，開頭的記號又讀一次：和前一個一樣的不再寫 */
    const changes = (map, same) => { let prev = null; return [...map].sort((a, b) => a[0] - b[0]).filter(([, v]) => { const keep = prev == null || !same(prev, v); prev = v; return keep; }); };
    for (const [tk, bpm] of changes(tempo, (a, b) => Math.abs(a - b) < .01)) { const us = Math.round(6e7 / bpm); conductor.push(meta(tk, 0x51, [(us >> 16) & 255, (us >> 8) & 255, us & 255])); }
    for (const [tk, t] of changes(tsig, (a, b) => a.n === b.n && a.d === b.d)) conductor.push(meta(tk, 0x58, [t.n, Math.max(0, Math.round(Math.log2(t.d))), 24, 8]));
    for (const [tk, k] of changes(ksig, (a, b) => a.fifths === b.fifths && a.minor === b.minor)) conductor.push(meta(tk, 0x59, [k.fifths & 255, k.minor ? 1 : 0]));
    const chunks = [chunk(conductor)];
    tracks.forEach((t, i) => {
        const ch = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15][i % 15];
        const ev = [meta(0, 3, [...enc.encode(t.name)])];
        for (const n of t.notes) {
            if (t.lyrics && n.lyric) ev.push({ tk: n.t0, ord: 1, b: [0xFF, 5, ...vlq(enc.encode(n.lyric).length), ...enc.encode(n.lyric)] });
            ev.push({ tk: n.t0, ord: 2, b: [0x90 | ch, n.p, clampVel(n.v)] });
            ev.push({ tk: Math.max(n.t1, n.t0 + 1), ord: -1, b: [0x80 | ch, n.p, 0] });
        }
        chunks.push(chunk(ev));
    });
    const head = [0x4D, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, (chunks.length >> 8) & 255, chunks.length & 255, (PPQ >> 8) & 255, PPQ & 255];
    const total = head.length + chunks.reduce((a, c) => a + c.length, 0);
    const out = new Uint8Array(total);
    out.set(head, 0);
    let at = head.length;
    for (const c of chunks) { out.set(c, at); at += c.length; }
    return out.buffer;
}

function chunk(events) {
    events.sort((a, b) => a.tk - b.tk || a.ord - b.ord);
    const body = [];
    let last = 0;
    for (const e of events) { body.push(...vlq(e.tk - last), ...e.b); last = e.tk; }
    body.push(0, 0xFF, 0x2F, 0);
    const n = body.length;
    return Uint8Array.from([0x4D, 0x54, 0x72, 0x6B, (n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255, ...body]);
}

function vlq(v) {
    const out = [v & 0x7F];
    while ((v >>= 7) > 0) out.unshift((v & 0x7F) | 0x80);
    return out;
}
