"""Synthesize synchronized 180-second rainy-night Foley & atmosphere WAV for Last Bus CG."""
import subprocess
import sys
import wave
from pathlib import Path
import numpy as np
import imageio_ffmpeg

SR = 48000
DUR = 180.0
N = int(SR * DUR)

CLIPS = {
    "drive": (0.0, 0.465),
    "open": (0.565, 0.586),
    "grip": (1.251, 0.347),
    "lock": (1.6983, 0.452),
    "rattle": (2.2508, 0.773),
    "thud": (3.124, 0.308),
    "chip": (3.532, 0.214),
    "bell": (3.8461, 0.985),
    "gasp": (4.932, 0.249),
    "cry": (5.2817, 0.175),
}


def load_foley_atlas(mp3_path: Path) -> np.ndarray:
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    proc = subprocess.run(
        [ff, "-v", "error", "-i", str(mp3_path), "-f", "f32le", "-ac", "1", "-ar", str(SR), "pipe:1"],
        capture_output=True,
        check=True,
    )
    return np.frombuffer(proc.stdout, dtype=np.float32)


def add_mono(buf: np.ndarray, sig: np.ndarray, t_sec: float, gain: float = 1.0, pan: float = 0.0):
    i0 = int(t_sec * SR)
    if i0 >= N:
        return
    i1 = min(N, i0 + len(sig))
    if i1 <= 0:
        return
    src0 = max(0, -i0)
    dst0 = max(0, i0)
    chunk = sig[src0 : src0 + (i1 - dst0)] * gain
    gl = np.sqrt(0.5 * (1.0 - np.clip(pan, -0.9, 0.9)))
    gr = np.sqrt(0.5 * (1.0 + np.clip(pan, -0.9, 0.9)))
    buf[dst0:i1, 0] += chunk * gl
    buf[dst0:i1, 1] += chunk * gr


def sample_clip(atlas: np.ndarray, key: str, rate: float = 1.0) -> np.ndarray:
    start, length = CLIPS[key]
    a, b = int(start * SR), int((start + length) * SR)
    raw = atlas[a:b]
    if abs(rate - 1.0) < 1e-3 or len(raw) < 4:
        return raw.copy()
    new_len = max(4, int(len(raw) / rate))
    xp = np.linspace(0.0, 1.0, len(raw))
    x = np.linspace(0.0, 1.0, new_len)
    return np.interp(x, xp, raw).astype(np.float32)


def synth_tone(f0: float, f1: float, dur: float, amp: float = 0.2) -> np.ndarray:
    t = np.linspace(0.0, dur, int(SR * dur), endpoint=False, dtype=np.float64)
    # Exponential frequency sweep
    if abs(f1 - f0) < 0.01:
        phase = 2.0 * np.pi * f0 * t
    else:
        k = (f1 / f0) ** (1.0 / max(dur, 1e-4))
        phase = 2.0 * np.pi * f0 * (k**t - 1.0) / np.log(k)
    env = np.minimum(1.0, t / 0.012) * np.exp(-t * (4.2 / max(dur, 0.05)))
    return (np.sin(phase) * env * amp).astype(np.float32)


def synth_heavy_stomp(atlas: np.ndarray, power: float = 1.0) -> np.ndarray:
    dur = 0.85
    out = np.zeros(int(SR * dur), dtype=np.float32)
    t = np.linspace(0.0, dur, len(out), endpoint=False)
    # Sub impact boom + wet asphalt slap + atlas thud
    boom = synth_tone(96.0, 28.0, 0.68, 0.42 * power)
    out[: len(boom)] += boom
    thud = sample_clip(atlas, "thud", rate=0.76)
    out[: min(len(out), len(thud))] += thud[: len(out)] * (0.68 * power)
    rng = np.random.default_rng(int(power * 1000))
    splash = rng.normal(0, 1, int(SR * 0.48)).astype(np.float32)
    # Simple moving-average highpass for wet spray hiss
    smooth = np.convolve(splash, np.ones(12, dtype=np.float32) / 12.0, mode="same")
    hiss = (splash - smooth) * np.exp(-np.linspace(0, 6.5, len(splash))) * (0.14 * power)
    out[int(0.03 * SR) : int(0.03 * SR) + len(hiss)] += hiss
    return out


def synth_outage() -> np.ndarray:
    dur = 1.4
    out = np.zeros(int(SR * dur), dtype=np.float32)
    s1 = synth_tone(410.0, 62.0, 0.55, 0.28)
    s2 = synth_tone(135.0, 42.0, 1.35, 0.24)
    out[: len(s1)] += s1
    out[: len(s2)] += s2
    return out


def main():
    out_wav = Path(sys.argv[1])
    atlas_mp3 = Path(sys.argv[2])
    atlas = load_foley_atlas(atlas_mp3)
    buf = np.zeros((N, 2), dtype=np.float32)

    # 1. Continuous stereo rain bed (pink-ish rain noise via multi-pole smoothing)
    rng = np.random.default_rng(71)
    for ch in range(2):
        w = rng.normal(0.0, 1.0, N).astype(np.float32)
        # Band-shaping: remove ultra-sub rumble & harsh hiss
        low = np.convolve(w, np.ones(28, dtype=np.float32) / 28.0, mode="same")
        mid = np.convolve(w, np.ones(5, dtype=np.float32) / 5.0, mode="same")
        rain = (mid - low * 0.85) * 0.14
        buf[:, ch] += rain

    # Fade rain in over first 1.2s and out over last 2.2s (02:57.8 - 03:00)
    t_all = np.linspace(0.0, DUR, N, endpoint=False, dtype=np.float32)
    env_global = np.minimum(1.0, t_all / 1.2) * np.clip((180.0 - t_all) / 2.2, 0.0, 1.0)
    buf *= env_global[:, None]

    # 2. Subtle urban hum (drops out during blackout & S18 silence!)
    hum_mask = np.ones(N, dtype=np.float32)
    hum_mask[int(104.4 * SR) :] = 0.12
    hum_mask[int(147.5 * SR) : int(157.0 * SR)] = 0.0
    hum = (np.sin(2 * np.pi * 98.0 * t_all) * 0.018 + np.sin(2 * np.pi * 147.0 * t_all) * 0.010) * hum_mask * env_global
    buf[:, 0] += hum
    buf[:, 1] += hum

    # 3. 42Hz -> 58Hz cinematic sub-bass tension bed during arrival (S04) and 30m reveal (S08)
    for t0, t1, f0, f1, amp in [(25.0, 35.0, 42.0, 46.0, 0.11), (58.0, 72.0, 40.0, 58.0, 0.12), (122.0, 146.5, 44.0, 52.0, 0.08)]:
        i0, i1 = int(t0 * SR), int(t1 * SR)
        seg = np.linspace(0.0, t1 - t0, i1 - i0, endpoint=False)
        freqs = np.linspace(f0, f1, len(seg))
        phase = 2.0 * np.pi * np.cumsum(freqs) / SR
        fade = np.minimum(1.0, seg / 1.4) * np.minimum(1.0, (t1 - t0 - seg) / 1.2)
        sub = (np.sin(phase) * fade * amp).astype(np.float32)
        buf[i0:i1, 0] += sub
        buf[i0:i1, 1] += sub

    # 4. Exact timeline sound cues synced to director.js
    # S02 convenience bell
    add_mono(buf, synth_tone(830, 830, 0.72, 0.09), 12.0, 1.0, -0.3)
    add_mono(buf, synth_tone(622, 622, 0.95, 0.10), 12.19, 1.0, -0.3)
    # S03 dispatch radio click
    add_mono(buf, synth_tone(940, 620, 0.16, 0.12), 22.0, 1.0, 0.0)
    # S04 distant hydraulic open
    add_mono(buf, sample_clip(atlas, "open", 0.78), 30.0, 0.45, 0.0)
    # S05 distant step
    add_mono(buf, synth_heavy_stomp(atlas, 0.75), 35.0, 0.8, 0.1)
    # S06 hydraulic open + heavy stomp + asphalt crack
    add_mono(buf, sample_clip(atlas, "open", 0.85), 41.0, 0.7, 0.25)
    add_mono(buf, synth_heavy_stomp(atlas, 1.15), 45.0, 1.0, 0.15)
    add_mono(buf, sample_clip(atlas, "chip", 0.95), 45.12, 0.5, 0.15)
    # S07 25m brownout
    add_mono(buf, synth_outage(), 53.0, 0.85, -0.1)
    # S10 Gewei shoe step + S11 open + S12 lock click
    add_mono(buf, sample_clip(atlas, "chip", 1.35), 77.4, 0.25, -0.1)
    add_mono(buf, sample_clip(atlas, "open", 0.9), 86.0, 0.55, 0.0)
    add_mono(buf, synth_tone(940, 620, 0.14, 0.11), 93.4, 1.0, 0.0)
    add_mono(buf, sample_clip(atlas, "lock", 0.76), 96.2, 0.85, 0.05)

    # S13 car crush at 104.0s -> 0.4s screaming car alarm -> CRUSHED DEAD at 104.4s + 25m blackout!
    add_mono(buf, synth_heavy_stomp(atlas, 1.35), 104.0, 1.0, 0.0)
    alarm_burst = synth_tone(720.0, 1140.0, 0.34, 0.24)
    add_mono(buf, alarm_burst, 104.05, 1.0, -0.1)
    add_mono(buf, sample_clip(atlas, "chip", 0.85), 104.4, 0.75, 0.0)
    add_mono(buf, synth_outage(), 104.4, 1.0, 0.0)
    # Faint broken radio static pulses at 106.0 & 108.5
    for ts in (106.0, 108.5):
        stat = (rng.normal(0, 1, int(0.18 * SR)).astype(np.float32) * 0.09)
        add_mono(buf, stat, ts, 1.0, 0.0)

    # S14-S17 witness gasp + smartphone ring every 4.4s (stops DEAD before 147.5s!)
    add_mono(buf, sample_clip(atlas, "gasp", 0.95), 114.5, 0.65, -0.35)
    t_ring = 115.2
    while t_ring < 146.5:
        add_mono(buf, synth_tone(910, 970, 0.28, 0.09), t_ring, 1.0, -0.3)
        add_mono(buf, synth_tone(910, 970, 0.28, 0.09), t_ring + 0.36, 1.0, -0.3)
        t_ring += 4.4

    # S16-S17 subtle heartbeat building 133 -> 141.5 then stopping dead
    t_hb = 133.5
    while t_hb < 141.4:
        add_mono(buf, synth_tone(64, 34, 0.14, 0.18), t_hb, 1.0, 0.0)
        add_mono(buf, synth_tone(58, 30, 0.12, 0.13), t_hb + 0.18, 1.0, 0.0)
        t_hb += 0.64

    # S18 impact at 147.5s -> instant silence (only rain remains for 4.5s!)
    add_mono(buf, synth_heavy_stomp(atlas, 1.25), 147.5, 1.0, -0.15)
    # S19 cold dispatch static at 165.0s
    add_mono(buf, rng.normal(0, 0.08, int(0.22 * SR)).astype(np.float32), 165.0, 1.0, 0.0)
    add_mono(buf, synth_tone(940, 620, 0.14, 0.10), 165.25, 1.0, 0.0)

    # Soft limiter & write 16-bit PCM WAV
    buf = np.tanh(buf * 1.1) * 0.92
    pcm = (np.clip(buf, -1.0, 1.0) * 32767.0).astype(np.int16)
    out_wav.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())
    print(f"AUDIO_WAV_OK {out_wav} ({out_wav.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
