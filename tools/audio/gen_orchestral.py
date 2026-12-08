"""
The orchestral score of Lanterns of Aelmoor: the prologue and the core in-game tracks, written for
the same orchestra and stone hall as the title theme (gen_title_theme.py, whose instruments this
reuses): strings, wordless choir, solo cello and violin, horns and low brass, harp and pizzicato,
flute, timpani, taiko, war drums and bells. Original compositions in the spirit of dark-fantasy
RPG scores.

    python3 tools/audio/gen_orchestral.py            (every piece)
    python3 tools/audio/gen_orchestral.py battle     (just the named pieces)

Writes public/res/audio/<file>.ogg and .m4a (stereo, 44.1 kHz). Every piece loops seamlessly:
the hall's reverb tail at the end is folded back into the opening. Deterministic.

  prologue        "Ashes of the Twelve Lanterns"  D, 77.4 bpm, 12 bars: two bars per prologue scene
                  (6.2 s), from the bright lanterns to the Dusk King, the tyrants and the last light,
                  which sings the opening of the title theme
  orch_overworld  "The Heartland Road"      D minor -> F, 96 bpm: a horn call over driving strings
  orch_town       "Hearth and Market"       F, 3/4, 104 bpm: flute and violin over harp and pizzicato
  orch_castle     "Lanternhold Keep"        B-flat, 72 bpm: a brass chorale, then full choir
  orch_dungeon    "Into the Depths"         E Phrygian, 56 bpm: drones, hummed choir, falling drops
  orch_battle     "Steel and Ember"         A minor, 144 bpm: string ostinato, brass, war drums
  orch_boss       "The Tyrant Wakes"        C minor, 126 bpm: chanting choir, low brass, timpani
"""
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np
from scipy import signal

sys.path.insert(0, os.path.dirname(__file__))
import gen_title_theme as O  # noqa: E402  (the orchestra: instruments, filters, hall)

SR = O.SR
OUT = O.OUT
RNG = O.RNG
lowpass, bandpass, env, midi_hz = O.lowpass, O.bandpass, O.env, O.midi_hz


# ------------------------------------------------------------------ extra instruments

def pluck(m, dur=1.6, bright=0.5):
    """Harp or pizzicato: decaying partials with a soft attack (fast, unlike Karplus-Strong)."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = midi_hz(m)
    x = np.zeros(n)
    for k in range(1, 9):
        if f * k > 9000:
            break
        x += np.sin(2 * np.pi * f * k * t + RNG.uniform(0, 6.28)) * (bright ** (k - 1)) * np.exp(-t * (2.2 + 1.1 * k * k * (f / 440)))
    return x * env(n, 0.003, 0.08) * 0.6


def pizz(m, dur=0.7):
    return lowpass(pluck(m, dur, 0.35), 2200) * 1.4


def spiccato(m, dur):
    """Short bowed strings for ostinatos."""
    d = max(0.08, dur * 0.8)
    return O.string_note(m, d, bright=0.75, voices=3, attack=0.012, release=0.09)


def flute_note(m, dur, release=0.35):
    total = dur + release
    n = int(total * SR)
    t = np.arange(n) / SR
    f = midi_hz(m) * (1 + 0.006 * np.clip((t - 0.25) / 0.4, 0, 1) * np.sin(2 * np.pi * 5.0 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.18 * np.sin(2 * ph) + 0.06 * np.sin(3 * ph)
    x += 0.05 * bandpass(RNG.normal(0, 1, n), midi_hz(m) * 2, 3)
    return x * env(n, 0.06, release) * 0.6


def horn(m, dur):
    """French horns: dark brass, swelling."""
    return lowpass(O.brass_note(m, dur, swell=True), 1400) * 1.2


def snare(dur=0.35, vol=1.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    rattle = bandpass(RNG.normal(0, 1, n), 2600, 0.8) * np.exp(-t * 22)
    body = np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30)
    return (0.7 * rattle + 0.5 * body) * vol


def war_drum(dur=1.2):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = 80 * (1 + 0.6 * np.exp(-t * 35))
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7)
            + 0.4 * lowpass(RNG.normal(0, 1, n), 1500) * np.exp(-t * 30))


def cymbal_swell(dur):
    n = int(dur * SR)
    x = bandpass(RNG.normal(0, 1, n), 7000, 0.5) + 0.5 * bandpass(RNG.normal(0, 1, n), 4000, 0.7)
    return x * np.linspace(0, 1, n) ** 2.2 * 0.5


def braam(m, dur):
    """A low brass-and-strings swell for the darkest moments."""
    return lowpass(add(O.brass_note(m, dur, swell=True), 0.6 * O.string_note(m - 12, dur, bright=0.3, voices=3, attack=1.2)), 700) * 1.3


def add(*xs):
    """Sums signals of different lengths."""
    out = np.zeros(max(len(x) for x in xs))
    for x in xs:
        out[:len(x)] += x
    return out


# ------------------------------------------------------------------ the score engine

class Score:
    def __init__(self, bpm, bars, beats=4, tail=6.0):
        self.beat = 60 / bpm
        self.beats = beats
        self.bar = beats * self.beat
        self.length = bars * self.bar
        self.tail = tail
        self.parts = {}
        self.choirs = {}

    def t(self, bar, beat=0.0):
        return (bar - 1) * self.bar + beat * self.beat

    def part(self, name):
        if name not in self.parts:
            self.parts[name] = O.Track.__new__(O.Track)
            tr = self.parts[name]
            tr.l = np.zeros(int((self.length + self.tail) * SR))
            tr.r = np.zeros_like(tr.l)
        return self.parts[name]

    def choir(self, vowel):
        if vowel not in self.choirs:
            self.choirs[vowel] = self.part('choir_' + vowel)
        return self.choirs[vowel]

    def line(self, notes, first_bar, transpose=0):
        """(start s, dur s, midi) for a melody written as bars of (midi or None, beats)."""
        out = []
        for i, bar in enumerate(notes):
            beat = 0.0
            for m, beats in bar:
                if m is not None:
                    out.append((self.t(first_bar + i, beat), beats * self.beat, m + transpose))
                beat += beats
        return out

    def mix(self):
        l = np.zeros(int((self.length + self.tail) * SR))
        r = np.zeros_like(l)
        for name, tr in self.parts.items():
            if name.startswith('choir_'):
                vowel = name[6:]
                l += 1.1 * O.vowel(tr.l, vowel)
                r += 1.1 * O.vowel(tr.r, vowel)
            else:
                l += tr.l
                r += tr.r
        return l, r

    def master(self, wet=0.38, drive=1.4):
        l, r = O.hall(*self.mix(), wet=wet)
        n = int(self.length * SR)
        tail = len(l) - n
        l[:tail] += l[n:]
        r[:tail] += r[n:]
        l, r = l[:n], r[:n]
        b, a = signal.butter(2, 30 / (SR / 2), 'high')
        l, r = signal.lfilter(b, a, l), signal.lfilter(b, a, r)
        peak = max(np.max(np.abs(l)), np.max(np.abs(r)))
        l, r = l / peak, r / peak
        l, r = np.tanh(drive * l) / np.tanh(drive), np.tanh(drive * r) / np.tanh(drive)
        return 0.89 * l, 0.89 * r


def pad(s, chord, bar, beats=None, level=1.0, bright=0.5, choir=None, choir_level=0.25, bass=True):
    """Sustained strings (and a choir) on a chord for a bar."""
    start, dur = s.t(bar), (beats or s.beats) * s.beat
    low, *upper = chord
    if bass:
        s.part('low').add(O.string_note(low, dur, bright=0.45, voices=4, attack=0.5), start, 0.0, 0.7 * level)
        s.part('low').add(O.string_note(low - 12, dur, bright=0.3, voices=3, attack=0.7), start, 0.0, 0.35 * level)
    for k, m in enumerate(upper):
        s.part('strings').add(O.string_note(m, dur, bright=bright), start, -0.55 + 1.1 * k / max(1, len(upper) - 1), 0.3 * level)
    if choir:
        for k, m in enumerate(upper[1:]):
            s.choir(choir).add(O.choir_voice(m, dur, voices=3), start, -0.4 + 0.4 * k, choir_level * level)


def ostinato(s, chord, bar, pattern=(0, 2, 3, 2), step=0.5, level=1.0, octave=0):
    """Driving spiccato strings on the chord: indexes into (root, fifth-ish, octave, ...)."""
    low = chord[0] + 12 + octave
    tones = sorted(set([low] + [m for m in chord[1:] if low < m < low + 13] + [low + 12]))
    k = 0
    beat = 0.0
    while beat < s.beats - 1e-6:
        m = tones[pattern[k % len(pattern)] % len(tones)]
        s.part('ost').add(spiccato(m, step * s.beat), s.t(bar, beat), 0.25 if k % 2 else -0.25, 0.42 * level * (1.15 if k % 4 == 0 else 1))
        beat += step
        k += 1


def write(name, l, r, length):
    os.makedirs(OUT, exist_ok=True)
    pcm = np.clip(np.stack([l, r], axis=1) * 32767, -32768, 32767).astype(np.int16)
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as tmp:
        path = tmp.name
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    base = os.path.join(OUT, name)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', path, '-c:a', 'libvorbis', '-q:a', '3', base + '.ogg'], check=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', path, '-c:a', 'aac', '-b:a', '112k', base + '.m4a'], check=True, timeout=300)
    os.unlink(path)
    print(f'{base}.ogg / .m4a  {length:.1f}s')


# ------------------------------------------------------------------ the pieces

def prologue():
    """Two bars per prologue scene (5 x 6.2 s), then two bars that lead back to the start."""
    s = Score(bpm=4 * 60 / 3.1, bars=12)
    D, G_D, BM, A = [38, 50, 57, 62, 66], [38, 50, 55, 59, 62], [35, 47, 54, 59, 62], [33, 45, 52, 57, 61]
    DM, BB, EB, A7, GM, ASUS = ([38, 50, 53, 57, 62], [34, 46, 50, 53, 58], [39, 51, 55, 58, 63], [33, 45, 49, 55, 58],
                                [31, 43, 50, 55, 58], [33, 45, 50, 52, 57])
    chords = [D, G_D, BM, A, DM, BB, EB, A7, DM, BB, GM, ASUS]
    for bar, chord in enumerate(chords, 1):
        scene = (bar - 1) // 2
        level = [0.55, 0.7, 0.75, 1.0, 0.5, 0.6][scene]
        pad(s, chord, bar, level=level, bright=0.45 + 0.1 * (scene == 3),
            choir='oo' if scene in (0, 4, 5) else 'ah', choir_level=0.2 if scene in (0, 4, 5) else 0.32)
        # the lanterns: a harp rising through each bright bar
        if scene in (0, 1):
            for k, m in enumerate(sorted(set(chord[1:] + [chord[1] + 12]))[:5]):
                s.part('harp').add(pluck(m + 12, 2.6), s.t(bar, k * 0.5), 0.35, 0.42)
        if scene == 5:
            for k, m in enumerate(sorted(set(chord[1:]))[:4]):
                s.part('harp').add(pluck(m + 12, 2.6), s.t(bar, k * 0.75), 0.35, 0.3)
    # the world and its wardens: a violin's song of the twelve lanterns
    bright_line = [[(74, 2), (78, 1), (81, 1)], [(79, 3), (78, 1)], [(78, 2), (76, 1), (74, 1)], [(76, 4)]]
    for start, dur, m in s.line(bright_line, 1):
        s.part('solo').add(O.violin_note(m, dur), start, 0.15, 0.26)
    for start, dur, m in s.line(bright_line[2:], 3):
        s.choir('ah').add(O.choir_voice(m - 12, dur, attack=0.4, voices=5), start, -0.1, 0.32)
    # the Dusk King rises: the cello turns the theme into minor, low brass beneath it
    for start, dur, m in s.line([[(50, 2), (53, 1), (57, 1)], [(58, 3), (57, 1)]], 5):
        s.part('solo').add(O.cello_note(m, dur), start, -0.1, 0.45)
    s.part('low').add(braam(38, 2 * s.bar), s.t(5), 0.0, 0.5)
    s.part('perc').add(O.timpani(38, 4.0), s.t(5), 0.0, 0.6)
    s.part('perc').add(O.bell(62, 5.0), s.t(5), -0.3, 0.14)
    # the tyrants: Eb grinding against D, war drums, a choir crying out
    for start, dur, m in s.line([[(63, 2), (62, 2)], [(61, 4)]], 7):
        s.part('low').add(O.brass_note(m - 12, dur, swell=True), start, 0.1, 0.4)
        s.choir('ah').add(O.choir_voice(m + 12, dur, attack=0.3, voices=7), start, 0.0, 0.42)
    for bar in (7, 8):
        for beat in (0, 1.5, 2, 3):
            s.part('perc').add(O.taiko(), s.t(bar, beat), -0.1 if beat < 2 else 0.1, 0.55 if beat in (0, 2) else 0.35)
    s.part('perc').add(O.timpani(45, 3.5, roll=True), s.t(8, 1), 0.0, 0.35)
    s.part('perc').add(cymbal_swell(s.bar * 0.9), s.t(8, 0.4), 0.0, 0.3)
    # the last light: the violin sings the opening of the title theme over hushed strings
    for start, dur, m in s.line([[(69, 2), (74, 1), (76, 1)], [(77, 3), (76, 1)], [(74, 2), (72, 1), (70, 1)], [(69, 4)]], 9):
        s.part('solo').add(O.violin_note(m, dur), start, 0.1, 0.36)
    s.part('perc').add(O.bell(81, 6.0), s.t(9), 0.3, 0.16)
    return s


def overworld():
    s = Score(bpm=96, bars=32)
    DM, BB, F, C, A, CM = ([38, 50, 53, 57, 62], [34, 46, 50, 53, 58], [41, 53, 57, 60, 65], [36, 48, 52, 55, 60],
                           [33, 45, 49, 52, 57], [36, 48, 52, 55, 60])
    A_HARM = [DM, BB, F, C, DM, BB, C, A]
    B_HARM = [F, C, DM, BB, F, C, BB, A]
    melody_a = [[(62, 1), (65, 1), (69, 1.5), (67, 0.5)], [(65, 2), (62, 1), (65, 1)], [(64, 1), (65, 1), (67, 1), (69, 1)],
                [(67, 3), (64, 1)], [(62, 1), (65, 1), (69, 1.5), (72, 0.5)], [(70, 2), (69, 1), (65, 1)],
                [(67, 1.5), (65, 0.5), (64, 1), (67, 1)], [(69, 4)]]
    melody_b = [[(72, 2), (77, 1), (76, 1)], [(74, 1.5), (72, 0.5), (67, 2)], [(69, 1), (72, 1), (77, 1), (76, 1)],
                [(74, 3), (70, 1)], [(72, 2), (77, 1), (79, 1)], [(81, 2), (79, 1), (76, 1)],
                [(77, 1), (74, 1), (70, 1), (74, 1)], [(73, 4)]]
    sections = [('A', A_HARM, 1, 0.75), ('A2', A_HARM, 9, 1.0), ('B', B_HARM, 17, 1.0), ('A3', A_HARM, 25, 0.9)]
    for sec, harm, first, level in sections:
        for i, chord in enumerate(harm):
            bar = first + i
            pad(s, chord, bar, level=level * 0.8, choir='ah' if sec in ('A2', 'B') else None, choir_level=0.2)
            ostinato(s, chord, bar, pattern=(0, 1, 2, 1, 0, 1, 3, 1), level=level)
            s.part('perc').add(war_drum(), s.t(bar), 0.0, 0.45 * level)
            if sec != 'A':
                s.part('perc').add(war_drum(), s.t(bar, 2.5), 0.0, 0.3 * level)
                s.part('perc').add(snare(0.25), s.t(bar, 1), 0.2, 0.18 * level)
                s.part('perc').add(snare(0.25), s.t(bar, 3), 0.2, 0.18 * level)
            if i == 0:
                s.part('perc').add(O.timpani(chord[0] + 12 if chord[0] < 40 else chord[0], 3.0), s.t(bar), 0.0, 0.5)
        if sec in ('A2', 'B'):
            s.part('perc').add(cymbal_swell(s.bar), s.t(first + 7), 0.0, 0.25)
    # the horn call, the violins joining it the second time, the lift into F, then horns again
    for start, dur, m in s.line(melody_a, 1):
        s.part('brass').add(horn(m - 12, dur), start, -0.15, 0.55)
    for start, dur, m in s.line(melody_a, 9):
        s.part('brass').add(horn(m - 12, dur), start, -0.15, 0.5)
        s.part('strings').add(O.string_note(m + 12, dur, bright=0.7, voices=4, attack=0.12, release=0.5), start, 0.2, 0.32)
    for start, dur, m in s.line(melody_b, 17):
        s.part('strings').add(O.string_note(m, dur, bright=0.7, voices=5, attack=0.15, release=0.6), start, 0.2, 0.4)
        s.part('brass').add(horn(m - 12, dur), start, -0.2, 0.4)
    for start, dur, m in s.line(melody_a, 25):
        s.part('brass').add(horn(m - 12, dur), start, -0.15, 0.5)
        s.part('solo').add(flute_note(m + 12, dur), start, 0.3, 0.16)
    return s


def town():
    s = Score(bpm=104, bars=24, beats=3)
    F, C, DM, BB, AM, GM = ([41, 53, 57, 60, 65], [36, 48, 52, 55, 60], [38, 50, 53, 57, 62], [34, 46, 50, 53, 58],
                            [33, 45, 52, 57, 60], [31, 43, 50, 55, 58])
    A_HARM = [F, C, DM, BB, F, C, BB, C]
    B_HARM = [DM, AM, BB, F, GM, C, F, C]
    melody_a = [[(72, 1), (69, 1), (72, 1)], [(74, 2), (72, 1)], [(69, 1), (72, 1), (77, 1)], [(74, 3)],
                [(72, 1), (77, 1), (76, 1)], [(74, 1), (72, 1), (70, 1)], [(69, 1), (67, 1), (65, 1)], [(67, 3)]]
    melody_b = [[(74, 1), (77, 1), (81, 1)], [(79, 2), (76, 1)], [(77, 1), (74, 1), (70, 1)], [(72, 3)],
                [(70, 1), (74, 1), (79, 1)], [(77, 2), (76, 1)], [(77, 2), (72, 1)], [(67, 1), (69, 1), (70, 1)]]
    for first, harm, sec in ((1, A_HARM, 'A'), (9, B_HARM, 'B'), (17, A_HARM, 'A2')):
        for i, chord in enumerate(harm):
            bar = first + i
            low, *upper = chord
            # the waltz: a plucked bass on one, harp chords on two and three
            s.part('harp').add(pizz(low + 12, 1.0), s.t(bar), -0.2, 0.75)
            for beat in (1, 2):
                for k, m in enumerate(upper[:3]):
                    s.part('harp').add(pluck(m + 12, 0.9, 0.4), s.t(bar, beat), 0.1 + 0.15 * k, 0.22)
            if sec != 'A':
                pad(s, chord, bar, level=0.45, bright=0.45, choir='oo' if sec == 'A2' else None, choir_level=0.18, bass=False)
            if i % 4 == 0:
                s.part('perc').add(O.bell(upper[-1] + 12, 3.0), s.t(bar), 0.4, 0.05)
            # a frame drum keeping the dance
            s.part('perc').add(snare(0.18, 0.5), s.t(bar), 0.0, 0.12)
            s.part('perc').add(snare(0.12, 0.3), s.t(bar, 2), 0.0, 0.08)
    for start, dur, m in s.line(melody_a, 1):
        s.part('solo').add(flute_note(m, dur), start, 0.15, 0.3)
    for start, dur, m in s.line(melody_b, 9):
        s.part('solo').add(O.violin_note(m, dur), start, -0.1, 0.32)
    for start, dur, m in s.line(melody_a, 17):
        s.part('solo').add(flute_note(m + 12, dur), start, 0.25, 0.22)
        s.part('solo').add(O.violin_note(m, dur), start, -0.15, 0.24)
    return s


def castle():
    s = Score(bpm=72, bars=16)
    BB, F_A, GM, EB, BB_F, F, DM, CM = ([34, 46, 53, 58, 62], [33, 45, 53, 57, 60], [31, 43, 50, 55, 58], [39, 51, 55, 58, 63],
                                        [29, 46, 50, 53, 58], [41, 53, 57, 60, 65], [38, 50, 53, 57, 62], [36, 48, 51, 55, 60])
    harm = [BB, F_A, GM, EB, BB_F, F, EB, F, BB, DM, EB, CM, GM, EB, F, F]
    chorale = [[(70, 2), (74, 2)], [(72, 2), (69, 2)], [(70, 1), (74, 1), (79, 2)], [(77, 2), (75, 2)],
               [(74, 2), (77, 2)], [(77, 1), (75, 1), (74, 1), (72, 1)], [(70, 2), (72, 2)], [(72, 4)],
               [(74, 2), (77, 2)], [(81, 2), (77, 2)], [(79, 1.5), (77, 0.5), (75, 2)], [(75, 1), (74, 1), (72, 2)],
               [(74, 2), (79, 2)], [(82, 2), (79, 1), (77, 1)], [(77, 2), (75, 1), (74, 1)], [(72, 4)]]
    for i, chord in enumerate(harm):
        bar = 1 + i
        second = bar > 8
        # the chorale's harmony in the low brass, strings under it the second time
        low, *upper = chord
        s.part('brass').add(O.brass_note(low, s.bar), s.t(bar), -0.1, 0.3)
        s.part('brass').add(horn(upper[0], s.bar), s.t(bar), 0.15, 0.3)
        s.part('brass').add(horn(upper[1], s.bar), s.t(bar), -0.25, 0.22)
        pad(s, chord, bar, level=0.85 if second else 0.5, choir='ah' if second else 'oo', choir_level=0.3 if second else 0.16)
        if bar in (1, 9):
            s.part('perc').add(O.timpani(46, 4.0), s.t(bar), 0.0, 0.55)
            s.part('perc').add(O.bell(82, 6.0), s.t(bar), -0.3, 0.13)
        if bar in (8, 16):
            s.part('perc').add(O.timpani(41, 3.5, roll=True), s.t(bar, 1), 0.0, 0.32)
    for start, dur, m in s.line(chorale[:8], 1):
        s.part('brass').add(horn(m - 12, dur), start, 0.0, 0.5)
    for start, dur, m in s.line(chorale[8:], 9):
        s.part('brass').add(O.brass_note(m - 12, dur, swell=False), start, 0.0, 0.32)
        s.choir('ah').add(O.choir_voice(m, dur, attack=0.3, release=1.0, voices=6), start, 0.05, 0.45)
        s.part('strings').add(O.string_note(m + 12, dur, bright=0.65, voices=4, attack=0.2), start, 0.25, 0.18)
    return s


def dungeon():
    s = Score(bpm=56, bars=16, tail=7.0)
    EM, F, CMAJ7, AM, B = ([28, 40, 52, 55, 59], [29, 41, 53, 57, 60], [36, 48, 52, 55, 59], [33, 45, 52, 57, 60],
                           [35, 47, 51, 54, 59])
    harm = [EM, EM, F, F, EM, EM, CMAJ7, CMAJ7, AM, AM, F, F, EM, EM, B, B]
    for i, chord in enumerate(harm):
        bar = 1 + i
        if i % 2 == 0:
            pad(s, chord, bar, beats=8, level=0.5, bright=0.35, choir='oo', choir_level=0.24)
            s.part('low').add(O.string_note(28, 2 * s.bar, bright=0.25, voices=3, attack=1.5), s.t(bar), 0.0, 0.3)
            # a slow heartbeat
            s.part('perc').add(O.timpani(28, 3.0), s.t(bar), 0.0, 0.3)
            s.part('perc').add(O.timpani(28, 3.0), s.t(bar, 0.6), 0.0, 0.18)
    # the cello wanders; the half-step E-F is the cave's sigh
    wander = [[(52, 3), (53, 1)], [(52, 4)], [(53, 2), (55, 1), (57, 1)], [(55, 4)],
              [(52, 2), (59, 2)], [(60, 3), (59, 1)], [(55, 2), (52, 2)], [(52, 4)]]
    for start, dur, m in s.line(wander, 1):
        s.part('solo').add(O.cello_note(m, dur, release=0.8), start, -0.15, 0.32)
    for start, dur, m in s.line(wander, 9, 12):
        s.part('solo').add(O.violin_note(m, dur, release=0.9), start, 0.2, 0.18)
    # water falling in the dark: high plucks and far bells, at seeded moments
    g = np.random.default_rng(56)
    phrygian = [64, 65, 67, 69, 71, 72, 74, 76]
    for bar in range(1, 17):
        for _ in range(2):
            s.part('harp').add(pluck(int(g.choice(phrygian)) + 12, 2.4, 0.3), s.t(bar, float(g.uniform(0, 4))), float(g.uniform(-0.8, 0.8)), 0.12)
    for bar, m in ((1, 76), (5, 77), (9, 72), (13, 71)):
        s.part('perc').add(O.bell(m, 6.0), s.t(bar, 2), 0.4, 0.07)
    return s


def battle():
    s = Score(bpm=144, bars=24)
    AM, F, G, EM, E, DM = ([33, 45, 52, 57, 60], [29, 41, 53, 57, 60], [31, 43, 50, 55, 59], [28, 40, 52, 55, 59],
                           [28, 40, 52, 56, 59], [26, 38, 53, 57, 62])
    A_HARM = [AM, F, G, EM, AM, F, G, E]
    B_HARM = [DM, AM, F, E, DM, AM, F, E]
    melody_a = [[(69, 1), (72, 1), (76, 1.5), (74, 0.5)], [(72, 1), (69, 1), (65, 2)], [(67, 1), (71, 1), (74, 1), (79, 1)],
                [(76, 3), (71, 1)], [(69, 1), (72, 1), (76, 1), (81, 1)], [(77, 2), (76, 1), (72, 1)],
                [(74, 1), (71, 1), (74, 1), (79, 1)], [(80, 4)]]
    melody_b = [[(74, 2), (77, 2)], [(76, 1), (72, 1), (69, 2)], [(72, 1), (77, 1), (81, 2)], [(80, 2), (76, 2)],
                [(77, 1), (74, 1), (77, 1), (81, 1)], [(84, 2), (81, 2)], [(77, 1), (81, 1), (84, 1), (81, 1)], [(80, 2), (83, 2)]]
    for first, harm, sec in ((1, A_HARM, 'A'), (9, B_HARM, 'B'), (17, A_HARM, 'A2')):
        for i, chord in enumerate(harm):
            bar = first + i
            ostinato(s, chord, bar, pattern=(0, 0, 2, 0, 1, 0, 2, 3), step=0.5, level=1.0)
            pad(s, chord, bar, level=0.55, bright=0.6, choir='ah' if sec == 'B' else None, choir_level=0.28, bass=False)
            low = chord[0]
            # low brass stabs, syncopated
            for beat in (0, 1.5, 3):
                s.part('brass').add(O.brass_note(low + 12, 0.35, swell=False), s.t(bar, beat), -0.1, 0.38)
            s.part('low').add(O.string_note(low, s.bar, bright=0.5, voices=3, attack=0.05), s.t(bar), 0.0, 0.5)
            # war drums and snare
            for beat in (0, 0.5, 2, 2.5):
                s.part('perc').add(war_drum(0.8), s.t(bar, beat), 0.0, 0.5 if beat in (0, 2) else 0.3)
            for beat in (1, 3):
                s.part('perc').add(snare(0.3), s.t(bar, beat), 0.15, 0.28)
            if i % 2 == 1:
                s.part('perc').add(snare(0.2, 0.6), s.t(bar, 3.5), 0.15, 0.2)
            if i == 0:
                s.part('perc').add(O.timpani(low + 12, 2.5), s.t(bar), 0.0, 0.6)
        s.part('perc').add(cymbal_swell(s.bar), s.t(first + 7), 0.0, 0.32)
    for start, dur, m in s.line(melody_a, 1):
        s.part('brass').add(horn(m - 12, dur), start, -0.2, 0.55)
        s.part('strings').add(O.string_note(m, dur, bright=0.75, voices=4, attack=0.05, release=0.3), start, 0.2, 0.3)
    for start, dur, m in s.line(melody_b, 9):
        s.part('strings').add(O.string_note(m, dur, bright=0.8, voices=5, attack=0.05, release=0.35), start, 0.2, 0.42)
        s.part('brass').add(horn(m - 24, dur), start, -0.2, 0.4)
    for start, dur, m in s.line(melody_a, 17):
        s.part('brass').add(O.brass_note(m - 12, dur, swell=False), start, -0.2, 0.45)
        s.part('strings').add(O.string_note(m + 12, dur, bright=0.8, voices=5, attack=0.05, release=0.3), start, 0.25, 0.3)
    return s


def boss():
    s = Score(bpm=126, bars=24)
    CM, AB, FM, G, DB, BDIM = ([36, 48, 55, 60, 63], [32, 44, 56, 60, 63], [29, 41, 56, 60, 65], [31, 43, 55, 59, 62],
                               [37, 49, 56, 61, 65], [35, 47, 53, 59, 62])
    A_HARM = [CM, AB, FM, G, CM, DB, BDIM, G]
    B_HARM = [AB, FM, DB, G, AB, DB, BDIM, G]
    melody_a = [[(60, 2), (63, 1), (67, 1)], [(68, 3), (67, 1)], [(65, 1), (68, 1), (72, 2)], [(71, 3), (67, 1)],
                [(72, 2), (75, 1), (74, 1)], [(73, 2), (72, 1), (68, 1)], [(71, 2), (74, 1), (77, 1)], [(79, 4)]]
    melody_b = [[(72, 2), (75, 2)], [(77, 2), (72, 2)], [(73, 1), (77, 1), (80, 2)], [(79, 4)],
                [(75, 1), (77, 1), (79, 1), (80, 1)], [(82, 2), (80, 1), (77, 1)], [(77, 1), (74, 1), (71, 1), (74, 1)], [(67, 4)]]
    for first, harm, sec in ((1, A_HARM, 'A'), (9, B_HARM, 'B'), (17, A_HARM, 'A2')):
        for i, chord in enumerate(harm):
            bar = first + i
            low, *upper = chord
            ostinato(s, chord, bar, pattern=(0, 1, 0, 2, 0, 1, 0, 3), step=0.5, level=0.9, octave=-12)
            pad(s, chord, bar, level=0.6, bright=0.5, bass=False)
            s.part('low').add(braam(low + 12, s.bar), s.t(bar), 0.0, 0.42)
            # the choir chants the chord on the eighths of beats one and three
            for beat in (0, 0.5, 2, 2.5):
                for k, m in enumerate(upper[1:]):
                    s.choir('ah').add(O.choir_voice(m, 0.22 * s.beat * 2, attack=0.02, release=0.15, voices=4), s.t(bar, beat),
                                      -0.3 + 0.3 * k, 0.3 if sec != 'A' else 0.2)
            # timpani pounding, taiko on the off-beats
            for beat in (0, 1, 2, 3):
                s.part('perc').add(O.timpani(low + 12 if beat % 2 == 0 else low + 19, 1.6), s.t(bar, beat), 0.0, 0.42 if beat == 0 else 0.28)
            for beat in (1.5, 3.5):
                s.part('perc').add(O.taiko(1.2), s.t(bar, beat), 0.1, 0.35)
            if sec != 'A':
                s.part('perc').add(snare(0.3), s.t(bar, 3), 0.15, 0.22)
        s.part('perc').add(cymbal_swell(s.bar), s.t(first + 7), 0.0, 0.35)
    for start, dur, m in s.line(melody_a, 1):
        s.part('brass').add(O.brass_note(m - 12, dur, swell=False), start, -0.15, 0.55)
        s.part('brass').add(O.brass_note(m - 24, dur, swell=False), start, 0.15, 0.35)
    for start, dur, m in s.line(melody_b, 9):
        s.choir('ah').add(O.choir_voice(m, dur, attack=0.12, release=0.6, voices=7), start, 0.0, 0.55)
        s.part('brass').add(O.brass_note(m - 24, dur, swell=False), start, 0.15, 0.4)
    for start, dur, m in s.line(melody_a, 17):
        s.part('brass').add(O.brass_note(m - 12, dur, swell=False), start, -0.15, 0.5)
        s.choir('ah').add(O.choir_voice(m + 12, dur, attack=0.12, release=0.6, voices=7), start, 0.0, 0.42)
        s.part('strings').add(O.string_note(m + 12, dur, bright=0.8, voices=4, attack=0.05), start, 0.25, 0.25)
    return s


PIECES = {
    'prologue': (prologue, dict(wet=0.45)),
    'orch_overworld': (overworld, dict()),
    'orch_town': (town, dict(wet=0.32)),
    'orch_castle': (castle, dict(wet=0.45)),
    'orch_dungeon': (dungeon, dict(wet=0.5)),
    'orch_battle': (battle, dict(wet=0.3, drive=1.7)),
    'orch_boss': (boss, dict(wet=0.32, drive=1.8)),
}


def reseed(name):
    """Each piece gets its own seed, so rendering one alone gives the same file as rendering all."""
    global RNG
    RNG = O.RNG = np.random.default_rng(sum(name.encode()) * 7919)


def main(names):
    for name in names or PIECES:
        build, opts = PIECES[name]
        reseed(name)
        s = build()
        write(name, *s.master(**opts), s.length)


if __name__ == '__main__':
    main(sys.argv[1:])
