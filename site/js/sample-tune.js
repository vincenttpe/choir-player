/* 詩歌本取樣音色（FluidR3_GM，15 種各一套）的解碼後校正：純函式，不碰 Web Audio，方便測試。

   量測（2026-11-17，85 個鋼琴取樣）找到兩個聽得出來的問題：
   1. 每個檔開頭有 24–74 ms 不等的空白（MP3 編碼填補＋錄音前靜音），同一時間開播的
      和弦會差到 50 ms。各瀏覽器解碼器的填補也不一樣，所以在解碼「之後」量，不改檔案。
   2. 個別鍵音量跳動（A5 比鄰音小約 8 dB）。拉回「鄰近幾鍵的中位數」，保留高音較弱的
      自然走勢——不是把每個鍵壓成一樣大。

   3. 換音色庫時整套響度不同（FluidR3 鋼琴比原本整套小約 18 dB）。整套的中位數響度
      對齊 REFERENCE_LEVEL_DB，各音色之間、取樣與合成備援之間音量才配得起來。

   4. 長音樂器（風琴、詩班、弦樂、管樂）每個音只有 3.13 秒、結尾直接停，詩歌的結尾長音
      常常更長：在後段找一段能無縫接回去的區段循環播放（findLoop）。

   換音色庫（scripts/bin/soundfont_to_samples.py）後同樣適用。 */

/** 起音前保留的秒數：留住錘擊的最前緣，不切掉起音。 */
export const ONSET_PREROLL_SEC = 0.003;
/** 起音門檻：峰值的這個比例以上才算開始發聲。 */
export const ONSET_THRESHOLD = 0.03;
/** 量音量的窗長（從起音點起算）。 */
export const RMS_WINDOW_SEC = 0.3;
/** 音量平滑：先取左右各 MEDIAN_RADIUS 鍵的中位數（壓掉單鍵偏差，如原本那套的 A5），
    再取左右各 SMOOTH_RADIUS 鍵的平均（壓掉多重取樣成段的落差：FluidR3 鋼琴 95–104 整段小 12.8 dB）。
    2026-11-18 用 15 種 FluidR3 音色實測：相鄰最大落差都在 1.4 dB 內（原本最差 12.7 dB），
    高低音走勢差 0.6 dB 內。只取鄰鍵中位數（半徑 3 或 5）修不到超過半徑的整段。 */
export const MEDIAN_RADIUS = 2;
export const SMOOTH_RADIUS = 8;
/** RMS 低於這個值的取樣當成沒有聲音：FluidR3 的長音樂器在 97–108（薩克斯風 85–108）是空的。 */
export const SILENT_RMS = 1e-5;
/** 單鍵增益上限（dB，正負對稱）。 */
export const MAX_GAIN_DB = 12;
/** 整套取樣的參考響度（起音後 RMS 的中位數，dB）：原本那套鋼琴取樣的值，
    詩歌本其他樂器的音量是照它調的。 */
export const REFERENCE_LEVEL_DB = -13.6;
/** 整套增益上限（dB，正負對稱）。 */
export const MAX_BANK_GAIN_DB = 24;

/**
 * 量一個取樣：起音點（秒，已扣前置）與起音後一段的 RMS。
 * @param {Float32Array} data 單聲道樣本
 * @param {number} sampleRate
 * @returns {{offset:number, rms:number}}
 */
export function measureSample(data, sampleRate) {
  let peak = 0;
  for (let i = 0; i < data.length; i++) {
    const a = Math.abs(data[i]);
    if (a > peak) peak = a;
  }
  if (peak === 0) return { offset: 0, rms: 0 };
  const thr = peak * ONSET_THRESHOLD;
  let onset = 0;
  while (onset < data.length && Math.abs(data[onset]) < thr) onset++;
  const end = Math.min(data.length, onset + Math.round(RMS_WINDOW_SEC * sampleRate));
  let sum = 0;
  for (let i = onset; i < end; i++) sum += data[i] * data[i];
  const rms = end > onset ? Math.sqrt(sum / (end - onset)) : 0;
  const offset = Math.max(0, onset / sampleRate - ONSET_PREROLL_SEC);
  return { offset, rms };
}

const toDb = (x) => 20 * Math.log10(x);

function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * 每個鍵的增益（線性倍數）：把各鍵拉到平滑後的音量曲線上（見 MEDIAN_RADIUS／SMOOTH_RADIUS）。
 * 靜音的鍵（SILENT_RMS 以下）不參與、增益 1。
 * @param {Record<string|number, number>} levels 鍵（MIDI 編號）→ RMS
 * @returns {Record<number, number>}
 */
export function levelGains(levels) {
  const db = new Map();
  for (const [k, rms] of Object.entries(levels)) if (rms > SILENT_RMS) db.set(Number(k), toDb(rms));
  const near = (map, k, r) => {
    const out = [];
    for (let j = k - r; j <= k + r; j++) if (map.has(j)) out.push(map.get(j));
    return out;
  };
  const m1 = new Map([...db.keys()].map((k) => [k, median(near(db, k, MEDIAN_RADIUS))]));
  const out = {};
  for (const k of Object.keys(levels).map(Number)) {
    if (!db.has(k)) {
      out[k] = 1;
      continue;
    }
    const w = near(m1, k, SMOOTH_RADIUS);
    const target = w.reduce((a, b) => a + b, 0) / w.length;
    const g = Math.max(-MAX_GAIN_DB, Math.min(MAX_GAIN_DB, target - db.get(k)));
    out[k] = Math.pow(10, g / 20);
  }
  return out;
}

/**
 * 整套取樣的增益（線性倍數）：把各鍵 RMS 的中位數拉到 REFERENCE_LEVEL_DB。
 * @param {Record<string|number, number>} levels 鍵（MIDI 編號）→ RMS
 * @returns {number}
 */
export function bankGain(levels) {
  const db = Object.values(levels).filter((r) => r > SILENT_RMS).map(toDb);
  if (!db.length) return 1;
  const g = Math.max(-MAX_BANK_GAIN_DB, Math.min(MAX_BANK_GAIN_DB, REFERENCE_LEVEL_DB - median(db)));
  return Math.pow(10, g / 20);
}

/** 循環起點最早的位置（秒）：避開起音那一段，只循環穩定的部分。 */
export const LOOP_MIN_START_SEC = 0.5;
/** 循環區段長度範圍（秒）：太短聽得出規律的重複，FluidR3 的長音有 3–6 dB 的合唱起伏。 */
export const LOOP_MIN_LEN_SEC = 0.8;
export const LOOP_MAX_LEN_SEC = 1.6;
/** 循環終點離檔尾的距離（秒）：留給比對窗與 MP3 解碼尾端。 */
const LOOP_END_MARGIN_SEC = 0.1;
/** 比對跳點兩邊波形的窗長（樣本數）。 */
const LOOP_WINDOW = 256;

function upwardCrossings(data, from, to) {
  const out = [];
  for (let i = Math.max(1, from); i < to; i++) if (data[i - 1] < 0 && data[i] >= 0) out.push(i);
  return out;
}

/**
 * 長音取樣的循環區段：播到 end 時跳回 start，兩邊的波形要接得上。
 * 終點取檔尾前一點、由負轉正的位置；起點在終點前 0.8–1.6 秒的由負轉正位置裡，
 * 挑「從 start 起的一小段」最像「從 end 起的一小段」的那一個。
 * @param {Float32Array} data 單聲道樣本（立體聲先混成單聲道）
 * @param {number} sampleRate
 * @returns {{start:number, end:number, err:number}|null} 秒；太短或靜音時 null
 */
export function findLoop(data, sampleRate) {
  const sr = sampleRate;
  const minStart = Math.round(LOOP_MIN_START_SEC * sr);
  const target = data.length - Math.round(LOOP_END_MARGIN_SEC * sr);
  if (target - Math.round(LOOP_MIN_LEN_SEC * sr) < minStart) return null;
  let peak = 0;
  for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  if (peak === 0) return null;

  const endCands = upwardCrossings(data, target - Math.round(0.05 * sr), target + 1);
  const e = endCands.length ? endCands[endCands.length - 1] : target;
  const lo = Math.max(minStart, e - Math.round(LOOP_MAX_LEN_SEC * sr));
  const hi = e - Math.round(LOOP_MIN_LEN_SEC * sr);
  let cands = upwardCrossings(data, lo, hi + 1);
  if (!cands.length) cands = Array.from({ length: Math.floor((hi - lo) / 4) + 1 }, (_, i) => lo + i * 4);

  const W = Math.min(LOOP_WINDOW, data.length - e);
  let best = null;
  for (const s of cands) {
    let d = 0, en = 0;
    for (let j = 0; j < W; j++) {
      const a = data[s + j], b = data[e + j];
      d += (a - b) * (a - b);
      en += a * a + b * b;
    }
    const err = en > 0 ? d / en : 1;
    if (!best || err < best.err) best = { s, err };
  }
  return best ? { start: best.s / sr, end: e / sr, err: best.err } : null;
}

/**
 * 拆開一種音色的打包（GET /api/v1/hymnal/samples/{inst}，web/routers/hymnal.py 的 pack_sample_set）：
 * 'BSGS' + 標頭長度（uint32 LE）+ 標頭 JSON {keys, sizes} + 依序串接的 MP3。
 * 一種音色一個請求：逐檔抓 85 個會撞 GET 速率上限。格式不對就丟錯，呼叫端改用合成音。
 * @param {ArrayBuffer} buf
 * @returns {Record<string, ArrayBuffer>} 鍵（MIDI 編號）→ 那個音的 MP3（各自獨立的 ArrayBuffer）
 */
export function unpackSampleSet(buf) {
  const u = new Uint8Array(buf);
  if (u.length < 8 || String.fromCharCode(u[0], u[1], u[2], u[3]) !== 'BSGS') throw new Error('不是取樣打包檔');
  const n = new DataView(buf).getUint32(4, true);
  if (8 + n > u.length) throw new Error('取樣打包檔標頭不完整');
  const head = JSON.parse(new TextDecoder().decode(u.subarray(8, 8 + n)));
  if (!Array.isArray(head.keys) || !Array.isArray(head.sizes) || head.keys.length !== head.sizes.length) {
    throw new Error('取樣打包檔標頭格式不對');
  }
  const out = {};
  let pos = 8 + n;
  head.keys.forEach((k, i) => {
    const size = head.sizes[i];
    if (!(size >= 0) || pos + size > u.length) throw new Error('取樣打包檔被截斷');
    out[k] = buf.slice(pos, pos + size); // decodeAudioData 會接管（detach）傳進去的 buffer，各自一份
    pos += size;
  });
  if (pos !== u.length) throw new Error('取樣打包檔長度不符');
  return out;
}

/** 循環交叉淡化的長度（秒）。 */
export const LOOP_FADE_SEC = 0.1;
/** 循環終點後面補幾格（見 loopCrossfade）。 */
export const LOOP_GUARD = 2;

/**
 * 循環的交叉淡化：循環終點前 LOOP_FADE_SEC 秒，漸漸混入「循環起點前同樣長度」那一段，
 * 播到終點跳回起點時兩邊自然接上。合奏類音色（風琴、弦樂、銅管、詩班）波形不會重複，
 * 只靠 findLoop 找相似接點接不上。兩段相關性高（單一樂器的穩定長音）用線性淡化，
 * 否則用等功率淡化——相關的兩段用等功率會在中段鼓起約 3 dB。不改原陣列。
 *
 * 終點後面再補 LOOP_GUARD 格，內容是循環起點的頭幾格：Safari（WebKit）移調播放時要在兩格之間內插，走到終點前
 * 最後一格會去讀終點那一格，而不是跳回起點那一格。那裡原本是沒淡化過的錄音，和起點接不上，每繞一圈就「啪」一聲
 * （2026-12-26，Vincent 在 iPhone 上聽 C01、C03、C08「有鞭炮聲」；Chromium 會跳回起點，所以電腦上聽不到）。
 * @param {Float32Array} data 一個聲道的樣本
 * @param {number} sampleRate
 * @param {{start:number, end:number}} loop findLoop 的結果（秒）
 * @returns {{at:number, tail:Float32Array}} 把 tail 寫到 data[at…] 即可（終點在 tail 倒數第 LOOP_GUARD 格）
 */
export function loopCrossfade(data, sampleRate, loop) {
  const s = Math.round(loop.start * sampleRate), e = Math.round(loop.end * sampleRate);
  const n = Math.min(Math.round(LOOP_FADE_SEC * sampleRate), s, e - s);
  const at = e - n;
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < n; i++) {
    const a = data[at + i], b = data[s - n + i];
    ab += a * b; aa += a * a; bb += b * b;
  }
  const r = aa > 0 && bb > 0 ? ab / Math.sqrt(aa * bb) : 0;
  const tail = new Float32Array(n + Math.min(LOOP_GUARD, data.length - e));
  for (let i = 0; i < n; i++) {
    const w = (i + 1) / n;
    const [ga, gb] = r > 0.6 ? [1 - w, w] : [Math.cos((w * Math.PI) / 2), Math.sin((w * Math.PI) / 2)];
    tail[i] = data[at + i] * ga + data[s - n + i] * gb;
  }
  for (let i = n; i < tail.length; i++) tail[i] = data[s + i - n];
  return { at, tail };
}

/** 左右差（side）最多跟左右和（mid）一樣大（能量比 1，左右各自比單聲道大 3 dB）。 */
export const MAX_SIDE_RATIO = 1;
/** 量左右差的長度（秒，從起音點起算）。 */
export const SIDE_WINDOW_SEC = 1.5;

/**
 * 左右聲道波形大多相反的錄音，要把左右差縮到多少（1＝不用動）。
 * 響度校正（measureSample）量的是左右平均成的單聲道：左右相反的鍵平均後互相抵消，會被當成小聲而放大，
 * 用耳機或立體聲喇叭聽就突然大一截（2026-12-26 量測：鋼琴 C5 比前後的鍵大 4–7 dB）。
 * 縮小左右差、不動左右和，立體聲的音量就跟得上單聲道量到的；單聲道喇叭聽到的完全不變。
 * @param {Float32Array} left
 * @param {Float32Array} right
 * @param {number} sampleRate
 * @param {number} offset 起音點（秒）
 * @returns {number} 左右差要乘的倍數（0–1）
 */
export function sideWidth(left, right, sampleRate, offset) {
  const a = Math.round(offset * sampleRate);
  const z = Math.min(left.length, a + Math.round(SIDE_WINDOW_SEC * sampleRate));
  let mid = 0, side = 0;
  for (let i = a; i < z; i++) {
    const m = left[i] + right[i], d = left[i] - right[i];
    mid += m * m;
    side += d * d;
  }
  return mid > 0 && side > mid * MAX_SIDE_RATIO ? Math.sqrt((mid * MAX_SIDE_RATIO) / side) : 1;
}
