/**
 * Legendary gear powers: one effect imprinted on each of the 12 equipment slots. See
 * docs/STATS_AND_EFFECTS.md.
 *
 * A power either changes stats while the slot holds gear (passive), or fires on a combat event:
 * a hit, a critical hit, a kill, taking a hit, the start of a battle, or dropping to low health.
 * Firing can apply an effect to the foe or the hero, deal extra damage, heal, or raise a
 * barrier. Powers unlock as the hero levels and are imprinted at the enchanter.
 */
import { Rng } from './rng';
import { StatMods, addMods } from './stats';
import { StatSlot } from './slotStats';

export type PowerTrigger = 'passive' | 'hit' | 'crit' | 'kill' | 'hurt' | 'battleStart' | 'lowHealth';

export interface PowerAction {
    /** Effect put on the foe, for some turns. */
    enemyEffect?: { id: string; turns: number };
    /** Effect put on the hero, for some turns. */
    selfEffect?: { id: string; turns: number };
    /** Extra damage as % of the triggering hit (or of the foe's max HP for battleStart). */
    extraDamagePct?: number;
    /** Heal this % of max HP. */
    healPct?: number;
    /** Barrier worth this % of max HP. */
    barrierPct?: number;
}

export interface GearPower {
    id: string;
    name: string;
    slot: StatSlot;
    /** Hero level needed to imprint it. */
    level: number;
    trigger: PowerTrigger;
    /** % chance to fire on its trigger (100 = always). */
    chance: number;
    description: string;
    /** Passive stats while the slot holds gear. */
    mods?: StatMods;
    action?: PowerAction;
}

const P = (id: string, name: string, slot: StatSlot, level: number, trigger: PowerTrigger, chance: number, description: string,
    extra: { mods?: StatMods; action?: PowerAction }): GearPower => ({ id, name, slot, level, trigger, chance, description, ...extra });

export const GEAR_POWERS: GearPower[] = [
    // weapon
    P('cleaving_ember', 'CLEAVING EMBER', 'weapon', 5, 'hit', 20, '20% on hit: burn the foe and deal 25% more.', { action: { enemyEffect: { id: 'burning', turns: 3 }, extraDamagePct: 25 } }),
    P('rending_tide', 'RENDING TIDE', 'weapon', 10, 'hit', 20, '20% on hit: the foe bleeds and is sundered.', { action: { enemyEffect: { id: 'bleeding', turns: 3 } } }),
    P('thunderclap', 'THUNDERCLAP', 'weapon', 20, 'crit', 35, '35% on crit: stun the foe for a turn.', { action: { enemyEffect: { id: 'stunned', turns: 1 } } }),
    P('executioners_oath', "EXECUTIONER'S OATH", 'weapon', 35, 'passive', 100, '+40% damage to injured foes, +10% overpower damage.', { mods: { injuredDmg: 40, overpowerDmg: 10 } }),
    // body armour
    P('ember_hide', 'EMBER HIDE', 'armor', 5, 'hurt', 25, '25% when hit: raise a barrier of 8% max HP.', { action: { barrierPct: 8 } }),
    P('unyielding', 'UNYIELDING', 'armor', 15, 'lowHealth', 100, 'Under 35% health: fortified and unstoppable (once a battle).', { action: { selfEffect: { id: 'unstoppable', turns: 3 }, barrierPct: 15 } }),
    P('penitent_mail', 'PENITENT MAIL', 'armor', 30, 'passive', 100, '+10% damage reduction from elites, +12 thorns.', { mods: { drElite: 10, thorns: 12 } }),
    // shield
    P('aegis_retort', 'AEGIS RETORT', 'shield', 8, 'hurt', 20, '20% when hit: daze the attacker.', { action: { enemyEffect: { id: 'dazed', turns: 1 } } }),
    P('bulwark_vow', 'BULWARK VOW', 'shield', 25, 'battleStart', 100, 'Start every battle with a 12% barrier.', { action: { barrierPct: 12 } }),
    // helm
    P('crown_of_clarity', 'CROWN OF CLARITY', 'helm', 10, 'passive', 100, '+15% tenacity, +5% cooldown reduction.', { mods: { tenacity: 15, cdr: 5 } }),
    P('seers_circlet', "SEER'S CIRCLET", 'helm', 25, 'battleStart', 100, 'Start every battle with foresight.', { action: { selfEffect: { id: 'foresight', turns: 3 } } }),
    // gauntlets
    P('hand_of_ruin', 'HAND OF RUIN', 'gauntlets', 8, 'crit', 30, '30% on crit: the foe is vulnerable for 2 turns.', { action: { enemyEffect: { id: 'vulnerable', turns: 2 } } }),
    P('iron_knuckle', 'IRON KNUCKLE', 'gauntlets', 25, 'passive', 100, '+5% overpower chance, +25% damage to controlled foes.', { mods: { overpower: 5, ccDmg: 25 } }),
    // greaves
    P('windstride', 'WINDSTRIDE', 'greaves', 10, 'battleStart', 100, 'Start every battle hasted.', { action: { selfEffect: { id: 'haste', turns: 3 } } }),
    P('rootbreaker', 'ROOTBREAKER', 'greaves', 25, 'passive', 100, '+20% tenacity and +4% dodge.', { mods: { tenacity: 20, dodge: 4 } }),
    // cloak
    P('shroud_of_ash', 'SHROUD OF ASH', 'cloak', 12, 'hurt', 15, '15% when hit: veil thyself.', { action: { selfEffect: { id: 'trueveil', turns: 2 } } }),
    P('starmantle', 'STARMANTLE', 'cloak', 28, 'passive', 100, '+10% to every resistance.', { mods: { resFire: 10, resCold: 10, resShock: 10, resShadow: 10, resHoly: 10, resPoison: 10 } }),
    // belt
    P('gluttons_cinch', "GLUTTON'S CINCH", 'belt', 6, 'kill', 100, 'On kill: heal 12% of max HP.', { action: { healPct: 12 } }),
    P('girdle_of_giants', 'GIRDLE OF GIANTS', 'belt', 24, 'passive', 100, '+40 STAMINA, +10% fortify.', { mods: { sta: 40, fortify: 10 } }),
    // amulet
    P('heart_of_aelmoor', 'HEART OF AELMOOR', 'amulet', 15, 'passive', 100, '+5% versatility and +5% mastery.', { mods: { versatility: 5, mastery: 5 } }),
    P('lanterns_grace', "LANTERN'S GRACE", 'amulet', 30, 'lowHealth', 100, 'Under 35% health: heal 25% (once a battle).', { action: { healPct: 25 } }),
    // ring
    P('band_of_fortune', 'BAND OF FORTUNE', 'ring', 5, 'passive', 100, '+8% lucky hit, +20% magic find.', { mods: { luckyHit: 8, mf: 20 } }),
    P('signet_of_storms', 'SIGNET OF STORMS', 'ring', 20, 'hit', 15, '15% on hit: shock the foe for 2 turns.', { action: { enemyEffect: { id: 'shocked', turns: 2 } } }),
    P('ring_of_frenzy', 'RING OF FRENZY', 'ring', 32, 'crit', 50, '50% on crit: gain a stack of frenzy.', { action: { selfEffect: { id: 'frenzy', turns: 3 } } }),
    // relic
    P('reliquary_flame', 'RELIQUARY FLAME', 'relic', 12, 'battleStart', 100, 'Start every battle empowered.', { action: { selfEffect: { id: 'empowered', turns: 3 } } }),
    P('saints_finger', "SAINT'S FINGER", 'relic', 28, 'kill', 50, '50% on kill: blessed for 3 turns.', { action: { selfEffect: { id: 'bless', turns: 3 } } }),
    // artifact
    P('dawnbreaker', 'DAWNBREAKER', 'artifact', 15, 'battleStart', 100, 'Open each battle with a blast of 6% of the foe\'s max HP.', { action: { extraDamagePct: 6 } }),
    P('eclipse_heart', 'ECLIPSE HEART', 'artifact', 35, 'passive', 100, '+30% boss damage, +10% overpower chance.', { mods: { bossDmg: 30, overpower: 10 } }),
];

export const getPower = (id: string | undefined): GearPower | undefined => id ? GEAR_POWERS.find((p) => p.id === id) : undefined;

export const powersForSlot = (slot: StatSlot): GearPower[] => GEAR_POWERS.filter((p) => p.slot === slot);

export interface GearPowerState {
    /** Power imprinted on each slot. */
    imprints: Partial<Record<StatSlot, string>>;
}

export const createGearPowerState = (): GearPowerState => ({ imprints: {} });

export const POWER_IMPRINT_COST = 250;

/** Imprints a power on its slot if the hero is high enough level. Mutates `s`. */
export const imprintPower = (s: GearPowerState, powerId: string, heroLevel: number): { ok: boolean; message: string } => {
    const p = getPower(powerId);
    if (!p) {
        return { ok: false, message: 'No such power.' };
    }
    if (heroLevel < p.level) {
        return { ok: false, message: `${p.name} needs level ${p.level}.` };
    }
    s.imprints[p.slot] = p.id;
    return { ok: true, message: `${p.name} imprinted on thy ${p.slot}.` };
};

/** The imprinted powers on slots that hold gear. */
export const activePowers = (s: GearPowerState | undefined, wornSlots: readonly string[]): GearPower[] =>
    Object.entries(s?.imprints ?? {}).filter(([ slot ]) => wornSlots.includes(slot)).map(([ , id ]) => getPower(id))
        .filter((p): p is GearPower => !!p);

/** Passive stats of the active powers. */
export const powerMods = (powers: readonly GearPower[]): StatMods =>
    addMods(...powers.filter((p) => p.trigger === 'passive').map((p) => p.mods));

/** The active powers that fire on a trigger this time. */
export const firePowers = (powers: readonly GearPower[], trigger: PowerTrigger, rng: Rng): GearPower[] =>
    powers.filter((p) => p.trigger === trigger && p.action && rng() * 100 < p.chance);
