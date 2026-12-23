/**
 * 量一段聲音（左右聲道，Float32Array）：
 *   lufs   整段響度（ITU-R BS.1770-4：K 加權、-70 LUFS 與相對 -10 LU 兩道門檻）
 *   parts  每 5 秒一段的響度，找得出「只有某一段變大或變小」
 *   peak   樣本峰值（dBFS）
 *   full   頂到滿格（0 dBFS，波形被削平）的樣本數
 *   clicks 爆音：波形突然斷開或跳一下的時刻（秒）
 */
const SR = 44100;
const db = x => 10 * Math.log10(Math.max(x, 1e-12));

function biquad(x, [b0, b1, b2, a1, a2]) {
    const y = new Float64Array(x.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
        const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
        x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
    }
    return y;
}

/** BS.1770 的 K 加權：高頻架＋低頻濾掉，係數依取樣率算（44.1 kHz） */
function kWeight(x) {
    const shelf = (() => {
        const f = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196, K = Math.tan(Math.PI * f / SR);
        const Vh = 10 ** (G / 20), Vb = Vh ** 0.4996667741545416, a0 = 1 + K / Q + K * K;
        return [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0];
    })();
    const high = (() => {
        const f = 38.13547087602444, Q = 0.5003270373238773, K = Math.tan(Math.PI * f / SR), a0 = 1 + K / Q + K * K;
        return [1, -2, 1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0];
    })();
    return biquad(biquad(x, shelf), high);
}

const power = (chs, a, b) => { let e = 0; for (const c of chs) for (let i = a; i < b; i++) e += c[i] * c[i]; return e / Math.max(1, b - a); };

function gated(blocks) {
    const l = p => -0.691 + db(p), mean = xs => xs.reduce((m, v) => m + v, 0) / xs.length;
    const loud = blocks.filter(p => l(p) > -70);
    if (!loud.length) return -Infinity;
    const gate = l(mean(loud)) - 10, kept = loud.filter(p => l(p) > gate);
    return l(mean(kept));
}

/**
 * 爆音：波形斷開時，四階差分（去掉平滑的部分，只留突然的變化）會出現一根又細又高的刺。
 * 每 32 個樣本取一次最大值，和前後約 12 毫秒的中位數比：高出 ratio 倍、而且本身夠大才算。
 * 樂器的起音也會讓差分變大，但會持續幾毫秒，中位數跟著變大，所以不會算進來。
 */
export function findClicks(chs, { ratio = 14, floor = 0.004 } = {}) {
    const B = 32, W = 16, out = [];
    for (const x of chs) {
        const n = Math.floor((x.length - 4) / B), m = new Float32Array(n);
        for (let k = 0; k < n; k++) {
            let top = 0;
            for (let i = k * B + 4, e = i + B; i < e; i++) top = Math.max(top, Math.abs(x[i] - 4 * x[i - 1] + 6 * x[i - 2] - 4 * x[i - 3] + x[i - 4]));
            m[k] = top / 6;   // 一階跳動 h 的四階差分最大是 3h，單一樣本的刺 h 是 6h：除以 6 之後單位接近振幅
        }
        for (let k = 0; k < n; k++) {
            if (m[k] < floor) continue;
            const near = [];
            for (let j = Math.max(0, k - W); j <= Math.min(n - 1, k + W); j++) if (Math.abs(j - k) > 1) near.push(m[j]);
            near.sort((a, b) => a - b);
            if (m[k] > ratio * near[near.length >> 1]) out.push(k * B / SR);
        }
    }
    out.sort((a, b) => a - b);
    return out.filter((t, i) => !i || t - out[i - 1] > .01).map(t => +t.toFixed(3));
}

export function measure(chs) {
    const n = chs[0].length, k = chs.map(kWeight), blocks = [], parts = [];
    for (let a = 0, w = Math.round(.4 * SR), h = Math.round(.1 * SR); a + w <= n; a += h) blocks.push(power(k, a, a + w));
    for (let a = 0, w = 5 * SR; a + w / 2 <= n; a += w) parts.push(+(-0.691 + db(power(k, a, Math.min(n, a + w)))).toFixed(1));
    let peak = 0, full = 0;
    for (const c of chs) for (let i = 0; i < n; i++) { const v = Math.abs(c[i]); if (v > peak) peak = v; if (v >= 32766 / 32768) full++; }
    return { secs: +(n / SR).toFixed(2), lufs: +gated(blocks).toFixed(1), parts, peak: +(2 * db(peak)).toFixed(1), full, clicks: findClicks(chs) };
}
