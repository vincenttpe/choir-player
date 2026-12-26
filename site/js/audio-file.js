/**
 * 把一首歌（或反覆的那一段）算成音檔：背景播放與「做成音檔」共用（2026-12-23，backlog #46 第二輪）。
 *
 * 播放器平常用計時器一個一個排音，手機鎖定螢幕或切到別的 App 時計時器會停，所以只能暫停。背景播放改成先把
 * 整首算成一個 WAV，交給 <audio> 播，系統就讓它在背景繼續。聲音由同一個播放引擎產生（hymnal.js 的 P.voice），
 * 這裡只負責分段算、接起來、存成檔案與換手，不另外寫一套音色。
 *
 * 分段：殘響與每個音都是相加的，所以一次只排約 10 秒的音、連同尾音一起算，再疊加起來，每個音只算一次。
 * 壓縮器與限制器不是相加的，等疊加完再整段過一次，每段前面多帶 2 秒讓它的狀態跟上。
 * 一次算完整首（OfflineAudioContext 開整首的長度）在 iPhone 上會用掉太多記憶體，也不能中途取消或顯示進度。
 *
 * boot.js 載入這支；載不到時背景播放與做成音檔不出現，其他照舊。
 */

/** 分段與尾巴（秒）：step 一段多長；rel 音放掉之後留多久；pre 壓縮器先跑多久；tail 整首最後留多久；
 *  head 反覆時先留著的開頭（最後一段的尾音要疊回這裡）；repeat 反覆的檔案最長多久 */
export const PLAN = { step: 10, rel: 2.5, pre: 2, tail: 2.5, head: 14, repeat: 360 };
/** 每段前面多算的格數：擬人化會讓音早幾毫秒開始 */
const LEAD = 4096;

/* ---------- 純計算（tests/unit/test_hymnal_audio_file_module.py） ---------- */

/** 16 位元 WAV 檔頭 */
export function wavHeader(frames, sr, ch = 2) {
    const v = new DataView(new ArrayBuffer(44)), w = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    const bytes = frames * ch * 2;
    w(0, 'RIFF'); v.setUint32(4, 36 + bytes, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, bytes, true);
    return v.buffer;
}

/** 兩個聲道的 Float32 → 交錯的 Int16，超過範圍的夾住 */
export function pcm16(L, R, from = 0, n = L.length - from) {
    const out = new Int16Array(n * 2), q = x => Math.round(Math.max(-1, Math.min(1, x)) * 32767);
    for (let i = 0; i < n; i++) { out[2 * i] = q(L[from + i]); out[2 * i + 1] = q(R[from + i]); }
    return out;
}

/** 疊加用的雙聲道緩衝：add 從第 at 格加進去，drop 丟掉用完的前段。格數都是整個檔案的座標 */
export class Mix {
    constructor(base = 0) { this.base = base; this.n = 0; this.ch = [new Float32Array(0), new Float32Array(0)]; }
    get end() { return this.base + this.n; }
    grow(end) {
        const need = end - this.base;
        if (need <= this.n) return;
        if (need > this.ch[0].length) this.ch = this.ch.map(a => { const b = new Float32Array(Math.ceil(need * 1.25)); b.set(a.subarray(0, this.n)); return b; });
        this.n = need;
    }
    add(at, L, R) {
        const skip = Math.max(0, this.base - at), len = L.length - skip;
        if (len <= 0) return;
        this.grow(at + L.length);
        const o = at + skip - this.base;
        [L, R].forEach((s, c) => { const d = this.ch[c]; for (let i = 0; i < len; i++) d[o + i] += s[skip + i]; });
    }
    /** [from, to) 的複本；沒有資料的地方是 0 */
    slice(from, to) {
        return this.ch.map(a => {
            const out = new Float32Array(to - from), s = Math.max(from, this.base), e = Math.min(to, this.end);
            if (e > s) out.set(a.subarray(s - this.base, e - this.base), s - from);
            return out;
        });
    }
    drop(to) {
        const k = Math.min(this.n, to - this.base);
        if (k <= 0) return;
        this.ch = this.ch.map(a => a.slice(k, this.n));
        this.n -= k; this.base += k;
    }
}

/** 換手的時刻：[from, to] 之間找一個音符開始的地方，那時還在響的音最少（新的音蓋過接縫）；沒有就回 from。
 *  notes 依開始時間排好，秒數是譜上的 */
export function quietAt(notes, from, to) {
    let best = null, low = Infinity;
    for (const n of notes) {
        if (n.s < from) continue;
        if (n.s > to) break;
        let held = 0;
        for (const x of notes) { if (x.s >= n.s - .03) break; if (x.e > n.s + .03) held++; }
        if (held < low) { low = held; best = n.s; }
        if (!held) break;
    }
    return best ?? from;
}

/* ---------- m4a ---------- */

const u32 = (...v) => { const b = new DataView(new ArrayBuffer(v.length * 4)); v.forEach((x, i) => b.setUint32(i * 4, x)); return new Uint8Array(b.buffer); };
const u16 = (...v) => { const b = new DataView(new ArrayBuffer(v.length * 2)); v.forEach((x, i) => b.setUint16(i * 2, x)); return new Uint8Array(b.buffer); };
const str = t => Uint8Array.from(t, c => c.charCodeAt(0));
const cat = l => { const o = new Uint8Array(l.reduce((a, b) => a + b.length, 0)); let p = 0; for (const b of l) { o.set(b, p); p += b.length; } return o; };
const box = (type, ...body) => { const d = cat(body); return cat([u32(d.length + 8), str(type), d]); };
const desc = (tag, ...body) => { const d = cat(body); return cat([Uint8Array.of(tag, 0x80, 0x80, 0x80, d.length), d]); };
const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000];
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
/** AAC-LC 的 AudioSpecificConfig（編碼器沒給時自己組） */
export const aacConfig = (sr, ch = 2) => { const v = (2 << 11) | (RATES.indexOf(sr) << 7) | (ch << 3); return Uint8Array.of(v >> 8, v & 255); };

/** AAC 音框（每個 1024 格）包成 .m4a（MP4）。回傳要依序放進 Blob 的幾塊 */
export function m4aParts(frames, sr, config, bitrate = 160000, ch = 2) {
    const n = frames.length, dur = n * 1024, sizes = new DataView(new ArrayBuffer(n * 4));
    let total = 0;
    frames.forEach((f, i) => { sizes.setUint32(i * 4, f.length); total += f.length; });
    const ftyp = box('ftyp', str('M4A '), u32(0), str('M4A '), str('mp42'), str('isom'));
    const esds = box('esds', u32(0), desc(3, u16(1), Uint8Array.of(0),
        desc(4, Uint8Array.of(0x40, 0x15, 0, 0, 0), u32(bitrate, bitrate), desc(5, config)), desc(6, Uint8Array.of(2))));
    const mp4a = box('mp4a', u32(0), u16(0, 1), u32(0, 0), u16(ch, 16, 0, 0), u32(sr * 65536), esds);
    const moov = at => box('moov',
        box('mvhd', u32(0, 0, 0, sr, dur, 0x10000), u16(0x100, 0), u32(0, 0), MATRIX, u32(0, 0, 0, 0, 0, 0), u32(2)),
        box('trak',
            box('tkhd', u32(7, 0, 0, 1, 0, dur, 0, 0), u16(0, 0, 0x100, 0), MATRIX, u32(0, 0)),
            box('mdia',
                box('mdhd', u32(0, 0, 0, sr, dur), u16(0x55c4, 0)),
                box('hdlr', u32(0, 0), str('soun'), u32(0, 0, 0), str('sound\0')),
                box('minf', box('smhd', u32(0, 0)), box('dinf', box('dref', u32(0, 1), box('url ', u32(1)))),
                    box('stbl', box('stsd', u32(0, 1), mp4a), box('stts', u32(0, 1, n, 1024)), box('stsc', u32(0, 1, 1, n, 1)),
                        box('stsz', u32(0, 0, n), new Uint8Array(sizes.buffer)), box('stco', u32(0, 1, at)))))));
    const at = ftyp.length + moov(0).length + 8;
    return [ftyp, moov(at), u32(total + 8), str('mdat'), ...frames];
}

const BITRATES = [256000, 192000, 160000];
/** PCM（Int16 交錯，依序的 Blob）→ m4a 的 Blob；瀏覽器不能編 AAC 時回 null（改存 WAV） */
export async function encodeM4a(parts, sr, { prog = () => {}, alive = () => true } = {}) {
    const Enc = globalThis.AudioEncoder, Data = globalThis.AudioData;
    if (!Enc || !Data || RATES.indexOf(sr) < 0) return null;
    /* 由高到低，用這台編得出來的第一個（Windows 的 AAC 最高 192k）。160k 會把 17 kHz 以上壓小約 5 dB，256k 和原本的一樣（2026-12-26 在 Mac 上量） */
    let cfg = null;
    for (const bitrate of BITRATES) {
        const c = { codec: 'mp4a.40.2', sampleRate: sr, numberOfChannels: 2, bitrate };
        try { if ((await Enc.isConfigSupported(c)).supported) { cfg = c; break; } } catch (_e) { /* 試下一個 */ }
    }
    if (!cfg) return null;
    const out = [];
    let config = null, err = null, at = 0;
    const enc = new Enc({
        output: (c, meta) => {
            const b = new Uint8Array(c.byteLength); c.copyTo(b); out.push(b);
            const d = meta && meta.decoderConfig && meta.decoderConfig.description;
            if (d && !config) config = new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0));
        },
        error: e => { err = e; },
    });
    try {
        enc.configure(cfg);
        for (let k = 0; k < parts.length; k++) {
            const pcm = new Int16Array(await parts[k].arrayBuffer());
            for (let i = 0; i < pcm.length; i += 16384) {
                if (err) throw err;
                if (!alive()) { enc.close(); throw new Error('stop'); }
                const data = pcm.slice(i, i + 16384), n = data.length / 2;
                const a = new Data({ format: 's16', sampleRate: sr, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(at / sr * 1e6), data });
                enc.encode(a); a.close(); at += n;
                while (enc.encodeQueueSize > 20 && !err) await breathe();
            }
            prog((k + 1) / parts.length);
        }
        await enc.flush(); enc.close();
        if (err || !out.length) return null;
        return new Blob(m4aParts(out, sr, config || aacConfig(sr), cfg.bitrate), { type: 'audio/mp4' });
    } catch (e) {
        if (e && e.message === 'stop') throw e;
        return null;
    }
}

/** 讓出主執行緒。用 MessageChannel：背景分頁的 setTimeout 一秒才跑一次 */
function breathe() {
    return new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- 接上播放引擎 ---------- */

/**
 * E 是 hymnal.js 給的：P（播放器）、S（狀態）、getScore、getSong、hasScore、trFor、rateFor、mixOf、roomKey、
 * melNext、pedalUntil、media、toast、changed（狀態改了，更新畫面）、loop（進度列的動畫）。
 */
export function attach(E) {
    const { P, S } = E, st = () => S.settings, hidden = () => document.visibilityState === 'hidden';
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;

    /* ----- 算 ----- */
    const ids = new WeakMap();
    let nid = 0;
    const scoreId = sc => { if (!ids.has(sc)) ids.set(sc, ++nid); return ids.get(sc); };
    /** 會影響聲音的每一樣設定；和音檔的不同，那個檔就不能用。有伴奏的歌各記各的音色（songInst），不在 inst 裡 */
    const keyOf = (song, tempo, mix, what, vol = st().volume ?? .85) => JSON.stringify([song.id, scoreId(E.getScore(song)), E.trFor(song), tempo,
        mix.enabled, mix.vol, mix.pinst, what, st().inst, (st().songInst || {})[song.id] || '', !!st().soft, P.back, !!st().expr, st().interp || '', st().mine || '', st().reverb ?? null, E.roomKey(), vol]);
    /** 正在用的這首要算哪一段：有反覆就是那一段 */
    const whatNow = () => { const L = P.loopSec(); return L ? { a: L.a, b: L.b, count: st().countLoop ? +st().countIn || 0 : 0 } : null; };
    /** 逐輪加速還沒到頂時，檔案做的是頂點（使用者設定）的速度：每一輪各做一個太耗電，鎖定螢幕後也沒辦法換檔 */
    const ramping = () => P.rampPct() < 1, rateNow = () => ramping() ? E.rateFor(P.song) : st().tempo;
    const keyNow = () => keyOf(P.song, rateNow(), P, whatNow());

    /** 替身：和播放器同一套方法，自己的 context、音色表與混音，算的時候不動到正在播的 */
    function standIn(song) {
        const o = Object.create(P), mine = song === P.song;
        Object.assign(o, { ctx: null, master: null, room: null, send: null, wet: null, cv: null, wl: null, res: null, gains: [], voices: new Set(), merged: new WeakSet(),
            melCov: {}, rr: {}, ensCache: null, vNeed: null, need: null, loopC: null, choirFor: undefined, pitching: false, wait: null, playing: false, file: null, roomLoading: {},
            samples: { ...P.samples }, sampleTune: { ...P.sampleTune }, sampleKeys: { ...P.sampleKeys }, sampleEff: { ...P.sampleEff }, vowelAligned: { ...P.vowelAligned },
            sampleFail: {}, samplesLoading: {}, loads: {}, take: null, back: P.back });
        const mix = mine ? { enabled: P.enabled.slice(), vol: P.vol.slice(), pinst: P.pinst.slice() } : E.mixOf(song);
        o.setUp(song, mine ? P.fl : null, mix);
        o.tempo = mine ? rateNow() : E.rateFor(song);
        return o;
    }
    /** 引擎讀 S.settings.tempo：排音的那一刻換成這首的速度 */
    function withTempo(o, f) { const s = st(), t = s.tempo, v = s.volume; s.tempo = o.tempo; if (o.level != null) s.volume = o.level; try { return f(); } finally { s.tempo = t; s.volume = v; } }

    /** 這一段的音，最晚一個結束在什麼時候（連音串由第一個音一次排完，踏板會讓音延長） */
    function lastEnd(o, ns, i, j, lim) {
        let end = 0;
        for (; i < j; i++) {
            let n = ns[i], e = Math.max(n.e, E.pedalUntil(ns, n));
            for (let k = 0; k < 400; k++) { const x = E.melNext(ns, n); if (!x || x.s >= lim) break; e = Math.max(e, x.e); n = x; if (x.e - x.s > 1) break; }
            end = Math.max(end, e);
        }
        return Math.min(end, lim);
    }

    /**
     * 算出 PCM。what 是 null（整首）或 {a, b, count}（反覆那一段，算成頭尾相接的一圈）；count 是前面要不要預備拍。
     * 回傳 {parts:[Blob…], frames, sr, d（音樂開始前的秒數）, from, to, tempo, loop}
     */
    async function render(o, what, { count = false, prog = () => {}, alive = () => true } = {}) {
        const ok = () => { if (!alive()) throw new Error('stop'); };
        const ir = P.roomIRs[E.roomKey()], sr = (ir && ir.sampleRate) || (P.ctx && P.ctx.sampleRate) || 44100;
        o.ctx = new OAC(2, 128, sr);
        await o.loadRoom(); ok();
        o.releaseUnused();
        for (const k of o.needsSamples()) { await o.loadSet(k); ok(); }
        const ns = o.fl.notes, tp = o.tempo, L = what ? { a: what.a, b: what.b } : null;
        o.loopSec = () => L;
        const from = L ? L.a : o.leadIn(), to = L ? L.b : o.fl.dur, lim = L ? L.b - 1e-4 : Infinity;
        const counted = L ? what.count : count;
        let d = 0;
        if (counted) { o.click = () => {}; d = withTempo(o, () => o.countIn(from, 0, !!L)); delete o.click; }
        const music = (to - from) / tp, N = Math.round((d + music + (L ? 0 : PLAN.tail)) * sr), at = n => d + (n.s - from) / tp;
        const irLen = Math.max(P.roomIRs[E.roomKey()] ? P.roomIRs[E.roomKey()].duration : 0, 2.2);
        const PRE = Math.round(PLAN.pre * sr), HEAD = L ? Math.min(N, Math.round(PLAN.head * sr)) : 0;
        const mix = new Mix(0), parts = [], steps = Math.max(1, Math.ceil((d + music) / PLAN.step));
        let i = 0, done = HEAD, prevS = 0, headPart = null, headMix = null;
        while (i < ns.length && ns[i].s < from - 1e-4) i++;

        /** 疊加好的 [a, b) 過壓縮器與限制器 */
        const press = async (pre, chs) => {
            const n = chs[0].length, c = new OAC(2, pre[0].length + n, sr), b = c.createBuffer(2, pre[0].length + n, sr), src = c.createBufferSource();
            for (let k = 0; k < 2; k++) { b.copyToChannel(pre[k], k, 0); b.copyToChannel(chs[k], k, pre[0].length); }
            src.buffer = b; src.connect(o.dynamics(c)); src.start(0);
            const r = await c.startRendering();
            return new Blob([pcm16(r.getChannelData(0), r.getChannelData(1), pre[0].length, n)]);
        };
        const emit = async upto => {
            if (upto <= done) return;
            parts.push(await press(mix.slice(Math.max(0, done - PRE), done), mix.slice(done, upto)));
            done = upto; mix.drop(done - PRE); ok();
        };

        for (let g = 0; g < steps; g++) {
            const f0 = Math.round(g * PLAN.step * sr), s = f0 - LEAD, edge = g === steps - 1 ? Infinity : (g + 1) * PLAN.step, j0 = i;
            let j = i;
            while (j < ns.length && ns[j].s < lim && at(ns[j]) < edge) j++;
            const click = counted && g === 0;
            if (j > j0 || click) {
                const end = Math.max(j > j0 ? d + (lastEnd(o, ns, j0, j, L ? L.b : Infinity) - from) / tp : 0, click ? d : 0);
                const frames = Math.max(LEAD * 2, Math.min(Math.ceil((end + PLAN.rel + irLen) * sr) - s, L ? Infinity : N - s));
                const c = o.ctx = new OAC(2, frames, sr);
                o.gains = []; o.voices = new Set();
                for (const k of Object.keys(o.melCov)) o.melCov[k].end += (prevS - s) / sr;
                prevS = s;
                withTempo(o, () => { o.buses(c, c.destination); o.buildGains(); if (click) o.countIn(from, -s / sr, !!L); });
                let t = performance.now();
                for (; i < j; i++) {
                    const n = ns[i];
                    withTempo(o, () => {
                        let m = o.unisonOf(ns, i);
                        if (!m) return;
                        if (L && m.e > L.b) m = { ...m, e: L.b };
                        o.voice(m, at(m) - s / sr, Math.max(.04, (m.e - m.s) / tp));
                    });
                    if (performance.now() - t > 8) { await breathe(); ok(); t = performance.now(); }
                }
                const b = await c.startRendering(); ok();
                const chL = b.getChannelData(0), chR = b.getChannelData(1);
                if (L && s < 0) { mix.add(N + s, chL.subarray(0, -s), chR.subarray(0, -s)); mix.add(0, chL.subarray(-s), chR.subarray(-s)); }
                else mix.add(s, chL, chR);
                o.voices.clear();
            }
            const fixed = g === steps - 1 ? N : Math.min(N, f0 + Math.round(PLAN.step * sr) - LEAD);
            mix.grow(fixed);
            if (HEAD && !headMix && fixed >= HEAD) headMix = mix.slice(0, HEAD);
            await emit(L ? Math.min(fixed, N - (g === steps - 1 ? 0 : LEAD)) : fixed);
            prog((g + 1) / steps);
        }
        if (L) {
            /* 一圈的尾音疊回開頭，再算開頭那一塊；它前面接的是這一圈的最後 */
            if (!headMix) headMix = mix.slice(0, HEAD);
            const tail = mix.slice(N, Math.max(N, mix.end));
            for (let k = 0; k < 2; k++) for (let q = 0; q < tail[k].length; q++) { const p = q % N; if (p < HEAD) headMix[k][p] += tail[k][q]; }
            const pre = headMix.map((h, k) => { const p = new Float32Array(PRE), body = HEAD === N ? h : mix.slice(N - PRE, N)[k]; for (let q = 0; q < PRE; q++) p[PRE - 1 - q] = body[body.length - 1 - (q % body.length)]; return p; });
            headPart = await press(pre, headMix); ok();
            parts.unshift(headPart);
        }
        o.ctx = null; o.gains = [];
        return { parts, frames: N, sr, d, from, to, tempo: tp, loop: L };
    }

    /* ----- 背景播放 ----- */
    const cache = new Map();   // 設定 → 音檔（最多兩個：正在播的與下一首）
    const bad = new Map();     // 算失敗的不一直重試
    let el = null, cur = null, moving = null, job = null, want = '', since = 0, retry = 0, timer = null, played = 0;

    const fileOf = (key, r) => {
        const cyc = r.frames / r.sr, reps = r.loop ? Math.max(1, Math.floor(PLAN.repeat / cyc)) : 1, list = [];
        for (let k = 0; k < reps; k++) list.push(...r.parts);
        const url = URL.createObjectURL(new Blob([wavHeader(r.frames * reps, r.sr), ...list], { type: 'audio/wav' }));
        return { key, url, cyc, secs: cyc * reps, loop: r.loop, r,
            /** 譜上的秒數 → 檔案的秒數 */
            at: pos => r.d + Math.max(0, pos - r.from) / r.tempo,
            pos: t => { const x = (r.loop ? t % cyc : t) - r.d; return Math.min(r.to, r.from + Math.max(0, x) * r.tempo); },
            over: t => !r.loop && t >= r.d + (r.to - r.from) / r.tempo + .6 };
    };
    function keep(f) {
        cache.set(f.key, f);
        for (const [k, x] of cache) { if (cache.size <= 2) break; if (x === f || (cur && cur.f === x)) continue; cache.delete(k); URL.revokeObjectURL(x.url); }
    }
    /** 開始算一個；同時只算一個。回傳 Promise<音檔或 null> */
    function make(song, key, what) {
        if (job && job.key === key) return job.done;
        if (job) job.dead = true;
        const me = job = { key, id: song.id, pct: 0, dead: false };
        me.done = (async () => {
            try {
                const r = await render(standIn(song), what, { alive: () => !me.dead, prog: p => { me.pct = p; E.changed(); } });
                const f = fileOf(key, r); keep(f); return f;
            } catch (e) {
                if (!me.dead) { bad.set(key, (bad.get(key) || 0) + 1); console.warn('background audio', e); }
                return null;
            } finally { if (job === me) job = null; E.changed(); }
        })();
        E.changed();
        return me.done;
    }
    /** 目前這首播完之後會播的那一首（歌單的下一首，或循環播放的同一首） */
    function nextSong() {
        const q = P.queue, n = q.ids.length;
        if (!n || P.loopSec()) return null;
        for (let k = 1; k <= n; k++) { const i = q.i + k; if (i >= n && !st().repeat) return null; const s = E.getSong(q.ids[i % n]); if (E.waitMusic && E.waitMusic(s)) return null; if (s && E.hasScore(s)) return s; }
        return null;
    }

    function audio() {
        if (el) return el;
        el = document.createElement('audio'); el.setAttribute('playsinline', ''); el.preload = 'auto';
        el.addEventListener('loadedmetadata', () => { if (el.pend != null) el.currentTime = el.pend; });
        el.addEventListener('ended', () => { if (cur && el.ended) P.ended(); });
        /* 系統停掉的（拔耳機、來電、別的 App 開始播）：跟著暫停 */
        el.addEventListener('pause', () => { if (cur && el.paused && !el.ended) P.pause(); });
        return el;
    }
    const load = (url, loop) => { const a = audio(); if (a.dataset.u !== url) { a.dataset.u = url; a.pend = null; a.src = url; } a.loop = loop; };
    const seek = t => { el.pend = t; if (el.readyState >= 1) el.currentTime = t; };
    const time = () => { if (el.pend != null) { if (el.readyState < 1 || el.seeking) return el.pend; el.pend = null; } return el.currentTime; };

    /** 從這裡起由音檔出聲 */
    function begin(f) {
        cur = P.file = { f, now: () => f.pos(time()), stop: () => { cur = P.file = null; el.pause(); } };
        moving = null; played = performance.now(); clearInterval(P.timer); clearTimeout(P.chk); P.wait = null; P.playing = true; P.cue = false; P.countTo = 0; P.prevT = null;
        if (P.silentEl) try { P.silentEl.pause(); } catch (_e) { /* 沒有也不影響 */ }
        E.media(); E.changed();
    }
    function startFile(f, pos) {
        load(f.url, !!f.loop); el.muted = false; seek(Math.min(f.at(pos), f.secs - .01)); begin(f);
        const p = el.play(), me = cur;
        if (p && p.catch) p.catch(() => {
            if (cur !== me) return;
            const at = P.now(); P.halt(); P.pos = at; bad.set(f.key, 9);
            if (hidden()) P.pause(); else P.play();
        });
        P.lock(true); E.player(); E.loop();
    }
    /** 即時播放的聲音收掉：正在響的音與殘響一起淡出（context 留著，改設定時馬上接得回來） */
    function hush() {
        if (!P.ctx) return;
        P.stopVoices(); P.hushed = true;
        for (const g of [P.master, P.send, P.wet]) if (g) g.gain.setTargetAtTime(0, P.ctx.currentTime, .02);
    }

    /** 即時播放 → 音檔：先靜音播、對準位置，再挑一個音少的地方換過去 */
    async function handOver(f) {
        const me = moving = {}, okay = () => moving === me && P.playing && !cur && st().bg;
        try {
            load(f.url, !!f.loop); el.muted = true;
            const late = () => (P.ctx ? (P.ctx.outputLatency || P.ctx.baseLatency || 0) : 0) * st().tempo, spot = () => f.at(P.now() - late());
            const err = () => { let e = spot() - (f.loop ? time() % f.cyc : time()); if (f.loop) e -= Math.round(e / f.cyc) * f.cyc; return e; };
            let ahead = .05, e = 1;
            seek(spot() + ahead); await el.play();
            for (let k = 0; k < 6; k++) {
                await sleep(k ? 180 : 300);
                if (!okay()) return;
                e = err();
                /* 剛跳過位置時時間可能還停著，差距只是剛好經過 0：隔一下再看一次才算 */
                if (Math.abs(e) < .025) { await sleep(120); if (!okay()) return; e = err(); if (Math.abs(e) < .03) break; }
                ahead = Math.max(0, Math.min(1, ahead + e)); seek(Math.min(f.secs - .01, spot() + ahead));
            }
            if (Math.abs(e) > .12) { moving = null; retry = performance.now() + 5000; el.pause(); return; }
            const now = P.now(), at = quietAt(P.fl.notes, now + .15 * st().tempo, now + 4 * st().tempo);
            await sleep(Math.max(0, (at - now) / st().tempo * 1000));
            if (!okay() || P.counting()) { if (moving === me) moving = null; return; }
            if (Math.abs(err()) > .12) { moving = null; retry = performance.now() + 1000; el.pause(); return; }   // 等的時候又卡住了
            el.muted = false; hush(); begin(f);
        } catch (_e) {
            if (moving === me) { moving = null; retry = performance.now() + 8000; }
        }
    }

    function watch() {
        if (!st().bg || !P.song || !P.fl || P.take) return;   // 錄下自己時要即時播，不換成音檔
        const now = performance.now(), key = keyNow();
        if (cur) {
            if (cur.f.over(time())) { P.ended(); return; }
            if (key !== cur.f.key && !hidden()) { const at = P.now(); P.halt(); P.pos = at; P.play(); }
        }
        if (key !== want) { want = key; since = now; if (job && job.key !== key && !(cur && cur.f.key === key)) job.dead = true; }
        const f = cache.get(key);
        if (!P.active()) return;
        if (!f) { if (!job && now - since > 1200 && !P.wait && !(bad.get(key) > 1)) make(P.song, key, whatNow()); return; }
        if (!cur) { if (!moving && !ramping() && now > retry && P.playing && P.ctx && !P.counting() && !P.prevT) handOver(f); return; }
        if (!job) { const s = nextSong(); if (s) { const k = keyOf(s, E.rateFor(s), s === P.song ? P : E.mixOf(s), null); if (!cache.has(k) && !(bad.get(k) > 1)) make(s, k, null); } }
    }

    const A = {
        render, standIn, keyNow, cache,
        get playing() { return !!cur; },
        /** 設定開關或開機：開著時每 .15 秒看一次設定有沒有變、檔案好了沒 */
        sync() { clearInterval(timer); timer = null; if (st().bg) timer = setInterval(watch, 150); else { if (job) job.dead = true; moving = null; if (cur) { const at = P.now(); P.halt(); P.pos = at; P.play(); } for (const x of cache.values()) URL.revokeObjectURL(x.url); cache.clear(); } E.changed(); },
        /** 在使用者的點擊裡先播一下無聲的檔：iPhone 之後才准這個 <audio> 自己開始 */
        arm() {
            if (!st().bg || cur || moving || (el && el.armed) || !P.silentEl) return;
            load(P.silentEl.src, true); el.muted = false;
            const p = el.play(); if (p && p.then) p.then(() => { el.armed = true; if (!cur && !moving && !P.wait) el.pause(); }).catch(() => {});
        },
        /** 播放停下來（暫停、換位置、換歌）：音檔、換手與等待都一起停 */
        drop() { moving = null; if (cur) cur.stop(); else if (el && !el.paused) el.pause(); },
        /** 即時播放開始：把 hush 收掉的音量放回來 */
        live() { moving = null; if (!P.hushed || !P.ctx) return; P.hushed = false; const t = P.ctx.currentTime, v = st().volume ?? .85; for (const [g, x] of [[P.master, v], [P.send, v], [P.wet, E.wetNow()]]) if (g) { g.gain.cancelScheduledValues(0); g.gain.setTargetAtTime(x, t, .005); } },
        /** 有算好的檔就直接從檔案播。要敲預備拍時先即時播（檔案裡沒有預備拍），之後再換手 */
        play() {
            if (!st().bg || !P.fl) return false;
            if (cur) return true;   // 已經由音檔在播（鎖定畫面又按了一次播放）：不要再疊一份即時播放
            const f = cache.get(keyNow());
            if (ramping() && !hidden()) return false;   // 還在一輪一輪加快：即時播放
            if (!f || bad.get(f.key) > 1 || (!hidden() && P.cue && +st().countIn)) return false;
            let pos = P.pos; const L = P.loopSec();
            if (pos >= P.fl.dur) pos = 0;
            if (L && (pos < L.a - 1e-4 || pos >= L.b - 1e-4)) pos = L.a; else if (!L && pos < 1e-4) pos = P.leadIn();
            P.rampTop(); startFile(f, pos); return true;
        },
        /** 在背景換到下一首、檔案還沒算好：先播無聲的檔讓系統不要停掉頁面，算好就接著播 */
        hold() {
            if (!st().bg || !hidden() || !P.silentEl || !played) return false;
            P.rampTop(); const w = P.wait = {}, key = keyNow();
            load(P.silentEl.src, true); el.muted = false; const p = el.play(); if (p && p.catch) p.catch(() => {});
            make(P.song, key, whatNow()).then(f => { if (P.wait !== w) return; P.wait = null; if (f || !hidden()) P.play(); else P.pause(); });
            E.player(); return true;
        },
        /** 畫面被切走：能由音檔接下去就回 true */
        hide() {
            if (!st().bg) return false;
            if (cur || (P.wait && hidden() && job && played && el && !el.paused)) return true;
            const f = P.playing && cache.get(keyNow());
            if (!f) return false;
            const at = P.now(); moving = null; P.rampTop(); startFile(f, at); return true;
        },
        /** 給畫面的一句話 */
        status() {
            if (!st().bg) return '';
            if (cur) return '可以鎖定螢幕或切到別的 App，會繼續播';
            if (!P.song || !P.fl) return '';
            const key = keyNow();
            if (cache.has(key)) return P.active() && !ramping() ? '準備好了，馬上接過去' : '準備好了，鎖定螢幕也會繼續播';
            if (job && job.key === key) return `準備中 ${Math.round(job.pct * 100)}%，好了之後可以鎖定螢幕`;
            if (bad.get(key) > 1) return '這台裝置沒辦法準備背景播放，鎖定螢幕時會暫停';
            return '按播放後會開始準備，好了之後可以鎖定螢幕';
        },
        /**
         * 做成音檔。what：null 整首、{a,b} 反覆那一段（連播 times 次）。回傳 {blob, ext, secs}；使用者取消時丟出 'stop'
         */
        async file(what, { times = 1, prog = () => {}, alive = () => true } = {}) {
            const o = standIn(P.song), n = +st().countIn || 0; o.level = .85;
            const r = await render(o, what ? { a: what.a, b: what.b, count: st().countLoop ? n : 0 } : null, { count: !!n, alive, prog: p => prog(p * .9) });
            const list = []; for (let k = 0; k < (what ? times : 1); k++) list.push(...r.parts);
            const frames = r.frames * (what ? times : 1), secs = frames / r.sr;
            const m4a = await encodeM4a(list, r.sr, { alive, prog: p => prog(.9 + p * .1) });
            return m4a ? { blob: m4a, ext: 'm4a', secs } : { blob: new Blob([wavHeader(frames, r.sr), ...list], { type: 'audio/wav' }), ext: 'wav', secs };
        },
        /** 頁面能不能算音檔 */
        ok: !!OAC,
    };
    return A;
}
