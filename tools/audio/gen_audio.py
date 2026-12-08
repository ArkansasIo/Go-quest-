"""
Generates the original Lanterns of Aelmoor soundtrack and sound effects (chiptune style):
two pulse channels, a triangle bass and a noise drum channel, rendered with numpy and
encoded to OGG (and an AAC .m4a copy for Safari) with ffmpeg into public/res/audio/.

Every track is composed from seeded motifs over a chord progression (A A' B A form), so
re-running the script gives the same music.

The title screen plays the orchestral theme from gen_title_theme.py (title_theme.ogg); the chiptune
'title' track below is kept as an alternative.

Run:  python3 tools/audio/gen_audio.py            (everything)
      python3 tools/audio/gen_audio.py --missing  (only files that do not exist yet)
"""
import os
import random
import subprocess
import tempfile
import wave

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'res', 'audio')
SR = 22050

# ------------------------------------------------------------------ synthesis


def note_freq(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def pulse(freq, dur, duty=0.5, vol=0.25):
    n = int(SR * dur)
    if freq <= 0 or n <= 0:
        return np.zeros(n)
    t = np.arange(n) / SR
    phase = (t * freq) % 1.0
    wave_ = np.where(phase < duty, 1.0, -1.0)
    return wave_ * vol * envelope(n, attack=0.005, release=min(0.06, dur * 0.4), sustain=0.75)


def triangle(freq, dur, vol=0.35):
    n = int(SR * dur)
    if freq <= 0 or n <= 0:
        return np.zeros(n)
    t = np.arange(n) / SR
    phase = (t * freq) % 1.0
    wave_ = 4 * np.abs(phase - 0.5) - 1
    # quantise like a 4-bit triangle
    wave_ = np.round(wave_ * 8) / 8
    return wave_ * vol * envelope(n, attack=0.002, release=min(0.03, dur * 0.3), sustain=1.0)


def noise(dur, vol=0.2, decay=30.0, seed=0):
    n = int(SR * dur)
    rng = np.random.default_rng(seed)
    t = np.arange(n) / SR
    return rng.uniform(-1, 1, n) * vol * np.exp(-t * decay)


def envelope(n, attack=0.01, release=0.05, sustain=0.8):
    env = np.full(n, sustain)
    a = max(1, int(SR * attack))
    r = max(1, int(SR * release))
    env[:a] = np.linspace(0, 1, a) if a < n else 1
    if a < n:
        decay_len = min(n - a, int(SR * 0.05))
        env[a:a + decay_len] = np.linspace(1, sustain, decay_len)
    if r < n:
        env[-r:] *= np.linspace(1, 0, r)
    return env


def mix_into(buf, sig, start):
    end = min(len(buf), start + len(sig))
    if start < len(buf):
        buf[start:end] += sig[:end - start]


# ------------------------------------------------------------------ composition

SCALES = {
    'major': [0, 2, 4, 5, 7, 9, 11],
    'minor': [0, 2, 3, 5, 7, 8, 10],
    'dorian': [0, 2, 3, 5, 7, 9, 10],
    'mixolydian': [0, 2, 4, 5, 7, 9, 10],
    'phrygian': [0, 1, 3, 5, 7, 8, 10],
    'harmonic': [0, 2, 3, 5, 7, 8, 11],
    'lydian': [0, 2, 4, 6, 7, 9, 11],
}


def degree_to_midi(root, scale, degree):
    steps = SCALES[scale]
    octave, idx = divmod(degree, len(steps))
    return root + 12 * octave + steps[idx]


RHYTHMS = {
    'march': [[1, 0.5, 0.5, 1, 1], [0.5, 0.5, 0.5, 0.5, 1, 1], [1.5, 0.5, 1, 1], [2, 1, 1]],
    'flow': [[1, 1, 1, 1], [1.5, 0.5, 1, 1], [2, 1, 1], [1, 1, 2]],
    'lively': [[0.5, 0.5, 1, 0.5, 0.5, 1], [0.5, 0.5, 0.5, 0.5, 1, 1], [1, 0.5, 0.5, 1, 1]],
    'slow': [[2, 2], [3, 1], [1, 1, 2], [4]],
    'battle': [[0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1], [0.25, 0.25, 0.5, 0.5, 0.5, 1, 1], [0.5, 0.5, 1, 0.5, 0.5, 1]],
    'gallop': [[0.75, 0.25, 0.75, 0.25, 1, 1], [0.5, 0.25, 0.25, 0.5, 0.25, 0.25, 1, 1], [0.75, 0.25, 2, 1]],
    'sway': [[1.5, 0.5, 1.5, 0.5], [1, 0.5, 0.5, 2], [1.5, 1.5, 1]],
    'eerie': [[3, 1], [1, 3], [2, 1, 1], [4]],
}


def make_motif(rng, rhythm_set, chord_degree, length_beats=4):
    """A one-bar motif: (beats, degree offset) pairs walking around chord tones."""
    rhythm = rng.choice(RHYTHMS[rhythm_set])
    notes = []
    deg = chord_degree + rng.choice([0, 2, 4])
    for beats in rhythm:
        notes.append((beats, deg))
        step = rng.choice([-2, -1, -1, 1, 1, 2, 0, 3, -3])
        deg = max(chord_degree - 3, min(chord_degree + 9, deg + step))
    return notes


def compose(spec):
    """Renders one track from a spec dict. Returns a float numpy array."""
    rng = random.Random(spec['name'])
    bpm = spec['bpm']
    beat = 60 / bpm
    root = spec['root']
    scale = spec['scale']
    prog = spec['progression']  # chord degrees per bar
    bars_per_section = len(prog)
    form = spec.get('form', ['A', 'A2', 'B', 'A'])
    rhythm_set = spec['rhythm']
    motifs = {
        'A': [make_motif(rng, rhythm_set, d) for d in prog],
        'B': [make_motif(rng, rhythm_set, d + 2) for d in prog],
    }
    motifs['A2'] = [m if i % 2 == 0 else make_motif(rng, rhythm_set, prog[i]) for i, m in enumerate(motifs['A'])]
    total_bars = bars_per_section * len(form)
    total = int(SR * beat * 4 * total_bars) + SR // 4
    lead = np.zeros(total)
    harm = np.zeros(total)
    bass = np.zeros(total)
    drums = np.zeros(total)
    duty = spec.get('duty', 0.25)
    lead_vol = spec.get('lead_vol', 0.16)
    t = 0.0
    for section in form:
        section_motifs = motifs[section]
        for bar, chord in enumerate(prog):
            bar_start = t
            # melody
            pos = bar_start
            for beats, deg in section_motifs[bar]:
                midi = degree_to_midi(root + 12, scale, deg)
                dur = beats * beat
                mix_into(lead, pulse(note_freq(midi), dur * 0.92, duty, lead_vol), int(pos * SR))
                pos += dur
            # harmony: chord pads (arpeggio or sustained)
            chord_notes = [degree_to_midi(root, scale, chord + k) for k in (0, 2, 4)]
            if spec.get('arp', True):
                step = beat / 2
                for i in range(8):
                    n = chord_notes[i % 3] + (12 if i % 6 >= 3 else 0)
                    mix_into(harm, pulse(note_freq(n), step * 0.8, 0.5, spec.get('harm_vol', 0.06)), int((bar_start + i * step) * SR))
            else:
                for n in chord_notes:
                    mix_into(harm, pulse(note_freq(n), beat * 4 * 0.95, 0.5, spec.get('harm_vol', 0.035)), int(bar_start * SR))
            # bass
            bass_root = degree_to_midi(root - 12, scale, chord)
            pattern = spec.get('bass', 'root')
            if pattern == 'walk':
                for i, off in enumerate((0, 2, 4, 2)):
                    mix_into(bass, triangle(note_freq(degree_to_midi(root - 12, scale, chord + off)), beat * 0.9), int((bar_start + i * beat) * SR))
            elif pattern == 'pulse':
                for i in range(8):
                    n = bass_root + (12 if i % 2 else 0)
                    mix_into(bass, triangle(note_freq(n), beat / 2 * 0.85), int((bar_start + i * beat / 2) * SR))
            else:
                mix_into(bass, triangle(note_freq(bass_root), beat * 2 * 0.95), int(bar_start * SR))
                mix_into(bass, triangle(note_freq(bass_root + 7), beat * 2 * 0.95), int((bar_start + 2 * beat) * SR))
            # drums
            drum = spec.get('drums')
            if drum:
                for i in range(8):
                    at = int((bar_start + i * beat / 2) * SR)
                    if drum == 'battle':
                        mix_into(drums, noise(0.06, 0.12, 60, i), at)
                        if i % 4 == 0:
                            mix_into(drums, noise(0.12, 0.2, 18, 100 + i), at)
                    elif drum == 'march':
                        if i % 2 == 0:
                            mix_into(drums, noise(0.08, 0.13 if i % 4 == 0 else 0.07, 40, i), at)
                    elif drum == 'soft' and i % 4 == 2:
                        mix_into(drums, noise(0.05, 0.05, 70, i), at)
                    elif drum == 'gallop' and i % 4 in (0, 1, 3):
                        mix_into(drums, noise(0.05, 0.1 if i % 4 == 0 else 0.06, 55, i), at)
                    elif drum == 'tribal':
                        if i % 4 in (0, 3):
                            mix_into(drums, noise(0.14, 0.18, 14, 200 + i), at)
                        elif i % 2:
                            mix_into(drums, noise(0.04, 0.05, 80, i), at)
                    elif drum == 'heavy':
                        mix_into(drums, noise(0.05, 0.1, 70, i), at)
                        if i % 2 == 0:
                            mix_into(drums, noise(0.16, 0.24, 12, 300 + i), at)
            t += beat * 4
    out = lead + harm + bass + drums
    peak = np.max(np.abs(out)) or 1
    return out / peak * 0.85


TRACKS = [
    dict(name='title', file='title', bpm=84, root=57, scale='dorian', progression=[0, 5, 3, 4, 0, 5, 6, 4],
         rhythm='slow', arp=False, bass='root', duty=0.5, lead_vol=0.2, form=['A', 'B', 'A']),
    dict(name='lanternhold', file='castle', bpm=96, root=60, scale='major', progression=[0, 3, 4, 0, 5, 3, 1, 4],
         rhythm='march', bass='walk', drums='march'),
    dict(name='lanternhold_lower', file='castle_lower', bpm=88, root=55, scale='mixolydian', progression=[0, 6, 3, 4],
         rhythm='flow', bass='root'),
    dict(name='village', file='town', bpm=108, root=62, scale='major', progression=[0, 4, 5, 3, 0, 4, 3, 4],
         rhythm='lively', bass='walk', drums='soft'),
    dict(name='heartland', file='overworld', bpm=112, root=60, scale='major', progression=[0, 5, 3, 4, 0, 5, 1, 4],
         rhythm='march', bass='pulse', drums='march'),
    dict(name='southreach', file='overworld_south', bpm=100, root=62, scale='dorian', progression=[0, 3, 6, 4, 0, 3, 4, 4],
         rhythm='flow', bass='walk', drums='soft'),
    dict(name='eastmarch', file='overworld_east', bpm=104, root=57, scale='minor', progression=[0, 5, 2, 6, 0, 3, 4, 4],
         rhythm='march', bass='pulse', drums='march'),
    dict(name='duskmoor', file='overworld_dusk', bpm=76, root=52, scale='phrygian', progression=[0, 1, 0, 6, 0, 1, 4, 0],
         rhythm='slow', arp=False, bass='root', duty=0.125),
    dict(name='dungeon', file='dungeon', bpm=80, root=50, scale='harmonic', progression=[0, 5, 0, 4, 0, 5, 6, 4],
         rhythm='slow', bass='root', arp=True, harm_vol=0.04, duty=0.125),
    dict(name='battle', file='battle', bpm=152, root=57, scale='harmonic', progression=[0, 0, 5, 4, 0, 0, 6, 4],
         rhythm='battle', bass='pulse', drums='battle', lead_vol=0.15, form=['A', 'A2', 'B', 'A']),
    dict(name='boss', file='boss', bpm=160, root=52, scale='phrygian', progression=[0, 1, 0, 6, 5, 1, 4, 4],
         rhythm='battle', bass='pulse', drums='battle', lead_vol=0.15, duty=0.5),
    # --- streamed tracks (loaded after the title screen) ---
    # fields
    dict(name='elderwood canopy', file='field_elderwood', bpm=98, root=62, scale='lydian', progression=[0, 1, 4, 0, 5, 3, 1, 4],
         rhythm='flow', bass='walk', drums='soft', lazy=True),
    dict(name='briar and bramble', file='field_thornwood', bpm=110, root=59, scale='dorian', progression=[0, 3, 0, 6, 0, 3, 4, 4],
         rhythm='lively', bass='pulse', drums='soft', duty=0.125, lazy=True),
    dict(name='greypeak ascent', file='field_greypeak', bpm=92, root=55, scale='mixolydian', progression=[0, 6, 3, 0, 4, 6, 3, 4],
         rhythm='march', bass='root', drums='march', duty=0.5, lazy=True),
    dict(name='sands of sandspire', file='field_sandspire', bpm=104, root=57, scale='harmonic', progression=[0, 1, 0, 6, 0, 1, 4, 4],
         rhythm='sway', bass='pulse', drums='tribal', lazy=True),
    dict(name='salt on the wind', file='field_saltreach', bpm=116, root=64, scale='major', progression=[0, 3, 4, 0, 5, 3, 4, 4],
         rhythm='sway', bass='walk', drums='soft', lazy=True),
    dict(name='frostmarch', file='field_frostmarch', bpm=86, root=52, scale='minor', progression=[0, 5, 3, 6, 0, 5, 4, 4],
         rhythm='slow', arp=True, bass='root', duty=0.125, harm_vol=0.05, lazy=True),
    dict(name='the verdant deep', file='field_verdantdeep', bpm=100, root=60, scale='dorian', progression=[0, 3, 0, 4, 5, 3, 1, 4],
         rhythm='flow', bass='pulse', drums='tribal', lazy=True),
    dict(name='silverhaven lights', file='field_silverhaven', bpm=94, root=65, scale='lydian', progression=[0, 4, 1, 5, 0, 4, 3, 4],
         rhythm='flow', bass='walk', duty=0.125, harm_vol=0.05, lazy=True),
    dict(name='under the lantern moon', file='field_night', bpm=72, root=57, scale='minor', progression=[0, 5, 3, 4, 0, 5, 6, 4],
         rhythm='eerie', arp=True, bass='root', duty=0.5, lead_vol=0.13, harm_vol=0.04, lazy=True),
    dict(name='gallop across aelmoor', file='riding', bpm=138, root=60, scale='major', progression=[0, 4, 5, 3, 0, 4, 1, 4],
         rhythm='gallop', bass='pulse', drums='gallop', lazy=True),
    # towns
    dict(name='harbour bells', file='town_port', bpm=112, root=62, scale='mixolydian', progression=[0, 3, 6, 0, 4, 3, 6, 4],
         rhythm='sway', bass='walk', drums='soft', lazy=True),
    dict(name='stonekin hearth', file='town_mountain', bpm=96, root=55, scale='major', progression=[0, 4, 3, 0, 5, 3, 4, 4],
         rhythm='march', bass='walk', drums='march', duty=0.5, lazy=True),
    dict(name='cinder bazaar', file='town_desert', bpm=106, root=57, scale='phrygian', progression=[0, 1, 6, 0, 0, 1, 4, 0],
         rhythm='lively', bass='pulse', drums='tribal', lazy=True),
    dict(name='little village', file='village', bpm=118, root=67, scale='major', progression=[0, 3, 4, 0, 0, 3, 4, 4],
         rhythm='lively', bass='walk', drums='soft', duty=0.125, lazy=True),
    # dungeons
    dict(name='dripping stone', file='cave', bpm=78, root=48, scale='minor', progression=[0, 6, 5, 4, 0, 6, 5, 4],
         rhythm='eerie', bass='root', duty=0.125, harm_vol=0.04, lazy=True),
    dict(name='the restless dead', file='crypt', bpm=70, root=49, scale='phrygian', progression=[0, 1, 0, 4, 0, 1, 6, 4],
         rhythm='eerie', arp=False, bass='root', duty=0.5, lead_vol=0.14, lazy=True),
    dict(name='forgotten ruins', file='ruins', bpm=84, root=53, scale='dorian', progression=[0, 6, 3, 4, 0, 6, 1, 4],
         rhythm='slow', bass='walk', duty=0.25, lazy=True),
    dict(name='crystal hollow', file='ice_cavern', bpm=82, root=59, scale='lydian', progression=[0, 1, 4, 3, 0, 1, 5, 4],
         rhythm='slow', bass='root', duty=0.125, harm_vol=0.05, lazy=True),
    dict(name='forge of the deep', file='fire_depths', bpm=120, root=50, scale='harmonic', progression=[0, 0, 5, 4, 0, 1, 5, 4],
         rhythm='march', bass='pulse', drums='heavy', duty=0.5, lazy=True),
    dict(name='sunken halls', file='sunken', bpm=76, root=52, scale='dorian', progression=[0, 3, 0, 6, 0, 3, 4, 4],
         rhythm='sway', bass='root', duty=0.125, harm_vol=0.045, lazy=True),
    # instances
    dict(name='the gatehall', file='gatehall', bpm=90, root=55, scale='mixolydian', progression=[0, 3, 6, 4, 0, 3, 1, 4],
         rhythm='march', bass='walk', drums='soft', duty=0.5, lazy=True),
    dict(name='four against the dark', file='group_dungeon', bpm=118, root=52, scale='minor', progression=[0, 5, 6, 4, 0, 5, 3, 4],
         rhythm='march', bass='pulse', drums='march', lazy=True),
    dict(name='twelve banners', file='raid', bpm=126, root=50, scale='harmonic', progression=[0, 5, 0, 4, 0, 6, 5, 4],
         rhythm='march', bass='pulse', drums='heavy', duty=0.5, lead_vol=0.15, lazy=True),
    dict(name='the crucible', file='trial', bpm=132, root=57, scale='dorian', progression=[0, 6, 3, 4, 0, 6, 1, 4],
         rhythm='battle', bass='pulse', drums='march', lazy=True),
    dict(name='tower of trials', file='tower', bpm=100, root=55, scale='minor', progression=[0, 2, 5, 4, 0, 2, 6, 4],
         rhythm='flow', bass='walk', drums='soft', duty=0.25, lazy=True),
    dict(name='riftlight', file='rift', bpm=110, root=58, scale='lydian', progression=[0, 1, 0, 5, 0, 1, 3, 4],
         rhythm='lively', bass='pulse', drums='tribal', duty=0.125, lazy=True),
    # battles
    dict(name='moonlit skirmish', file='battle_night', bpm=148, root=55, scale='minor', progression=[0, 0, 5, 6, 0, 0, 3, 4],
         rhythm='battle', bass='pulse', drums='battle', lead_vol=0.15, lazy=True),
    dict(name='arch tyrant', file='arch_boss', bpm=168, root=50, scale='harmonic', progression=[0, 1, 0, 5, 0, 1, 6, 4],
         rhythm='battle', bass='pulse', drums='heavy', lead_vol=0.15, duty=0.5, lazy=True),
    dict(name='raid lord', file='raid_boss', bpm=156, root=48, scale='phrygian', progression=[0, 0, 1, 6, 0, 0, 5, 4],
         rhythm='battle', bass='pulse', drums='heavy', lead_vol=0.15, lazy=True),
    dict(name='arena of honor', file='arena', bpm=144, root=60, scale='mixolydian', progression=[0, 6, 3, 4, 0, 6, 5, 4],
         rhythm='battle', bass='pulse', drums='march', lazy=True),
    dict(name='the dusk king', file='final_boss', bpm=172, root=49, scale='phrygian', progression=[0, 1, 0, 6, 5, 1, 4, 0],
         rhythm='battle', bass='pulse', drums='heavy', lead_vol=0.16, duty=0.5, form=['A', 'A2', 'B', 'B', 'A'], lazy=True),
    dict(name='the shape of a hero', file='character_create', bpm=82, root=60, scale='minor', progression=[0,5,3,4],
         rhythm='slow', bass='root', lazy=True),
    dict(name='oath of the ironbound', file='class_warrior', bpm=116, root=55, scale='dorian', progression=[0,3,4,0],
         rhythm='march', bass='pulse', drums='heavy', lazy=True),
    dict(name='the arcane constellation', file='class_mage', bpm=92, root=62, scale='lydian', progression=[0,4,1,5],
         rhythm='flow', bass='walk', lazy=True),
    dict(name='a knife in the moonlight', file='class_rogue', bpm=128, root=57, scale='phrygian', progression=[0,1,6,4],
         rhythm='lively', bass='pulse', drums='heavy', lazy=True),
    dict(name='vigil of the dawn', file='class_cleric', bpm=78, root=65, scale='major', progression=[0,3,4,0],
         rhythm='slow', bass='root', lazy=True),
    dict(name='elegy for a fallen crown', file='story_grief', bpm=68, root=52, scale='minor', progression=[0,5,3,4],
         rhythm='slow', bass='root', lazy=True),
    dict(name='the truth in the ember', file='story_revelation', bpm=96, root=57, scale='harmonic', progression=[0,1,5,4],
         rhythm='flow', bass='walk', lazy=True),
    dict(name='a dawn reclaimed', file='story_victory', bpm=108, root=60, scale='major', progression=[0,4,5,3],
         rhythm='march', bass='walk', drums='heavy', lazy=True),
    dict(name='the last light', file='cutscene_last_light', bpm=76, root=57, scale='dorian', progression=[0,5,3,4],
         rhythm='slow', bass='root', lazy=True),
    dict(name='where the lanterns lead', file='credits', bpm=88, root=62, scale='major', progression=[0,3,4,0],
         rhythm='slow', bass='walk', lazy=True),
    dict(name='the last light (song)', file='vocal_last_light', bpm=76, root=57, scale='dorian', progression=[0,5,3,4],
         rhythm='slow', bass='root', lazy=True),
    dict(name='crown of ashes (song)', file='vocal_crown_ashes', bpm=92, root=49, scale='phrygian', progression=[0,1,0,6],
         rhythm='eerie', bass='root', lazy=True),
    dict(name='where heroes go to die (song)', file='vocal_heroes', bpm=72, root=53, scale='minor', progression=[0,6,5,4],
         rhythm='slow', bass='root', lazy=True),
    dict(name='the mire remembers', file='field_hollowmere', bpm=84, root=55, scale='dorian', progression=[0,3,0,6],
         rhythm='sway', bass='root', lazy=True),
    dict(name='barrows of the unquiet', file='field_ashenbarrows', bpm=74, root=50, scale='phrygian', progression=[0,1,0,4],
         rhythm='eerie', bass='root', lazy=True),
    dict(name='ashwind expanse', file='field_emberwaste', bpm=104, root=52, scale='harmonic', progression=[0,1,5,4],
         rhythm='march', bass='pulse', drums='heavy', lazy=True),
    dict(name='silver moon glade', file='field_moonglade', bpm=90, root=64, scale='lydian', progression=[0,4,1,5],
         rhythm='flow', bass='walk', lazy=True),
    dict(name='the great lanternhold', file='town_capital', bpm=100, root=60, scale='major', progression=[0,4,3,0],
         rhythm='march', bass='walk', drums='heavy', lazy=True),
    dict(name='the frontier hearth', file='town_frontier', bpm=108, root=57, scale='mixolydian', progression=[0,3,4,0],
         rhythm='lively', bass='walk', drums='heavy', lazy=True),
    dict(name='sanctuary of bells', file='town_sacred', bpm=72, root=65, scale='lydian', progression=[0,4,1,5],
         rhythm='slow', bass='root', lazy=True),
    dict(name='the abyss hungers', file='dungeon_abyss', bpm=66, root=48, scale='phrygian', progression=[0,1,0,6],
         rhythm='eerie', bass='root', lazy=True),
    dict(name='cathedral of the hollow', file='dungeon_shadow', bpm=78, root=50, scale='harmonic', progression=[0,5,1,4],
         rhythm='slow', bass='root', lazy=True),
    dict(name='the dragons sepulchre', file='dungeon_dragon', bpm=88, root=45, scale='minor', progression=[0,6,5,4],
         rhythm='march', bass='pulse', drums='heavy', lazy=True),
    dict(name='citadel of shadowbane', file='instance_citadel', bpm=124, root=48, scale='phrygian', progression=[0,1,0,6],
         rhythm='battle', bass='pulse', drums='heavy', lazy=True),
    dict(name='the twelve banners', file='instance_war', bpm=132, root=50, scale='minor', progression=[0,5,0,4],
         rhythm='march', bass='pulse', drums='heavy', lazy=True),
    dict(name='sanctum of the first flame', file='instance_sanctum', bpm=112, root=57, scale='dorian', progression=[0,3,6,4],
         rhythm='flow', bass='walk', lazy=True),
    dict(name='the apex throne', file='instance_apex', bpm=148, root=49, scale='phrygian', progression=[0,1,0,6],
         rhythm='battle', bass='pulse', drums='heavy', lazy=True),
    dict(name='blood of the fallen', file='battle_elite', bpm=158, root=52, scale='harmonic', progression=[0,1,5,4],
         rhythm='battle', bass='pulse', drums='heavy', lazy=True),
    dict(name='the unbroken champion', file='battle_champion', bpm=164, root=50, scale='minor', progression=[0,5,0,6],
         rhythm='battle', bass='pulse', drums='heavy', lazy=True),
    dict(name='the world-eaters oath', file='boss_dragon', bpm=168, root=45, scale='phrygian', progression=[0,1,0,6],
         rhythm='battle', bass='pulse', drums='heavy', lazy=True),
    dict(name='crown of the fallen', file='boss_shadowbane', bpm=160, root=48, scale='harmonic', progression=[0,1,5,4],
         rhythm='battle', bass='pulse', drums='heavy', lazy=True),
    dict(name='malgreth, king of the eclipse', file='boss_malgreth', bpm=176, root=46, scale='phrygian', progression=[0,1,0,6],
         rhythm='battle', bass='pulse', drums='heavy', lazy=True),
    dict(name='eclipse ascendant', file='boss_phase_two', bpm=180, root=47, scale='phrygian', progression=[0,1,0,5],
         rhythm='battle', bass='pulse', drums='heavy', lazy=True),
    dict(name='requiem of the last king', file='boss_final_requiem', bpm=92, root=48, scale='minor', progression=[0,6,5,4],
         rhythm='slow', bass='root', lazy=True),
]


def jingle(notes, bpm, duty=0.25, bass=True):
    """notes: list of (beats, midi or None)."""
    beat = 60 / bpm
    total = int(SR * beat * sum(b for b, _ in notes)) + SR // 2
    buf = np.zeros(total)
    pos = 0.0
    for beats, midi in notes:
        if midi:
            mix_into(buf, pulse(note_freq(midi), beats * beat * 0.95, duty, 0.22), int(pos * SR))
            mix_into(buf, pulse(note_freq(midi - 12 + 7), beats * beat * 0.95, 0.5, 0.06), int(pos * SR))
            if bass:
                mix_into(buf, triangle(note_freq(midi - 24), beats * beat * 0.95, 0.3), int(pos * SR))
        pos += beats * beat
    peak = np.max(np.abs(buf)) or 1
    return buf / peak * 0.85


JINGLES = {
    'victory': jingle([(0.5, 72), (0.5, 76), (0.5, 79), (1, 84), (0.5, 79), (2, 84)], 140),
    'dead': jingle([(1, 64), (1, 63), (1, 62), (1, 61), (3, 57)], 72, duty=0.5),
    'overnight': jingle([(1, 67), (1, 72), (1, 71), (1, 67), (1, 69), (1, 65), (3, 67)], 96, duty=0.5),
    'special_item': jingle([(0.25, 72), (0.25, 74), (0.25, 76), (0.25, 77), (0.25, 79), (0.25, 81), (0.25, 83), (1.5, 84)], 150),
    'jingle_levelUp': jingle([(0.25, 67), (0.25, 72), (0.25, 76), (0.25, 79), (0.5, 84), (0.25, 83), (1.5, 88)], 150),
    'jingle_questComplete': jingle([(0.5, 72), (0.5, 72), (0.5, 79), (1, 77), (0.5, 76), (2, 79)], 132, duty=0.5),
    'jingle_achievement': jingle([(0.25, 76), (0.25, 79), (0.25, 84), (0.75, 88), (0.25, 84), (1.5, 91)], 160, duty=0.125),
}

# ------------------------------------------------------------------ sound effects


def sweep(f0, f1, dur, duty=0.5, vol=0.3, kind='pulse'):
    n = int(SR * dur)
    t = np.arange(n) / SR
    freq = np.linspace(f0, f1, n)
    phase = np.cumsum(freq) / SR % 1.0
    if kind == 'tri':
        w = 4 * np.abs(phase - 0.5) - 1
    else:
        w = np.where(phase < duty, 1.0, -1.0)
    return w * vol * np.linspace(1, 0.1, n)


def seq(*parts):
    return np.concatenate(parts)


SFX = {
    'menu': pulse(note_freq(84), 0.05, 0.5, 0.3),
    'confirmation': seq(pulse(note_freq(79), 0.06, 0.5, 0.3), pulse(note_freq(86), 0.1, 0.5, 0.3)),
    'talk': pulse(note_freq(76), 0.03, 0.25, 0.2),
    'bump': sweep(140, 90, 0.08, 0.5, 0.35),
    'stairs': seq(*[pulse(note_freq(60 + i * 3), 0.05, 0.5, 0.25) for i in range(6)]),
    'run': seq(*[pulse(note_freq(80 - i * 3), 0.04, 0.5, 0.25) for i in range(8)]),
    'door': seq(noise(0.08, 0.3, 25, 1), sweep(200, 120, 0.15, 0.5, 0.25)),
    'openChest': seq(pulse(note_freq(72), 0.08, 0.5, 0.3), pulse(note_freq(76), 0.08, 0.5, 0.3),
                     pulse(note_freq(79), 0.08, 0.5, 0.3), pulse(note_freq(84), 0.25, 0.5, 0.3)),
    'attack': seq(noise(0.05, 0.25, 50, 2), sweep(900, 300, 0.1, 0.25, 0.2)),
    'hit': seq(noise(0.12, 0.45, 25, 3)),
    'excellentMove': seq(sweep(400, 1400, 0.12, 0.25, 0.3), noise(0.15, 0.4, 20, 4)),
    'receiveDamage': seq(sweep(300, 80, 0.18, 0.5, 0.4), noise(0.1, 0.3, 30, 5)),
    'prepareToAttack': sweep(220, 520, 0.12, 0.5, 0.25),
    'missed1': sweep(700, 200, 0.12, 0.25, 0.22, 'tri'),
    'missed2': sweep(500, 150, 0.14, 0.25, 0.22, 'tri'),
    'castSpell': seq(*[pulse(note_freq(n), 0.04, 0.125, 0.22) for n in (72, 79, 76, 84, 79, 88, 84, 91)]),
    'breatheFire': seq(noise(0.6, 0.45, 3, 6)),
    'coin': seq(pulse(note_freq(88), 0.05, 0.5, 0.25), pulse(note_freq(95), 0.18, 0.5, 0.25)),
    'purchase': seq(pulse(note_freq(84), 0.05, 0.5, 0.25), pulse(note_freq(91), 0.05, 0.5, 0.25), pulse(note_freq(96), 0.14, 0.5, 0.25)),
    'equip': seq(noise(0.03, 0.3, 80, 7), pulse(note_freq(67), 0.06, 0.25, 0.25), pulse(note_freq(74), 0.08, 0.25, 0.2)),
    'denied': seq(pulse(note_freq(52), 0.08, 0.5, 0.3), np.zeros(int(SR * 0.03)), pulse(note_freq(49), 0.14, 0.5, 0.3)),
    'heal': seq(*[pulse(note_freq(n), 0.05, 0.5, 0.2) for n in (72, 76, 79, 84, 88)]),
    'buff': sweep(300, 900, 0.22, 0.125, 0.25),
    'debuff': sweep(700, 180, 0.25, 0.5, 0.25, 'tri'),
    'critical': seq(noise(0.04, 0.4, 60, 8), sweep(1200, 200, 0.12, 0.25, 0.3), noise(0.18, 0.45, 18, 9)),
    'emberBurst': seq(sweep(150, 1600, 0.25, 0.5, 0.3), noise(0.45, 0.5, 6, 10)),
    'craftSuccess': seq(pulse(note_freq(76), 0.07, 0.25, 0.25), pulse(note_freq(81), 0.07, 0.25, 0.25), pulse(note_freq(88), 0.2, 0.25, 0.25)),
    'craftFail': seq(sweep(400, 120, 0.2, 0.5, 0.25), noise(0.08, 0.2, 40, 11)),
    'forge': seq(noise(0.04, 0.5, 90, 12), pulse(note_freq(96), 0.12, 0.5, 0.15)),
    'riftOpen': seq(sweep(80, 600, 0.4, 0.5, 0.25, 'tri'), sweep(600, 1200, 0.2, 0.125, 0.2)),
    'portal': seq(*[sweep(200 + i * 120, 500 + i * 120, 0.06, 0.25, 0.2) for i in range(5)]),
    'partyJoin': seq(pulse(note_freq(72), 0.07, 0.5, 0.25), pulse(note_freq(79), 0.07, 0.5, 0.25), pulse(note_freq(76), 0.12, 0.5, 0.25)),
    'readyCheck': seq(pulse(note_freq(81), 0.1, 0.5, 0.25), np.zeros(int(SR * 0.05)), pulse(note_freq(81), 0.1, 0.5, 0.25), pulse(note_freq(88), 0.2, 0.5, 0.25)),
    'lootRoll': seq(*[noise(0.025, 0.25, 90, 20 + i) for i in range(6)], pulse(note_freq(84), 0.12, 0.5, 0.2)),
    'questAccept': seq(pulse(note_freq(67), 0.08, 0.5, 0.25), pulse(note_freq(74), 0.16, 0.5, 0.25)),
    'mapOpen': seq(noise(0.12, 0.15, 20, 13), pulse(note_freq(79), 0.06, 0.5, 0.15)),
    'pageTurn': noise(0.1, 0.18, 30, 14),
    'mount': seq(*[noise(0.05, 0.22, 50, 30 + i) for i in range(3)], sweep(300, 500, 0.12, 0.5, 0.2)),
    'gather': seq(noise(0.05, 0.3, 60, 15), pulse(note_freq(79), 0.08, 0.25, 0.15)),
    'shieldBlock': seq(noise(0.03, 0.4, 100, 16), pulse(note_freq(91), 0.15, 0.5, 0.12)),
    'footstep': noise(0.03, 0.15, 90, 17),
}

# asset id -> (kind, name)
MANIFEST = {
    # the title theme, the prologue and six core tracks are orchestral (gen_title_theme.py, gen_orchestral.py)
    'MUSIC_TITLE_SCREEN': 'title_theme', 'MUSIC_PROLOGUE': 'prologue', 'MUSIC_TANTEGEL': 'orch_castle',
    'MUSIC_TANTEGEL_LOWER': 'castle_lower', 'MUSIC_TOWN': 'orch_town',
    'MUSIC_OVERWORLD': 'orch_overworld', 'MUSIC_OVERWORLD_SOUTH': 'overworld_south', 'MUSIC_OVERWORLD_EAST': 'overworld_east',
    'MUSIC_OVERWORLD_DUSK': 'overworld_dusk', 'MUSIC_BATTLE': 'orch_battle', 'MUSIC_BOSS': 'orch_boss',
    'MUSIC_DUNGEON_FLOOR_1': 'orch_dungeon', 'dead': 'dead', 'overnight': 'overnight', 'victory': 'victory', 'special': 'special_item',
    'levelUp': 'jingle_levelUp', 'questComplete': 'jingle_questComplete', 'achievement': 'jingle_achievement',
    **{k: f'sfx_{k}' for k in SFX},
}


SKIP_EXISTING = False


def write_ogg(name, data, lazy=False):
    os.makedirs(OUT, exist_ok=True)
    pcm = np.clip(np.nan_to_num(data) * 32767, -32768, 32767).astype(np.int16)
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as tmp:
        path = tmp.name
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    out = os.path.join(OUT, name + '.ogg')
    # streamed tracks use a lower bitrate to keep downloads small
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', path, '-c:a', 'libvorbis', '-q:a', '0' if lazy else '2', out], check=True)
    # AAC copy for browsers that cannot decode OGG (Safari before 18.4)
    # (the AAC encoder can stall on some inputs at 22 kHz, so resample to 24 kHz and time-limit it)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', path, '-ac', '1', '-ar', '24000', '-c:a', 'aac', '-b:a', '32k' if lazy else '48k',
                    out[:-4] + '.m4a'], check=True, timeout=120)
    os.unlink(path)
    return out


def exists(name):
    return SKIP_EXISTING and os.path.exists(os.path.join(OUT, name + '.ogg')) and os.path.exists(os.path.join(OUT, name + '.m4a'))


def main():
    for spec in TRACKS:
        if exists(spec['file']):
            continue
        data = compose(spec)
        write_ogg(spec['file'], data, spec.get('lazy', False))
        print(f"{spec['file']:18s} {len(data) / SR:5.1f}s")
    for name, data in JINGLES.items():
        if not exists(name):
            write_ogg(name, data)
    for name, data in SFX.items():
        if not exists(f'sfx_{name}'):
            write_ogg(f'sfx_{name}', data / (np.max(np.abs(data)) or 1) * 0.8)
    with open(os.path.join(OUT, 'manifest.txt'), 'w') as f:
        for asset, name in MANIFEST.items():
            f.write(f'{asset} {name}.ogg\n')
        for spec in TRACKS:
            if spec.get('lazy'):
                f.write(f"stream {spec['file']}.ogg\n")
    total = sum(os.path.getsize(os.path.join(OUT, x)) for x in os.listdir(OUT))
    print(f'{len(os.listdir(OUT))} files, {total / 1024:.0f} KB')


if __name__ == '__main__':
    import sys
    SKIP_EXISTING = '--missing' in sys.argv
    main()
