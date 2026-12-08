import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HERO_LOOKS, STARTING_CLASSES, classArtAsset, portraitAsset } from '@/app/dw/aelmoor/creation';
import { SCENE_FOR_SHOT } from '@/app/dw/sceneArt';
import { PROLOGUE } from '@/app/dw/PrologueState';
import { RARITY_FRAME_TIERS } from '@/app/dw/bagView';

const res = (path: string) => resolve(__dirname, '../../../../public/res', path);

describe('art pack', () => {

    it('has a portrait for every hero look', () => {
        HERO_LOOKS.forEach((unused, i) => {
            expect(existsSync(res(`aelmoor/portraits/look_${i}.png`))).toBe(true);
        });
        expect(portraitAsset(3)).toEqual('aelmoorPortrait3');
    });

    it('has a painted figure for every starting class', () => {
        STARTING_CLASSES.forEach((job) => {
            expect(existsSync(res(`aelmoor/classes/${job.id}.jpg`))).toBe(true);
        });
        expect(classArtAsset('hero')).toEqual('aelmoorClass_hero');
    });

    it('draws every enemy, with a hit frame, from the atlas', () => {
        const atlas = JSON.parse(readFileSync(res('enemyAtlas.json'), 'utf8')) as { images: { id: string; dim: string }[] };
        const enemies = JSON.parse(readFileSync(res('enemies.json'), 'utf8')) as Record<string, { image: string; damagedImage: string }>;
        const ids = new Set(atlas.images.map((i) => i.id));
        Object.values(enemies).forEach((e) => {
            expect(ids.has(e.image)).toBe(true);
            expect(ids.has(e.damagedImage)).toBe(true);
        });
        atlas.images.forEach((i) => {
            const [ , , w, h ] = i.dim.split(',').map(Number);
            expect(w).toBeGreaterThan(0);
            expect(h).toBeLessThanOrEqual(72);
        });
    });

    it('has painted art for every enemy', () => {
        const hd = JSON.parse(readFileSync(res('foes_hd.json'), 'utf8')) as Record<string, number[]>;
        const enemies = JSON.parse(readFileSync(res('enemies.json'), 'utf8')) as Record<string, { image: string }>;
        Object.values(enemies).forEach((e) => {
            expect(hd[e.image]).toHaveLength(4);
        });
        expect(existsSync(res('foes_hd.webp'))).toBe(true);
    });

    it('has every scene the prologue and cutscenes show, and the loading picture', () => {
        new Set([ ...Object.values(SCENE_FOR_SHOT), ...PROLOGUE.map((s) => s.art) ]).forEach((art) => {
            expect(existsSync(res(`aelmoor/scenes/${art}.jpg`))).toBe(true);
        });
        expect(existsSync(res('aelmoor/loading_bg.jpg'))).toBe(true);
    });

    it('has the painted window frame and every rarity frame', () => {
        expect(existsSync(res('aelmoor/ui/window_frame.png'))).toBe(true);
        expect(existsSync(res('aelmoor/ui/window_crest.png'))).toBe(true);
        RARITY_FRAME_TIERS.forEach((tier) => {
            expect(existsSync(res(`aelmoor/ui/rarity_${tier}.png`))).toBe(true);
        });
    });
});
