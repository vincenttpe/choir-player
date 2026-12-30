#!/usr/bin/env python3
"""把 VSCO-2 Community Edition（Versilian Studios，CC0 1.0）的定音鼓與一小組打擊樂轉成播放器的取樣檔，
給「開啟樂譜檔」開的 MIDI 檔用（2026-12-17，Vincent：開本機 MIDI 時依 GM 音色播放）。

用法：python3 vsco_percussion_to_samples.py <VSCO-2-CE 資料夾（含 Percussion/）> <site/samples 資料夾>
需要 ffmpeg 與 numpy。之後跑 update_catalog_samples.py 更新 catalog.js 的音色清單。

產生兩套：
  timpani/{音高}.mp3  定音鼓（GM program 47），五個鼓各一個 mf 錄音（Timpani1–5_Hit_v3_rr1），
                      音高照 VSCO 自己的 Timpani.sfz 的 pitch_keycenter（42、46、49、52、54），播放器照一般樂器移調。
  drums/{音高}.mp3    第 10 聲道的鼓組，檔名是 GM 打擊樂的音高（36 大鼓、38 小鼓、49 鈸、54 鈴鼓、80 悶音三角鐵、81 三角鐵），
                      對應照 VSCO 自己的 GM-StylePerc.sfz；每樣只帶一個 mf 層，播放器不移調、不輪替。
音量：鼓組不經過播放器逐鍵的響度平滑（sample-tune.js 會把鄰鍵拉平，對鼓組沒有意義），所以音量寫在檔案裡：
每樣量 EBU R128 的最大瞬時響度（400 ms 窗，ffmpeg ebur128），移到 DRUM_LUFS。參考：附的鋼琴中央 C（piano/60.mp3）是 -12.9。
VSCO 的 GM-StylePerc.sfz 給的平衡會讓鈴鼓、三角鐵比大鼓小 15–24 dB，混在整個樂團裡幾乎聽不到，這裡改成
大鼓、小鼓、鈸接近鋼琴一個音，鈴鼓、三角鐵小一些（2026-12-17 的估計，還沒有實際試聽，聽了再調）。
定音鼓照 Timpani.sfz 的 volume 對齊五個鼓，整套的響度交給播放器的 sample-tune.js。
定音鼓的檔名照 Timpani.sfz 寫的音高，實際主音偏了 42–82 音分，由播放器（hymnal.js 的 KEY_CENTS）在播放時調回；
換了錄音就要重量，連同 tools/test_midi_gm.mjs 的 TUNED 一起改（2026-12-30）。
長的錄音（鈸、定音鼓）留 LENGTH 秒，最後 FADE 秒淡出。
"""
import re, subprocess, sys
from pathlib import Path

import numpy as np

SR = 44100
LENGTH = 5.0
FADE = 1.2
# (檔名的音高, 原錄音, Timpani.sfz 的 volume dB)
TIMPANI = [(42, "Timpani/Timpani1_Hit_v3_rr1_Sum.wav", 17), (46, "Timpani/Timpani2_Hit_v3_rr1_Sum.wav", 10),
           (49, "Timpani/Timpani3_Hit_v3_rr1_Sum.wav", 10), (52, "Timpani/Timpani4_Hit_v3_rr1_Sum.wav", 10),
           (54, "Timpani/Timpani5_Hit_v3_rr1_Sum.wav", 10)]
# (GM 音高, 原錄音, 目標最大瞬時響度 LUFS)
DRUMS = [(36, "BDrumNewhit_v5_rr1_Sum.wav", -15),       # Bass Drum 1（35 Acoustic Bass Drum 也用它）
         (38, "Snare2-HitSN_v7_rr1_Sum.wav", -16),      # Acoustic Snare（40 Electric Snare 也用它）
         (49, "cymbal-crash1_mf_rr1.wav", -16),         # Crash Cymbal 1（57 Crash Cymbal 2 也用它）
         (54, "Tamb1-Hit_v2_rr1_Sum.wav", -21),         # Tambourine
         (80, "Triangle6-HitFM_v2_rr1_Sum.wav", -25),   # Mute Triangle
         (81, "Triangle6-Hit_v2_rr1_Sum.wav", -23)]     # Open Triangle


def read(path: Path) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype="<f4").reshape(-1, 2).copy()


def onset_rms_db(x: np.ndarray) -> float:
    m = x.mean(axis=1)
    peak = np.abs(m).max()
    on = int(np.argmax(np.abs(m) >= peak * 0.03))
    w = m[on:on + int(0.3 * SR)]
    return 20 * np.log10(np.sqrt((w ** 2).mean()) + 1e-12)


def momentary_max(x: np.ndarray) -> float:
    r = subprocess.run(["ffmpeg", "-nostats", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-",
                        "-af", "ebur128=peak=none", "-f", "null", "-"], input=x.astype("<f4").tobytes(),
                       capture_output=True, check=True).stderr.decode()
    vals = [float(v) for v in re.findall(r"M:\s*(-?[0-9.]+)", r)]
    return max(vals)


def shape(x: np.ndarray) -> np.ndarray:
    n = int(LENGTH * SR)
    if len(x) > n:
        x = x[:n]
        f = int(FADE * SR)
        x[-f:] *= np.linspace(1, 0, f)[:, None]
    return x


def write(x: np.ndarray, dst: Path):
    dst.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-",
                    "-c:a", "libmp3lame", "-q:a", "4", str(dst)], input=x.astype("<f4").tobytes(), check=True)


def build(out: Path, name: str, xs: dict, gains: dict):
    peak = max(np.abs(x).max() * 10 ** (gains[k] / 20) for k, x in xs.items())
    cut = 20 * np.log10(peak / 0.98) if peak > 0.98 else 0.0   # 不要削波：整組一起降，平衡不變
    for k, x in xs.items():
        y = x * 10 ** ((gains[k] - cut) / 20)
        write(y, out / name / f"{k}.mp3")
        print(f"  {name}/{k}.mp3  最大瞬時響度 {momentary_max(y):6.1f} LUFS  起音 RMS {onset_rms_db(y):6.1f} dB  "
              f"峰值 {20 * np.log10(np.abs(y).max()):5.1f} dB  {len(y) / SR:.1f} 秒")


def main(src: Path, out: Path):
    perc = src / "Percussion"
    print("定音鼓")
    xs = {k: shape(read(perc / f)) for k, f, _ in TIMPANI}
    build(out, "timpani", xs, {k: vol for k, _, vol in TIMPANI})
    print("鼓組")
    xs = {k: shape(read(perc / f)) for k, f, _ in DRUMS}
    build(out, "drums", xs, {k: lufs - momentary_max(xs[k]) for k, _, lufs in DRUMS})
    print("ok")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(Path(sys.argv[1]), Path(sys.argv[2]))
