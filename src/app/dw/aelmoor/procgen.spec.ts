import { describe, expect, it } from 'vitest';
import { MapBuilder } from './procgen';

describe('generated map NPC behavior properties', () => {
    it('serializes guard behavior and detection radius into Tiled NPC objects', () => {
        const builder = new MapBuilder(8, 8, 1, false);
        builder.npcs.push({
            name: 'town_guard', type: 'soldier_red', row: 3, col: 4, wanders: false,
            behavior: 'guard', detectionRadius: 5,
        });

        const data = builder.build() as unknown as {
            layers: { name: string; objects?: { name: string; properties: { name: string; value: string }[] }[] }[];
        };
        const npc = data.layers.find((layer) => layer.name === 'npcLayer')?.objects?.find((object) => object.name === 'town_guard');
        expect(npc).toBeDefined();
        expect(npc?.properties).toContainEqual({ name: 'behavior', type: 'string', value: 'guard' });
        expect(npc?.properties).toContainEqual({ name: 'detectionRadius', type: 'string', value: '5' });
    });
});
