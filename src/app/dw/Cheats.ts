import { Direction } from './Direction';
import { DwGame } from './DwGame';
import { ChoiceBubble } from './ChoiceBubble';
import type { MenuNodeFactory } from './ExtMenu';
import { EnemyData } from './Enemy';
import { Armor } from './Armor';
import { Shield } from './Shield';
import { Weapon } from './Weapon';
import { DUNGEONS, TOWNS } from './aelmoor/regions';
import { WARP_DESTINATION_CATEGORIES } from './aelmoor/warpCatalog';
import { TOWER_FLOORS } from './aelmoor/gates';

export type CheatOption =
    'Change Gold...' |
    'Level Up' |
    'Change Weapon...' |
    'Change Armor...' |
    'Change Shield...' |
    'Max HP/MP' |
    'Min HP/MP' |
    'Battle...';

export type GoldOption = '9999 Gold' | '1000 Gold' | '1 Gold' | '0 Gold';

export type WarpLocation = string;

/** Generated Aelmoor destinations reachable with the warp cheat: label -> map. */
const AELMOOR_WARPS: [string, string][] = [
    ...TOWNS.map((t): [string, string] => [ t.name, t.map ]),
    ...DUNGEONS.filter((d) => d.prefix !== 'erdricksCave').map((d): [string, string] => [ d.name, `${d.prefix}1` ]),
    [ 'The Gatehall', 'gatehall' ],
    [ 'Tower of Trials 1F', 'tower1' ],
];

// eslint-disable-next-line @typescript-eslint/no-extraneous-class
export class Cheats {

    static createCheatBubble(game: DwGame): ChoiceBubble<CheatOption> {

        const tileSize: number = game.getTileSize();
        const w: number = game.getWidth() - 4 * tileSize;
        const h: number = Math.min(game.getHeight() - tileSize, 7 * 18 * game.scale + 1.5 * tileSize);
        const x: number = (game.getWidth() - w) / 2;
        const y: number = (game.getHeight() - h) / 2;

        const choices: CheatOption[] = [
            'Change Gold...',
            'Level Up',
            'Change Weapon...',
            'Change Armor...',
            'Change Shield...',
            'Max HP/MP',
            'Min HP/MP',
            'Battle...',
        ];

        return new ChoiceBubble(game, x, y, w, h, choices, undefined, true, 'CHEATS', 2);
    }

    static createGoldSelectBubble(game: DwGame): ChoiceBubble<GoldOption> {

        const tileSize: number = game.getTileSize();
        const choices: GoldOption[] = [ '9999 Gold', '1000 Gold', '1 Gold', '0 Gold' ];
        const w: number = game.getWidth() - 4 * tileSize;
        const h: number = choices.length * 18 * game.scale + 1.5 * tileSize;
        const x: number = (game.getWidth() - w) / 2;
        const y: number = (game.getHeight() - h) / 2;

        return new ChoiceBubble(game, x, y, w, h, choices, undefined, true, 'GOLD');
    }

    static armorStringifier(armor: Armor, contentCharWidth: number, currentDefense: number): string {
        const delta = armor.defense - currentDefense;
        if (delta === 0) return armor.displayName;
        const statStr = delta > 0 ? `+${delta}` : `${delta}`;
        const colorId = delta > 0 ? 'statIncrease' : 'statDecrease';
        return `${armor.displayName.padEnd(contentCharWidth - statStr.length)}\\c{${colorId}}${statStr}\\c`;
    }

    static createArmorSelectBubble(game: DwGame): ChoiceBubble<Armor> {

        const tileSize: number = game.getTileSize();
        const choices: Armor[] = game.assets.get('armorArray');
        const w: number = game.getWidth() - 4 * tileSize;
        const h: number = choices.length * 18 * game.scale + 1.5 * tileSize;
        const x: number = (game.getWidth() - w) / 2;
        const y: number = (game.getHeight() - h) / 2;

        const currentDefense = game.hero.armor?.defense ?? 0;
        return new ChoiceBubble(game, x, y, w, h, choices,
            (armor, w) => Cheats.armorStringifier(armor, w, currentDefense), true, 'ARMOR');
    }

    static createBattleBubble(game: DwGame): ChoiceBubble<EnemyData> {

        const lineHeight = 10; // Lots of choices in this menu so decrease the line height
        const w: number = game.getWidth() - 2 * game.getTileSize();
        const choices: EnemyData[] = game.getEnemyDatas();
        const rowCount: number = Math.ceil(choices.length / 2);
        const h: number = rowCount * lineHeight * game.scale + 1.5 * game.getTileSize();
        const x: number = (game.getWidth() - w) / 2;
        const y: number = (game.getHeight() - h) / 2;

        const bubble = new ChoiceBubble(game, x, y, w, h, choices,
            (data) => data.shortName ?? data.name, true, 'BATTLE', 2);
        bubble.setYInc(lineHeight);
        return bubble;
    }

    static shieldStringifier(shield: Shield, contentCharWidth: number, currentDefense: number): string {
        const delta = shield.defense - currentDefense;
        if (delta === 0) return shield.displayName;
        const statStr = delta > 0 ? `+${delta}` : `${delta}`;
        const colorId = delta > 0 ? 'statIncrease' : 'statDecrease';
        return `${shield.displayName.padEnd(contentCharWidth - statStr.length)}\\c{${colorId}}${statStr}\\c`;
    }

    static createShieldSelectBubble(game: DwGame): ChoiceBubble<Shield> {

        const lineHeight = 18;
        const tileSize: number = game.getTileSize();
        const choices: Shield[] = game.getShieldArray();
        const w: number = game.getWidth() - 4 * tileSize;
        const h: number = choices.length * lineHeight * game.scale + 1.5 * tileSize;
        const x: number = (game.getWidth() - w) / 2;
        const y: number = (game.getHeight() - h) / 2;

        const currentDefense = game.hero.shield?.defense ?? 0;
        return new ChoiceBubble(game, x, y, w, h, choices,
            (shield, w) => Cheats.shieldStringifier(shield, w, currentDefense), true, 'SHIELD');
    }

    static weaponStringifier(weapon: Weapon, contentCharWidth: number, currentPower: number): string {
        const delta = weapon.power - currentPower;
        if (delta === 0) return weapon.displayName;
        const statStr = delta > 0 ? `+${delta}` : `${delta}`;
        const colorId = delta > 0 ? 'statIncrease' : 'statDecrease';
        return `${weapon.displayName.padEnd(contentCharWidth - statStr.length)}\\c{${colorId}}${statStr}\\c`;
    }

    static createWeaponSelectBubble(game: DwGame): ChoiceBubble<Weapon> {

        const tileSize: number = game.getTileSize();
        const weaponsArray: Weapon[] = game.assets.get('weaponsArray');
        const weapons: Weapon[] = [ ...weaponsArray ].sort((a, b) => a.power - b.power);
        const w: number = game.getWidth() - 4 * tileSize;
        const h: number = weapons.length * 18 * game.scale + 1.5 * tileSize;
        const x: number = (game.getWidth() - w) / 2;
        const y: number = (game.getHeight() - h) / 2;

        const currentPower = game.hero.weapon?.power ?? 0;
        return new ChoiceBubble(game, x, y, w, h, weapons,
            (weapon, w) => Cheats.weaponStringifier(weapon, w, currentPower), true, 'WEAPON');
    }


    /** Nested, region-aware warp browser used by the hidden developer menu. */
    static warpMenu(game: DwGame): MenuNodeFactory {
        const openDestination = (label: string) => {
            Cheats.warp(game, label);
            return 'close' as const;
        };
        const destinationMenu = (title: string, labels: string[]): MenuNodeFactory => () => ({
            title,
            items: labels.map((label) => ({ label, run: () => openDestination(label) })),
        });
        return () => ({
            title: 'WARP DESTINATIONS',
            items: WARP_DESTINATION_CATEGORIES.map((category) => ({
                label: `${category.title} (${category.destinations.length})`,
                run: () => destinationMenu(category.title, category.destinations),
            })),
        });
    }

    static createWarpBubble(game: DwGame): ChoiceBubble<WarpLocation> {

        const tileSize: number = game.getTileSize();
        const w: number = game.getWidth() - 4 * tileSize;
        const rows = Math.ceil((6 + AELMOOR_WARPS.length) / 2);
        const h: number = Math.min(game.getHeight() - tileSize, rows * 18 * game.scale + 1.5 * tileSize);
        const x: number = (game.getWidth() - w) / 2;
        const y: number = (game.getHeight() - h) / 2;

        const choices: WarpLocation[] = [
            'Elderwood Village',
            'Lanternhold (1st floor)',
            'Lanternhold (throne)',
            'Briarwick',
            'Goblin Warren',
            'Kolvane Oasis',
            ...AELMOOR_WARPS.map(([ label ]) => label),
        ];

        return new ChoiceBubble(game, x, y, w, h, choices, undefined, true, 'WARP DESTINATION', 2);
    }

    static warp(game: DwGame, location: WarpLocation) {
        switch (location) {
            case 'Elderwood Village':
                Cheats.warpTo(game, 'brecconary', 15, 2, 'Elderwood Village', Direction.EAST);
                break;
            case 'Lanternhold (1st floor)':
                Cheats.warpTo(game, 'tantegelCastle', 15, 7, 'Lanternhold Keep', Direction.WEST);
                break;
            case 'Lanternhold (throne)':
                Cheats.warpTo(game, 'tantegelCastleUpstairs', 11, 10, 'the Warden of Lanternhold', Direction.WEST);
                break;
            case 'Briarwick':
                Cheats.warpTo(game, 'garinham', 14, 1, 'Briarwick');
                break;
            case 'Goblin Warren':
                Cheats.warpTo(game, 'erdricksCave1', 1, 1, 'the Goblin Warren');
                break;
            case 'Kolvane Oasis':
                Cheats.warpTo(game, 'kol', 24, 20, 'Kolvane Oasis', Direction.NORTH);
                break;
            default: {
                const regionMatch = /^REGION: ([A-Z]+)$/i.exec(location);
                if (regionMatch) {
                    const regionId = regionMatch[1].toLowerCase();
                    const town = TOWNS.find((entry) => entry.region === regionId);
                    const dungeon = DUNGEONS.find((entry) => entry.region === regionId);
                    const map = town?.map ?? (dungeon ? `${dungeon.prefix}1` : undefined);
                    if (map) {
                        game.loadMapAtEntry(map);
                        game.setStatusMessage(`Warping to ${regionMatch[1]}...`);
                    }
                    break;
                }
                const towerMatch = /^Tower of Trials (\\d+)F$/i.exec(location);
                if (towerMatch) {
                    const floor = Number(towerMatch[1]);
                    if (Number.isInteger(floor) && floor >= 1 && floor <= TOWER_FLOORS) {
                        game.loadMapAtEntry(`tower${floor}`);
                        game.setStatusMessage(`Warping to Tower of Trials floor ${floor}...`);
                    }
                    break;
                }
                const target = AELMOOR_WARPS.find(([ label ]) => label === location);
                if (target) {
                    game.loadMapAtEntry(target[1]);
                    game.setStatusMessage(`Warping to ${location}...`);
                }
            }
        }
    }

    private static warpTo(game: DwGame, mapName: string, row: number, col: number, desc: string,
        dir: number = Direction.SOUTH) {
        game.loadMap(mapName, row, col, dir);
        game.setStatusMessage(`Warping to ${desc}...`);
    }
}
