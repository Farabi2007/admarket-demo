#!/usr/bin/env python3
"""Черновая сборка: резка в бит, speed ramp, motion blur, вспышки, петля."""
import argparse, subprocess, sys
import numpy as np

SR, HOP, WIN, SRC_FPS = 22050, 256, 1024, 60


def run(cmd):
    r = subprocess.run(cmd, capture_output=True)
    if r.returncode:
        sys.exit(f"{cmd[0]}: {r.stderr.decode(errors='replace')[-800:]}")
    return r.stdout


def beat_grid(path, start, dur):
    """Возвращает (bpm, время первого бита после start)."""
    raw = run(["ffmpeg", "-v", "error", "-ss", str(start), "-t", str(dur + 2), "-i", path,
               "-vn", "-ac", "1", "-ar", str(SR), "-f", "s16le", "-"])
    y = np.frombuffer(raw, np.int16) / 32768
    if len(y) < SR * 4:
        sys.exit("Трек слишком короткий: после --start нужно хотя бы 4 секунды")
    f = np.lib.stride_tricks.sliding_window_view(y, WIN)[::HOP] * np.hanning(WIN)
    mag = np.log1p(50 * np.abs(np.fft.rfft(f)))
    d = np.maximum(0, np.diff(mag, axis=0))
    env = d.sum(1) / (d.sum(1).max() + 1e-9) + d[:, :8].sum(1) / (d[:, :8].sum(1).max() + 1e-9)
    env -= env.mean()
    t = (np.arange(len(env)) + 1) * HOP / SR + WIN / 2 / SR
    best = (-np.inf, 0, 0)
    for bpm in np.arange(70, 180, 0.25):
        p = 60 / bpm
        for ph in np.arange(0, p, 0.01):
            s = np.interp(np.arange(ph, t[-1], p), t, env, left=0, right=0).mean()
            if s > best[0]:
                best = (s, bpm, ph)
    return best[1], start + best[2]


def duration(path):
    return float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path]))


def load(path, start, span, w, h):
    vf = f"fps={SRC_FPS},scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}"
    raw = run(["ffmpeg", "-v", "error", "-ss", f"{start:.3f}", "-t", f"{span:.3f}", "-i", path,
               "-an", "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"])
    fr = np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3)
    if not len(fr):
        sys.exit(f"Не удалось прочитать кадры: {path}")
    return fr


def ramp(u, rate, slow):
    """Пройденная доля источника: быстро на краях, slow в середине."""
    slow = min(slow, rate)
    b, w = 4 * (rate - slow), 2 * u - 1
    return (slow * u + b * (np.sign(w) * w ** 4 + 1) / 8) / rate


def zoom(img, z):
    h, w = img.shape[:2]
    yy = ((np.arange(h) - h / 2) / z + h / 2).astype(int).clip(0, h - 1)
    xx = ((np.arange(w) - w / 2) / z + w / 2).astype(int).clip(0, w - 1)
    return img[yy][:, xx]


def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("clips", nargs="+")
    a.add_argument("--music", required=True)
    a.add_argument("-o", "--out", required=True)
    a.add_argument("--start", type=float, default=0, help="с какой секунды трека начать")
    a.add_argument("--dur", type=float, default=11)
    a.add_argument("--bpm", type=float, help="задать темп вручную")
    a.add_argument("--rate", type=float, default=2.0, help="средняя скорость плана")
    a.add_argument("--slow", type=float, default=0.4, help="скорость в середине плана")
    a.add_argument("--fps", type=int, default=30)
    a.add_argument("--size", default="1080x1920")
    o = a.parse_args()
    W, H = map(int, o.size.split("x"))

    bpm, t0 = beat_grid(o.music, o.start, o.dur)
    if o.bpm:
        bpm = o.bpm
    step = 60 / bpm
    while step < 0.5:
        step *= 2
    n = max(2, round(o.dur / step))
    edges = [round(k * step * o.fps) for k in range(n + 1)]
    print(f"bpm={bpm:.2f} старт трека={t0:.2f}с планов={n} по {step:.3f}с")

    lens = [duration(c) for c in o.clips]
    used = [0.0] * len(o.clips)
    span = step * o.rate
    # Петля: последний план заканчивается там, где начинается первый.
    loop = lens[0] >= 2 * span
    if loop:
        used[0] = span
    else:
        print("Первый клип короткий, петли не будет")

    enc = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
         "-r", str(o.fps), "-i", "-", "-ss", f"{t0:.3f}", "-i", o.music, "-map", "0:v", "-map", "1:a",
         "-t", f"{edges[-1] / o.fps:.3f}", "-c:v", "libx264", "-crf", "18", "-preset", "veryfast",
         "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", o.out],
        stdin=subprocess.PIPE)
    for k in range(n):
        last = loop and k == n - 1
        i = 0 if last else k % len(o.clips)
        s = 0.0 if last else used[i]
        if s + span > lens[i] + 0.05:
            s = max(0.0, lens[i] - span) if s < lens[i] - 0.5 * span else 0.0
        if not last:
            used[i] = s + span
        src = load(o.clips[i], s, min(span, lens[i]), W, H)
        N = edges[k + 1] - edges[k]
        flash = {0: .85, 1: .45, 2: .15} if k and k % 2 == 0 and not last else {}
        print(f"{edges[k] / o.fps:6.2f}с  {o.clips[i]}  с {s:.2f}с{'  вспышка' if flash else ''}{'  петля' if last else ''}")
        for j in range(N):
            p0, p1 = (ramp(x, o.rate, o.slow) * (len(src) - 1) for x in (j / N, (j + 1) / N))
            m = int(np.clip(np.ceil(p1 - p0), 1, 8))
            idx = np.linspace(p0, p1, m, endpoint=False).round().astype(int)
            img = src[idx[0]] if m == 1 else src[idx].mean(0, dtype=np.float32)
            edge = abs(2 * j / N - 1)
            # На стыке петли зум не нужен: кадры и так совпадают.
            if (k == 0 and j < N / 2) or (last and j > N / 2):
                edge = 0
            if edge > .5:
                img = zoom(img, 1 + .25 * edge ** 6)
            if j in flash:
                img = img * (1 - flash[j]) + 255.0 * flash[j]
            enc.stdin.write(np.clip(img, 0, 255).astype(np.uint8).tobytes())
    enc.stdin.close()
    if enc.wait():
        sys.exit("ffmpeg не смог записать файл")
    print("готово:", o.out)


if __name__ == "__main__":
    main()
