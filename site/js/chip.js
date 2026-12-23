/* 詩歌本「復古電玩」音色（2026-12-23）：早年家用遊戲機的聲音，全部即時合成，不用取樣。

   聲音的來源：脈衝波（占空比 12.5%／25%／50%）與 4-bit 的 32 階三角波；音量用軟體「音量巨集」一格一格
   寫出 ADSR——16 階、每 1/60 秒一步，當年做遊戲音樂就是這樣修飾音色的。Vincent 聽過原味／柔和／ADSR
   三版試聽，選 ADSR 版；這種聲音對年長使用者有特殊意義，所以**保留原味**：不濾高頻、音量照 16 階跳、
   顫音時間到了直接開始，不往現代修飾。

   一個樂器可以是一到多「層」（當年也常把兩個聲道疊成一個樂器）。每層：
     duty  占空比巨集（每格一個值，最後一個值一直用下去）；tri: true 改成三角波
     env   音量巨集：a 起音格數、peak 最大、d 衰減格數、sus 持續、fade 每幾格再降一階、floor 最低、rel 釋放每幾格降一階
     vib   延遲顫音 {cents, delay 秒, rate Hz}；detune 音分；oct 八度；delay 晚幾格出聲；gain 這層的音量
   三角波照原機沒有音量控制：只在起停各做 2 ms 去爆音。

   同一聲部的下一個音一出來，上一個音的釋放就切掉（原機一個聲道一次只響一個音）：hymnal.js 算好距離傳進來。

   這支只建 Web Audio 節點、排定時間點，不碰畫面；boot.js 載入後放在 window.HymnalChip，載不到時這幾種音色
   照 hymnal.js 的合成預設音播。測試：tests/unit/test_hymnal_chip_module.py（node 直接 import、假的 AudioContext）。 */

export const FPS = 60;
/** 三角波起停的去爆音長度（秒）。 */
const DECLICK = 0.002;
/** 波形的泛音數：低音 55 Hz 也到 7 kHz，聽得出方波與階梯的稜角。 */
const HARMONICS = 128;

const LEAD_ENV = { a: 1, peak: 15, d: 5, sus: 11, fade: 24, floor: 7, rel: 2 };
const INNER_ENV = { a: 2, peak: 11, d: 6, sus: 8, fade: 40, floor: 5, rel: 3 };
const LEAD_VIB = { cents: 10, delay: 0.3, rate: 5.5 };

/** 試聽選中的 ADSR 版（2026-12-23）。合奏「復古電玩四重奏」由高到低用前四種。
    amp：聲部之間照試聽版的比例（瀏覽器的週期波把峰值統一到 1，12.5% 脈衝波的能量只有 25% 的 0.66 倍，
    所以和聲的 amp 比較大），整體再對齊預設的輕量版鋼琴（第 117 首實測，第一版大了 2.8 dB）。 */
export const RETRO = {
  chip_lead: { amp: 0.256, layers: [{ duty: [0.125, 0.125, 0.25], env: LEAD_ENV, vib: LEAD_VIB }] },
  chip_harm: { amp: 0.311, layers: [{ duty: [0.125], env: INNER_ENV }] },
  chip_mid: { amp: 0.181, layers: [{ duty: [0.5, 0.25], env: INNER_ENV }] },
  chip_bass: { amp: 0.304, layers: [{ tri: true }] },
  // 兩個聲道疊成一個：25% 主層加一層略為走音的 12.5%，聽起來比較厚
  chip_duo: {
    amp: 0.21,
    layers: [
      { duty: [0.125, 0.25], env: LEAD_ENV, vib: LEAD_VIB },
      { duty: [0.125], env: INNER_ENV, detune: 12, gain: 0.55 },
    ],
  },
};

/** 持續段到第 f 格時的音量（不含釋放）。 */
function held(env, f) {
  if (f < env.a) return (env.peak * (f + 1)) / env.a;
  if (f < env.a + env.d) return env.peak - ((env.peak - env.sus) * (f - env.a + 1)) / env.d;
  const drop = env.fade ? Math.floor((f - env.a - env.d) / env.fade) : 0;
  return Math.max(env.floor, env.sus - drop);
}

const round = (x) => Math.floor(x + 0.5); // 一律四捨五入（Python 的 round 遇 .5 取偶數，釋放會一階兩格一階一格地跳）

/**
 * 每一格的音量（0–15）：前 framesOn 格是起音、衰減、持續，之後是釋放。
 * @param {object} env 音量巨集
 * @param {number} framesOn 音符長度（格）
 * @param {number} framesTotal 要算幾格（含釋放）
 * @returns {number[]}
 */
export function envLevels(env, framesOn, framesTotal) {
  const out = [];
  const last = round(held(env, framesOn - 1));
  for (let f = 0; f < framesTotal; f++) {
    out.push(f < framesOn ? round(held(env, f)) : Math.max(0, last - Math.floor((f - framesOn + 1) / env.rel)));
  }
  return out;
}

/**
 * 這個音一共要幾格：音符本身，加上釋放（降到 0 為止），但不超過同一聲部下一個音開始的地方。
 * @param {object} env
 * @param {number} dur 音符長度（秒）
 * @param {number|null} gap 距離同一聲部下一個音開始幾秒；null＝後面沒有音
 */
export function noteFrames(env, dur, gap) {
  const on = Math.max(1, Math.round(dur * FPS));
  const rel = round(held(env, on - 1)) * env.rel;
  const room = gap == null ? Infinity : Math.max(0, Math.round(gap * FPS) - on);
  return on + Math.min(rel, room);
}

function tagged(real, imag, tag) {
  real.tag = tag; // 給測試辨認是哪一種波形；Web Audio 不看這個屬性
  return { real, imag, tag };
}

/**
 * 占空比 duty 的脈衝波（每個週期由高電位開始）的傅立葉係數，給 createPeriodicWave。
 * 同一個起點、不同寬度：占空比巨集換寬度時兩個振盪器相位一致，不會錯相。
 */
export function pulseWave(duty, n = HARMONICS) {
  const real = new Float32Array(n + 1), imag = new Float32Array(n + 1);
  for (let k = 1; k <= n; k++) {
    real[k] = Math.sin(2 * Math.PI * k * duty) / (k * Math.PI);
    imag[k] = (2 * Math.sin(Math.PI * k * duty) ** 2) / (k * Math.PI);
  }
  return tagged(real, imag, `pulse-${duty}`);
}

/** 32 階、每階 4-bit（15…0…15）的三角波的傅立葉係數。 */
export function triangleWave(n = HARMONICS) {
  const M = 32, N = 32 * M;
  const x = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const s = Math.floor(i / M);
    x[i] = (s < 16 ? 15 - s : s - 16) - 7.5;
  }
  const real = new Float32Array(n + 1), imag = new Float32Array(n + 1);
  for (let k = 1; k <= n; k++) {
    let re = 0, im = 0;
    for (let i = 0; i < N; i++) {
      const a = (2 * Math.PI * k * i) / N;
      re += x[i] * Math.cos(a);
      im += x[i] * Math.sin(a);
    }
    real[k] = (2 * re) / N;
    imag[k] = (2 * im) / N;
  }
  return tagged(real, imag, 'triangle');
}

const waveCache = new WeakMap();
function periodic(c, key, make) {
  let m = waveCache.get(c);
  if (!m) waveCache.set(c, (m = new Map()));
  if (!m.has(key)) {
    const w = make();
    m.set(key, c.createPeriodicWave(w.real, w.imag));
  }
  return m.get(key);
}

function oscillator(c, key, make, freq, detune) {
  const o = c.createOscillator();
  o.setPeriodicWave(periodic(c, key, make));
  o.frequency.value = freq;
  o.detune.value = detune || 0;
  return o;
}

/**
 * 排一個音：建好每一層的振盪器與音量，放進 oscs（呼叫的人在 when 啟動、在回傳的時間停止）。
 * @param {BaseAudioContext} c
 * @param {AudioNode} out 這個音要接到哪裡
 * @param {object} def RETRO 裡的一種樂器
 * @param {number} f 頻率（Hz，已含移調）
 * @param {number} when 開始時間（AudioContext 秒）
 * @param {number} dur 長度（秒，已含速度）
 * @param {number} vel 力度（約 0.5–1）
 * @param {number|null} gap 距離同一聲部下一個音幾秒；null＝後面沒有
 * @param {AudioScheduledSourceNode[]} oscs
 * @returns {number} 什麼時候可以停
 */
export function playNote(c, out, def, f, when, dur, vel, gap, oscs) {
  let stop = when;
  for (const L of def.layers) {
    const g = c.createGain();
    g.connect(out);
    const lf = f * Math.pow(2, L.oct || 0);
    const t0 = when + (L.delay || 0) / FPS;
    const amp = (L.gain ?? 1) * (def.amp ?? 1) * (0.7 + 0.3 * vel);
    if (L.tri) {
      const o = oscillator(c, 'triangle', () => triangleWave(), lf, L.detune);
      o.connect(g);
      oscs.push(o);
      const end = when + dur;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(amp, t0 + DECLICK);
      g.gain.setValueAtTime(amp, end);
      g.gain.linearRampToValueAtTime(0, end + DECLICK);
      stop = Math.max(stop, end + DECLICK);
      continue;
    }
    const tot = noteFrames(L.env, dur, gap);
    const lv = envLevels(L.env, Math.max(1, Math.round(dur * FPS)), tot);
    const duties = [...new Set(L.duty)];
    const gates = {};
    const made = duties.map((d) => {
      const o = oscillator(c, `pulse-${d}`, () => pulseWave(d), lf, L.detune);
      if (duties.length > 1) {
        const gate = c.createGain();
        gate.gain.value = 0;
        o.connect(gate).connect(g);
        gates[d] = gate;
      } else o.connect(g);
      oscs.push(o);
      return o;
    });
    g.gain.setValueAtTime(0, when);
    let prevL = -1, prevD = null;
    for (let fr = 0; fr < tot; fr++) {
      const t = t0 + fr / FPS;
      if (lv[fr] !== prevL) {
        g.gain.setValueAtTime((lv[fr] / 15) * amp, t);
        prevL = lv[fr];
      }
      const d = L.duty[Math.min(fr, L.duty.length - 1)];
      if (duties.length > 1 && d !== prevD) {
        if (prevD !== null) gates[prevD].gain.setValueAtTime(0, t);
        gates[d].gain.setValueAtTime(1, t);
        prevD = d;
      }
    }
    const end = t0 + tot / FPS;
    if (prevL !== 0) g.gain.setValueAtTime(0, end);
    stop = Math.max(stop, end);
    if (L.vib && dur > L.vib.delay) {
      const lfo = c.createOscillator(), vg = c.createGain();
      lfo.frequency.value = L.vib.rate;
      vg.gain.value = 0;
      vg.gain.setValueAtTime(0, when);
      vg.gain.setValueAtTime(L.vib.cents, t0 + L.vib.delay);
      lfo.connect(vg);
      made.forEach((o) => vg.connect(o.detune));
      oscs.push(lfo);
    }
  }
  return stop;
}
