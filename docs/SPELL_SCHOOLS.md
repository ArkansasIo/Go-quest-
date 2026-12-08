# Spell schools

The game has 90 schools of magic, grouped into 9 classes of 10. Find them in ADVENTURER > CHARACTER > SPELL SCHOOLS.

Every school is described by:

- **Class:** Elemental, Divine, Shadow, Nature, Arcane, Mind, Blood, Celestial or Primal
- **Subclass:** the school itself, such as Pyromancy within Elemental
- **Element:** fire, cold, lightning, shadow, holy, arcane, nature or physical. The matching damage substat boosts its spells.
- **Primary stat:** STR, DEX, CON, INT, WIS or CHA. Its modifier scales the school's spell power.
- **Two substats:** trained as the school levels up
- **Three spells:** at NOVICE, ADEPT and MASTER rank, 270 spells in all

## Types and subtypes

| Type | Subtypes | What they do |
|---|---|---|
| DAMAGE | BOLT, BLAST, BURN, DRAIN | Magic damage. BURN adds the element's damage over time; DRAIN heals you for part of the damage |
| HEALING | MEND, RENEW, SHIELD, CLEANSE | Heal, heal over time, a damage-absorbing barrier, or removing your debuffs |
| ENHANCE | EMPOWER, QUICKEN, BLESS, FORTIFY, FOCUS | Buffs on you: might, haste, bless, fortify and focus |
| CURSE | WEAKEN, EXPOSE, SLOW, DOOM | Debuffs on the foe: weakened, vulnerable, slowed and doomed |
| CONTROL | STUN, SLEEP, FEAR, BLIND, SILENCE | Hinder the foe. Bosses resist effects that skip their turn 40% of the time |

## How it works

- **Attuning:** you can attune up to 3 schools at a time, and change them freely outside battle.
- **Casting:** in battle, SPELL first asks you to pick CLASSIC SPELLS or one of your attuned schools, then lists that group's spells. School spells cost MP and can be cast every turn.
- **Spell power:** `(5 + level x 2.2 + max MP x 0.12) x (1 + primary-stat modifier x 6%) x (1 + school level x 2%)`. Each spell multiplies this: BOLT 1.4, BLAST 2.0, then x1.6 at ADEPT and x2.4 at MASTER.
- **Damage bonuses:** element substats (fire, cold, lightning, shadow, holy) add to the matching spells, and crit chance and crit damage apply.
- **Barriers:** spell damage counts as the hero's own damage, so it fills boss barriers.
- **School levels:** each cast gives school XP (more at higher ranks). Schools go from level 1 to 30; ADEPT unlocks at level 10 and MASTER at 20.
- **School bonuses:** every school you have studied keeps giving its two substats, even when it is not attuned. You get a third of the school's level as a % bonus, or a flat amount for HP, MP, armour, accuracy and thorns. The SCHOOL BONUSES screen shows your totals.

## The 90 schools

| Class | School | Element | Stat | Substats | Novice / Adept / Master |
|---|---|---|---|---|---|
| ELEMENTAL | PYROMANCY | FIRE | INT | fire, crit | BOLT / BURN / BLAST |
| ELEMENTAL | CRYOMANCY | COLD | INT | cold, resist | BOLT / SLOW / BLAST |
| ELEMENTAL | FULMINATION | LIGHTNING | INT | lightning, haste | BOLT / STUN / BLAST |
| ELEMENTAL | GEOMANCY | PHYSICAL | CON | acb, hp | FORTIFY / BOLT / BLAST |
| ELEMENTAL | AEROMANCY | LIGHTNING | DEX | dodge, haste | QUICKEN / BOLT / BLAST |
| ELEMENTAL | HYDROMANCY | COLD | WIS | heal, cold | MEND / BOLT / RENEW |
| ELEMENTAL | MAGMANCY | FIRE | CON | fire, acb | BURN / FORTIFY / BLAST |
| ELEMENTAL | TEMPESTRY | LIGHTNING | WIS | lightning, crit | BURN / BOLT / BLAST |
| ELEMENTAL | CRYSTALCRAFT | ARCANE | INT | resist, critdmg | SHIELD / BOLT / BLAST |
| ELEMENTAL | ASHCALLING | FIRE | CHA | fire, necrotic | BLIND / BURN / BLAST |
| DIVINE | RADIANCE | HOLY | WIS | radiant, crit | BOLT / BLIND / BLAST |
| DIVINE | BENEDICTION | HOLY | WIS | heal, saves | MEND / BLESS / RENEW |
| DIVINE | SANCTUARY | HOLY | WIS | resist, block | SHIELD / FORTIFY / SHIELD |
| DIVINE | JUDGMENT | HOLY | CHA | radiant, critdmg | BOLT / EXPOSE / BLAST |
| DIVINE | ABSOLUTION | HOLY | WIS | heal, resist | CLEANSE / MEND / RENEW |
| DIVINE | LITANY | HOLY | CHA | saves, heal | BLESS / MEND / SILENCE |
| DIVINE | MARTYRDOM | HOLY | CON | hp, radiant | DRAIN / FORTIFY / BLAST |
| DIVINE | ZEALOTRY | HOLY | STR | dmg, radiant | EMPOWER / BOLT / BLAST |
| DIVINE | HALO RITES | HOLY | WIS | heal, block | SHIELD / RENEW / CLEANSE |
| DIVINE | DAWNSONG | HOLY | CHA | radiant, haste | QUICKEN / BOLT / BLAST |
| SHADOW | UMBRAMANCY | SHADOW | INT | necrotic, dodge | BOLT / BLIND / BLAST |
| SHADOW | NECROMANCY | SHADOW | INT | necrotic, leech | DRAIN / DOOM / BLAST |
| SHADOW | HEXCRAFT | SHADOW | CHA | necrotic, saves | WEAKEN / EXPOSE / DOOM |
| SHADOW | NIGHT VEIL | SHADOW | DEX | dodge, crit | BLIND / FOCUS / SLEEP |
| SHADOW | SOUL RENDING | SHADOW | INT | necrotic, critdmg | BOLT / DRAIN / BLAST |
| SHADOW | GLOOMWEAVING | SHADOW | WIS | necrotic, resist | SLOW / SHIELD / BURN |
| SHADOW | DREAD | SHADOW | CHA | necrotic, crit | FEAR / WEAKEN / BLAST |
| SHADOW | ECLIPSE RITES | SHADOW | WIS | necrotic, radiant | BLIND / BOLT / BLAST |
| SHADOW | SHADE BINDING | SHADOW | CHA | necrotic, leech | SILENCE / DRAIN / STUN |
| SHADOW | GRAVE WHISPERS | SHADOW | WIS | necrotic, saves | FEAR / DOOM / DRAIN |
| NATURE | VERDANCY | NATURE | WIS | heal, hp | MEND / RENEW / CLEANSE |
| NATURE | THORNWEAVING | NATURE | DEX | thorns, dmg | BURN / BOLT / SLOW |
| NATURE | BEASTCALLING | PHYSICAL | WIS | dmg, crit | BOLT / EMPOWER / BLAST |
| NATURE | SPORECRAFT | NATURE | INT | dmg, resist | BURN / SLEEP / WEAKEN |
| NATURE | ROOTBINDING | NATURE | CON | acb, hp | SLOW / STUN / FORTIFY |
| NATURE | BLOOMSONG | NATURE | CHA | heal, haste | BLESS / MEND / RENEW |
| NATURE | MOONWILD | COLD | WIS | cold, dodge | BOLT / QUICKEN / BLAST |
| NATURE | SWARMCRAFT | NATURE | DEX | dmg, haste | BURN / BLIND / BLAST |
| NATURE | BARKSKIN RITES | NATURE | CON | acb, block | FORTIFY / SHIELD / RENEW |
| NATURE | SEASONCRAFT | NATURE | WIS | cold, fire | BOLT / BURN / BLAST |
| ARCANE | EVOCATION | ARCANE | INT | dmg, critdmg | BOLT / BLAST / BLAST |
| ARCANE | ABJURATION | ARCANE | INT | resist, saves | SHIELD / CLEANSE / SHIELD |
| ARCANE | CONJURATION | ARCANE | INT | dmg, mp | BOLT / MEND / BLAST |
| ARCANE | TRANSMUTATION | ARCANE | INT | acb, dmg | EMPOWER / WEAKEN / FORTIFY |
| ARCANE | DIVINATION | ARCANE | WIS | crit, hit | FOCUS / EXPOSE / FOCUS |
| ARCANE | ENCHANTMENT | ARCANE | CHA | saves, crit | SLEEP / WEAKEN / STUN |
| ARCANE | CHRONOMANCY | ARCANE | INT | haste, dodge | QUICKEN / SLOW / STUN |
| ARCANE | RUNEWEAVING | ARCANE | INT | dmg, resist | SHIELD / BOLT / BLAST |
| ARCANE | SPATIAL WARP | ARCANE | DEX | dodge, critdmg | BOLT / BLIND / BLAST |
| ARCANE | LEYLINE TAPPING | ARCANE | WIS | mp, dmg | EMPOWER / DRAIN / BLAST |
| MIND | PSIONICS | ARCANE | INT | dmg, crit | BOLT / STUN / BLAST |
| MIND | ILLUSION | ARCANE | CHA | dodge, crit | BLIND / FOCUS / FEAR |
| MIND | DREAMWEAVING | ARCANE | WIS | heal, saves | SLEEP / RENEW / DOOM |
| MIND | MESMERISM | ARCANE | CHA | saves, dodge | SLEEP / SLOW / STUN |
| MIND | TELEKINESIS | PHYSICAL | INT | dmg, hit | BOLT / STUN / BLAST |
| MIND | WILLBREAKING | ARCANE | CHA | saves, critdmg | WEAKEN / SILENCE / DOOM |
| MIND | CLAIRVOYANCE | ARCANE | WIS | hit, crit | FOCUS / EXPOSE / BOLT |
| MIND | MINDSHIELD | ARCANE | WIS | resist, saves | SHIELD / CLEANSE / FORTIFY |
| MIND | ECHO ARTS | ARCANE | CHA | dmg, haste | BOLT / SILENCE / BLAST |
| MIND | FEARCRAFT | SHADOW | CHA | necrotic, crit | FEAR / EXPOSE / BLAST |
| BLOOD | HEMOMANCY | SHADOW | CON | leech, necrotic | DRAIN / BOLT / BLAST |
| BLOOD | VITAE DRAIN | SHADOW | CON | leech, hp | DRAIN / DRAIN / DRAIN |
| BLOOD | FLESHCRAFT | PHYSICAL | CON | hp, acb | MEND / FORTIFY / RENEW |
| BLOOD | BLOODRAGE | PHYSICAL | STR | dmg, critdmg | EMPOWER / BOLT / BLAST |
| BLOOD | CRIMSON WARD | SHADOW | CON | block, leech | SHIELD / DRAIN / SHIELD |
| BLOOD | VEIN HEX | SHADOW | CHA | necrotic, leech | BURN / WEAKEN / DOOM |
| BLOOD | SANGUINE PACT | SHADOW | CHA | leech, dmg | DRAIN / EMPOWER / BLAST |
| BLOOD | BONE SCULPTING | PHYSICAL | CON | acb, thorns | FORTIFY / BOLT / BLAST |
| BLOOD | PULSE ARTS | PHYSICAL | DEX | haste, heal | QUICKEN / MEND / STUN |
| BLOOD | HEARTFIRE | FIRE | CON | fire, hp | BURN / RENEW / BLAST |
| CELESTIAL | ASTROMANCY | ARCANE | INT | dmg, crit | BOLT / FOCUS / BLAST |
| CELESTIAL | STARFALL | FIRE | INT | fire, critdmg | BOLT / BURN / BLAST |
| CELESTIAL | LUNAR RITES | COLD | WIS | cold, heal | MEND / SLEEP / BLAST |
| CELESTIAL | SOLAR FLARE | HOLY | CHA | radiant, fire | BLIND / BURN / BLAST |
| CELESTIAL | COSMIC WEAVE | ARCANE | WIS | resist, dmg | SHIELD / BOLT / BLAST |
| CELESTIAL | COMET CALLING | FIRE | INT | fire, hit | BOLT / STUN / BLAST |
| CELESTIAL | AURORA SONG | HOLY | CHA | heal, radiant | RENEW / BLESS / MEND |
| CELESTIAL | GRAVITY WELL | PHYSICAL | INT | dmg, acb | SLOW / STUN / BLAST |
| CELESTIAL | VOID GAZING | SHADOW | WIS | necrotic, critdmg | FEAR / DOOM / BLAST |
| CELESTIAL | CONSTELLATION | ARCANE | WIS | crit, saves | BLESS / FOCUS / EMPOWER |
| PRIMAL | SHAMANISM | LIGHTNING | WIS | lightning, heal | BOLT / MEND / BLAST |
| PRIMAL | TOTEMCRAFT | NATURE | WIS | heal, dmg | EMPOWER / RENEW / FORTIFY |
| PRIMAL | ANCESTOR CALLS | HOLY | CHA | saves, radiant | BLESS / SHIELD / BOLT |
| PRIMAL | WARCHANT | PHYSICAL | CHA | dmg, haste | EMPOWER / QUICKEN / FEAR |
| PRIMAL | EARTHSHAKER | PHYSICAL | STR | dmg, acb | STUN / BOLT / BLAST |
| PRIMAL | SPIRIT WALK | ARCANE | WIS | dodge, resist | FOCUS / CLEANSE / DRAIN |
| PRIMAL | STORMDRUM | LIGHTNING | CON | lightning, haste | BURN / STUN / BLAST |
| PRIMAL | WILD FURY | PHYSICAL | STR | dmg, crit | EMPOWER / BOLT / BLAST |
| PRIMAL | BONEDANCE | SHADOW | DEX | necrotic, dodge | DRAIN / FEAR / BLAST |
| PRIMAL | SKYHUNTER | LIGHTNING | DEX | hit, crit | BOLT / EXPOSE / BLAST |

Each school's spells are named after its word and the subtype's rank noun, for example FLAME BOLT, FLAME SCOURGE and FLAME CATACLYSM for Pyromancy.

## Code

- `src/app/dw/aelmoor/spellSchools.ts`: schools, spells, effects, progress, substats and spell power
- `src/app/dw/SpellSchools.ts`: game wiring and menus
- `BattleState.ts`: `castSchoolSpell` and the spell group picker
- Tests: `spellSchools.spec.ts`
