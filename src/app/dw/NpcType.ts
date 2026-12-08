/**
 * The types of NPCs defined in the game's Tiled map files.
 */
export type NpcType =
    | 'SOLDIER_GRAY'
    | 'SOLDIER_RED'
    | 'MAN_BLUE'
    | 'WOMAN_BLUE'
    | 'MERCHANT_GREEN'
    | 'OLD_MAN_GRAY'
    | 'KING'
    | 'ELDER'
    | 'PRIEST'
    | 'CHILD'
    | 'SMITH'
    | 'SAILOR'
    | 'NOMAD'
    | 'STONEKIN'
    | 'FENFOLK'
    | 'GATEKEEPER'
    | 'NOBLE'
    | 'BOSS_SHADE'
    | 'BOSS_BEAST'
    | 'BOSS_ROYAL';

/**
 * A mapping of NPC type to the row in the sprite sheet containing their graphics.
 */
const npcSpriteRows: Record<NpcType, number> = {
    SOLDIER_GRAY: 0,
    SOLDIER_RED: 1,
    MAN_BLUE: 2,
    WOMAN_BLUE: 3,
    MERCHANT_GREEN: 4,
    OLD_MAN_GRAY: 5,
    KING: 6,
    // Aelmoor characters (rows 7+ of npcs.png, drawn by tools/art/gen_npcs.py)
    ELDER: 7,
    PRIEST: 8,
    CHILD: 9,
    SMITH: 10,
    SAILOR: 11,
    NOMAD: 12,
    STONEKIN: 13,
    FENFOLK: 14,
    GATEKEEPER: 15,
    NOBLE: 16,
    BOSS_SHADE: 17,
    BOSS_BEAST: 18,
    BOSS_ROYAL: 19,
};

/**
 * Returns the row in the NPC sprite sheet containing an NPC type's graphics.
 */
export const getNpcSpriteRow = (type: NpcType): number => npcSpriteRows[type];

const npcTypeSet = new Set<string>(Object.keys(npcSpriteRows));

/**
 * Returns the NPC type for a specified string. If this value is unknown, a default
 * value is returned.
 */
export const getNpcType = (type: string): NpcType => {
    const upper = type.toUpperCase();
    return npcTypeSet.has(upper) ? upper as NpcType : 'MERCHANT_GREEN';
};
