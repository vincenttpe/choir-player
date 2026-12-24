/**
 * 和聲詩歌本：看音準（2026-12-24，backlog #46，播放器優化策略第 16 項）
 *
 * 跟著伴奏唱，畫面下方馬上看到現在是準、偏高還是偏低；停下來時說哪幾小節最偏。歌譜與歌詞留在上面看得到。
 * 聲音只在記憶體裡算音高：不錄音、不上傳、不存檔，停下來就關麥克風。
 *
 * 比對的是「我的聲部」譜上的那個音（含移調）。八度不算錯：男生唱女高音的旋律低八度也照樣看。
 * 要戴耳機：沒戴的話麥克風會聽到伴奏，伴奏當然是準的。休息時一直聽到伴奏就提醒。
 *
 * 收音用 record.js 的 micOf（同一支 AudioWorklet，和播放同一個 AudioContext），所以知道每一格是音樂的哪一刻。
 */

/* ---------- 音高（不碰瀏覽器，Node 直接測） ---------- */

/** len：看多長的聲音（秒）；lo／hi：找多低到多高（Hz，男低音的低音 C 到女高音的高音 E）；
 *  clear：聲音要多像一個音才算數；quiet：比這小聲的當作沒有唱 */
export const HEAR = { len: .085, lo: 60, hi: 1400, clear: .82, quiet: .0025 };

/** 一小段聲音的音高（Hz）；不是一個清楚的音就回 null。正規化自相關（McLeod），高音再用好幾個週期一起量，才準到幾音分 */
export function pitchOf(pcm, sr) {
    const k = sr >= 40000 ? 2 : 1, n = Math.floor(pcm.length / k), r = sr / k, x = new Float32Array(n);
    let mean = 0;
    for (let i = 0; i < n; i++) { x[i] = k === 2 ? (pcm[2 * i] + pcm[2 * i + 1]) / 2 : pcm[i]; mean += x[i]; }
    mean /= n;
    let e = 0;
    for (let i = 0; i < n; i++) { x[i] -= mean; e += x[i] * x[i]; }
    if (Math.sqrt(e / n) < HEAR.quiet) return null;
    const hi = Math.min(Math.ceil(r / HEAR.lo) + 2, n >> 1), lo = Math.max(2, Math.floor(r / HEAR.hi)), w = n - hi, d = new Float32Array(hi + 1);
    let a = 0, b = 0;
    for (let i = 0; i < w; i++) a += x[i] * x[i];
    b = a;
    for (let t = 0; t <= hi; t++) {
        if (t) b += x[w + t - 1] * x[w + t - 1] - x[t - 1] * x[t - 1];
        let s = 0;
        for (let i = 0; i < w; i++) s += x[i] * x[i + t];
        d[t] = a + b > 1e-12 ? 2 * s / (a + b) : 0;
    }
    /* 每一段正的山頭取最高點；第一個夠高的就是週期，後面一樣高的是它的倍數 */
    const top = [];
    let t = 1, best = 0;
    while (t < hi && d[t] > 0) t++;
    while (t < hi) {
        while (t < hi && d[t] <= 0) t++;
        let m = t;
        while (t < hi && d[t] > 0) { if (d[t] > d[m]) m = t; t++; }
        if (m >= lo && m < hi && d[m] >= d[m - 1] && d[m] >= d[m + 1]) { top.push(m); best = Math.max(best, d[m]); }
    }
    if (best < HEAR.clear) return null;
    const peak = m => { const l = d[m - 1], c = d[m], u = d[m + 1], q = l - 2 * c + u; return q < 0 ? m + (l - u) / (2 * q) : m; };
    const first = top.find(m => d[m] >= .92 * best);
    let p = peak(first);
    for (let j = 2; j * p < hi - 1; j++) {
        let m = Math.round(j * p);
        for (const c of [m - 1, m + 1]) if (c < hi && d[c] > d[m]) m = c;
        if (m >= hi || d[m] < .85 * d[first] || d[m] < d[m - 1] || d[m] < d[m + 1]) break;
        p = peak(m) / j;
    }
    const hz = r / p;
    return hz >= HEAR.lo && hz <= HEAR.hi ? { hz, midi: 69 + 12 * Math.log2(hz / 440), clear: d[first] } : null;
}

/* ---------- 和譜上的音比 ---------- */

/** level：差多少音分以內算準。一般人跟著唱，一個音平均差三、四十音分很常見，50（半個半音）以內多數人聽起來就是準；嚴格是 25；
 *  other：超過這麼多就是唱到別的音；skip／late：一個音開頭這麼久（秒）不看（多半是從下面滑上來；短的音只跳過 short）、還在上一個音就不算；
 *  see：畫面上看最近多久的平均（抖音一來一回約 0.18 秒，要平均掉）；min：一個音至少聽到幾次才算進結果；
 *  lean：整首平均偏這麼多才說「整體偏低」；wait／lead：要等超過這麼久（秒）才輪到我唱，就從進來之前 lead 秒開始 */
export const JUDGE = { level: { easy: 50, strict: 25 }, ok: 50, other: 150, skip: .2, short: .12, late: .35, tail: .04, see: .35, min: 4, wait: 8, lead: 4, lean: 20 };

/** 唱的音和譜上的音差幾音分；差整個八度的不算差 */
export const centsOff = (midi, p) => { const c = (midi - p) * 100; return c - 1200 * Math.round(c / 1200); };

/** 平均幾音分 → ok／high／low／other */
export const verdict = c => Math.abs(c) <= JUDGE.ok ? 'ok' : Math.abs(c) > JUDGE.other ? 'other' : c > 0 ? 'high' : 'low';

/** 音樂的第 sec 秒，我的聲部正在唱哪個音。一部分成兩個音時，取比較接近的。
 *  回 {n, c}；{rest:true} 是譜上沒有音；{skip:true} 是剛換音、快結束、或還在唱上一個音，不評。notes 照開始時間排 */
export function targetAt(notes, sec, midi, tr = 0, tempo = 1) {
    let n = null, prev = null, c = 0;
    for (const x of notes) {
        if (x.s > sec) break;
        if (sec < x.e) { const y = centsOff(midi, x.p + tr); if (!n || Math.abs(y) < Math.abs(c)) { n = x; c = y; } } else prev = x;
    }
    if (!n) return { rest: true, since: prev ? (sec - prev.e) / tempo : 9 };
    const at = (sec - n.s) / tempo;
    if (at < Math.max(JUDGE.short, Math.min(JUDGE.skip, (n.e - n.s) / tempo * .25)) || (n.e - sec) / tempo < JUDGE.tail) return { skip: true, n, c };
    if (at < JUDGE.late && Math.abs(c) > JUDGE.level.strict && prev && Math.abs(centsOff(midi, prev.p + tr)) < 80) return { skip: true, n, c };
    return { n, c };
}

/** 中間一半的平均：滑進去、收掉、聽錯的那幾下不算，抖音一上一下抵掉 */
export const middle = l => { const s = [...l].sort((a, b) => a - b), k = Math.floor(s.length * .25), m = s.slice(k, s.length - k); return m.reduce((a, b) => a + b, 0) / m.length; };

/** 唱完的結果：每個音取平均，數一數；worst 是最偏的（同一小節只留一個），不含唱到別的音的 */
export function tally(byNote) {
    const r = { n: 0, ok: 0, high: 0, low: 0, other: 0, off: [], lean: 0 }, all = [];
    for (const [n, l] of byNote) if (l.length >= JUDGE.min) { const c = middle(l), v = verdict(c); r.n++; r[v]++; if (v !== 'other') all.push(c); if (v === 'high' || v === 'low') r.off.push({ t: n.t, c, v }); }
    r.off.sort((a, b) => Math.abs(b.c) - Math.abs(a.c));
    /* 大多數的音都往同一邊偏，才算整體偏高或偏低 */
    if (all.length >= 4) { const c = middle(all); if (Math.abs(c) >= JUDGE.lean && all.filter(x => x * c > 0).length >= .75 * all.length) r.lean = c; }
    return r;
}

/** 結果說成一兩句話；bar(t) 是那一拍在第幾小節（歌譜沒有打開時是空的） */
export function sumUp(r, bar = () => '') {
    if (!r.n) return '沒有聽到清楚的歌聲。請確認麥克風沒有被遮住，再唱一次';
    const bits = [['ok', '準'], ['high', '偏高'], ['low', '偏低'], ['other', '唱到別的音']].filter(([k]) => r[k]).map(([k, w]) => `${w} ${r[k]} 個`), lean = r.lean ? `整體${r.lean > 0 ? '偏高' : '偏低'}約 ${Math.round(Math.abs(r.lean) / 5) * 5} 音分（一個半音是 100）。` : '';
    const seen = new Set(), at = [];
    for (const x of r.off) { const b = bar(x.t); if (b && !seen.has(b)) { seen.add(b); at.push(`${b}${x.v === 'high' ? '偏高' : '偏低'}`); } if (at.length === 3) break; }
    return `聽到 ${r.n} 個音：${bits.join('、')}。` + lean + (at.length ? `最偏的是${at.join('、')}。` : '');
}

/* ---------- 接上播放引擎 ---------- */

const WORD = { ok: '準', high: '偏高', low: '偏低', other: '不是這個音' };
const TIP = '請戴耳機，在安靜的地方唱。聲音不錄下來，也不上傳。';

/** E 是 hymnal.js 給的：P、S、dock（畫面下方那一塊）、mic（record.js 的 micOf）、parts()、tr()、bar(t)、closeIcon、save（記住選的寬嚴） */
export function attach(E) {
    const { P, S, mic: M } = E, doc = globalThis.document;
    let box = null, quit = null;
    const pick = {};

    function open() {
        if (!P.song || !P.fl) return;
        if (box) { box.querySelector('[data-tune="go"]').focus({ preventScroll: true }); return; }
        const el = box = doc.createElement('section');
        el.className = 'wrap tune'; el.id = 'tune'; el.setAttribute('aria-label', '看音準');
        el.innerHTML = `<div class="tune-top"><select id="tunePart" aria-label="看哪一個聲部"></select><span class="tune-now" id="tuneNow" aria-hidden="true"><b id="tuneWord"></b><span class="num" id="tuneC"></span></span><button class="btn primary small" data-tune="go">開始</button><button class="icon-btn" data-tune="close" aria-label="關閉看音準">${E.closeIcon}</button></div>
  <canvas class="tune-roll" id="tuneRoll" role="img" aria-label="橫條是譜上的音，線是你唱的音"></canvas>
  <div class="tune-foot"><p class="muted small tune-msg" id="tuneMsg" role="status"></p><select id="tuneLevel" aria-label="差多少算準"><option value="easy">一般</option><option value="strict">嚴格</option></select></div>`;
        E.dock.insertBefore(el, E.dock.firstChild); doc.body.classList.add('tuning');
        const q = x => el.querySelector(x), sel = q('#tunePart'), go = q('[data-tune="go"]'), word = q('#tuneWord'), num = q('#tuneC'), cv = q('#tuneRoll'), msg = q('#tuneMsg'), lev = q('#tuneLevel');
        const say = t => { if (msg.textContent !== t) msg.textContent = t; };

        let mode = 'idle', tap = null, song = null, notes = [], others = [], lag = 0, ring = null, idle = 0, raf = 0, mid = null;
        let near = [], trail = [], byNote = new Map(), rests = 0, bled = 0, warned = false;

        const part = () => {
            const ps = E.parts(), had = pick[P.song.id];
            return ps.some(p => p.i === had) ? had : (ps.find(p => p.mine) || ps.find(p => p.on && ps.filter(x => x.on).length === 1) || ps[0]).i;
        };
        const setPart = () => {
            const i = part(), own = n => n.part === i;
            song = P.song; notes = P.fl.notes.filter(n => own(n) && !n.drum); others = P.fl.notes.filter(n => !own(n) && !n.drum);
            near = []; trail = []; byNote = new Map(); rests = bled = 0; mid = null; paint(null); draw();
        };
        const load = () => { sel.innerHTML = ''; const ps = E.parts(), i = part(); for (const p of ps) { const o = doc.createElement('option'); o.value = p.i; o.textContent = p.name; o.selected = p.i === i; sel.appendChild(o); } sel.hidden = ps.length < 2; setPart(); };

        /** 上面那一行：準、偏高、偏低。v 是 null 時清掉 */
        const paint = (v, c = 0) => {
            const t = v ? WORD[v] : mode === 'on' && P.playing ? '…' : '';
            if (word.textContent !== t) { word.textContent = t; q('#tuneNow').dataset.v = v || ''; }
            const s = v === 'high' || v === 'low' ? `${c > 0 ? '+' : '−'}${Math.abs(Math.round(c / 5) * 5)}` : '';
            if (num.textContent !== s) num.textContent = s;
        };

        const draw = () => {
            const w = cv.clientWidth, h = cv.clientHeight, r = Math.min(2, globalThis.devicePixelRatio || 1);
            if (!w || !h || !P.fl) return;
            if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
            const g = cv.getContext('2d'), css = globalThis.getComputedStyle(el), v = k => css.getPropertyValue(k).trim(), tr = E.tr(), tp = S.settings.tempo || 1;
            const now = P.playing ? P.now() : P.pos, x0 = w * .36, px = w / 5.5 / tp, a = now - x0 / px, b = now + (w - x0) / px;
            const seen = notes.filter(n => n.e > a && n.s < b), ps = seen.map(n => n.p + tr);
            const goal = ps.length ? (Math.min(...ps) + Math.max(...ps)) / 2 : mid, span = Math.max(8, ps.length ? Math.max(...ps) - Math.min(...ps) + 4 : 8);
            if (goal != null) mid = mid == null ? goal : mid + (goal - mid) * .12;
            const y = p => h / 2 - (p - (mid ?? 60)) * h / span;
            g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
            for (const n of seen) {
                const on = n.s <= now && n.e > now, t = Math.max(6, h / span * JUDGE.ok / 50);   // 橫條的高度就是「準」的範圍
                g.globalAlpha = on ? .55 : .28; g.fillStyle = v('--ink-2'); g.beginPath();
                const X = x0 + (n.s - now) * px, W = Math.max(3, (n.e - n.s) * px - 2);
                if (g.roundRect) g.roundRect(X, y(n.p + tr) - t / 2, W, t, 3); else g.rect(X, y(n.p + tr) - t / 2, W, t);
                g.fill();
            }
            g.globalAlpha = 1; g.fillStyle = v('--gold'); g.fillRect(x0 - .5, 0, 1.5, h);
            g.lineWidth = 3; g.lineCap = g.lineJoin = 'round';
            for (let i = 1; i < trail.length; i++) {
                const p = trail[i - 1], n = trail[i];
                if (n.s < a || n.s - p.s > .16 * tp || Math.abs(n.m - p.m) > 3) continue;
                g.strokeStyle = v(n.v === 'ok' ? '--voice-1' : n.v ? '--danger' : '--ink-2');
                g.beginPath(); g.moveTo(x0 + (p.s - now) * px, y(p.m)); g.lineTo(x0 + (n.s - now) * px, y(n.m)); g.stroke();
            }
        };
        const frame = () => { raf = 0; if (!el.isConnected) return; draw(); if (mode === 'on' && P.playing) raf = globalThis.requestAnimationFrame(frame); };
        const roll = () => { if (!raf && globalThis.requestAnimationFrame) raf = globalThis.requestAnimationFrame(frame); };

        /** 收到一塊聲音：算出音高，對到音樂的那一刻 */
        const hear = ({ at, pcm }) => {
            const c = P.ctx, sr = c && c.sampleRate;
            if (mode !== 'on' || !sr || !P.fl) return;
            const N = Math.round(HEAR.len * sr);
            if (!ring || ring.length !== N || ring.end !== at) { ring = new Float32Array(N); ring.got = 0; }
            if (pcm.length >= N) ring.set(pcm.subarray(pcm.length - N)); else { ring.copyWithin(0, pcm.length); ring.set(pcm, N - pcm.length); }
            ring.got += pcm.length; ring.end = at + pcm.length;
            if (ring.got < N || !P.playing || P.counting()) return;
            const tp = S.settings.tempo || 1, when = (ring.end - N / 2) / sr, sec = P.now() - (c.currentTime - when + lag - (S.settings.recAdj || 0) / 1000) * tp;
            if (sec < P.startSec) return;   // 還是上一輪、或開始之前的聲音
            if (trail.length && sec < trail[trail.length - 1].s) { trail = []; near = []; }
            const x = pitchOf(ring, sr), tr = E.tr();
            near = near.filter(k => sec - k.s < JUDGE.see * tp);
            while (trail.length && sec - trail[0].s > 3 * tp) trail.shift();
            const t = targetAt(notes, sec, x ? x.midi : 0, tr, tp);
            if (t.rest) {
                /* 我休息的時候麥克風裡一直有別部的音：沒戴耳機 */
                if (t.since > .5 && others.some(n => n.s < sec && n.e > sec)) {
                    rests++; if (x && others.some(n => n.s < sec && n.e > sec && Math.abs(centsOff(x.midi, n.p + tr)) < 40)) bled++;
                    if (!warned && bled >= 12 && bled > rests * .6) { warned = true; say('麥克風聽到伴奏了。請戴上耳機，不然會把伴奏當成你的聲音。'); }
                }
                near = []; paint(null); return;
            }
            if (!x) { if (!near.length) paint(null); return; }
            const m = t.n.p + tr + t.c / 100;
            if (t.skip) { trail.push({ s: sec, m, v: '' }); return; }
            near = near.filter(k => k.n === t.n); near.push({ s: sec, n: t.n, c: t.c });
            const l = byNote.get(t.n); if (l) l.push(t.c); else byNote.set(t.n, [t.c]);
            const av = middle(near.map(k => k.c)), v = verdict(av);
            trail.push({ s: sec, m, v });
            if (near.length >= 3) paint(v, av);
        };

        const show = m => { mode = m; go.disabled = m === 'ask'; go.textContent = m === 'on' ? '停止' : '開始'; if (m !== 'on') paint(null); };
        /* 麥克風用完就關：停下來、唱完、換歌、關掉、出錯都會走到這裡 */
        const micOff = () => { if (tap) tap.off(); tap = null; ring = null; if (P.take === hook) P.take = null; };
        const stop = () => { const on = mode === 'on'; micOff(); show('idle'); if (on) say(sumUp(tally(byNote), E.bar)); draw(); };
        const fail = t => { micOff(); if (P.active()) P.pause(); show('idle'); say(t); };

        /** 播放引擎開始、停下來、播到底時叫這裡（hymnal.js 的 P.take）。反覆的那一段照樣一輪一輪練 */
        const hook = {
            count: 1, loops: true,
            started() { const c = P.ctx; lag = (c.outputLatency || c.baseLatency || 0) + (tap ? tap.mic : 0); idle = 0; near = []; roll(); },
            halted() { near = []; paint(null); },   // 換速度、移調也會先停一下，真的停了由 tick 收尾
            over() { P.pos = 0; stop(); },
        };

        const start = async () => {
            if (mode !== 'idle') return;
            if (!M.able()) { say('這個瀏覽器不能用麥克風，請改用 Safari（iPhone）或 Chrome 開啟'); return; }
            if (P.active()) P.pause();
            show('ask'); say('請允許使用麥克風');
            try {
                const got = await M.start(hear, () => box === el && mode === 'ask');
                if (!got) return;
                if (P.song !== song) { got.off(); show('idle'); say(TIP); return; }
                tap = got; tap.lost = () => { if (mode === 'on') fail('麥克風斷線了，請再按一次開始'); };
            } catch (e) { if (box === el) fail(e.say || '麥克風沒有接上，請再按一次'); return; }
            near = []; trail = []; byNote = new Map(); rests = bled = 0; warned = false; idle = 0;
            /* 我的聲部很久以後才進來（長前奏）：從進來之前幾秒開始，不用等 */
            const tp = S.settings.tempo || 1, first = P.loopSec() ? null : notes.find(n => n.s >= P.pos - .05), far = !!first && (first.s - P.pos) / tp > JUDGE.wait;
            if (far) P.pos = first.s - JUDGE.lead * tp;
            P.take = hook; show('on'); say((far ? '從你進來之前幾秒開始。' : '') + '跟著唱，線落在橫條上就是準。'); P.cued();
        };

        const tick = () => {
            if (!P.song || !P.fl) { quit(); return; }
            if (P.song !== song) { if (mode !== 'idle') { micOff(); show('idle'); } load(); say(TIP); return; }
            if (mode === 'on') { if (P.active()) idle = 0; else if (++idle > 12) stop(); else return; roll(); if (tap && P.ctx && tap.ctx !== P.ctx) fail('聲音中斷了，請再按一次開始'); }
            else if (P.playing) roll(); else draw();
        };
        const timer = setInterval(tick, 100);
        quit = () => { clearInterval(timer); const on = mode === 'on'; box = quit = null; micOff(); if (on && P.active()) P.pause(); el.remove(); doc.body.classList.remove('tuning'); };

        sel.onchange = () => { pick[P.song.id] = +sel.value; setPart(); };
        /* 換寬嚴：畫面馬上照新的算，已經唱的也用新的數 */
        const level = k => { JUDGE.ok = JUDGE.level[k] || JUDGE.level.easy; lev.value = JUDGE.level[k] ? k : 'easy'; };
        lev.onchange = () => { S.settings.tuneLevel = lev.value; level(lev.value); if (E.save) E.save(); if (mode !== 'on' && byNote.size) say(sumUp(tally(byNote), E.bar)); draw(); };
        level(S.settings.tuneLevel);
        go.onclick = () => { if (mode === 'on') { P.pause(); stop(); } else start(); };
        q('[data-tune="close"]').onclick = () => quit();
        load(); say(TIP); go.focus({ preventScroll: true });
    }
    return { open, close: () => { if (quit) quit(); }, able: M.able, on: () => !!box };
}
