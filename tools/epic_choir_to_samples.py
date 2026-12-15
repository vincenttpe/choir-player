#!/usr/bin/env python3
"""把 epic-choir（VocalSet 真人疊錄的 SATB 母音合唱，CC BY 4.0）轉成播放器的取樣檔。

用法：python3 epic_choir_to_samples.py <epic-choir 解壓資料夾（含 samples/S…B）> <site/samples 資料夾>
需要 ffmpeg（含 rubberband 濾鏡）。

產生的音色組（每個聲部各一套，播放器依聲部自動挑）：
  choir_s／choir_a／choir_t／choir_b      詩班「啊」mf 層
  choir_s_f／… _f                         詩班「啊」f 層（強音時淡入，換成較亮的聲音）
  oo_s／oo_a／oo_t／oo_b                  詩班「嗚」mf 層
p 層不帶：量過 p 和 mf 只差 2 kHz 以上約 3–4 dB，播放器用高頻架濾波代替，省下一整層的記憶體。

每個音截掉 SFZ 指定的前 80 ms 空白，保留 LENGTH 秒（之後由播放器在後段循環），結尾 80 ms 淡出。
原檔每全音一個；《彌賽亞》與一般詩歌的音域比原檔寬一點的地方，用 rubberband 移調補上（EXTEND）。

音準：每個原錄音先量中心音高（0.6–4 秒、每 30 ms 一個自相關估計的中位數）。偏離超過 TUNE_TOL 音分的
（多半是 f 層，強唱的抖音較寬，例如女高音 f 層 C5 偏高約 40 音分）順手校回來，mf 和 f 層交疊時才不會互相走音。
移調在基頻 FORMANT_MAX_HZ 以下保留共振峰（聲音不變細）；更高的女高音保留共振峰會把音高估錯（實測 G#5 低了 80 音分），
那裡直接移調。
"""
import re, subprocess, sys
from pathlib import Path

import numpy as np

LENGTH = 4.6
FADE = 0.08
OFFSET = 3528 / 44100           # 原 SFZ 的 offset
PC = {"C": 0, "Cs": 1, "D": 2, "Ds": 3, "E": 4, "F": 5, "Fs": 6, "G": 7, "Gs": 8, "A": 9, "As": 10, "B": 11}
SETS = [("ah", "mf", "choir_{}"), ("ah", "f", "choir_{}_f"), ("oo", "mf", "oo_{}")]
# 補音：每個聲部往外補的 MIDI 音高，從最近的原錄音移過去；相差超過 MAX_SHIFT 個半音就不補（交給播放器移調）
EXTEND = {"S": [58, 80, 82], "A": [54, 56, 58, 78], "T": [46, 68, 70], "B": [42, 44, 64]}
MAX_SHIFT = 4
TUNE_TOL = 10            # 音分
FORMANT_MAX_HZ = 500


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


def encode(src: Path, dst: Path, shift=0.0, target=60):
    af = [f"atrim=start={OFFSET:.5f}", "asetpts=PTS-STARTPTS"]
    if abs(shift) > 1e-3:
        formant = ":formant=preserved" if 440 * 2 ** ((target - 69) / 12) < FORMANT_MAX_HZ else ""
        af.append(f"rubberband=pitch={2 ** (shift / 12):.6f}{formant}:pitchq=quality:transients=smooth")
    af += [f"atrim=end={LENGTH}", f"afade=t=out:st={LENGTH - FADE}:d={FADE}"]
    dst.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-af", ",".join(af), "-ar", "44100", "-ac", "2",
                    "-c:a", "libmp3lame", "-q:a", "4", str(dst)], check=True)


def main(epic: Path, out: Path):
    n = 0
    for sec in "SATB":
        for vowel, layer, pattern in SETS:
            name = pattern.format(sec.lower())
            have = {}
            for f in sorted((epic / "samples" / sec).glob(f"{sec}_{vowel}_{layer}_*.wav")):
                have[midi(f.stem.rsplit("_", 1)[1])] = f
            assert len(have) >= 9, (sec, vowel, layer, len(have))
            fix = {}
            for k, f in have.items():
                c = centre_cents(f, k)
                fix[k] = -c / 100 if abs(c) > TUNE_TOL else 0.0
                encode(f, out / name / f"{k}.mp3", fix[k], k); n += 1
            added = []
            for k in EXTEND[sec]:
                if k in have:
                    continue
                frm = min(have, key=lambda x: (abs(x - k), x))
                if abs(k - frm) <= MAX_SHIFT:
                    encode(have[frm], out / name / f"{k}.mp3", k - frm + fix[frm], k); n += 1; added.append(k)
            tuned = {k: round(-v * 100) for k, v in fix.items() if v}
            print(name, "原錄音", sorted(have), "補", added, "校音（音分）", tuned)
    print(f"ok: {n} 個檔")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
