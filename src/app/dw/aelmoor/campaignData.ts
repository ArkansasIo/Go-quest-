/**
 * Authored outlines of the Aelmoor campaign: the 12 acts of the base story (one per region,
 * ending with its tyrant and Codex page), and 9 expansions of 6 acts that carry the story
 * from level 31 to 720.
 *
 * The lore is original to Aelmoor. Creature types and the rules flavour (ability checks,
 * saving throws, the planes of fey, fire and shadow) follow the D&D System Reference
 * Document 5.2.1 (CC BY 4.0; see docs/SRD_ATTRIBUTION.md). No setting-specific book lore is
 * used.
 */

export type Ability = 'STR' | 'DEX' | 'CON' | 'INT' | 'WIS' | 'CHA';

export interface CheckOutline {
    ability: Ability;
    /** What the hero attempts, e.g. "calm the frightened ferrymen". */
    task: string;
}

export interface BaseActOutline {
    region: string;
    title: string;
    hook: string;
    ally: string;
    lieutenant: string;
    check: CheckOutline;
    epilogue: string;
}

export const BASE_ACTS: BaseActOutline[] = [
    {
        region: 'elderwood', title: 'The Last Lantern',
        hook: 'The Ember Codex has been torn apart and the night grows longer each day. Goblins raid Elderwood under a king who should not exist.',
        ally: 'Elder Maribeth', lieutenant: 'the warren scouts', check: { ability: 'WIS', task: 'read the trail of the goblin raiders' },
        epilogue: 'The first page burns warm in thy hand. Somewhere east, something felt it.',
    },
    {
        region: 'hollowmere', title: 'Still Water',
        hook: 'Fenwick\'s wells have gone black and the drowned shrine sings at night. The fenfolk blame the Silt Grandmother.',
        ally: 'Warden Osk of Fenwick', lieutenant: 'the bog-callers', check: { ability: 'CHA', task: 'calm the frightened ferrymen' },
        epilogue: 'The mere runs clear. The fenfolk sing thy name, badly but with feeling.',
    },
    {
        region: 'thornwood', title: 'A Crown of Briars',
        hook: 'The forest roads close themselves overnight. The Briar Queen has woken and wants her wood back.',
        ally: 'Ranger Tamsin Vale', lieutenant: 'the thorn wardens', check: { ability: 'DEX', task: 'slip through the living hedge' },
        epilogue: 'The briars bow. Tamsin says the wood will remember who freed it.',
    },
    {
        region: 'greypeak', title: 'Under the Mountain',
        hook: 'The stonekin deep has gone silent and Stonekin Hold has barred its doors. Khalvorn the Unforged walks the lower halls.',
        ally: 'Forge-Thane Brannoc', lieutenant: 'the cairn wights', check: { ability: 'STR', task: 'clear the collapsed pass by hand' },
        epilogue: 'The forges of the deep are lit again, and Brannoc owes thee a blade.',
    },
    {
        region: 'sandspire', title: 'The Dune That Eats',
        hook: 'Caravans vanish between oases. Nomads speak of a dune that moves against the wind.',
        ally: 'Caravan-mistress Saphra', lieutenant: 'the bone-crypt keepers', check: { ability: 'CON', task: 'cross the salt flat without water' },
        epilogue: 'The Devourer is sand again. Saphra marks a new road on her maps: thine.',
    },
    {
        region: 'saltreach', title: 'Wreckers\' Tide',
        hook: 'False lights lure ships onto the rocks. Saltreach Port is starving and Captain Verra is paid in shipwrecks.',
        ally: 'Harbourmaster Quell', lieutenant: 'the wrecker crews', check: { ability: 'INT', task: 'decode the wreckers\' signal codes' },
        epilogue: 'The true lighthouse burns. Every captain in Saltreach drinks to thee.',
    },
    {
        region: 'emberwaste', title: 'Forge of Cinders',
        hook: 'The Emberwaste erupts on a schedule now, as though something is keeping time. Pyrrhax has claimed the molten forge.',
        ally: 'Smith-priestess Ondra', lieutenant: 'the cinder cult', check: { ability: 'CON', task: 'endure the heat of the forge-gate' },
        epilogue: 'The mountain sleeps. Ondra quenches a sword in the cooling lava and names it for thee.',
    },
    {
        region: 'frostmarch', title: 'The Rime Palace',
        hook: 'Winter has refused to end in Frostmarch for three years. Queen Isvara froze her own court to keep it.',
        ally: 'Jarl Hroga of Rimehollow', lieutenant: 'the frost-sworn', check: { ability: 'WIS', task: 'find the way through the whiteout' },
        epilogue: 'The thaw comes all at once. Rivers that had forgotten how to run remember.',
    },
    {
        region: 'verdantdeep', title: 'The Old Idol',
        hook: 'Tangleroot\'s people dream the same dream each night: a god of stone who is hungry again.',
        ally: 'Seer Ilunne', lieutenant: 'the idol\'s chosen', check: { ability: 'INT', task: 'translate the temple glyphs' },
        epilogue: 'The idol cracks down the middle. The jungle is loud with birds for the first time in years.',
    },
    {
        region: 'ashenbarrows', title: 'Kings Beneath',
        hook: 'The barrow kings are rising, and Vael Morrow leads them toward Barrowgate with a crown of ash.',
        ally: 'Gravewarden Petrus', lieutenant: 'the barrow knights', check: { ability: 'CHA', task: 'turn back the restless dead with a word' },
        epilogue: 'The kings lie down again. Petrus seals the barrows with thy lantern-mark.',
    },
    {
        region: 'silverhaven', title: 'The Mirror Vault',
        hook: 'Silverhaven\'s mirrors show people who are not there. Serrin the Reflected has stolen half the city\'s shadows.',
        ally: 'Archivist Lenna Voss', lieutenant: 'the reflections', check: { ability: 'INT', task: 'tell the true mirror from the false' },
        epilogue: 'Every shadow returns to its owner. The eleventh page shudders; the Dusk Bridge breaks.',
    },
    {
        region: 'duskmoor', title: 'Dawn',
        hook: 'Beyond the broken Dusk Bridge waits the Dusk King, who tore the Codex apart to make the night permanent.',
        ally: 'Captain Ayla of Last Light Camp', lieutenant: 'the starless host', check: { ability: 'WIS', task: 'hold thy light steady in the starless dark' },
        epilogue: 'The twelfth page settles into thy hands, warm as a hearth. Morning comes to Aelmoor.',
    },
];

export type ChallengeKind = 'rift' | 'tower' | 'arch' | 'zoneboss';

export interface ExpansionActOutline {
    title: string;
    synopsis: string;
    /** The act's final foe, fought by confronting it from the quest log. */
    villain: string;
    /** Monster art the villain uses. */
    art: string;
    check: CheckOutline;
    challenge: ChallengeKind;
}

export interface ExpansionOutline {
    id: string;
    name: string;
    synopsis: string;
    /** Biomes the expansion's stories take place in. */
    biomes: string[];
    acts: ExpansionActOutline[];
}

export const EXPANSIONS: ExpansionOutline[] = [
    {
        id: 'x1', name: 'Shadows of the Undervault', biomes: [ 'mountain', 'hills', 'blight' ],
        synopsis: 'With the night broken, something stirs in the caverns beneath Aelmoor: an aboleth-haunted dark sea and the slaves who serve it.',
        acts: [
            { title: 'The Deep Call', synopsis: 'Miners hear singing below the lowest shafts.', villain: 'The Lantern-Eater', art: 'CragGoblin', check: { ability: 'WIS', task: 'resist the whispering in the stone' }, challenge: 'zoneboss' },
            { title: 'Lightless Roads', synopsis: 'An Undervault road opens beneath Greypeak.', villain: 'Blind-Hunter Chieftain Vusk', art: 'Golem', check: { ability: 'DEX', task: 'cross the chasm on a rope of roots' }, challenge: 'rift' },
            { title: 'The Fungal Court', synopsis: 'A circle of fungus-folk offers an uneasy alliance.', villain: 'The Rot Sovereign', art: 'BogOoze', check: { ability: 'CHA', task: 'speak through the spore-bond' }, challenge: 'tower' },
            { title: 'Drowned Thralls', synopsis: 'Lost miners return with blank eyes and wet skin.', villain: 'Thrall-Master Oruun', art: 'TideOoze', check: { ability: 'INT', task: 'break the thralls\' mental chains' }, challenge: 'arch' },
            { title: 'The Black Lake', synopsis: 'The dark sea beneath the world is rising.', villain: 'The Elder Slime', art: 'DuskOoze', check: { ability: 'CON', task: 'hold thy breath through the flooded hall' }, challenge: 'rift' },
            { title: 'Mind of the Deep', synopsis: 'The aboleth wakes and remembers the world before light.', villain: 'Ulgothra the Remembering', art: 'CoralSerpent', check: { ability: 'WIS', task: 'refuse the memories it offers' }, challenge: 'tower' },
        ],
    },
    {
        id: 'x2', name: 'Wrath of the Wyrmlords', biomes: [ 'volcanic', 'mountain', 'desert' ],
        synopsis: 'Five dragon lords wake from a thousand-year sleep and divide Aelmoor between them.',
        acts: [
            { title: 'Smoke on the Peaks', synopsis: 'Herds vanish and the sky smells of brimstone.', villain: 'Ashwing the Wyrmling', art: 'Drakee', check: { ability: 'WIS', task: 'track a dragon by its scorch marks' }, challenge: 'zoneboss' },
            { title: 'The Kobold Tithe', synopsis: 'Kobold heralds demand tribute in the name of their dragon.', villain: 'High Scalecaller Tikk', art: 'Magidrakee', check: { ability: 'CHA', task: 'bluff the kobold heralds' }, challenge: 'rift' },
            { title: 'Hoard of the Copper Lord', synopsis: 'A clever dragon offers a riddle contest for a stolen relic.', villain: 'Verdigris the Riddler', art: 'GreenDragon', check: { ability: 'INT', task: 'win the riddle contest' }, challenge: 'arch' },
            { title: 'Blue Lightning', synopsis: 'A storm dragon besieges the desert oases.', villain: 'Skarnax Stormcrown', art: 'BlueDragon', check: { ability: 'DEX', task: 'outrun the lightning across the dunes' }, challenge: 'tower' },
            { title: 'The Dragonsworn', synopsis: 'Cultists prepare a ritual to bind all five lords into one.', villain: 'Archon of the Five Scales', art: 'Warlock', check: { ability: 'INT', task: 'unpick the binding ritual' }, challenge: 'rift' },
            { title: 'The Wyrm Ascendant', synopsis: 'The ritual half-succeeds: a five-headed terror rises.', villain: 'Tiaxa the Fivefold', art: 'RedDragon', check: { ability: 'CON', task: 'stand firm before its frightful presence' }, challenge: 'arch' },
        ],
    },
    {
        id: 'x3', name: 'The Verdant Court', biomes: [ 'forest', 'jungle', 'swamp' ],
        synopsis: 'The border to the plane of fey thins, and the Court of Thorns claims Aelmoor\'s forests as its own.',
        acts: [
            { title: 'Rings of Mushrooms', synopsis: 'Villagers vanish into fairy rings and return decades older.', villain: 'The Pale Piper', art: 'ThornSprite', check: { ability: 'WIS', task: 'keep track of time in the fey-light' }, challenge: 'zoneboss' },
            { title: 'Bargains', synopsis: 'A hag offers help in exchange for a name.', villain: 'Granny Nettlewick', art: 'FenHag', check: { ability: 'CHA', task: 'strike a bargain without losing thy name' }, challenge: 'rift' },
            { title: 'The Midsummer Hunt', synopsis: 'The Wild Hunt rides, and thou art the quarry.', villain: 'The Antlered Huntsman', art: 'Werewolf', check: { ability: 'DEX', task: 'stay ahead of the Wild Hunt' }, challenge: 'tower' },
            { title: 'Court of Thorns', synopsis: 'An invitation to the fey court that cannot be refused.', villain: 'Duke Hollowbriar', art: 'Druinlord', check: { ability: 'CHA', task: 'survive the fey court\'s etiquette' }, challenge: 'arch' },
            { title: 'The Withering', synopsis: 'Something is killing the fey themselves.', villain: 'The Blight Dryad', art: 'VineHorror', check: { ability: 'INT', task: 'find the source of the withering' }, challenge: 'rift' },
            { title: 'Queen of Winter Roses', synopsis: 'The queen of the unseelie court steps into Aelmoor.', villain: 'Queen Morwyne', art: 'Briarqueen', check: { ability: 'WIS', task: 'see through the queen\'s glamour' }, challenge: 'tower' },
        ],
    },
    {
        id: 'x4', name: 'Embers of the Elemental Rift', biomes: [ 'volcanic', 'tundra', 'desert' ],
        synopsis: 'The rifts tear wider, opening onto the planes of fire, water, air and earth.',
        acts: [
            { title: 'Unstable Ground', synopsis: 'Earthquakes ring the Gatehall like a bell.', villain: 'The Rumbling Colossus', art: 'Stoneman', check: { ability: 'STR', task: 'brace the cracking Gatehall pillars' }, challenge: 'rift' },
            { title: 'The Fire Court Envoy', synopsis: 'An efreeti envoy arrives with terms of surrender.', villain: 'Envoy Kahrazir', art: 'Salamander', check: { ability: 'CHA', task: 'refuse the efreeti\'s terms with dignity' }, challenge: 'zoneboss' },
            { title: 'Storm Without End', synopsis: 'An air elemental storm circles the north.', villain: 'The Howling Eye', art: 'StormWisp', check: { ability: 'DEX', task: 'climb through the gale' }, challenge: 'tower' },
            { title: 'Tidebreak', synopsis: 'The plane of water floods the lowlands.', villain: 'Marid Thalassa', art: 'TideOoze', check: { ability: 'CON', task: 'swim against the elemental current' }, challenge: 'arch' },
            { title: 'Four Thrones', synopsis: 'The elemental princes meet to decide Aelmoor\'s fate.', villain: 'The Cinder Prince', art: 'ForgeGolem', check: { ability: 'INT', task: 'turn the princes against each other' }, challenge: 'rift' },
            { title: 'The Primordial Spark', synopsis: 'Beneath the planes, the first fire wants out.', villain: 'Ignivar the Primordial', art: 'MagmaOoze', check: { ability: 'WIS', task: 'hear the true name of the first fire' }, challenge: 'tower' },
        ],
    },
    {
        id: 'x5', name: 'Crown of the Frost Giants', biomes: [ 'tundra', 'mountain', 'hills' ],
        synopsis: 'The giants\' old law of rank has shattered, and every giant lord races to claim the empty crown.',
        acts: [
            { title: 'Boulders from the Sky', synopsis: 'Hill giants raid the northern farms.', villain: 'Chief Guh the Hungry', art: 'FrostTroll', check: { ability: 'STR', task: 'hold the farm gate against a giant' }, challenge: 'zoneboss' },
            { title: 'The Stone Oracle', synopsis: 'A stone giant oracle dreams of the end of the world.', villain: 'The Sleepwalker', art: 'Golem', check: { ability: 'WIS', task: 'interpret the stone giant\'s dream' }, challenge: 'rift' },
            { title: 'Jarl of the Glacier', synopsis: 'A frost giant jarl builds a fleet of ice.', villain: 'Jarl Storvald', art: 'IceWarden', check: { ability: 'CON', task: 'survive a night on the glacier' }, challenge: 'arch' },
            { title: 'Fire in the Forge-Hall', synopsis: 'Fire giants forge weapons for a war of conquest.', villain: 'Lord Brasskarn the Smelter', art: 'EmberSmith', check: { ability: 'STR', task: 'topple the war-forge' }, challenge: 'tower' },
            { title: 'Cloud Castle', synopsis: 'A cloud giant castle drifts over Aelmoor, raining gold and ruin.', villain: 'Lady Veyl of the High Winds', art: 'Starwyvern', check: { ability: 'INT', task: 'work the cloud castle\'s steering runes' }, challenge: 'rift' },
            { title: 'The Storm King', synopsis: 'The storm giant king returns to restore the old law of rank, at any cost.', villain: 'King Thundrak Stormheart', art: 'WinterWyrm', check: { ability: 'CHA', task: 'convince the Storm King to spare Aelmoor' }, challenge: 'arch' },
        ],
    },
    {
        id: 'x6', name: 'The Lich\'s Long Dark', biomes: [ 'blight', 'dusk', 'swamp' ],
        synopsis: 'A lich who outlived the Dusk King claims the night that was lost, and the dead march for it.',
        acts: [
            { title: 'Restless Graves', synopsis: 'Every graveyard in the west has emptied.', villain: 'The Bone Shepherd', art: 'Skeleton', check: { ability: 'WIS', task: 'follow the trail of the walking dead' }, challenge: 'zoneboss' },
            { title: 'The Vampire\'s Ball', synopsis: 'A vampire lord invites Aelmoor\'s nobility to dance.', villain: 'Count Vadric Morn', art: 'NightKnight', check: { ability: 'CHA', task: 'walk out of the vampire\'s ball alive' }, challenge: 'rift' },
            { title: 'Banshee Moor', synopsis: 'A wail across the moor stops hearts.', villain: 'The Weeping Lady', art: 'Wraith', check: { ability: 'CON', task: 'endure the banshee\'s wail' }, challenge: 'tower' },
            { title: 'Phylactery Hunt', synopsis: 'The lich\'s soul is hidden in seven places.', villain: 'Keeper of the Seventh Vessel', art: 'LichAcolyte', check: { ability: 'INT', task: 'deduce where the phylactery is hidden' }, challenge: 'arch' },
            { title: 'The Fallen Paladin\'s Oath', synopsis: 'A paladin who broke his oath rides at the lich\'s side.', villain: 'Sir Corvane the Oathbroken', art: 'WraithKnight', check: { ability: 'CHA', task: 'remind the fallen paladin of his oath' }, challenge: 'rift' },
            { title: 'Eternal Night', synopsis: 'The lich begins the ritual to drown the sun.', villain: 'Azhur the Undying', art: 'Gloomlord', check: { ability: 'WIS', task: 'keep thy soul when the lich reaches for it' }, challenge: 'tower' },
        ],
    },
    {
        id: 'x7', name: 'Tides of the Drowned Throne', biomes: [ 'coast', 'swamp', 'grassland' ],
        synopsis: 'A sunken kingdom rises from the sea with a claim to the whole coast, and the sea answers its queen.',
        acts: [
            { title: 'Strange Tides', synopsis: 'The sea retreats a mile and does not come back.', villain: 'The Reef Lurker', art: 'CoralSerpent', check: { ability: 'WIS', task: 'read the wrong-way tides' }, challenge: 'zoneboss' },
            { title: 'Sahuagin Raids', synopsis: 'Shark-folk raid the coast by moonlight.', villain: 'Baron Sharkmaw', art: 'Deckhand', check: { ability: 'DEX', task: 'fight on the slick harbour stones' }, challenge: 'rift' },
            { title: 'The Merrow Bargain', synopsis: 'The merfolk offer passage below, for a price.', villain: 'The Merrow King', art: 'SaltShade', check: { ability: 'CHA', task: 'win passage from the merfolk' }, challenge: 'arch' },
            { title: 'The Sunken City', synopsis: 'A drowned city rises, its people still alive.', villain: 'High Tidecaller Nerys', art: 'TideOoze', check: { ability: 'INT', task: 'learn the drowned city\'s laws' }, challenge: 'tower' },
            { title: 'Kraken Call', synopsis: 'The drowned queen calls something enormous.', villain: 'Spawn of the Kraken', art: 'Wrecker', check: { ability: 'STR', task: 'cut the ship free of the tentacles' }, challenge: 'rift' },
            { title: 'The Drowned Throne', synopsis: 'Face the queen beneath the waves.', villain: 'Queen Ysolde of the Deep', art: 'Isvara', check: { ability: 'CON', task: 'breathe the queen\'s cold water' }, challenge: 'arch' },
        ],
    },
    {
        id: 'x8', name: 'The Burning Pact', biomes: [ 'volcanic', 'blight', 'dusk' ],
        synopsis: 'Long ago a king of Aelmoor signed a pact with the lower planes. The fiends have come to collect.',
        acts: [
            { title: 'Brimstone Letters', synopsis: 'Contracts signed in fire appear on every door.', villain: 'The Imp Notary', art: 'Magician', check: { ability: 'INT', task: 'find the loophole in an infernal contract' }, challenge: 'zoneboss' },
            { title: 'Hellhound Roads', synopsis: 'Packs of hellhounds hunt the roads.', villain: 'Packlord Ashmaw', art: 'AshHound', check: { ability: 'DEX', task: 'outpace the hellhound pack' }, challenge: 'rift' },
            { title: 'The Endless War', synopsis: 'Devils and demons fight their endless war in Aelmoor\'s fields.', villain: 'General Belzaroth', art: 'DemonKnight', check: { ability: 'CHA', task: 'set the devils and demons against each other' }, challenge: 'tower' },
            { title: 'The Tempter', synopsis: 'A smiling stranger grants every wish in the capital.', villain: 'Master Velloran', art: 'Courtier', check: { ability: 'WIS', task: 'see the trap in the tempter\'s wish' }, challenge: 'arch' },
            { title: 'Nine Seals', synopsis: 'The pact is held shut by nine seals. Eight are broken.', villain: 'The Pit Warden', art: 'Sentinel', check: { ability: 'STR', task: 'hold the ninth seal shut' }, challenge: 'rift' },
            { title: 'The Archfiend\'s Due', synopsis: 'The archfiend arrives to claim the kingdom it was promised.', villain: 'The Collector of Debts', art: 'DragonlordForm2', check: { ability: 'CHA', task: 'tear up the pact before the archfiend' }, challenge: 'tower' },
        ],
    },
    {
        id: 'x9', name: 'Dawn of the Celestial War', biomes: [ 'crystal', 'dusk', 'grassland' ],
        synopsis: 'The light thou rekindled has been seen from the heavens. Not every power above approves of a mortal holding it.',
        acts: [
            { title: 'Falling Stars', synopsis: 'Stars fall on Aelmoor, and some of them walk.', villain: 'The Fallen Deva', art: 'MirrorKnight', check: { ability: 'WIS', task: 'tell an angel from a deceiver' }, challenge: 'zoneboss' },
            { title: 'The Astral Road', synopsis: 'A silver road appears across the night sky.', villain: 'Astral Raider Queen Shaal', art: 'Knight', check: { ability: 'INT', task: 'navigate the astral currents' }, challenge: 'rift' },
            { title: 'Trial of Light', synopsis: 'The solars demand thou prove thy worth.', villain: 'Planetar Seraphiel', art: 'Sentinel', check: { ability: 'CHA', task: 'plead Aelmoor\'s case before the solars' }, challenge: 'tower' },
            { title: 'War in Heaven', synopsis: 'The celestial hosts turn on each other.', villain: 'The Iron Seraph', art: 'ArmoredKnight', check: { ability: 'STR', task: 'hold the line between two armies of light' }, challenge: 'arch' },
            { title: 'The Empty Throne', synopsis: 'The throne of the heavens stands empty, and many reach for it.', villain: 'Usurper Halcyon', art: 'PrismWyrm', check: { ability: 'WIS', task: 'refuse the empty throne' }, challenge: 'rift' },
            { title: 'Lantern of the World', synopsis: 'Become the light that holds the heavens and the world in balance.', villain: 'The Last Shadow', art: 'DuskKingUnbound', check: { ability: 'CON', task: 'carry the whole world\'s light for one night' }, challenge: 'tower' },
        ],
    },
];
