import { getVoiceLine, VoiceLine } from './aelmoor/voiceover';

export interface VoiceOverSettings {
    enabled: boolean;
    volume: number;
    voiceName: string;
    language: string;
}

const STORAGE_KEY = 'aelmoor.voiceover';
const DEFAULT_SETTINGS: VoiceOverSettings = {
    enabled: true, volume: 0.9, voiceName: '', language: 'en-US',
};

/**
 * Browser-native spoken dialogue. Uses installed device voices, so it works without
 * downloading large voice packs. Recorded studio performances can replace this backend
 * later while keeping the same stable line IDs.
 */
export class VoiceOverDirector {
    settings: VoiceOverSettings;
    private current?: SpeechSynthesisUtterance;

    constructor() {
        this.settings = this.readSettings();
    }

    private readSettings(): VoiceOverSettings {
        try {
            const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(STORAGE_KEY);
            if (!raw) return { ...DEFAULT_SETTINGS };
            const parsed = JSON.parse(raw) as Partial<VoiceOverSettings>;
            return {
                enabled: parsed.enabled !== false,
                volume: typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
                    ? Math.max(0, Math.min(1, parsed.volume)) : DEFAULT_SETTINGS.volume,
                voiceName: typeof parsed.voiceName === 'string' ? parsed.voiceName : '',
                language: typeof parsed.language === 'string' ? parsed.language : 'en-US',
            };
        } catch {
            return { ...DEFAULT_SETTINGS };
        }
    }

    save() {
        try {
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
            }
        } catch {
            // Storage can be unavailable in private browsing; settings remain in memory.
        }
    }

    available(): boolean {
        return typeof window !== 'undefined' && 'speechSynthesis' in window &&
            typeof SpeechSynthesisUtterance !== 'undefined';
    }

    voices(): SpeechSynthesisVoice[] {
        return this.available() ? window.speechSynthesis.getVoices() : [];
    }

    setEnabled(enabled: boolean) {
        this.settings.enabled = enabled;
        this.save();
        if (!enabled) this.stop();
    }

    setVolume(volume: number) {
        this.settings.volume = Math.max(0, Math.min(1, volume));
        this.save();
    }

    setVoice(voiceName: string, language = this.settings.language) {
        this.settings.voiceName = voiceName;
        this.settings.language = language;
        this.save();
    }

    speak(id: string): boolean {
        const entry = getVoiceLine(id);
        return entry ? this.speakLine(entry) : false;
    }

    speakLine(entry: VoiceLine): boolean {
        if (!this.settings.enabled || !this.available() || !entry.text.trim()) return false;
        this.stop();
        const utterance = new SpeechSynthesisUtterance(entry.text);
        const voices = this.voices();
        utterance.voice = voices.find((voice) => voice.name === this.settings.voiceName) ??
            voices.find((voice) => voice.lang.toLowerCase().startsWith(this.settings.language.slice(0, 2).toLowerCase())) ??
            null;
        utterance.lang = this.settings.language;
        utterance.rate = Math.max(0.75, Math.min(1.2, entry.rate));
        utterance.pitch = Math.max(0.6, Math.min(1.4, entry.pitch));
        utterance.volume = this.settings.volume;
        this.current = utterance;
        utterance.onend = () => {
            if (this.current === utterance) this.current = undefined;
        };
        utterance.onerror = () => {
            if (this.current === utterance) this.current = undefined;
        };
        window.speechSynthesis.speak(utterance);
        return true;
    }

    stop() {
        if (this.available()) window.speechSynthesis.cancel();
        this.current = undefined;
    }
}
