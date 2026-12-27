#!/usr/bin/env python3
"""把 epic-choir（VocalSet 真人疊錄的 SATB 母音合唱，CC BY 4.0）轉成播放器的取樣檔。

用法：python3 epic_choir_to_samples.py <epic-choir 解壓資料夾（含 samples/S…B）> <site/samples 資料夾> [母音,…]
（最後一個參數可只重做某些母音，例如 ee,eh,oh）
需要 ffmpeg（含 rubberband 濾鏡）。

產生的音色組（每個聲部各一套，播放器依聲部自動挑）：
  choir_s／choir_a／choir_t／choir_b      詩班「啊」mf 層
  choir_s_f／… _f                         詩班「啊」f 層（強音時淡入，換成較亮的聲音）
  oo_s／oo_a／oo_t／oo_b                  詩班「嗚」mf 層
                                          （站上的檔再經和聲詩歌本 scripts/bin/hymnal_oo_polish.py 修過；重做後要再跑一次）
  ee_…／eh_…／oh_…                        詩班「伊」「欸」「喔」mf 層：依歌詞母音換聲音時用（2026-12-15）
p 層不帶：量過 p 和 mf 只差 2 kHz 以上約 3–4 dB，播放器用高頻架濾波代替，省下一整層的記憶體。

每個音截掉 SFZ 指定的前 80 ms 空白，保留 LENGTH 秒（之後由播放器在後段循環），結尾 80 ms 淡出。
原檔每全音一個；《彌賽亞》與一般詩歌的音域比原檔寬一點的地方，用 rubberband 移調補上（EXTEND）。

音準：每個原錄音先量中心音高（0.6–4 秒、每 30 ms 一個自相關估計的中位數）。偏離超過 TUNE_TOL 音分的
（多半是 f 層，強唱的抖音較寬，例如女高音 f 層 C5 偏高約 40 音分）順手校回來，mf 和 f 層交疊時才不會互相走音。
移調在基頻 FORMANT_MAX_HZ 以下保留共振峰（聲音不變細）；更高的女高音保留共振峰會把音高估錯（實測 G#5 低了 80 音分），
那裡直接移調。

整段音高拉平（flatten_whole，只做 WHOLE_KEEP 列出的層，目前只有 f 層）：起音拉平之後，再把整個音的音高起伏壓到剩
WHOLE_KEEP。f 層強唱時音高整段晃（每 0.1 秒追蹤，前後兩點最大跳動中位數女高約 177 音分，mf 約 40）。
Vincent 2026-12-21 聽過比較檔後說「處理後比較好」，和聲詩歌本換上這一版並改回用強音層（Bible Study Generator backlog #50）。
量測只小幅改善（女高 177→136、女低 138→126、男高 107→105、男低 82→99）：強唱時幾位歌者各自偏到不同音高，
對整段聲音升降調分不開個別歌者；改善的是整團一起晃的部分。
"""
import re, subprocess, sys, tempfile, wave
from pathlib import Path

import numpy as np
from scipy.signal import resample_poly

LENGTH = 4.6
FADE = 0.08
OFFSET = 3528 / 44100           # 原 SFZ 的 offset
PC = {"C": 0, "Cs": 1, "D": 2, "Ds": 3, "E": 4, "F": 5, "Fs": 6, "G": 7, "Gs": 8, "A": 9, "As": 10, "B": 11}
SETS = [("ah", "mf", "choir_{}"), ("ah", "f", "choir_{}_f"), ("oo", "mf", "oo_{}"),
        ("ee", "mf", "ee_{}"), ("eh", "mf", "eh_{}"), ("oh", "mf", "oh_{}")]
# 補音：每個聲部往外補的 MIDI 音高，從最近的原錄音移過去；相差超過 MAX_SHIFT 個半音就不補（交給播放器移調）
EXTEND = {"S": [58, 80, 82], "A": [54, 56, 58, 78], "T": [46, 68, 70], "B": [42, 44, 64]}
MAX_SHIFT = 4
# 不用的原錄音（2026-12-16，Vincent：「I的部分第一個音是兩個不一樣音高組成」）：疊錄裡有一位歌者唱低了約一個半音，
# 基頻旁 70–250 音分的能量和正中的差不到 3 dB（其他 mf 原錄音都在 -9 dB 以下）。拿掉後由最近的原錄音移過去補。
# 2026-12-16，Vincent：「女低音 啊 D的音色」「第二個音像是由兩個音高組成」：A_ah_mf_D4 開頭 0.6 秒裡有一組歌者
# 低約一個半音再滑上來（277 Hz 對 296 Hz，-12 dB），基頻之間的雜音比旁邊的 C4、E4 高 4–8 dB。也拿掉（原由 C4 移上去補，2026-12-17 起改借女高音，見 BORROW）。
# 2026-12-16，Vincent：「女低音期望還能優化」：A_eh_mf_C4、D4 開頭有一大段從低約兩個半音滑上來，拉平後仍剩兩團音高
# （C4 低 70 音分、D4 高 90 音分各一組，和正中一樣大聲），起音 0.6 秒內離中心 70–250 音分的能量比中心多 8–13 dB，
# 旁邊的 As3、E4 在 +1、-4 dB。拿掉（原由 As3、E4 移過去補，2026-12-17 起改借女高音，見 BORROW）。
SKIP = {("A", "ee", "mf"): ["As3"], ("A", "oh", "mf"): ["As3"], ("A", "ah", "mf"): ["D4"], ("A", "eh", "mf"): ["C4", "D4"],
        ("S", "ah", "mf"): ["C4", "D4"], ("S", "eh", "mf"): ["C4", "D4"], ("S", "oh", "mf"): ["D4"], ("S", "oo", "mf"): ["C4", "D4"]}
# 借別聲部的錄音補（2026-12-17，Vincent：「這幾個音用女高音降低頻率（原來聲音還是不理想）測試一下」「母音E的c音也是有兩個聲音」
# 「換成女高音」）：由女低音自己的鄰鍵移過去的啊 D4、欸 C4、欸 D4 仍聽得出兩個音高（欸 C4 由 As3 移上，0.3–0.6 秒有三團），
# 女高音 C4 原錄音開頭也有兩團。女高音 E4 全程只有一個音高，降 2、4 個半音補上（共鳴位置保留，見 encode 的 formant）。
BORROW = {("A", "ah", "mf"): {62: ("S", "E4")}, ("A", "eh", "mf"): {60: ("S", "E4"), 62: ("S", "E4")},
          # 女高音低音區（2026-12-22，Vincent：和聲詩歌本 704「女聲音色Re跟其他音做個比較，會明顯不同」「有點像哇哇音」）：
          # C4、D4 原錄音起頭音高沒對齊，「啊」還由暗慢慢打開（亮度重心升 7–13 個半音，E4 以上約 1）。第二組歌手唱一個音時
          # 借下一個鍵，所以相鄰兩鍵取自不同的錄音，疊起來才不會互相抵消。欸 58 照舊由 C4 移（替代的都更差）
          ("S", "ah", "mf"): {58: ("A", "E4"), 60: ("S", "E4"), 62: ("S", "Fs4")},
          ("S", "eh", "mf"): {58: ("S", "C4"), 60: ("S", "E4"), 62: ("S", "Fs4")},
          ("S", "oh", "mf"): {62: ("S", "Fs4")},
          ("S", "oo", "mf"): {58: ("S", "E4"), 60: ("A", "E4"), 62: ("S", "Fs4")}}
BORROW_MAX = 6           # 借來的錄音最多移幾個半音（保留共鳴；一般補音仍是 MAX_SHIFT）
# 男低音往下補（2026-12-24）：原錄音最低 A#2，EXTEND 補到 F#2（42）。詩歌往下移調時低音會到 E2 以下：以前 37–41 由 42 直接放慢
# （共鳴跟著變低、聲音發悶），36 以下整個跳高八度，跟著練的人會學錯。四個鍵由最低的兩個錄音移下來並保留共鳴；相鄰兩鍵取自
# 不同的錄音，第二組歌手借鄰鍵時疊起來才不會互相抵消（42、44 都由 A#2 移）。{音高: 原錄音}
LOW = {"B": {40: "C3", 38: "As2", 36: "C3", 34: "As2"}}
# 移下來的音再用等化把共鳴曲線對到 E4、F#4、G#4 的平均（2026-12-22，Vincent：「#704第三個音需要優化」，就是啊的 Do）：
# 移 4–6 個半音後曲線差 4–5 dB，對完約 1.3 dB。{音高: [(Hz, dB)…]}
EQ = {("S", "ah", "mf"): {
    58: [(250, -7.2), (400, -2.8), (550, 0.2), (750, -0.3), (1000, 4.4), (1300, 8.5), (1700, 0.8), (2300, -10), (3000, 2.1), (3800, 10), (4800, 1.6)],
    60: [(250, -4.3), (400, -4), (550, -1.4), (750, 0.4), (1000, 2.2), (1300, 5.2), (1700, 5.4), (2300, -6.3), (3000, -1.2), (3800, 7.9), (4800, 5.5)]}}
TUNE_TOL = 10            # 音分
# 起音滑音拉平（flatten_onset）：SCOOP_UNTIL 秒內最後一次偏離中心 SCOOP_TOL 音分以上之前都拉回；最多拉 SCOOP_MAX 音分
SCOOP_TOL = 25
SCOOP_UNTIL = 0.8
SCOOP_RAMP = 0.08
SCOOP_MAX = 450
SCOOP_VOICED = 0.5
FORMANT_MAX_HZ = 500
# 音量拉平（flatten_level）：起音 LEVEL_ATTACK 秒內升到整段的中位數音量，之後慢的起伏壓掉 LEVEL_AMOUNT
LEVEL_ATTACK = 0.12
LEVEL_FLOOR_DB = 20
LEVEL_AMOUNT = 0.8
LEVEL_SLOW = 0.3
LEVEL_FAST = 0.12
LEVEL_SPLIT = (0.5, 0.8)
LEVEL_MAX_UP = 12
LEVEL_MAX_DOWN = 6
# 整段音高拉平（flatten_whole）：哪幾層做、起伏保留多少；量到的音高曲線先在 WHOLE_SMOOTH 秒內平滑
WHOLE_KEEP = {"f": 0.25}
WHOLE_SMOOTH = 0.02


def midi(name):
    m = re.fullmatch(r"([A-G]s?)(\d)", name)
    return 12 * (int(m.group(2)) + 1) + PC[m.group(1)]


def decode(src: Path, sr=48000):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(src), "-af", f"atrim=start={OFFSET:.5f}", "-f", "f32le",
                          "-ac", "1", "-ar", str(sr), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)


def centre_cents(src: Path, key: int, sr=48000):
    """錄音的中心音高相對於 key 的音分（各窗自相關估計的中位數）。"""
    d = decode(src, sr)
    period = sr / (440 * 2 ** ((key - 69) / 12))
    n = int(0.06 * sr)
    lags = np.arange(int(period / 1.12), int(period * 1.12) + 1)
    est = []
    for st in range(int(0.6 * sr), min(len(d) - n - lags[-1], int(4 * sr)), int(0.03 * sr)):
        x = d[st:st + n] - d[st:st + n].mean()
        r = np.array([np.dot(x[:n - l], x[l:]) / np.sqrt(np.dot(x[:n - l], x[:n - l]) * np.dot(x[l:], x[l:]) + 1e-12)
                      for l in lags])
        i = int(r.argmax())
        if r[i] < 0.5:
            continue
        off = 0.5 * (r[i - 1] - r[i + 1]) / (r[i - 1] - 2 * r[i] + r[i + 1]) if 0 < i < len(r) - 1 else 0
        est.append(1200 * np.log2(period / (lags[i] + off)))
    return float(np.median(est)) if est else 0.0


def onset_cents(d: np.ndarray, sr: int, key: int, centre: float, upto=1.0, hop=0.005, win=0.04):
    """起音段每 hop 秒的音高（相對於錄音中心音高的音分）；不夠週期性的窗是 nan。"""
    period = sr / (440 * 2 ** ((key - 69) / 12) * 2 ** (centre / 1200))
    n = int(win * sr)
    lags = np.arange(int(period / 1.2), int(period * 1.35) + 1)
    out = []
    for st in range(0, min(len(d) - n - lags[-1], int(upto * sr)), int(hop * sr)):
        x = d[st:st + n] - d[st:st + n].mean()
        if np.sqrt((x * x).mean()) < 1e-4:
            out.append(np.nan); continue
        r = np.array([np.dot(x[:n - l], x[l:]) / np.sqrt(np.dot(x[:n - l], x[:n - l]) * np.dot(x[l:], x[l:]) + 1e-12)
                      for l in lags])
        i = int(r.argmax())
        if r[i] < SCOOP_VOICED or not 0 < i < len(r) - 1:
            out.append(np.nan); continue
        off = 0.5 * (r[i - 1] - r[i + 1]) / (r[i - 1] - 2 * r[i] + r[i + 1])
        out.append(1200 * np.log2(period / (lags[i] + off)))
    return np.array(out), hop


def decode_stereo(src: Path, sr=48000):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(src), "-af", f"atrim=start={OFFSET:.5f}", "-f", "f32le",
                          "-ac", "2", "-ar", str(sr), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float).reshape(-1, 2)


def flatten_onset(st: np.ndarray, key: int, centre: float, sr=48000):
    """把起音的滑音（從下面滑上來，男聲常到 2–3 個半音、0.3–0.5 秒）拉平到錄音的中心音高，母音與起音照舊。

    Vincent 2026-12-15：「詩班低音音準滑音效果太多，像是走音」。每個音一開始都從低一兩個半音滑上來，
    快一點的音還沒滑到就換下一個音。做法：量起音段的音高，滑到中心音高（±SCOOP_TOL 音分）
    之前（SCOOP_UNTIL 秒內最後一次偏離），依每一刻差多少把播放速度反向調回；之後 SCOOP_RAMP 秒內回到原速，後段的抖音不動。
    回傳拉平後的立體聲陣列；起音本來就準的回傳 None。"""
    dev, hop = onset_cents(st.mean(axis=1), sr, key, centre)
    ok = ~np.isnan(dev)
    if ok.sum() < 5:
        return None
    # 唱穩：SCOOP_UNTIL 秒內最後一個偏離中心超過 SCOOP_TOL 的窗之後（有的錄音先滑上來、又掉下去再上來）
    bad = np.where(ok & (np.abs(np.nan_to_num(dev)) > SCOOP_TOL))[0]
    bad = bad[bad * hop < SCOOP_UNTIL]
    if len(bad) == 0 or bad[-1] * hop < 0.03:
        return None
    settle = min(int(bad[-1]) + 1, len(dev) - 1)
    t = np.arange(len(dev)) * hop
    idx = np.where(ok[:settle + 1])[0]
    if len(idx) == 0:
        return None
    pre = np.interp(t[:settle + 1], t[idx], dev[idx])          # 未量到的窗用前後補（起音前段沿用第一個量到的值）
    corr = np.zeros(len(t) + int(SCOOP_RAMP / hop) + 2)
    corr[:settle + 1] = -np.clip(pre, -SCOOP_MAX, SCOOP_MAX)
    ramp = int(SCOOP_RAMP / hop)
    corr[settle + 1:settle + 1 + ramp] = corr[settle] * np.linspace(1, 0, ramp + 1)[1:]
    k = max(1, int(0.025 / hop))
    corr = np.convolve(np.pad(corr, (k, k), mode="edge"), np.ones(2 * k + 1) / (2 * k + 1), mode="same")[k:-k]
    tc = np.arange(len(corr)) * hop + hop / 2
    pos = np.arange(len(st), dtype=float)
    for _ in range(4):  # 速度要照原錄音的時間點取（拉慢的地方輸出會落後），反覆幾次就收斂
        rate = 2 ** (np.interp(pos / sr, tc, corr, right=0.0) / 1200)
        pos = np.concatenate([[0.0], np.cumsum(rate)[:-1]])
    pos = pos[pos <= len(st) - 1]
    up = 4
    hi = resample_poly(st, up, 1, axis=0)
    return np.stack([np.interp(pos * up, np.arange(len(hi)), hi[:, c]) for c in range(2)], axis=1)


def flatten_whole(st: np.ndarray, key: int, centre: float, keep: float, sr=48000):
    """整個音的音高起伏壓到剩 keep（相對於錄音的中心音高），做法與 flatten_onset 相同（依每一刻差多少反向調播放速度）。
    量不到音高的窗用前後補；量到的窗太少就原樣回傳。"""
    dev, hop = onset_cents(st.mean(axis=1), sr, key, centre, upto=LENGTH + 0.3)
    ok = ~np.isnan(dev)
    if ok.sum() < 20:
        return st
    t = np.arange(len(dev)) * hop
    dev = np.interp(t, t[ok], dev[ok])
    k = max(1, int(WHOLE_SMOOTH / hop))
    dev = np.convolve(np.pad(dev, (k, k), mode="edge"), np.ones(2 * k + 1) / (2 * k + 1), mode="same")[k:-k]
    corr = -np.clip(dev * (1 - keep), -SCOOP_MAX, SCOOP_MAX)
    tc = t + hop / 2
    pos = np.arange(len(st), dtype=float)
    for _ in range(4):
        rate = 2 ** (np.interp(pos / sr, tc, corr, right=0.0) / 1200)
        pos = np.concatenate([[0.0], np.cumsum(rate)[:-1]])
    pos = pos[pos <= len(st) - 1]
    up = 4
    hi = resample_poly(st, up, 1, axis=0)
    return np.stack([np.interp(pos * up, np.arange(len(hi)), hi[:, c]) for c in range(2)], axis=1)


def straighten(st: np.ndarray, key: int, centre: float, layer: str):
    """起音滑音拉平，WHOLE_KEEP 有列的層再做整段音高拉平。回傳 (處理後的立體聲, 起音有沒有拉平)。"""
    y = flatten_onset(st, key, centre)
    out = st if y is None else y
    if layer in WHOLE_KEEP:
        out = flatten_whole(out, key, centre, WHOLE_KEEP[layer])
    return out, y is not None


def level_db(m: np.ndarray, sr: int, smooth: float, hop=0.01):
    """每 hop 秒的音量（dB），先 30 ms 窗 RMS，再在 smooth 秒內平均。"""
    h, n = int(hop * sr), int(0.03 * sr)
    e = np.array([np.sqrt((m[i:i + n] ** 2).mean() + 1e-12) for i in range(0, max(1, len(m) - n), h)])
    k = max(1, int(smooth / hop / 2))
    d = 20 * np.log10(e)
    return np.convolve(np.pad(d, (k, k), mode="edge"), np.ones(2 * k + 1) / (2 * k + 1), mode="same")[k:-k], hop


def flatten_level(st: np.ndarray, sr=48000):
    """把音量的慢起伏拉平：起音 LEVEL_ATTACK 秒內升到整段的中位數音量，之後忽大忽小的起伏壓掉 LEVEL_AMOUNT。

    Vincent 2026-12-15：「音量呼大呼小」。epic-choir 每個音要 0.3–0.6 秒才從 -15～-25 dB 慢慢漲到全音量，
    唱到一半還會一陣大一陣小（±3 dB）；詩歌一拍一個音，每個音都在漲，聽起來就是一呼一吸。
    抖音（每秒 5–6 次）比平滑窗快，不受影響。"""
    m = st.mean(axis=1)
    slow, hop = level_db(m, sr, LEVEL_SLOW)
    fast, _ = level_db(m, sr, LEVEL_FAST)
    t = np.arange(len(slow)) * hop
    body = (t >= 0.6) & (t <= LENGTH - 0.2)
    target = float(np.median(slow[body])) if body.any() else float(np.median(slow))
    want = target - LEVEL_FLOOR_DB * np.clip(1 - t / LEVEL_ATTACK, 0, 1)
    g_att = want - fast                                      # 起音：照「應有的上升曲線」補
    g_body = LEVEL_AMOUNT * (target - slow)                  # 之後：壓掉慢起伏
    a, b = LEVEL_SPLIT
    w = np.clip((t - a) / (b - a), 0, 1)
    g = np.clip((1 - w) * g_att + w * g_body, -LEVEL_MAX_DOWN, LEVEL_MAX_UP)
    k = max(1, int(0.04 / hop))
    g = np.convolve(np.pad(g, (k, k), mode="edge"), np.ones(2 * k + 1) / (2 * k + 1), mode="same")[k:-k]
    gs = 10 ** (np.interp(np.arange(len(st)) / sr, t + 0.015, g) / 20)
    return st * gs[:, None]


def write_wav(y: np.ndarray, tmp: Path, sr=48000):
    pcm = (np.clip(y, -1, 1) * 32767).astype("<i2")
    with wave.open(str(tmp), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm.tobytes())
    return tmp


def encode(src: Path, dst: Path, shift=0.0, target=60, offset=OFFSET, eq=None):
    af = [f"atrim=start={offset:.5f}", "asetpts=PTS-STARTPTS"]
    if abs(shift) > 1e-3:
        formant = ":formant=preserved" if 440 * 2 ** ((target - 69) / 12) < FORMANT_MAX_HZ else ""
        af.append(f"rubberband=pitch={2 ** (shift / 12):.6f}{formant}:pitchq=quality:transients=smooth")
    if eq:
        pts = [(0, 0), (150, eq[0][1]), *eq, (7000, eq[-1][1] / 2), (20000, 0)]
        af.append("firequalizer=gain_entry='" + ";".join(f"entry({f},{g})" for f, g in pts) + "':zero_phase=on")
    af += [f"atrim=end={LENGTH}", f"afade=t=out:st={LENGTH - FADE}:d={FADE}"]
    dst.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-af", ",".join(af), "-ar", "44100", "-ac", "2",
                    "-c:a", "libmp3lame", "-q:a", "4", str(dst)], check=True)


def main(epic: Path, out: Path, only=None):
    n = 0
    tmpdir = tempfile.mkdtemp(prefix="epic-choir-")
    for sec in "SATB":
        for vowel, layer, pattern in SETS:
            if only and vowel not in only:
                continue
            name = pattern.format(sec.lower())
            have = {}
            for f in sorted((epic / "samples" / sec).glob(f"{sec}_{vowel}_{layer}_*.wav")):
                have[midi(f.stem.rsplit("_", 1)[1])] = f
            for nm in SKIP.get((sec, vowel, layer), []):
                have.pop(midi(nm), None)
            assert len(have) >= 8, (sec, vowel, layer, len(have))   # 女低音 eh 拿掉兩個後剩 8 個，每鍵離原錄音仍不超過兩個半音
            fix, src, flat = {}, {}, []
            for k, f in have.items():
                c = centre_cents(f, k)
                fix[k] = -c / 100 if abs(c) > TUNE_TOL else 0.0
                y, onset = straighten(decode_stereo(f), k, c, layer)
                if onset:
                    flat.append(k)
                src[k] = (write_wav(flatten_level(y), Path(tmpdir) / f"{name}-{k}.wav"), 0.0)
                encode(src[k][0], out / name / f"{k}.mp3", fix[k], k, src[k][1]); n += 1
            added = []
            # 補音：音域外加的鍵，和 SKIP 拿掉的原錄音（不補的話那個鍵就沒有檔）
            for k in sorted(set(EXTEND[sec]) | {midi(nm) for nm in SKIP.get((sec, vowel, layer), [])}):
                if k in have:
                    continue
                if k in BORROW.get((sec, vowel, layer), {}):
                    osec, onm = BORROW[(sec, vowel, layer)][k]
                    f = epic / "samples" / osec / f"{osec}_{vowel}_{layer}_{onm}.wav"
                    ok = midi(onm)
                    assert abs(k - ok) <= BORROW_MAX, (sec, vowel, k, onm)
                    c = centre_cents(f, ok)
                    fx = -c / 100 if abs(c) > TUNE_TOL else 0.0
                    y, _ = straighten(decode_stereo(f), ok, c, layer)
                    w = write_wav(flatten_level(y), Path(tmpdir) / f"{name}-{k}-{osec}.wav")
                    encode(w, out / name / f"{k}.mp3", k - ok + fx, k, eq=EQ.get((sec, vowel, layer), {}).get(k)); n += 1
                    added.append(f"{k}←{osec}{onm}")
                    continue
                frm = min(have, key=lambda x: (abs(x - k), x))
                if abs(k - frm) <= MAX_SHIFT:
                    encode(src[frm][0], out / name / f"{k}.mp3", k - frm + fix[frm], k, src[frm][1]); n += 1
                    added.append(k)
            for k, onm in LOW.get(sec, {}).items():
                frm = midi(onm)
                encode(src[frm][0], out / name / f"{k}.mp3", k - frm + fix[frm], k, src[frm][1]); n += 1
                added.append(f"{k}←{onm}")
            tuned = {k: round(-v * 100) for k, v in fix.items() if v}
            print(name, "原錄音", sorted(have), "補", added, "校音（音分）", tuned, "拉平起音滑音", sorted(flat),
                  f"整段音高拉平（留 {WHOLE_KEEP[layer]:.0%}）" if layer in WHOLE_KEEP else "", "（音量全部拉平）")
    print(f"ok: {n} 個檔")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]), set(sys.argv[3].split(",")) if len(sys.argv) > 3 else None)
