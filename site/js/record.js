/**
 * 和聲詩歌本：錄下自己（2026-12-24，backlog #46，播放器優化策略第 17 項）
 *
 * 跟著伴奏唱一段，錄好馬上聽自己和伴奏合在一起。錄音只在記憶體裡：不上傳、不存檔，關掉視窗就沒有了。
 *
 * 伴奏由播放引擎照平常即時播，麥克風接在同一個 AudioContext 上，所以錄到的每一格都知道是音樂的哪一刻，
 * 重聽時不用猜開頭在哪裡。中間差的只有「聲音放出來、再收進去」的延遲：先照瀏覽器回報的扣掉，
 * 藍牙耳機常報不準，畫面上可以再調早或調晚。
 *
 * 這支檔案也是收音的 AudioWorklet（同一個網址再載一次），不必多一個檔案，也不用放寬 CSP。
 */

/* ---------- 收音（AudioWorklet 裡執行） ---------- */

const BLOCK = 2048;
if (typeof globalThis.registerProcessor === 'function') {
    globalThis.registerProcessor('hymnal-mic', class extends globalThis.AudioWorkletProcessor {
        constructor() { super(); this.buf = new Float32Array(BLOCK); this.n = 0; this.at = 0; }
        process(inputs) {
            const chs = inputs[0];
            if (!chs || !chs.length) return true;
            if (!this.n) this.at = globalThis.currentFrame;
            const a = chs[0], b = chs[1];
            for (let i = 0; i < a.length; i++) this.buf[this.n + i] = b ? (a[i] + b[i]) / 2 : a[i];
            this.n += a.length;
            if (this.n >= BLOCK) { this.port.postMessage({ at: this.at, pcm: this.buf }, [this.buf.buffer]); this.buf = new Float32Array(BLOCK); this.n = 0; }
            return true;
        }
    });
}

/* ---------- 錄到的聲音（不碰瀏覽器，Node 直接測） ---------- */

/** 最長錄多久（秒）、音樂開始前留多少（秒，吸氣）、對齊每按一下移多少（毫秒）與最多移多少 */
export const REC = { max: 600, pre: .3, step: 20, far: 400 };

/** 收到的一塊塊 PCM，照 context 的格數放好；中間漏掉的是靜音，後面的不會往前擠 */
export class Tape {
    constructor(sr) { this.sr = sr; this.list = []; this.peak = 0; }
    /** at：這一塊的第一格是 context 的第幾格 */
    add(at, pcm) {
        const q = new Int16Array(pcm.length);
        let pk = 0;
        for (let i = 0; i < pcm.length; i++) { const v = Math.max(-1, Math.min(1, pcm[i])); pk = Math.max(pk, Math.abs(v)); q[i] = Math.round(v * 32767); }
        this.list.push({ at, q }); this.peak = pk;
    }
    /** 從第 from 格到最後，接成一條；at 是它的第一格 */
    join(from) {
        const l = this.list.filter(x => x.at + x.q.length > from);
        if (!l.length) return null;
        const at = Math.max(from, l[0].at), last = l[l.length - 1], out = new Float32Array(last.at + last.q.length - at);
        for (const { at: s, q } of l) for (let i = Math.max(0, at - s); i < q.length; i++) out[s + i - at] = q[i] / 32767;
        return { at, pcm: out };
    }
}

/** 重聽時人聲該放多大聲：唱的部分的平均音量拉到和伴奏差不多，最大的地方不超過滿格。幾乎沒有聲音時回 0 */
export function levelOf(pcm, sr) {
    const w = Math.max(1, Math.round(sr * .05)), rms = [];
    let peak = 0;
    for (let i = 0; i < pcm.length; i += w) {
        let s = 0; const e = Math.min(pcm.length, i + w);
        for (let k = i; k < e; k++) { s += pcm[k] * pcm[k]; peak = Math.max(peak, Math.abs(pcm[k])); }
        rms.push(Math.sqrt(s / (e - i)));
    }
    if (peak < .004) return 0;
    rms.sort((a, b) => b - a);
    const loud = rms[Math.floor(rms.length * .2)] || rms[0];   // 唱得比較大聲的那兩成
    return Math.min(12, .95 / peak, .16 / Math.max(loud, 1e-4));
}

/** 從音樂的第 sec 秒（譜上）開始重聽時，要從錄音的第幾秒放起；負的是要再等多久。lag：放出來再收進去的延遲（秒） */
export const offsetAt = (take, sec, lag) => (sec - take.from) / take.tempo + (take.t0 - take.at / take.sr) + lag;

/* ---------- 麥克風（錄下自己與看音準共用） ---------- */

/** 和播放同一個 AudioContext 的麥克風。P 是播放引擎 */
export function micOf(P) {
    const nav = globalThis.navigator || {}, sleep = ms => new Promise(r => setTimeout(r, ms));
    const session = t => { try { if (nav.audioSession) nav.audioSession.type = t; } catch (_e) { /* 舊的 iPhone 沒有 */ } };
    const able = () => !!(nav.mediaDevices && nav.mediaDevices.getUserMedia && globalThis.AudioWorkletNode);
    const why = e => !e || e.name === 'NotAllowedError' || e.name === 'SecurityError' ? '沒有麥克風的使用權限。請在瀏覽器的網站設定裡允許麥克風，再按一次'
        : e.name === 'NotFoundError' || e.name === 'OverconstrainedError' ? '找不到麥克風，請接上之後再按一次'
        : '麥克風沒有打開，可能有別的 App 正在用。關掉它之後再按一次';

    /** 開麥克風。唱歌不要通話用的處理：消回音與降噪會把長音吃掉，自動音量會把強弱拉平 */
    const openMic = () => nav.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });

    /** 播放用的 context 準備好（iPhone 開麥克風時會打斷它一次）。沒有接上就回 null */
    async function ready() {
        for (let k = 0; k < 20; k++) {
            if (!P.ctx) { if (!P.ensure()) return null; session('play-and-record'); }
            if (P.ctx.state === 'running') return P.ctx;
            try { P.ctx.resume().catch(() => {}); } catch (_e) { /* 下一輪再試 */ }
            await sleep(100);
            if (k === 9 && P.ctx && P.ctx.state !== 'running') { P.micRate = null; P.dropCtx(); }
        }
        return null;
    }

    const failed = t => Object.assign(new Error(t), { say: t });
    /** 開始收音，每一塊交給 hear({at, pcm})。要在點擊裡叫（iPhone 只准點擊時開始出聲）。still() 變成假的就關掉、回 null；
     *  開不了時丟出 say 是要給人看的話的錯誤。回 {ctx, mic, lost, off}：mic 是麥克風自己的延遲（秒） */
    async function start(hear, still) {
        let mic = null, src = null, node = null, mute = null;
        const x = { ctx: null, mic: 0, lost: null, off() {
            if (node) node.port.onmessage = null;
            for (const n of [src, node, mute]) if (n) try { n.disconnect(); } catch (_e) { /* 已經拆掉 */ }
            if (mic) { mic.getTracks().forEach(t => { t.onended = null; t.stop(); }); session('playback'); }
            mic = src = node = mute = null; P.micRate = null;
        } };
        P.ensure(); session('play-and-record');
        try { mic = await openMic(); } catch (e) { session('playback'); if (!still()) return null; throw failed(why(e)); }
        try {
            if (!still()) { x.off(); return null; }
            /* 播放和麥克風用同一個取樣率，收進來的聲音才不必換算（iPhone 換壞了會變低）。藍牙通話的低取樣率不照抄，用裝置的 */
            const tr = mic.getAudioTracks()[0], set = tr.getSettings ? tr.getSettings() : {}, want = set.sampleRate >= 44100 ? set.sampleRate : 0;
            if (!P.ctx || !want || P.ctx.sampleRate !== want) { P.micRate = want; P.dropCtx(); }
            const c = await ready();
            if (!c) throw new Error('context');
            await c.audioWorklet.addModule(import.meta.url);
            if (!still()) { x.off(); return null; }
            if (P.ctx !== c) throw failed('聲音沒有接上，請再按一次');
            src = c.createMediaStreamSource(mic); node = new globalThis.AudioWorkletNode(c, 'hymnal-mic', { numberOfOutputs: 1 });
            mute = c.createGain(); mute.gain.value = 0;
            node.port.onmessage = e => hear(e.data);
            src.connect(node); node.connect(mute); mute.connect(c.destination);
            tr.onended = () => { if (x.lost) x.lost(); };
            x.ctx = c; x.mic = +set.latency || 0; x.rate = set.sampleRate || 0;
            return x;
        } catch (e) { console.warn('mic', e); x.off(); if (!still()) return null; throw e.say ? e : failed('麥克風沒有接上，請再按一次'); }
    }
    return { able, start };
}

/* ---------- 接上播放引擎 ---------- */

/** E 是 hymnal.js 給的：P、S、sheet、closeSheet、titleOf、save、fmt */
export function attach(E) {
    const { P, S } = E, M = micOf(P);

    function open() {
        const s = P.song;
        if (!s || !P.fl) return;
        if (P.active()) P.pause();
        const L = P.loopSec(), top = P.leadIn(), from = L ? L.a : P.pos > top + .05 && P.pos < P.fl.dur - .5 ? P.pos : top;
        const el = E.sheet(`<h3>錄下自己</h3><p id="recWhat"></p>
  <p class="hint" id="recTip">請戴耳機，伴奏才不會一起錄進去；有線耳機最準。錄音只留在這台裝置，不會上傳，關掉這個畫面就清掉。</p>
  <div class="prog" id="recMeter" hidden><progress id="recBar" max="100" value="0" aria-hidden="true"></progress></div>
  <div id="recBack" hidden>
   <div class="prog"><input type="range" id="recSeek" min="0" max="1000" value="0" aria-label="播放進度"><div class="times"><span id="recCur">0:00</span><span id="recTot">0:00</span></div></div>
   <div class="opt"><label for="recMe">我的聲音</label><input type="range" id="recMe" min="0" max="200" step="5" value="100"></div>
   <div class="opt"><label for="recBand">伴奏</label><input type="range" id="recBand" min="0" max="100" step="5" value="100"></div>
   <div class="opt"><span>對齊</span><span class="row"><button class="btn small" data-rec="early">我的聲音早一點</button><span class="num" id="recAdj"></span><button class="btn small" data-rec="late">晚一點</button></span></div>
  </div>
  <p class="muted small" id="recMsg" role="status"></p>
  <div class="row actions"><button class="btn" data-rec="close">關閉</button><button class="btn" data-rec="again" hidden>重錄</button><button class="btn primary" data-rec="go">開始錄音</button></div>`);
        const q = x => el.querySelector(x), go = q('[data-rec="go"]'), again = q('[data-rec="again"]'), msg = q('#recMsg'), bar = q('#recBar'), seek = q('#recSeek');
        const say = t => { if (msg.textContent !== t) msg.textContent = t; }, alive = () => el.isConnected;
        q('#recWhat').textContent = `《${E.titleOf(s)}》` + (L ? '反覆的那一段，唱一次。' : from > top ? `從 ${E.fmt(from / S.settings.tempo)} 開始，唱到哪裡都可以停。` : '從頭開始，唱到哪裡都可以停。');

        let mode = 'idle', tap = null, tape = null, take = null, buf = null, gain = 1, voice = null, vg = null, timer = null, drag = false;
        const adj = () => (S.settings.recAdj || 0) / 1000;

        /* 麥克風用完就關：錄完、出錯、關視窗都會走到這裡 */
        const micOff = () => { if (tap) tap.off(); tap = null; };
        const hush = () => { if (voice) { voice.onended = null; try { voice.stop(); voice.disconnect(); } catch (_e) { /* 還沒開始 */ } voice = null; } };
        const levels = () => {
            if (!P.ctx || !P.master) return;
            const t = P.ctx.currentTime, k = mode === 'back' ? q('#recBand').value / 100 : 1, v = (S.settings.volume ?? .85) * k;
            P.master.gain.setTargetAtTime(v, t, .02); if (P.send) P.send.gain.setTargetAtTime(v, t, .02);
            if (vg) vg.gain.setTargetAtTime(gain * q('#recMe').value / 100, t, .02);
        };
        /** 人聲接到正在播的伴奏上（開始播、拖動位置、調對齊時） */
        const sing = () => {
            hush();
            if (mode !== 'back' || !P.playing || !P.ctx || !buf) return;
            const c = P.ctx, when = Math.max(c.currentTime + .03, P.t0), sec = P.startSec + (when - P.t0) * take.tempo, x = offsetAt(take, sec, take.lag - adj());
            if (x >= buf.duration) return;
            if (!vg || vg.context !== c) { vg = c.createGain(); vg.gain.value = 0; vg.connect(P.into); }
            voice = c.createBufferSource(); voice.buffer = buf; voice.connect(vg);
            voice.start(x < 0 ? when - x : when, Math.max(0, x));
            levels();
        };
        const show = m => {
            mode = m;
            q('#recMeter').hidden = m !== 'rec'; q('#recTip').hidden = m === 'back'; q('#recBack').hidden = again.hidden = m !== 'back';
            go.disabled = m === 'ask';
            go.textContent = m === 'rec' ? '停止' : m === 'back' ? (P.playing ? '暫停' : '播放') : '開始錄音';
        };
        const tick = () => {
            if (!alive()) { quit(); return; }
            if (mode === 'rec') {
                if (P.wait) say('正在載入音色…');
                else if (P.counting()) say('預備…');
                else if (P.playing) {
                    const t = P.ctx.currentTime - P.t0;
                    say(`錄音中 ${E.fmt(t)}`);
                    if (t > REC.max) P.pause();
                }
                if (tape) bar.value = Math.round(Math.min(1, Math.sqrt(tape.peak)) * 100);
            } else if (mode === 'back') {
                const t = P.playing ? P.now() : P.pos, d = take.to - take.from;
                /* 錄到哪裡就重聽到哪裡；錄到最後的由播放引擎自己收尾，最後的和弦不會被切斷 */
                if (P.playing && !take.whole && t >= take.to + .05) { P.pause(); P.pos = take.from; }
                const x = Math.max(0, Math.min(1, ((P.playing ? P.now() : P.pos) - take.from) / d));
                if (!drag) { seek.value = Math.round(x * 1000); q('#recCur').textContent = E.fmt(x * d / take.tempo); }
                const w = P.active() ? '暫停' : '播放';
                if (go.textContent !== w) go.textContent = w;
            }
        };
        const quit = () => {
            clearInterval(timer);
            if (mode === 'gone') return;
            mode = 'gone'; hush(); if (P.take === hook) { P.take = null; if (P.active()) P.pause(); P.pos = from; }
            micOff(); levels(); if (vg) try { vg.disconnect(); } catch (_e) { /* 已經拆掉 */ }
            tape = take = buf = vg = null;
        };
        const fail = t => { mode = 'fail'; if (P.active()) P.pause(); micOff(); show('idle'); say(t); go.textContent = '再試一次'; };

        /** 停下來了（按停止、唱完、切到別的 App、來電）：整理成可以重聽的一段 */
        const finish = () => {
            const c = P.ctx, sr = tape.sr, r = tape.join(Math.round((take.t0 - REC.pre) * sr)), to = Math.min(P.pos, L ? L.b : P.fl.dur);
            micOff();
            if (!r || to - take.from < .5 * take.tempo) { show('idle'); say('錄到的太短了，再錄一次'); return; }
            gain = levelOf(r.pcm, sr);
            if (!gain) { show('idle'); say('幾乎沒有錄到聲音。請確認麥克風沒有被遮住或關掉，再錄一次'); return; }
            buf = (c || P.ctx).createBuffer(1, r.pcm.length, sr); buf.copyToChannel(r.pcm, 0);
            Object.assign(take, { at: r.at, sr, to, whole: to >= (L ? L.b : P.fl.dur) - .01 }); tape = null;
            P.pos = take.from; show('back'); q('#recTot').textContent = E.fmt((to - take.from) / take.tempo);
            say('錄好了，按播放聽聽看。對不準的時候，用「對齊」調整；沒戴耳機的話，把伴奏關小一點。');
            go.focus({ preventScroll: true });
        };

        /** 播放引擎在開始、停下來、播到底時叫這裡（hymnal.js 的 P.take） */
        const hook = {
            get count() { return mode === 'rec' ? 1 : 0; },
            started() {
                if (mode === 'rec') {
                    const c = P.ctx;
                    if (!tap || tap.ctx !== c) { fail('麥克風斷線了，請再按一次'); return; }
                    take = { t0: P.t0, from: P.startSec, tempo: S.settings.tempo, lag: (c.outputLatency || c.baseLatency || 0) + tap.mic };
                } else sing();
            },
            halted() { if (mode === 'rec') { if (take && tape) finish(); else fail('還沒開始錄就停了，要錄請再按一次'); } else hush(); },
            over() { P.pos = take ? take.from : from; },
        };

        const record = async () => {
            if (mode === 'ask' || mode === 'rec') return;
            if (!M.able()) { say('這個瀏覽器不能錄音，請改用 Safari（iPhone）或 Chrome 開啟'); return; }
            if (P.active()) P.pause();
            show('ask'); say('請允許使用麥克風'); take = buf = null;
            levels();   // 重錄：重聽時關小的伴奏先放回來，不然這次聽不到伴奏與預備拍
            try {
                const got = await M.start(d => { if (tape) tape.add(d.at, d.pcm); }, () => alive() && mode === 'ask');
                if (!got) return;
                tap = got; tap.lost = () => { if (mode === 'rec') P.pause(); };
                tape = new Tape(tap.ctx.sampleRate); P.take = hook; P.pos = from; show('rec'); say('預備…'); P.cued();
            } catch (e) { if (alive()) fail(e.say || '麥克風沒有接上，請再按一次'); else micOff(); }
        };

        q('[data-rec="close"]').onclick = E.closeSheet;
        again.onclick = record;
        go.onclick = () => { if (mode === 'back') { if (P.active()) P.pause(); else { P.take = hook; P.cue = false; P.play(); } } else if (mode === 'rec') P.pause(); else record(); };
        q('#recMe').oninput = q('#recBand').oninput = levels;
        seek.oninput = () => { drag = true; q('#recCur').textContent = E.fmt(seek.value / 1000 * (take.to - take.from) / take.tempo); };
        seek.onchange = () => { drag = false; P.seek(take.from + Math.min(.995, seek.value / 1000) * (take.to - take.from)); };
        const shown = () => { const v = S.settings.recAdj || 0; q('#recAdj').textContent = `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)} 毫秒`; };
        const move = d => { S.settings.recAdj = Math.max(-REC.far, Math.min(REC.far, (S.settings.recAdj || 0) + d)); E.save(); shown(); sing(); };
        q('[data-rec="early"]').onclick = () => move(-REC.step);
        q('[data-rec="late"]').onclick = () => move(REC.step);
        shown(); timer = setInterval(tick, 100);
        go.focus({ preventScroll: true });
    }
    return { open, able: M.able };
}
