import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HERO_LOOKS, STARTING_CLASSES, classArtAsset, portraitAsset } from '@/app/dw/aelmoor/creation';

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
});
