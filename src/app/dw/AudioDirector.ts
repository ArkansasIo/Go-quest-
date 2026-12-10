/**
 * The audio system on top of the engine's AudioSystem: master, music and effects volume,
 * streaming of the 65 non-core music tracks, safe playback of anything not loaded yet, and
 * the Music Room's list of heard tracks. See aelmoor/soundtrack.ts.
 */
import { AudioSystem, Sound } from 'gtp';
import {
    AudioSettings, SfxId, TRACKS, TrackDef, getTrack, parseAudioSettings,
} from './aelmoor/soundtrack';
import { isMemoryConstrainedDevice } from './deviceBudget';

const STORAGE_KEY = 'aelmoor.audio';

/** What the engine keeps privately; reached through a cast. */
interface AudioInternals {
    context?: AudioContext;
    sounds: Record<string, Sound | undefined>;
    volumeFaderGain?: GainNode;
    musicFaderGain?: GainNode;
}

const canPlayOgg = (): boolean =>
    typeof document !== 'undefined' && document.createElement('audio').canPlayType('audio/ogg; codecs="vorbis"') !== '';

/**
 * Loads a sound into the engine without ever blocking: AAC (.m4a) where OGG is unsupported,
 * and a sound that fails to download or decode is skipped. Resolves to whether it loaded.
 */
export function loadSoundInto(audio: AudioSystem, id: string, base: string, loopStart = 0, loopByDefault = true): Promise<boolean> {
    const context = (audio as unknown as AudioInternals).context;
    if (!audio.isInitialized() || !context || typeof fetch !== 'function') {
        return Promise.resolve(false);
    }
    return fetch(`${base}.${canPlayOgg() ? 'ogg' : 'm4a'}`)
        .then((r) => r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status} ${r.url}`)))
        .then((data) => new Promise<AudioBuffer>((resolve, reject) => {
            // the callbacks settle this promise; the returned one (if any) must not go unhandled
            context.decodeAudioData(data, resolve, reject)?.catch(() => undefined);
        }))
        .then((buffer) => {
            const sound = new Sound(id, buffer, loopStart);
            sound.setLoopsByDefaultIfMusic(loopByDefault);
            audio.addSound(sound);
            return true;
        })
        .catch((e: unknown) => {
            console.warn(`Sound ${id} skipped:`, e);
            return false;
        });
}

export class AudioDirector {

    settings: AudioSettings;
    private installed = false;
    private sfxGain?: GainNode;
    /** The track the game asked for (may still be streaming). */
    private wanted?: string;
    private readonly loading = new Map<string, Promise<boolean>>();
    private streaming = false;

    constructor(private readonly audio: AudioSystem) {
        this.settings = parseAudioSettings(this.storage()?.getItem(STORAGE_KEY) ?? null);
    }

    private storage(): Storage | undefined {
        try {
            return typeof localStorage === 'undefined' ? undefined : localStorage;
        } catch {
            return undefined;
        }
    }

    private get internals(): AudioInternals {
        return this.audio as unknown as AudioInternals;
    }

    save() {
        try {
            this.storage()?.setItem(STORAGE_KEY, JSON.stringify(this.settings));
        } catch {
            // private mode or full storage: settings last for this session only
        }
    }

    isLoaded(id: string): boolean {
        return !!this.internals.sounds[id];
    }

    /**
     * Hooks the engine's playMusic and playSound so that every existing call site gets
     * volume control, streamed tracks and safety against sounds that never loaded.
     */
    install() {
        const audio = this.audio;
        const ctx = this.internals.context;
        if (this.installed || !ctx || !this.internals.volumeFaderGain) {
            return;
        }
        this.installed = true;
        this.sfxGain = ctx.createGain();
        this.sfxGain.connect(this.internals.volumeFaderGain);

        const playMusic = audio.playMusic.bind(audio);
        audio.playMusic = (id: string | null | undefined, loop?: boolean) => {
            this.wanted = id ?? undefined;
            playMusic(id ? this.resolve(id) : id, loop);
            this.applyMusicVolume();
        };
        const playSound = audio.playSound.bind(audio);
        audio.playSound = (id, loop, done) => {
            if (!this.isLoaded(id) || !this.sfxGain) {
                return -1;
            }
            // sound effects go through their own gain: swap the output for this one call
            const internals = this.internals;
            const master = internals.volumeFaderGain;
            internals.volumeFaderGain = this.sfxGain;
            try {
                return playSound(id, loop, done);
            } finally {
                internals.volumeFaderGain = master;
            }
        };
        this.applyAll();
    }

    /** The id to actually play: the track itself, or its fallback while it streams in. */
    private resolve(id: string): string | null {
        if (this.isLoaded(id)) {
            this.markHeard(id);
            return id;
        }
        const track = getTrack(id);
        if (track && !track.core) {
            void this.load(track).then((ok) => {
                if (ok && this.wanted === id) {
                    this.audio.fadeOutMusic(id);
                }
            });
            if (this.isLoaded(track.fallback)) {
                return track.fallback;
            }
        }
        return null; // nothing to play: silence rather than an error
    }

    private load(track: TrackDef): Promise<boolean> {
        let p = this.loading.get(track.id);
        if (!p) {
            p = loadSoundInto(this.audio, track.id, `res/audio/${track.file}`);
            this.loading.set(track.id, p);
        }
        return p;
    }

    /** Streams every non-core track in the background, one at a time. */
    startStreaming() {
        // Decoded AudioBuffers stay resident for the life of the page. On phones and
        // other constrained devices, fetch optional tracks only when the player selects them.
        if (this.streaming) {
            return;
        }
        this.streaming = true;
        if (isMemoryConstrainedDevice()) {
            return;
        }
        const queue = TRACKS.filter((t) => !t.core);
        const next = () => {
            const track = queue.shift();
            if (track) {
                void this.load(track).then(next);
            }
        };
        next();
    }

    streamedCount(): { loaded: number; total: number } {
        const lazy = TRACKS.filter((t) => !t.core);
        return { loaded: lazy.filter((t) => this.isLoaded(t.id)).length, total: lazy.length };
    }

    private markHeard(id: string) {
        if (getTrack(id) && !this.settings.heard.includes(id)) {
            this.settings.heard.push(id);
            this.save();
        }
    }

    // ------------------------------------------------------------------------------ volume

    private setGain(node: GainNode | undefined, value: number) {
        const ctx = this.internals.context;
        if (node && ctx) {
            node.gain.setValueAtTime(value, ctx.currentTime);
            node.gain.value = value;
        }
    }

    private applyMusicVolume() {
        this.setGain(this.internals.musicFaderGain, this.settings.music);
    }

    applyAll() {
        this.setGain(this.internals.volumeFaderGain, this.settings.muted ? 0 : this.settings.master);
        this.setGain(this.sfxGain, this.settings.sfx);
        this.applyMusicVolume();
    }

    setVolume(kind: 'master' | 'music' | 'sfx', value: number) {
        this.settings[kind] = Math.max(0, Math.min(1, value));
        this.applyAll();
        this.save();
    }

    /** Called after the engine toggles mute, so the master volume is kept. */
    syncMuted(muted: boolean) {
        this.settings.muted = muted;
        this.applyAll();
        this.save();
    }

    // ------------------------------------------------------------------------------ playback

    /** Plays an effect if it is loaded. */
    sfx(id: SfxId | 'levelUp' | 'questComplete' | 'achievement') {
        if (this.isLoaded(id)) {
            this.audio.playSound(id);
        }
    }

    /** Fades to a track if it is not already playing (streams it in if needed). */
    music(id: string) {
        if (this.wanted !== id) {
            this.wanted = id;
            this.audio.fadeOutMusic(id);
        }
    }

    /** Plays a track right away from the Music Room. */
    preview(id: string) {
        this.audio.playMusic(id);
    }
}

/** Plays an effect through the game's director, if there is one (tests use bare game objects). */
export const playSfx = (game: unknown, id: Parameters<AudioDirector['sfx']>[0]): void => {
    const director = (game as { director?: Partial<AudioDirector> } | undefined)?.director;
    if (typeof director?.sfx === 'function') {
        director.sfx(id);
    }
};
