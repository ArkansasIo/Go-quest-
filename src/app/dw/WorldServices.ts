/**
 * Puts the game's systems into the world: service NPCs in every town and village (auctioneer,
 * flight master, battlemaster, keystone warden, pet tamer, mercenary captain, mission steward,
 * artisan, lorekeeper, barber, holiday herald) and, on the overworld, stronghold gates and the
 * day's elite world-quest foe. Talking to them opens the same menus as the Adventurer menu.
 */
import type { DwGame } from './DwGame';
import type { MenuNodeFactory } from './ExtMenu';
import type { NpcTextGenerator } from './engine/systems/scripting/AbstractMapLogic';
import { getWorldData } from './systems/world';
import { STRONGHOLDS, STRONGHOLD_STAGES, activeHolidays, dayOf } from './aelmoor/endgame';
import { Conversation } from './Conversation';
import { WorkshopMenus } from './WorkshopMenus';

export interface ServiceDef {
    name: string;
    type: string;
    line: string;
    menu: (g: DwGame) => MenuNodeFactory;
    /** Also stands in villages (not only towns and cities). */
    village?: boolean;
    visible?: (g: DwGame) => boolean;
}

/** A menu made of a few submenus, for NPCs that offer more than one thing. */
const combined = (title: string, parts: [string, MenuNodeFactory][]): MenuNodeFactory => () => ({
    title,
    items: parts.map(([ label, f ]) => ({ label, run: () => f })),
});

export const SERVICES: ServiceDef[] = [
    { name: 'auctioneer', type: 'merchant_green', line: 'The Auction House! Buy from all Aelmoor, or list thy spare gear.', village: true,
        menu: (g) => g.social.ahMenu() },
    { name: 'flight_master', type: 'sailor', line: 'Griffons ready! I can fly thee to any town thou hast visited.', village: true,
        menu: (g) => g.endgame.flightMenu() },
    { name: 'battlemaster', type: 'soldier_red', line: 'Glory awaits in the battlegrounds. Spend thy honor here too.',
        menu: (g) => combined('BATTLEMASTER', [ [ 'BATTLEGROUNDS', g.endgame.bgMenu() ], [ 'GUILD SIEGE', g.social.siegeMenu() ], [ 'WAR MODE', g.social.warMenu() ] ]) },
    { name: 'keystone_warden', type: 'gatekeeper', line: 'Keystones, the Citadel raid, the Gauntlet and thy weekly vault: all begin with me.',
        menu: (g) => combined('KEYSTONE WARDEN', [ [ 'KEYSTONE DUNGEONS', g.endgame.keysMenu() ], [ 'RAID', g.endgame.raidMenu() ],
            [ 'THE GAUNTLET', g.endgame.gauntletMenu() ], [ 'WEEKLY VAULT', g.endgame.vaultMenu() ], [ 'BLOODTIDE CHESTS', g.endgame.tideMenu() ] ]) },
    { name: 'pet_tamer', type: 'child', line: 'Wanna pet battle? Or send thy pets exploring!',
        menu: (g) => combined('PET TAMER', [ [ 'PET BATTLES', g.social.petBattleMenu() ], [ 'PET EXPEDITIONS', g.social.expeditionMenu() ] ]) },
    { name: 'mercenary_captain', type: 'soldier_gray', line: 'Swords for hire, and loyal ones, if thou treatest them well.',
        menu: (g) => g.social.mercMenu() },
    { name: 'mission_steward', type: 'old_man_gray', line: 'The mission table. Send thy followers where thou canst not go.',
        menu: (g) => g.social.missionMenu() },
    { name: 'artisan', type: 'smith', line: 'Crafting orders, and masters who teach a specialization.',
        menu: (g) => g.social.professionMenu() },
    { name: 'blacksmith', type: 'smith', line: 'Temper, masterwork, salvage. Bring me steel and I will make it sing.',
        menu: (g) => new WorkshopMenus(g).forgeRoot() },
    { name: 'occultist', type: 'nomad', line: 'An affix displeases thee? I can unweave it... for a price that grows.',
        menu: (g) => g.occultist.root() },
    { name: 'transmuter', type: 'fenfolk', line: 'Three become one, and the one is finer. Such is the casket\'s law.',
        menu: (g) => g.casket.transmuterMenu() },
    { name: 'lorekeeper', type: 'elder', line: 'Every tale of Aelmoor is written here. And some still wait to be lived.', village: true,
        menu: (g) => combined('LOREKEEPER', [ [ 'LORE CODEX', g.ui.loreMenu() ], [ 'STORIES & CHOICES', g.ui.dialogueMenu() ], [ 'WORLD QUESTS', g.endgame.worldQuestMenu() ] ]) },
    { name: 'barber', type: 'woman_blue', line: 'A new look? A new name? An aura, perhaps?',
        menu: (g) => combined('BARBER', [ [ 'APPEARANCE', g.ui.appearanceMenu() ], [ 'SHAPESHIFT TOMES', g.endgame.formsMenu() ] ]) },
    { name: 'yggdrasil_archivist', type: 'priest', line: 'Thirteen worlds hang on Yggdrasil\'s branches, and each hides six world items. Which wilt thou hunt?',
        village: true, menu: (g) => g.worldItems.root() },
    { name: 'holiday_herald', type: 'noble', line: 'Festival days! Come, see what the season brings.', village: true,
        menu: (g) => g.endgame.holidayMenu(), visible: () => activeHolidays(new Date()).length > 0 },
];

/** The talk for a service NPC: a greeting, then its menu. */
export const serviceTalk = (s: ServiceDef): NpcTextGenerator => (g) => [
    { text: s.line, action: () => {
        g.queueAfterTalk(() => {
            g.openMenu(s.menu(g));
        });
    }, next: Conversation.DONE },
];

export const servicesFor = (village: boolean): ServiceDef[] => SERVICES.filter((s) => !village || s.village);

interface ZoneSpot { index: number; region: string; row: number; col: number }

const regionSpot = (region: string): ZoneSpot | undefined =>
    (getWorldData().zones as ZoneSpot[] | undefined)?.find((z) => z.region === region);

/** Overworld NPCs: a gate for each stronghold not yet liberated, and today's elite. */
export const overworldServiceNpcs = (game: DwGame) => {
    const out = STRONGHOLDS.flatMap((h) => {
        const z = regionSpot(h.region);
        if (!z) {
            return [];
        }
        return [ {
            spec: { name: `hold_${h.id}`, type: 'boss_royal', wanders: false },
            place: { kind: 'near' as const, row: z.row + 2, col: z.col + 2 },
            talk: (g: DwGame) => [
                { text: `The banners of ${h.name} fly here. ${h.bossName} holds it with an iron hand.` },
                { text: g.hero.level < h.level ? `It is too strong for thee before level ${h.level}.` : 'Thou chargest the gate!', action: () => {
                    if (g.hero.level >= h.level) {
                        g.queueAfterTalk(() => {
                            g.openMenu(g.endgame.strongholdMenu());
                        });
                    }
                }, next: Conversation.DONE },
            ],
            visible: (g: DwGame) => (g.endgame.state.strongholds[h.id] ?? 0) < STRONGHOLD_STAGES,
        } ];
    });
    const elite = game.endgame.worldQuests().find((q) => q.kind === 'elite');
    const zones = getWorldData().zones as ZoneSpot[] | undefined;
    const z = zones?.length ? zones[dayOf(Date.now()) % zones.length] : undefined;
    if (elite && z) {
        out.push({
            spec: { name: 'wq_elite', type: 'boss_beast', wanders: false },
            place: { kind: 'near' as const, row: z.row - 2, col: z.col - 2 },
            talk: (g: DwGame) => [
                { text: `${elite.name}! A world quest target prowls here.`, action: () => {
                    g.queueAfterTalk(() => {
                        g.openMenu(g.endgame.worldQuestMenu());
                    });
                }, next: Conversation.DONE },
            ],
            visible: (g: DwGame) => !g.endgame.state.worldQuests.done.includes(elite.id),
        });
    }
    return out;
};
