/**
 * Menus for audio and voice-over: volumes, mute, the Music Room (76 tracks), device voice controls and sound test.
 */
import type { DwGame } from './DwGame';
import { MenuInfo, MenuItem, MenuNodeFactory, MenuResult } from './ExtMenu';
import { AudioDirector } from './AudioDirector';
import { SFX_IDS, TRACKS, TrackCategory, stepVolume, volumeBar } from './aelmoor/soundtrack';

const info = (title: string | undefined, ...lines: string[]): MenuInfo => ({ title, lines });
const item = (label: string, run: () => MenuResult, color?: string): MenuItem => ({ label, run, color });

const CATEGORY_NAMES: Record<TrackCategory, string> = {
    menu: 'TITLE', field: 'FIELDS', town: 'TOWNS', dungeon: 'DUNGEONS', instance: 'INSTANCES', battle: 'BATTLES',
    story: 'STORY', vocal: 'VOCAL SONGS',
};

export class AudioMenus {

    constructor(private readonly game: DwGame) {}

    private get d(): AudioDirector {
        return this.game.director;
    }

    root(): MenuNodeFactory {
        return () => {
            const s = this.d.settings;
            const stream = this.d.streamedCount();
            return {
                title: 'AUDIO & MUSIC',
                items: [
                    item(`MASTER  ${Math.round(s.master * 100)}%`, () => this.volumeMenu('master', 'MASTER')),
                    item(`MUSIC   ${Math.round(s.music * 100)}%`, () => this.volumeMenu('music', 'MUSIC')),
                    item(`EFFECTS ${Math.round(s.sfx * 100)}%`, () => this.volumeMenu('sfx', 'EFFECTS')),
                    item(`VOICE-OVER ${this.game.voiceOver.settings.enabled ? 'ON' : 'OFF'}`, () => this.voiceOverMenu()),
                    item(s.muted ? 'UNMUTE' : 'MUTE', () => {
                        this.game.toggleMuted();
                        return undefined;
                    }),
                    item(`MUSIC ROOM (${this.heardCount()}/${TRACKS.length})`, () => this.musicRoom()),
                    item('SOUND TEST', () => this.soundTest()),
                    item('RESUME AREA MUSIC', () => {
                        this.d.music(this.game.musicForHere());
                        return info(undefined, 'The music of this place returns.');
                    }),
                    item('ABOUT', () => info('AUDIO',
                        `${TRACKS.length} music tracks, ${SFX_IDS.length} sound effects and 7 jingles, original procedural game music.`,
                        'Each region, town type, dungeon type and instance has its own theme; riding, night and bosses change it.',
                        `Streamed tracks loaded: ${stream.loaded}/${stream.total}. Until a track loads, a similar one plays.`,
                        'Tracks unlock in the Music Room once heard.')),
                ],
            };
        };
    }

    private voiceOverMenu(): MenuNodeFactory {
        return () => {
            const voiceOver = this.game.voiceOver;
            const voices = voiceOver.voices();
            const selected = voices.find((voice) => voice.name === voiceOver.settings.voiceName);
            return {
                title: 'VOICE-OVER',
                items: [
                    item(voiceOver.settings.enabled ? 'DISABLE VOICE-OVER' : 'ENABLE VOICE-OVER', () => {
                        voiceOver.setEnabled(!voiceOver.settings.enabled);
                        return info('VOICE-OVER', voiceOver.settings.enabled ? 'Spoken dialogue enabled.' : 'Spoken dialogue disabled.');
                    }),
                    item(`VOLUME  ${Math.round(voiceOver.settings.volume * 100)}%`, () => () => ({
                        title: 'VOICE VOLUME',
                        items: [
                            item('LOUDER', () => {
                                voiceOver.setVolume(Math.min(1, voiceOver.settings.volume + 0.1));
                                return undefined;
                            }),
                            item('QUIETER', () => {
                                voiceOver.setVolume(Math.max(0, voiceOver.settings.volume - 0.1));
                                return undefined;
                            }),
                            item('MUTE VOICE', () => {
                                voiceOver.setVolume(0);
                                return undefined;
                            }),
                            item('RESTORE 90%', () => {
                                voiceOver.setVolume(0.9);
                                return undefined;
                            }),
                        ],
                    })),
                    item(`VOICE  ${selected ? selected.name : 'AUTOMATIC'}`, () => () => ({
                        title: 'SELECT DEVICE VOICE',
                        items: [
                            item('AUTOMATIC', () => {
                                voiceOver.setVoice('');
                                return info(undefined, 'The browser chooses an installed voice.');
                            }),
                            ...voices.slice(0, 20).map((voice) => item(`${voice.name} [${voice.lang}]`, () => {
                                voiceOver.setVoice(voice.name, voice.lang);
                                return info('VOICE SELECTED', voice.name, voice.lang);
                            })),
                        ],
                    })),
                    item('TEST NARRATION', () => {
                        const played = voiceOver.speak('opening_narrator');
                        return info('VOICE TEST', played ? 'Playing the opening narration.' : 'Speech synthesis is unavailable or voice-over is disabled on this device.');
                    }),
                    item('STOP SPEECH', () => {
                        voiceOver.stop();
                        return undefined;
                    }),
                    item('ABOUT', () => info('DEVICE VOICES',
                        'Voice-over uses speech voices installed on this device and browser.',
                        'Voice availability and pronunciation vary by platform. Captions remain available when speech is unavailable.')),
                ],
            };
        };
    }

    private heardCount(): number {
        return TRACKS.filter((t) => this.d.settings.heard.includes(t.id)).length;
    }

    private volumeMenu(kind: 'master' | 'music' | 'sfx', name: string): MenuNodeFactory {
        return () => ({
            title: `${name} ${volumeBar(this.d.settings[kind])}`,
            items: [
                item('LOUDER', () => {
                    this.d.setVolume(kind, stepVolume(this.d.settings[kind], 1));
                    this.preview(kind);
                    return undefined;
                }),
                item('QUIETER', () => {
                    this.d.setVolume(kind, stepVolume(this.d.settings[kind], -1));
                    this.preview(kind);
                    return undefined;
                }),
                item('MAX', () => {
                    this.d.setVolume(kind, 1);
                    return undefined;
                }),
                item('OFF', () => {
                    this.d.setVolume(kind, 0);
                    return undefined;
                }),
            ],
        });
    }

    private preview(kind: 'master' | 'music' | 'sfx') {
        if (kind !== 'music') {
            this.d.sfx('coin');
        }
    }

    private musicRoom(): MenuNodeFactory {
        return () => ({
            title: 'MUSIC ROOM',
            items: (Object.keys(CATEGORY_NAMES) as TrackCategory[]).map((cat) => {
                const tracks = TRACKS.filter((t) => t.category === cat);
                const heard = tracks.filter((t) => this.d.settings.heard.includes(t.id)).length;
                return item(`${CATEGORY_NAMES[cat]} (${heard}/${tracks.length})`, () => () => ({
                    title: CATEGORY_NAMES[cat],
                    items: tracks.map((t, i) => {
                        const known = this.d.settings.heard.includes(t.id);
                        const label = known ? t.title.toUpperCase().substring(0, 24) : '???';
                        return item(`${String(i + 1).padStart(2)} ${label}`, () => {
                            if (!known) {
                                return info(undefined, 'Thou hast not heard this one yet. Explore to find it!');
                            }
                            this.d.preview(t.id);
                            return info(t.title.toUpperCase(), this.d.isLoaded(t.id) ? 'Now playing.' : 'Loading... a similar theme plays meanwhile.');
                        }, known ? undefined : 'blue');
                    }),
                }));
            }),
        });
    }

    private soundTest(): MenuNodeFactory {
        return () => ({
            title: 'SOUND TEST',
            items: [ ...SFX_IDS, 'levelUp', 'questComplete', 'achievement' ].map((id) => item(id.toUpperCase(), () => {
                this.d.sfx(id as Parameters<AudioDirector['sfx']>[0]);
                return undefined;
            })),
        });
    }
}
