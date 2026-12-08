"""
Generates "The Lantern-Bearer's Vigil", the orchestral title theme of Lanterns of Aelmoor:
a slow, solemn piece in D minor for string ensemble, wordless choir, solo cello and violin,
low brass, harp and timpani, in a large stone hall. An original composition in the spirit of
grand dark-fantasy title menus.

    python3 tools/audio/gen_title_theme.py

Writes public/res/audio/title_theme.ogg and .m4a (stereo, 44.1 kHz). The piece loops
seamlessly: the hall's reverb tail at the end is folded back into the opening.
Needs numpy, scipy and ffmpeg. Deterministic: re-running gives the same file.

Form (66 bpm, 4/4, 32 bars, about 1:56):
  A  bars 1-8    strings in the deep, the cello sings the theme, a harp, a distant choir hum
  B  bars 9-16   the choir takes up the theme, timpani mark the phrases
  C  bars 17-24  the climax: full choir, brass and drums over a rising progression
  D  bars 25-32  the light fades: solo violin and harp lead back to the opening
"""
import os
import subprocess
import tempfile
import wave

import numpy as np
from scipy import signal

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'res', 'audio')
NAME = 'title_theme'
SR = 44100
BPM = 66
BEAT = 60 / BPM
BAR = 4 * BEAT
BARS = 32
LENGTH = BARS * BAR
TAIL = 7.0
RNG = np.random.default_rng(1672)


def midi_hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def t_of(bar, beat=0.0):
    """Seconds from the start, for a 1-based bar and a 0-based beat."""
    return (bar - 1) * BAR + beat * BEAT


# ------------------------------------------------------------------ the score

# chords per bar (MIDI notes, low to high), one 8-bar line per section
DM, BB, GM, A, F, C, DMC, ASUS = ([38, 50, 53, 57, 62], [34, 46, 50, 53, 58], [31, 43, 50, 55, 58], [33, 45, 49, 52, 57],
                                  [29, 41, 48, 53, 57], [36, 48, 52, 55, 60], [36, 50, 53, 57, 62], [33, 45, 50, 52, 57])
HARMONY = {
    'A': [DM, BB, GM, A, DM, F, GM, A],
    'B': [DM, BB, GM, A, DM, F, GM, A],
    'C': [BB, C, DM, DMC, BB, GM, ASUS, A],
    'D': [DM, BB, GM, A, DM, BB, ASUS, A],
}
SECTIONS = 'ABCD'

# the theme: (midi, beats) per bar
THEME = [
    [(69, 2), (74, 1), (76, 1)],
    [(77, 3), (76, 1)],
    [(74, 2), (72, 1), (70, 1)],
    [(69, 4)],
    [(69, 1), (74, 1), (76, 1), (77, 1)],
    [(81, 2), (79, 1), (77, 1)],
    [(79, 1.5), (77, 0.5), (76, 1), (74, 1)],
    [(76, 2), (73, 2)],
]
CLIMAX = [
    [(74, 2), (77, 2)],
    [(79, 2), (76, 1), (72, 1)],
    [(81, 3), (79, 0.5), (77, 0.5)],
    [(77, 2), (76, 1), (74, 1)],
    [(74, 1), (77, 1), (82, 2)],
    [(81, 1.5), (79, 0.5), (77, 1), (74, 1)],
    [(76, 4)],
    [(73, 2), (76, 2)],
]
CODA = [
    [(81, 4)],
    [(77, 3), (79, 1)],
    [(74, 4)],
    [(76, 2), (73, 2)],
    [(74, 2), (69, 2)],
    [(70, 4)],
    [(69, 4)],
    [(None, 4)],
]


def notes_of(line, first_bar, transpose=0):
    out = []
    for i, bar in enumerate(line):
        beat = 0.0
        for m, beats in bar:
            if m is not None:
                out.append((t_of(first_bar + i, beat), beats * BEAT, m + transpose))
            beat += beats
    return out


# ------------------------------------------------------------------ synthesis

_tables = {}


def saw_table(freq, bright=1.0, size=4096):
    """A band-limited sawtooth, one cycle, with harmonics up to ~8 kHz (fewer if darker)."""
    nh = max(1, min(80, int(8000 * bright / freq)))
    key = (nh, size)
    if key not in _tables:
        x = np.arange(size) / size
        tbl = np.zeros(size)
        for k in range(1, nh + 1):
            tbl += np.sin(2 * np.pi * k * x) / k
        _tables[key] = tbl / np.max(np.abs(tbl))
    return _tables[key]


def osc(freq, dur, bright=1.0, vib_rate=5.2, vib_depth=0.0, vib_delay=0.3, detune=0.0, phase=None):
    n = int(dur * SR)
    t = np.arange(n) / SR
    depth = vib_depth * np.clip((t - vib_delay) / 0.6, 0, 1)
    f = freq * 2 ** (detune / 1200) * (1 + depth * np.sin(2 * np.pi * vib_rate * t + RNG.uniform(0, 6.28)))
    ph = np.cumsum(f) / SR + (RNG.uniform() if phase is None else phase)
    tbl = saw_table(freq, bright)
    idx = (ph % 1.0) * len(tbl)
    return np.interp(idx, np.arange(len(tbl) + 1), np.append(tbl, tbl[0]))


def env(n, attack, release, sustain=1.0, decay=0.0):
    t = np.arange(n) / SR
    e = np.minimum(1.0, t / max(attack, 1e-3))
    if decay > 0:
        e = np.where(t > attack, sustain + (1 - sustain) * np.exp(-(t - attack) / decay), e)
    rel = int(min(release * SR, n))
    if rel > 0:
        e[-rel:] *= np.linspace(1, 0, rel) ** 1.5
    return e


def lowpass(x, cutoff, order=2):
    b, a = signal.butter(order, min(cutoff, SR / 2 - 100) / (SR / 2), 'low')
    return signal.lfilter(b, a, x)


def bandpass(x, center, q):
    w0 = 2 * np.pi * center / SR
    alpha = np.sin(w0) / (2 * q)
    b = np.array([alpha, 0, -alpha])
    a = np.array([1 + alpha, -2 * np.cos(w0), 1 - alpha])
    return signal.lfilter(b / a[0], a / a[0], x)


class Track:
    def __init__(self):
        self.l = np.zeros(int((LENGTH + TAIL) * SR))
        self.r = np.zeros_like(self.l)

    def add(self, x, start, pan=0.0, gain=1.0):
        i = int(start * SR)
        j = min(len(self.l), i + len(x))
        if j <= i:
            return
        x = x[:j - i] * gain
        self.l[i:j] += x * np.cos((pan + 1) * np.pi / 4)
        self.r[i:j] += x * np.sin((pan + 1) * np.pi / 4)


def string_note(m, dur, bright=0.55, voices=5, attack=0.9, release=1.6):
    """A section of strings: detuned saws with gentle vibrato, softened."""
    total = dur + release
    n = int(total * SR)
    x = np.zeros(n)
    for v in range(voices):
        x += osc(midi_hz(m), total, bright, vib_rate=5.0 + 0.4 * v, vib_depth=0.0035, vib_delay=0.2, detune=(v - (voices - 1) / 2) * 7)
    x /= voices
    x = lowpass(x, 900 + 3.0 * midi_hz(m), 2)
    return x * env(n, attack, release)


def cello_note(m, dur, release=0.5):
    total = dur + release
    n = int(total * SR)
    x = osc(midi_hz(m), total, 0.8, vib_rate=5.3, vib_depth=0.006, vib_delay=0.25)
    x = 0.6 * bandpass(x, 420, 1.4) + 0.5 * bandpass(x, 1100, 2.0) + 0.25 * bandpass(x, 2600, 3.0) + 0.15 * lowpass(x, 600)
    e = env(n, 0.18, release)
    e *= 1 + 0.15 * np.sin(np.pi * np.clip(np.arange(n) / SR / max(dur, 0.1), 0, 1))  # the bow swells
    return x * e


def violin_note(m, dur, release=0.6):
    total = dur + release
    n = int(total * SR)
    x = osc(midi_hz(m), total, 1.0, vib_rate=5.8, vib_depth=0.007, vib_delay=0.2)
    x = 0.5 * bandpass(x, 650, 1.2) + 0.6 * bandpass(x, 2900, 1.6) + 0.3 * bandpass(x, 4500, 3) + 0.1 * x
    x = lowpass(x, 6000)
    return x * env(n, 0.22, release)


VOWELS = {
    'ah': [(730, 1.0, 9), (1090, 0.55, 11), (2440, 0.25, 14), (3400, 0.12, 16)],
    'oo': [(330, 1.0, 8), (870, 0.35, 10), (2250, 0.10, 14)],
    'eh': [(570, 1.0, 9), (1700, 0.5, 12), (2600, 0.25, 14)],
}


def choir_voice(m, dur, attack=0.7, release=1.4, voices=4, breath=0.04):
    """Raw source for one sung note (several singers); vowels are shaped later per section."""
    total = dur + release
    n = int(total * SR)
    x = np.zeros(n)
    for v in range(voices):
        x += osc(midi_hz(m), total, 0.9, vib_rate=5.0 + 0.5 * RNG.uniform(), vib_depth=0.009, vib_delay=0.35,
                 detune=RNG.normal(0, 9))
    x /= voices
    x += breath * lowpass(RNG.normal(0, 1, n), 3000) * 0.5
    return x * env(n, attack, release)


def vowel(x, name):
    return sum(g * bandpass(x, f, q) for f, g, q in VOWELS[name])


def brass_note(m, dur, swell=True):
    release = 0.8
    total = dur + release
    n = int(total * SR)
    x = (osc(midi_hz(m), total, 1.0, vib_depth=0.002, detune=-4) + osc(midi_hz(m), total, 1.0, vib_depth=0.002, detune=4)) / 2
    t = np.arange(n) / SR
    opening = np.clip(t / (dur * 0.6), 0, 1) if swell else np.ones(n)
    dark = lowpass(x, 500)
    bright = lowpass(x, 2600)
    y = dark * (1 - opening) + bright * opening
    return y * env(n, 0.35 if swell else 0.08, release) * (0.55 + 0.45 * opening)


def harp_note(m, dur=3.0):
    """Karplus-Strong plucked string, warmed with a lowpass."""
    f = midi_hz(m)
    n = int(dur * SR)
    period = max(2, int(SR / f))
    buf = RNG.uniform(-1, 1, period)
    buf = lowpass(buf, 4000, 1)
    out = np.zeros(n)
    idx = 0
    for i in range(n):
        out[i] = buf[idx]
        nxt = (idx + 1) % period
        buf[idx] = 0.4985 * (buf[idx] + buf[nxt])
        idx = nxt
    return lowpass(out, 3500) * env(n, 0.002, 0.3)


def timpani(m, dur=3.5, roll=False):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = midi_hz(m) * (1 + 0.08 * np.exp(-t * 18))
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.35 * np.sin(2 * np.pi * np.cumsum(f * 1.5) / SR)
    hit = lowpass(RNG.normal(0, 1, n), 1200) * np.exp(-t * 40)
    x = (body * np.exp(-t * 1.6) + 0.6 * hit)
    if roll:
        x = sum(np.roll(x, int(k * SR * 0.055)) * (0.25 + 0.75 * k / 24) for k in range(24))
        x[:int(24 * SR * 0.055)] *= np.linspace(0, 1, int(24 * SR * 0.055))
    return lowpass(x, 900) * 0.9


def taiko(dur=2.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = 55 * (1 + 0.9 * np.exp(-t * 30))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 4) + 0.5 * lowpass(RNG.normal(0, 1, n), 700) * np.exp(-t * 25)
    return x


def bell(m, dur=4.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = midi_hz(m)
    x = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * d) for r, a, d in
            [(1, 1, 1.2), (2.01, 0.5, 1.8), (2.76, 0.35, 2.4), (5.4, 0.15, 4), (8.93, 0.08, 6)])
    return x * env(n, 0.003, 0.2)


def hall(l, r, seconds=4.6, wet=0.42):
    """A large stone hall: convolution with a decaying, slightly darkening stereo noise tail."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    decay = np.exp(-t * 6.9 / seconds)
    irs = []
    for seed in (11, 23):
        g = np.random.default_rng(seed)
        ir = g.normal(0, 1, n) * decay
        ir = lowpass(ir, 5200, 1) * 0.6 + lowpass(ir, 1600, 1) * 0.6
        ir[:int(0.02 * SR)] = 0  # pre-delay
        irs.append(ir / np.sqrt(np.sum(ir ** 2)))
    wl = signal.fftconvolve(l, irs[0])[:len(l)]
    wr = signal.fftconvolve(r, irs[1])[:len(r)]
    return l * (1 - wet) + wl * wet * 1.6, r * (1 - wet) + wr * wet * 1.6


# ------------------------------------------------------------------ arrangement

def arrange():
    strings, choir_src, solo, low, perc = Track(), {}, Track(), Track(), Track()
    harps = Track()

    def choir(name):
        if name not in choir_src:
            choir_src[name] = Track()
        return choir_src[name]

    for s, sec in enumerate(SECTIONS):
        first = 1 + 8 * s
        for i, chord in enumerate(HARMONY[sec]):
            bar = first + i
            start = t_of(bar)
            dur = BAR
            level = {'A': 0.55, 'B': 0.75, 'C': 1.0, 'D': 0.6}[sec]
            # strings: bass in the deep, upper voices spread
            bass, *upper = chord
            low.add(string_note(bass, dur, bright=0.45, voices=4, attack=0.6), start, 0.0, 0.75 * level)
            low.add(string_note(bass - 12, dur, bright=0.3, voices=3, attack=0.8), start, 0.0, (0.5 if sec in 'BC' else 0.3) * level)
            for k, m in enumerate(upper):
                strings.add(string_note(m, dur, bright=0.5 + 0.15 * (sec == 'C')), start, -0.55 + 0.37 * k, 0.32 * level)
            # choir pad: hummed in A and D, sung in B and C
            pad_vowel = 'oo' if sec in 'AD' else 'ah'
            for k, m in enumerate(upper[1:]):
                choir(pad_vowel).add(choir_voice(m, dur, voices=3), start, -0.4 + 0.4 * k, (0.22 if sec in 'AD' else 0.34) * level)
            # harp: rising broken chord at the start of each bar (A and D), every other bar in B
            if sec in 'AD' or (sec == 'B' and i % 2 == 0):
                for k, m in enumerate(sorted(set(upper + [upper[0] + 12]))[:5]):
                    harps.add(harp_note(m + 12, 3.2), start + k * BEAT / 3, 0.35, 0.5 if sec in 'AD' else 0.35)
            # brass and drums in the climax
            if sec == 'C':
                low.add(brass_note(bass + 12, dur), start, -0.15, 0.32)
                low.add(brass_note(upper[0], dur), start, 0.2, 0.22)
                perc.add(taiko(), start, -0.1, 0.65)
                perc.add(taiko(), start + 2.5 * BEAT, 0.1, 0.45)
                if i % 2 == 1:
                    perc.add(taiko(), start + 3.5 * BEAT, 0.0, 0.5)
            if sec == 'B' and i in (3, 7):
                perc.add(timpani(45, 4.0, roll=True), start + 1.5 * BEAT, 0.0, 0.32)
            if sec == 'B' and i in (0, 4):
                perc.add(timpani(38, 4.0), start, 0.0, 0.5)
        if sec == 'C':
            perc.add(timpani(38, 5.0, roll=True), t_of(first + 7, 1), 0.0, 0.28)

    # the theme: cello in A, choir (with violas under it) in B, full choir and brass in C, violin in D
    for start, dur, m in notes_of(THEME, 1, -12):
        solo.add(cello_note(m, dur), start, -0.1, 0.42)
    for start, dur, m in notes_of(THEME, 9):
        choir('ah').add(choir_voice(m, dur, attack=0.35, release=1.0, voices=6), start, 0.0, 0.5)
        strings.add(string_note(m - 12, dur, bright=0.6, voices=3, attack=0.3, release=0.8), start, -0.2, 0.18)
    for start, dur, m in notes_of(CLIMAX, 17):
        choir('ah').add(choir_voice(m, dur, attack=0.3, release=1.0, voices=7), start, -0.05, 0.6)
        choir('eh').add(choir_voice(m - 12, dur, attack=0.3, release=1.0, voices=5), start, 0.1, 0.38)
        low.add(brass_note(m - 12, dur, swell=False), start, 0.15, 0.2)
    for start, dur, m in notes_of(CODA, 25):
        solo.add(violin_note(m, dur), start, 0.15, 0.3)
    # bells at the turns of the form
    for bar, m in ((1, 74), (9, 81), (17, 86), (25, 81), (29, 77)):
        harps.add(bell(m, 5.0), t_of(bar), -0.3, 0.12)

    # shape the choir's vowels
    choir_l = np.zeros_like(strings.l)
    choir_r = np.zeros_like(strings.r)
    for name, tr in choir_src.items():
        choir_l += vowel(tr.l, name)
        choir_r += vowel(tr.r, name)

    l = strings.l + low.l + solo.l + harps.l + perc.l + 1.1 * choir_l
    r = strings.r + low.r + solo.r + harps.r + perc.r + 1.1 * choir_r
    return l, r


def master(l, r):
    l, r = hall(l, r)
    # fold the reverb tail back into the opening so the loop is seamless
    n = int(LENGTH * SR)
    tail = len(l) - n
    l[:tail] += l[n:]
    r[:tail] += r[n:]
    l, r = l[:n], r[:n]
    # gentle high-pass, then glue and normalise
    b, a = signal.butter(2, 30 / (SR / 2), 'high')
    l, r = signal.lfilter(b, a, l), signal.lfilter(b, a, r)
    peak = max(np.max(np.abs(l)), np.max(np.abs(r)))
    l, r = l / peak, r / peak
    l, r = np.tanh(1.4 * l) / np.tanh(1.4), np.tanh(1.4 * r) / np.tanh(1.4)
    return 0.89 * l, 0.89 * r


def write(l, r):
    os.makedirs(OUT, exist_ok=True)
    pcm = np.clip(np.stack([l, r], axis=1) * 32767, -32768, 32767).astype(np.int16)
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as tmp:
        path = tmp.name
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    base = os.path.join(OUT, NAME)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', path, '-c:a', 'libvorbis', '-q:a', '3', base + '.ogg'], check=True)
    # AAC copy for browsers that cannot decode OGG (Safari before 18.4)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', path, '-c:a', 'aac', '-b:a', '112k', base + '.m4a'], check=True, timeout=300)
    os.unlink(path)
    return base


def main():
    l, r = master(*arrange())
    base = write(l, r)
    print(f'{base}.ogg / .m4a  {LENGTH:.1f}s')


if __name__ == '__main__':
    main()
