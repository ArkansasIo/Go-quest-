/**
 * Original narrated dialogue for Lanterns of Aelmoor.
 * Keys are stable content IDs so scenes can trigger voice without hard-coding scripts.
 */
export type VoiceRole = 'narrator' | 'elder' | 'hero' | 'malgreth' | 'oracle' | 'npc';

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

    line('dialogue_thief', 'npc',
        'Please, sir. I took the bread because my little sister has not eaten. I never meant to hurt anyone.'),
    line('dialogue_wounded', 'npc',
        'I am Sir Edric of the Lantern Wardens. You found me at the edge of death. I will remember this kindness.'),
    line('dialogue_cult', 'npc',
        'The lanterns are lies. Snuff one flame, and we shall show you the power waiting beneath the dark.'),
    line('dialogue_dragon_egg', 'npc',
        'A warm dragon egg, traveller. Stolen from a sleeping wyrm. A fortune for the right buyer.'),
    line('dialogue_plague', 'npc',
        'My village is afraid. They would burn the sick rather than seek a cure. Please, there must be another way.'),
    line('dialogue_rival', 'npc',
        'You have beaten me. I ask no honour, only mercy. Let me leave this place alive.'),
    line('dialogue_crown', 'npc',
        'Our city needs a ruler. The throne stands empty, and the people await your answer.'),
];

export const getVoiceLine = (id: string): VoiceLine | undefined =>
    VOICE_LINES.find((entry) => entry.id === id);


const CUTSCENE_VOICE_LINES: Record<string, string[]> = Object.fromEntries([
    [ 'intro', [ 'opening_narrator', 'opening_narrator_2', 'hero_oath' ] ],
    [ 'level10', [ 'elder_first_meeting', 'oracle_warning' ] ],
    [ 'skyreach', [ 'oracle_warning', 'elder_codex' ] ],
    [ 'level30', [ 'hero_oath', 'eleven_pages_recovered' ] ],
    [ 'raid', [ 'oracle_warning', 'elder_codex' ] ],
    [ 'elderwood-call', [ 'elder_first_meeting', 'elder_codex', 'hero_oath' ] ],
    [ 'hollowmere-lament', [ 'hollowmere_intro', 'oracle_warning' ] ],
    [ 'thornwood-crown', [ 'oracle_warning', 'elder_codex' ] ],
    [ 'greypeak-oath', [ 'elder_codex', 'hero_oath' ] ],
    [ 'sandspire-buried', [ 'emberwaste_intro', 'oracle_warning' ] ],
    [ 'saltreach-storm', [ 'oracle_warning', 'elder_codex' ] ],
    [ 'emberwaste-forge', [ 'emberwaste_intro', 'hero_oath' ] ],
    [ 'frostmarch-whiteout', [ 'frostmarch_intro', 'oracle_warning' ] ],
    [ 'verdantdeep-awakening', [ 'hollowmere_intro', 'oracle_warning' ] ],
    [ 'ashenbarrows-procession', [ 'ashenbarrows_intro', 'oracle_warning' ] ],
    [ 'silverhaven-mirror', [ 'oracle_warning', 'elder_codex' ] ],
    [ 'duskmoor-approach', [ 'eleven_pages_recovered', 'duskmoor_intro', 'malgreth_phase_one' ] ],
    [ 'dawn-after-dusk', [ 'ending_narrator', 'ending_hero', 'ending_narrator' ] ],
]);

/** Stable voice line for a cutscene shot; unknown scenes remain subtitle-only. */
export const cutsceneVoiceLine = (id: string, shot: number): string | undefined => {
    const lines = CUTSCENE_VOICE_LINES[id];
    if (lines) return lines[Math.min(Math.max(0, shot), lines.length - 1)];
    if (id.includes('hollowmere')) return 'hollowmere_intro';
    if (id.includes('frostmarch')) return 'frostmarch_intro';
    if (id.includes('ashenbarrows')) return 'ashenbarrows_intro';
    if (id.includes('emberwaste')) return 'emberwaste_intro';
    if (id.includes('duskmoor')) return 'duskmoor_intro';
    return undefined;
};
