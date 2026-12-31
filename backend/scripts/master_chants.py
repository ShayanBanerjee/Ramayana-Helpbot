"""Prepares the chant recordings for "Daily Aura Cleaning" and the Listen player.

    python scripts/master_chants.py            # from backend/, needs ffmpeg
    python scripts/master_chants.py brihat     # only these

Reads the recordings as they came from Wikimedia Commons (scripts/chants/) and writes gentler copies to
frontend/public/audio/temple/: hiss taken down, harsh edges softened, the air of a stone hall around the
voice, and every chant at the same loudness, so a session never lurches from one to the next. The words,
the pitch and the pace are never touched. New file names, because browsers keep audio for a long time.
"""
import json
import re
import subprocess
import sys
import tempfile
import wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
SOURCE = HERE / "chants"
OUT = HERE.parents[1] / "frontend" / "public" / "audio" / "temple"
RATE = 44100
LOUDNESS = "I=-19:TP=-2:LRA=9"

# How much hiss to take away (dB), and how much hall to put round the voice.
CHANTS = {
    "gayatri": {"clean": 12, "hall": 0.16},
    "mrityunjaya": {"clean": 6, "hall": 0.22},
    "aarti_puja": {"clean": 6, "hall": 0.14},
    "guru_stotram": {"clean": 6, "hall": 0.18},
    # Field recordings from a Soma sacrifice: the priests are already in the open air, so they need little hall.
    "vamadevyam": {"clean": 8, "hall": 0.12},
    "rathantaram": {"clean": 8, "hall": 0.12},
    "brihat": {"clean": 6, "hall": 0.14},
}


def hall(path: Path, seconds=2.4):
    """The echo of a stone hall: noise that dies away, its high notes first, different in each ear."""
    rng = np.random.default_rng(108)
    t = np.arange(int(RATE * seconds)) / RATE
    noise = rng.normal(size=(2, t.size))
    freqs = np.fft.rfftfreq(t.size, 1 / RATE)
    tail = np.zeros_like(noise)
    for low, high, dies in ((120, 600, 2.2), (600, 2000, 1.7), (2000, 5000, 1.0)):
        band = np.fft.irfft(np.fft.rfft(noise) * ((freqs >= low) & (freqs < high)), t.size)
        tail += band * np.exp(-6.9 * t / dies)
    tail *= np.minimum(1, t / 0.012)  # no slap at the start
    tail /= np.sqrt((tail ** 2).sum(axis=1, keepdims=True))
    tail = np.pad(tail, ((0, 0), (int(0.022 * RATE), 0)))
    with wave.open(str(path), "wb") as f:
        f.setnchannels(2), f.setsampwidth(2), f.setframerate(RATE)
        f.writeframes((np.clip(tail.T * 0.9 / abs(tail).max(), -1, 1) * 32767).astype("<i2").tobytes())


def ffmpeg(*args) -> str:
    done = subprocess.run(["ffmpeg", "-hide_banner", "-y", *map(str, args)], capture_output=True, text=True)
    if done.returncode:
        raise RuntimeError(done.stderr[-800:])
    return done.stderr


def master(name: str, work: Path):
    how = CHANTS[name]
    wet = work / f"{name}.wav"
    # afir levels its echo to match the voice (irnorm), so `hall` is a true share of the mix.
    ffmpeg(
        "-i", next(SOURCE.glob(f"{name}.*")), "-i", work / "hall.wav", "-filter_complex",
        f"[0:a]aresample={RATE},aformat=channel_layouts=stereo,highpass=f=60,afftdn=nr={how['clean']}:nf=-40:tn=1,"
        "equalizer=f=220:t=q:w=0.9:g=1.5,equalizer=f=3400:t=q:w=1.1:g=-2,highshelf=f=8500:g=-3,"
        "apad=pad_dur=2.6,asplit[dry][send];"
        f"[send][1:a]afir=irnorm=2:irgain=1[echo];[dry][echo]amix=inputs=2:weights=1 {how['hall']}:normalize=0,"
        "afade=t=in:d=0.25[out]",
        "-map", "[out]", "-c:a", "pcm_f32le", wet,
    )
    heard = json.loads(re.search(r"\{[^{}]*\}", ffmpeg("-i", wet, "-af", f"loudnorm={LOUDNESS}:print_format=json", "-f", "null", "-"))[0])
    known = ":".join(f"measured_{k}={heard[v]}" for k, v in
                     {"I": "input_i", "TP": "input_tp", "LRA": "input_lra", "thresh": "input_thresh"}.items())
    ffmpeg("-i", wet, "-af", f"loudnorm={LOUDNESS}:{known}:offset={heard['target_offset']}:linear=true,aresample={RATE}",
           "-c:a", "libmp3lame", "-b:a", "128k", OUT / f"{name}.mp3")
    return f"{name}: {heard['input_i']} LUFS before levelling"


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as folder, ThreadPoolExecutor(4) as pool:
        hall(Path(folder) / "hall.wav")
        for line in pool.map(lambda n: master(n, Path(folder)), sys.argv[1:] or CHANTS):
            print(line)
