/**
 * Original narrated dialogue for Lanterns of Aelmoor.
 * Keys are stable content IDs so scenes can trigger voice without hard-coding scripts.
 */
export type VoiceRole = 'narrator' | 'elder' | 'hero' | 'malgreth' | 'oracle';

export interface VoiceLine {
    id: string;
    role: VoiceRole;
    text: string;
    rate: number;
    pitch: number;
}

const line = (id: string, role: VoiceRole, text: string, rate = 0.92, pitch = 1): VoiceLine =>
    ({ id, role, text, rate, pitch });

export const VOICE_LINES: VoiceLine[] = [
    line('opening_narrator', 'narrator',
        'In the age before the Ashen Eclipse, twelve lanterns guarded the roads of Aelmoor. Their light held the dark beyond the mountains.'),
    line('opening_narrator_2', 'narrator',
        'But one by one, the flames began to fail. The Ember Codex was torn apart, and the old kingdom fell silent.'),
    line('elder_first_meeting', 'elder',
        'You have come at last. I feared the road had claimed you. Listen carefully: the darkness is searching for the twelve pages of the Ember Codex.'),
    line('elder_codex', 'elder',
        'Each page is held by a tyrant. Recover them, kindle the ancient shrines, and the way to Duskmoor may yet be opened.'),
    line('hero_oath', 'hero',
        'If even one lantern still burns, then Aelmoor is not lost. I will find the pages. I will bring the dawn back.'),
    line('oracle_warning', 'oracle',
        'Do not mistake silence for peace. Beneath these roots, the dead remember every oath that was broken.'),
    line('hollowmere_intro', 'narrator',
        'The waters of Hollowmere are still. Too still. Beneath the reeds, something old is learning to breathe again.'),
    line('ashenbarrows_intro', 'narrator',
        'No birds sing above the Ashen Barrows. The stones are warm, and the names carved upon them have begun to change.'),
    line('emberwaste_intro', 'narrator',
        'Beyond the red dunes lies a sea of buried fire. The wind carries the voices of those who never reached shelter.'),
    line('frostmarch_intro', 'narrator',
        'Frost has sealed the northern roads. In the white silence, a queen waits beneath a crown of ice.'),
    line('first_page_recovered', 'hero',
        'One page returned. The Ember Codex remembers. Then there is still a chance.'),
    line('eleven_pages_recovered', 'elder',
        'Eleven flames answer your call. The bridge to Duskmoor is waking. Steel your heart; the last page is guarded by the king who began the eclipse.'),
    line('duskmoor_intro', 'narrator',
        'At the edge of the world, the Dusk Citadel rises beneath a sun that has forgotten how to shine.'),
    line('malgreth_phase_one', 'malgreth',
        'You carry stolen embers and call yourself a savior. I have watched kingdoms burn brighter than yours. They all became ash.'),
    line('malgreth_phase_two', 'malgreth',
        'Enough. Let the eclipse open. Let every lantern kneel. I will show you the night that waits beyond time.'),
    line('malgreth_defeat', 'malgreth',
        'The light... I had forgotten... that it could feel like morning.'),
    line('ending_narrator', 'narrator',
        'When the final lantern was kindled, the shadow withdrew from Aelmoor. The roads opened, the bells rang, and the kingdom remembered the dawn.'),
    line('ending_hero', 'hero',
        'The light was never mine alone. It belonged to everyone who refused to let it die.'),
    line('credits_narrator', 'narrator',
        'And so the lanterns shine again. Yet beyond the farthest sea, another star has begun to fade.'),
];

export const getVoiceLine = (id: string): VoiceLine | undefined =>
    VOICE_LINES.find((entry) => entry.id === id);
