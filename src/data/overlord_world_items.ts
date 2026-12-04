/**
 * Original dark-fantasy world-item collection inspired by the themes of Overlord:
 * undead courts, tombs, heteromorphic kingdoms, forbidden magic and world-class relics.
 * Names and quest narratives are original; this is not a reproduction of show assets.
 *
 * Each item has a repeatable data contract for the quest, loot and inventory systems.
 */
export interface OverlordWorldItem {
  id: string;
  name: string;
  world: string;
  category: 'weapon' | 'armor' | 'accessory' | 'relic' | 'consumable' | 'crafting';
  rarity: 'epic' | 'legendary' | 'mythic';
  itemLevel: number;
  power: number;
  description: string;
  quest: {
    id: string;
    title: string;
    giver: string;
    summary: string;
    objectives: { id: string; text: string; target: number }[];
    completion: string;
  };
}

interface Seed {
  world: string;
  theme: string;
  items: [string, OverlordWorldItem['category'], string][];
}

const seeds: Seed[] = [
    { world: 'Ebon Sepulcher', theme: 'the silent necropolis', items: [
        [ "Grave-King's Oathblade",'weapon','Recover the oathblade from the sealed royal crypt.' ],
        [ 'Crown of the Last Regent','armor',"Defeat the tomb sentinel and claim the regent's crown." ],
        [ 'Ashen Phylactery','relic','Gather the three grave seals and open the reliquary.' ],
        [ 'Mantle of Quietus','armor','Lay restless guardians to rest without disturbing the crypt bells.' ],
        [ 'Scepter of Hollow Edicts','weapon','Decode the funerary tablets and confront the archivist.' ],
        [ 'Black-Ivory Signet','accessory',"Earn the trust of the sepulcher's hidden caretaker." ],
    ] },
    { world: 'Dreadroot Wilds', theme: 'cursed forests and ancient beasts', items: [
        [ 'Thornheart Longbow','weapon','Track the briar-stag and retrieve its thornheart.' ],
        [ 'Cloak of Rootshadow','armor','Find four hidden druid caches beneath the old trees.' ],
        [ "Warden's Barkplate",'armor','Protect the grove from three waves of blight-touched beasts.' ],
        [ 'Seed of the First Grove','relic','Purify the spring and recover its living seed.' ],
        [ 'Fang of the Moon-Hunt','accessory','Defeat the moon-marked alpha during the night hunt.' ],
        [ 'Wildsap Elixir','consumable','Collect rare sap and brew a draught at the ranger camp.' ],
    ] },
    { world: 'Ashen Crown Highlands', theme: 'fallen fortresses and warlords', items: [
        [ 'Cinderfall Greatsword','weapon','Win the highland arena trial.' ],
        [ 'Bastion of the Broken Crown','armor','Recover the five pieces of the ruined banner.' ],
        [ "Warlord's Emberbrand",'accessory','Defeat the ash-crowned champion.' ],
        [ 'Siegebreaker Maul','weapon','Disable the three siege engines guarding the pass.' ],
        [ 'Standard of Unbroken Stone','relic','Reunite the scattered companies under one banner.' ],
        [ "Forgemaster's Coal",'crafting','Mine ember-ore and refine it in the mountain forge.' ],
    ] },
    { world: 'Vesperglass City', theme: 'arcane conspiracies and noble houses', items: [
        [ 'Veilpiercer Rapier','weapon',"Expose the masked duelist's patron." ],
        [ 'Duskweave Court Robes','armor','Complete the three-house intrigue investigation.' ],
        [ 'Glass-Eye Monocle','accessory','Find the hidden cipher in the observatory.' ],
        [ 'Ledger of Forbidden Names','relic','Recover the stolen ledger from the mirror-market.' ],
        [ 'Whispercoin Purse','accessory','Complete five discreet courier contracts.' ],
        [ 'Vesperglass Prism','crafting',"Gather charged glass from the city's shattered wards." ],
    ] },
    { world: 'The Umbral Basilica', theme: 'fanatical orders and sacred shadows', items: [
        [ 'Dawn-Eater Flail','weapon',"Break the basilica's corrupted altar wards." ],
        [ 'Vestments of the Penitent','armor',"Complete the penitent's gauntlet." ],
        [ 'Chalice of Waning Stars','relic','Recover the chalice from the drowned chapel.' ],
        [ 'Choir-Breaker Bell','weapon','Silence the three cursed choir lofts.' ],
        [ "Vowkeeper's Loop",'accessory','Resolve the dispute between the rival acolytes.' ],
        [ 'Consecrated Night Oil','consumable','Gather sacred herbs and distill them beneath the basilica.' ],
    ] },
    { world: 'Frostveil Dominion', theme: 'icebound clans and winter spirits', items: [
        [ 'Rimefang Spear','weapon','Hunt the glacier wyrm and claim its fang.' ],
        [ 'Frostbound Aegis','armor','Defend the pass during the whiteout assault.' ],
        [ 'Aurora Circlet','accessory','Align the three sky mirrors during the aurora.' ],
        [ 'Heart of the Blue Glacier','relic','Reach the buried shrine beneath the glacier.' ],
        [ 'Winter-Warden Boots','armor','Cross the frozen trial without activating its traps.' ],
        [ 'Everfrost Draught','consumable','Gather snow-lotus and meltwater for the clan alchemist.' ],
    ] },
    { world: 'The Hollow March', theme: 'spectral battlefields and lost legions', items: [
        [ 'Banner-Sunder Pike','weapon','Defeat the spectral standard-bearer.' ],
        [ "Legionnaire's Last Plate",'armor',"Recover the fallen legion's four dog tags." ],
        [ 'Drum of the Unreturned','relic','Awaken the battlefield memories at each war cairn.' ],
        [ 'Ghostfire Buckler','armor','Survive the haunted bridge encounter.' ],
        [ "Marshal's Bone Whistle",'accessory','Guide three lost patrols to safety.' ],
        [ 'Wraith-Iron Ingot','crafting','Salvage spectral ore from the abandoned armory.' ],
    ] },
    { world: "Serpent's Covenant", theme: 'ancient cults and subterranean temples', items: [
        [ 'Coilfang Kris','weapon','Defeat the twin temple guardians.' ],
        [ 'Scale-Sewn Mantle','armor','Recover the mantle from the flooded sanctum.' ],
        [ "Oracle's Venomglass",'accessory',"Solve the oracle's three riddle stones." ],
        [ 'Tablet of the Coiled Path','relic','Translate the tablet fragments and open the vault.' ],
        [ 'Serpent-Sigil Torque','accessory',"Earn the covenant's secret mark." ],
        [ 'Basilisk Antidote','consumable','Collect antidote blooms from the venom marsh.' ],
    ] },
    { world: 'Starfall Expanse', theme: 'celestial ruins and fallen meteors', items: [
        [ 'Meteorwake Staff','weapon','Retrieve a star-metal core from the crater.' ],
        [ "Astral Navigator's Mantle",'armor','Chart the four constellations over the ruins.' ],
        [ 'Shard of the Ninth Sky','relic','Defeat the starbound sentinel.' ],
        [ 'Cometglass Ring','accessory','Complete the observatory alignment challenge.' ],
        [ 'Void-Touched Greaves','armor','Cross the gravity-distorted causeway.' ],
        [ 'Star-Iron Alloy','crafting','Mine and temper the fragments at a lunar anvil.' ],
    ] },
    { world: 'Mire of Whispers', theme: 'witches, curses and drowned secrets', items: [
        [ "Bog-Witch's Crook",'weapon','Break the witch-circle and claim the crook.' ],
        [ 'Murkveil Hood','armor','Recover the hood from the drowned bell tower.' ],
        [ 'Jar of Borrowed Voices','relic','Capture three echoes in the whispering mire.' ],
        [ 'Leechbone Charm','accessory','Cleanse the village well of its curse.' ],
        [ 'Fenstrider Wraps','armor','Complete the sinking causeway race.' ],
        [ 'Witchbane Tonic','consumable','Brew a tonic using marsh herbs and purified water.' ],
    ] },
    { world: 'Iron Testament Foundry', theme: 'constructs, machines and artificers', items: [
        [ 'Edict Engine Hammer','weapon',"Disable the foundry overseer's combat frame." ],
        [ 'Clockwork Bulwark','armor','Repair the four pressure valves under attack.' ],
        [ "Automaton's Core",'relic','Recover the core from the sealed assembly hall.' ],
        [ "Gearwright's Lens",'accessory','Inspect the machine halls and identify the saboteur.' ],
        [ 'Titan-Grip Gauntlets','armor','Win the construct strength trial.' ],
        [ 'Living Brass Ingot','crafting','Refine three brass cores in the master furnace.' ],
    ] },
    { world: 'Crimson Eclipse Coast', theme: 'vampiric courts and blood moons', items: [
        [ 'Eclipsefang Sabre','weapon','Defeat the crimson duelist at moonrise.' ],
        [ 'Velvet Night Cuirass','armor','Infiltrate the coastal court and escape with its seal.' ],
        [ 'Bloodmoon Diadem','accessory','Complete the eclipse observatory ritual.' ],
        [ 'Codex of the Red Tide','relic','Recover the codex from the sea-cave archive.' ],
        [ 'Sanguine Tide Boots','armor','Race the rising tide through the lower catacombs.' ],
        [ 'Crimson Phial','consumable','Collect moon-kissed herbs and prepare the restorative.' ],
    ] },
    { world: 'Throne of the First Night', theme: 'endgame sovereign trials', items: [
        [ 'Nightfall Sovereign Blade','weapon',"Defeat the throne's three successive champions." ],
        [ 'Regalia of the Undying Court','armor',"Complete the sovereign's seven seal challenges." ],
        [ 'Worldscar Keystone','relic','Close the breach beneath the throne.' ],
        [ 'Mantle of the Final Eclipse','armor','Survive the eclipse trial with all ward-lights intact.' ],
        [ "Crownless King's Promise",'accessory','Resolve the final succession quest.' ],
        [ 'Aether of the First Night','crafting','Gather the four realm essences and stabilize them.' ],
    ] },
];

const rarityFor = (index: number): OverlordWorldItem['rarity'] =>
    index % 6 === 5 ? 'mythic' : index % 3 === 2 ? 'legendary' : 'epic';

export const OVERLORD_WORLD_ITEMS: OverlordWorldItem[] = seeds.flatMap((seed, worldIndex) =>
    seed.items.map(([ name, category, objective ], itemIndex) => {
        const n = worldIndex * 6 + itemIndex + 1;
        const id = `ow-item-${String(n).padStart(3, '0')}`;
        const questId = `ow-quest-${String(n).padStart(3, '0')}`;
        return {
            id, name, world: seed.world, category, rarity: rarityFor(itemIndex),
            itemLevel: 80 + worldIndex * 45 + itemIndex * 5,
            power: 12000 + worldIndex * 8500 + itemIndex * 1250,
            description: `${name} is a rare treasure tied to ${seed.theme}; its power awakens when its quest is completed.`,
            quest: {
                id: questId,
                title: `Relic Hunt: ${name}`,
                giver: [ 'Archivist Maelin','Warden Thorne','Quartermaster Vey','Seer Ilyra' ][worldIndex % 4],
                summary: objective,
                objectives: [
                    { id: `${questId}-investigate`, text: `Investigate the signs of ${name} in ${seed.world}`, target: 1 },
                    { id: `${questId}-challenge`, text: objective, target: 1 },
                    { id: `${questId}-return`, text: `Return to the quest giver with ${name}`, target: 1 },
                ],
                completion: `Award ${name}, grant realm reputation, and unlock its lore entry.`,
            },
        } satisfies OverlordWorldItem;
    }),
);

export const OVERLORD_WORLD_ITEM_COUNT = OVERLORD_WORLD_ITEMS.length;

export function getOverlordWorldItem(id: string): OverlordWorldItem | undefined {
    return OVERLORD_WORLD_ITEMS.find((item) => item.id === id);
}

export function getOverlordItemsForWorld(world: string): OverlordWorldItem[] {
    return OVERLORD_WORLD_ITEMS.filter((item) => item.world === world);
}

export function getOverlordQuestRewards() {
    return OVERLORD_WORLD_ITEMS.map(({ id, name, quest }) => ({
        questId: quest.id, itemId: id, itemName: name, completion: quest.completion,
    }));
}
