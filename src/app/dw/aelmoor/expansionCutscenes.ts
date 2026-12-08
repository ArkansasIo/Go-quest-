import type { Cutscene, CutsceneShot } from './interfaceKit';
import { EXPANSIONS, ExpansionOutline } from './campaignData';

/**
 * Story cinematics for the nine expansions: an opening when an expansion's first act opens
 * (trigger 'open:<id>') and a finale when its last act is done (trigger 'done:<id>').
 *
 * Built from the expansion outlines in campaignData.ts, so the scenes always match the story.
 * Colours and silhouettes come from each expansion's main biome.
 */

type Scene = CutsceneShot['scene'];

interface BiomeLook {
    /** Dark and light sky for the opening; the finale uses a dawn sky. */
    sky: [string, string];
    scene: Scene;
    /** Silhouette for the villain's shot. */
    lair: Scene;
}

const LOOKS: Record<string, BiomeLook> = {
    mountain: { sky: [ '#1c2638', '#6f8299' ], scene: 'tower', lair: 'castle' },
    hills: { sky: [ '#1e2a22', '#6f8a5a' ], scene: 'hills', lair: 'castle' },
    blight: { sky: [ '#1a1220', '#5a3a50' ], scene: 'castle', lair: 'tower' },
    volcanic: { sky: [ '#2a0d0a', '#c2491e' ], scene: 'fire', lair: 'tower' },
    desert: { sky: [ '#3b2414', '#d39a52' ], scene: 'hills', lair: 'castle' },
    forest: { sky: [ '#10261a', '#4e8a52' ], scene: 'hills', lair: 'tower' },
    jungle: { sky: [ '#0f2a1c', '#3f9a5c' ], scene: 'hills', lair: 'tower' },
    swamp: { sky: [ '#14231f', '#55705e' ], scene: 'sea', lair: 'castle' },
    tundra: { sky: [ '#22344a', '#c6dbe6' ], scene: 'hills', lair: 'castle' },
    coast: { sky: [ '#0f2238', '#5d88a6' ], scene: 'sea', lair: 'castle' },
    grassland: { sky: [ '#1d3048', '#86b06a' ], scene: 'hills', lair: 'castle' },
    dusk: { sky: [ '#0b0816', '#43285a' ], scene: 'stars', lair: 'tower' },
    crystal: { sky: [ '#1a2244', '#a7c2e6' ], scene: 'stars', lair: 'tower' },
    badlands: { sky: [ '#2e1610', '#b2603a' ], scene: 'hills', lair: 'castle' },
};

const DAWN: [string, string] = [ '#2a2150', '#f2b066' ];

export const openTrigger = (id: string): string => `open:${id}`;
export const doneTrigger = (id: string): string => `done:${id}`;

const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

const lookFor = (e: ExpansionOutline): BiomeLook => LOOKS[e.biomes[0]] ?? LOOKS.grassland;

const opening = (e: ExpansionOutline): Cutscene => {
    const look = lookFor(e);
    const first = e.acts[0];
    const last = e.acts[e.acts.length - 1];
    return {
        id: `${e.id}-${slug(e.name)}-opening`,
        title: e.name.toUpperCase(),
        trigger: openTrigger(e.id),
        shots: [
            { text: e.synopsis, sky: look.sky, scene: look.scene },
            { text: `${first.title}: ${first.synopsis}`, sky: [ look.sky[0], look.sky[0] ], scene: 'stars' },
            { text: `Far ahead, ${last.villain} waits.`, sky: [ '#08060f', look.sky[1] ], scene: look.lair },
        ],
    };
};

const finale = (e: ExpansionOutline): Cutscene => {
    const look = lookFor(e);
    const last = e.acts[e.acts.length - 1];
    return {
        id: `${e.id}-${slug(e.name)}-finale`,
        title: `${e.name.toUpperCase()}: THE END`,
        trigger: doneTrigger(e.id),
        shots: [
            { text: `${last.villain} falls. ${last.title} is over.`, sky: [ '#08060f', look.sky[1] ], scene: look.lair },
            { text: `Word spreads across Aelmoor: ${e.name} has ended, and thy lantern burns brighter.`, sky: DAWN, scene: look.scene },
        ],
    };
};

export const EXPANSION_CUTSCENES: Cutscene[] = EXPANSIONS.flatMap((e) => [ opening(e), finale(e) ]);

/** What a cutscene trigger is checked against. */
export interface CutsceneContext {
    level: number;
    campaignOpen(id: string): boolean;
    campaignDone(id: string): boolean;
}

/** Whether a cutscene's trigger has been met: 'start', 'level:N', 'open:<id>' or 'done:<id>'. */
export const cutsceneDue = (trigger: string, ctx: CutsceneContext): boolean => {
    if (trigger === 'start') {
        return true;
    }
    const [ kind, arg ] = trigger.split(':');
    switch (kind) {
        case 'level':
            return ctx.level >= parseInt(arg, 10);
        case 'open':
            return ctx.campaignOpen(arg);
        case 'done':
            return ctx.campaignDone(arg);
        default:
            return false;
    }
};
