/**
 * Buffs, debuffs and conditions engine. See docs/COMBAT_EFFECTS.md. Effects live on a
 * combatant for a number of turns and contribute modifiers, per-turn ticks and flags
 * (lose turn, cannot cast, etc.).
 */
import { Rng, rollInt } from './rng';
import { StatMods, addMods, scaleMods } from './stats';

export type EffectKind = 'buff' | 'debuff' | 'condition';

/** Crowd control families. Repeated control of one family in a battle wears off faster (diminishing returns). */
export type CcCategory = 'stun' | 'freeze' | 'root' | 'slow' | 'fear' | 'charm' | 'silence' | 'sleep' | 'daze' | 'knockdown';

/** What can dispel or cleanse an effect. */
export type DispelType = 'magic' | 'curse' | 'poison' | 'disease' | 'bleed' | 'enrage';

/** Duration multipliers for the 1st, 2nd and 3rd control of a family; a 4th is resisted. */
export const CC_DIMINISH = [ 1, 0.5, 0.25 ];

export interface EffectTick {
    /** Heal this % of max HP each turn. */
    healPct?: number;
    /** Damage dice per stack each turn, e.g. [1, 6] for 1d6. */
    dice?: [number, number];
}

export interface EffectDef {
    id: string;
    name: string;
    kind: EffectKind;
    description: string;
    mods?: StatMods;
    /** % more damage taken. */
    takenPct?: number;
    tick?: EffectTick;
    maxStacks?: number;
    loseTurn?: boolean;
    cannotCast?: boolean;
    /** Ends when the bearer takes damage. */
    breaksOnDamage?: boolean;
    /** Attacks against the bearer always crit. */
    autoCritAgainst?: boolean;
    /** Damage absorbed before HP (barrier, beastshape). */
    absorbs?: boolean;
    /** Crowd control family, for tenacity and diminishing returns. */
    cc?: CcCategory;
    /** What dispels it. */
    dispel?: DispelType;
    /** Immune to crowd control while it lasts. */
    unstoppable?: boolean;
}

const def = (d: EffectDef): EffectDef => d;

export const EFFECTS: Record<string, EffectDef> = {
    // Buffs
    bless: def({ id: 'bless', name: 'BLESSED', kind: 'buff', description: '+5 accuracy, +10% saves.', mods: { hit: 5, saves: 10 } }),
    haste: def({ id: 'haste', name: 'HASTED', kind: 'buff', description: '+2 armour, +25% chance of an extra attack.', mods: { acb: 2, haste: 25 } }),
    regen: def({ id: 'regen', name: 'REGENERATING', kind: 'buff', description: 'Heals 6% of max HP each turn.', tick: { healPct: 6 } }),
    fortify: def({ id: 'fortify', name: 'FORTIFIED', kind: 'buff', description: '25% less damage taken.', mods: { resist: 25 } }),
    might: def({ id: 'might', name: 'MIGHTY', kind: 'buff', description: '+15% damage dealt.', mods: { dmg: 15 } }),
    fed: def({ id: 'fed', name: 'WELL FED', kind: 'buff', description: '+10% saves, +10 max HP.', mods: { saves: 10, hp: 10 } }),
    inspired: def({ id: 'inspired', name: 'INSPIRED', kind: 'buff', description: '+3 accuracy.', mods: { hit: 3 } }),
    rage: def({ id: 'rage', name: 'RAGING', kind: 'buff', description: '+20% damage, physical damage taken halved.', mods: { dmg: 20, resist: 50 } }),
    barrier: def({ id: 'barrier', name: 'BARRIER', kind: 'buff', description: 'A shield absorbs damage.', absorbs: true }),
    ac: def({ id: 'ac', name: 'WARDED', kind: 'buff', description: '+5 armour.', mods: { acb: 5 } }),
    mirror: def({ id: 'mirror', name: 'MIRRORED', kind: 'buff', description: 'Images may take hits in your place.', mods: { dodge: 30 } }),
    trueveil: def({ id: 'trueveil', name: 'VEILED', kind: 'buff', description: 'Attacks against you often miss.', mods: { dodge: 25, hit: 4 } }),
    foresight: def({ id: 'foresight', name: 'FORESIGHT', kind: 'buff', description: 'Dodge and saves improved.', mods: { dodge: 25, hit: 4, saves: 20 } }),
    frenzy: def({ id: 'frenzy', name: 'FRENZIED', kind: 'buff', description: '+10% haste and damage (stacks 3).', mods: { haste: 10, dmg: 10 }, maxStacks: 3 }),
    focus: def({ id: 'focus', name: 'FOCUSED', kind: 'buff', description: '+15% critical chance.', mods: { crit: 15 } }),
    thornskin: def({ id: 'thornskin', name: 'THORNSKIN', kind: 'buff', description: 'Attackers take 6 damage.', mods: { thorns: 6 } }),
    wildshape: def({ id: 'wildshape', name: 'BEASTSHAPE', kind: 'buff', description: 'A beast body soaks damage.', absorbs: true }),
    // Debuffs
    burning: def({ id: 'burning', name: 'BURNING', kind: 'debuff', description: '1d6 fire damage per stack each turn.', tick: { dice: [ 1, 6 ] }, maxStacks: 5 }),
    bleeding: def({ id: 'bleeding', name: 'BLEEDING', kind: 'debuff', description: '1d4 damage per stack each turn.', tick: { dice: [ 1, 4 ] }, maxStacks: 5 }),
    venom: def({ id: 'venom', name: 'ENVENOMED', kind: 'debuff', description: '1d6 poison damage per stack each turn.', tick: { dice: [ 1, 6 ] }, maxStacks: 5 }),
    frostbite: def({ id: 'frostbite', name: 'FROSTBITTEN', kind: 'debuff', description: '-1 armour, less haste (stacks 3).', mods: { acb: -1, haste: -25 }, maxStacks: 3 }),
    shocked: def({ id: 'shocked', name: 'SHOCKED', kind: 'debuff', description: '-10% dodge, 10% more damage taken.', mods: { dodge: -10 }, takenPct: 10 }),
    weakened: def({ id: 'weakened', name: 'WEAKENED', kind: 'debuff', description: '-25% damage dealt.', mods: { dmg: -25 } }),
    vulnerable: def({ id: 'vulnerable', name: 'VULNERABLE', kind: 'debuff', description: '25% more damage taken.', takenPct: 25 }),
    sundered: def({ id: 'sundered', name: 'SUNDERED', kind: 'debuff', description: '-2 armour (stacks 3).', mods: { acb: -2 }, maxStacks: 3 }),
    slowed: def({ id: 'slowed', name: 'SLOWED', kind: 'debuff', description: '-2 armour, half haste.', mods: { acb: -2, haste: -50 } }),
    doomed: def({ id: 'doomed', name: 'DOOMED', kind: 'debuff', description: '-2 accuracy, -10% saves.', mods: { hit: -2, saves: -10 } }),
    // Conditions
    poisoned: def({ id: 'poisoned', name: 'POISONED', kind: 'condition', description: 'Attacks are weaker.', mods: { dmg: -20 } }),
    frightened: def({ id: 'frightened', name: 'FRIGHTENED', kind: 'condition', description: 'Attacks are weaker.', mods: { dmg: -20 } }),
    blinded: def({ id: 'blinded', name: 'BLINDED', kind: 'condition', description: 'Attacks weaker, attacks against you stronger.', mods: { dmg: -20 }, takenPct: 20 }),
    stunned: def({ id: 'stunned', name: 'STUNNED', kind: 'condition', description: 'Lose your turns.', loseTurn: true, takenPct: 20 }),
    paralyzed: def({ id: 'paralyzed', name: 'PARALYZED', kind: 'condition', description: 'Lose your turns; every hit is critical.', loseTurn: true, autoCritAgainst: true }),
    asleep: def({ id: 'asleep', name: 'ASLEEP', kind: 'condition', description: 'Lose your turns until damaged.', loseTurn: true, breaksOnDamage: true, autoCritAgainst: true }),
    silenced: def({ id: 'silenced', name: 'SILENCED', kind: 'condition', description: 'Cannot cast spells.', cannotCast: true }),
    marked: def({ id: 'marked', name: 'MARKED', kind: 'condition', description: 'Takes 15% more damage.', takenPct: 15 }),
    cursed: def({ id: 'cursed', name: 'NO HEALING', kind: 'condition', description: 'Cannot be healed.', mods: { heal: -100 } }),
};

/** Crowd control family and dispel type of the original effects. */
const TAGS: Record<string, { cc?: CcCategory; dispel?: DispelType }> = {
    asleep: { cc: 'sleep', dispel: 'magic' }, silenced: { cc: 'silence', dispel: 'magic' }, marked: { dispel: 'curse' }, cursed: { dispel: 'curse' },
    bless: { dispel: 'magic' }, haste: { dispel: 'magic' }, regen: { dispel: 'magic' }, fortify: { dispel: 'magic' }, might: { dispel: 'magic' },
    inspired: { dispel: 'magic' }, rage: { dispel: 'enrage' }, ac: { dispel: 'magic' }, mirror: { dispel: 'magic' }, trueveil: { dispel: 'magic' },
    foresight: { dispel: 'magic' }, frenzy: { dispel: 'enrage' }, focus: { dispel: 'magic' }, thornskin: { dispel: 'magic' },
    burning: { dispel: 'magic' }, bleeding: { dispel: 'bleed' }, venom: { dispel: 'poison' }, frostbite: { cc: 'slow', dispel: 'magic' },
    shocked: { dispel: 'magic' }, weakened: { dispel: 'curse' }, vulnerable: { dispel: 'curse' }, sundered: { dispel: 'bleed' },
    slowed: { cc: 'slow', dispel: 'magic' }, doomed: { dispel: 'curse' }, poisoned: { dispel: 'poison' }, frightened: { cc: 'fear', dispel: 'magic' },
    blinded: { dispel: 'magic' }, stunned: { cc: 'stun' }, paralyzed: { cc: 'stun', dispel: 'magic' },
};
for (const [ id, tag ] of Object.entries(TAGS)) {
    if (EFFECTS[id]) {
        Object.assign(EFFECTS[id], tag);
    }
}

/** Crowd control, damage over time, auras and more (ARPG and MMO style). */
const MORE_EFFECTS: EffectDef[] = [
    // crowd control
    def({ id: 'frozen', name: 'FROZEN', kind: 'condition', description: 'Encased in ice: lose turns; shattering hits crit.', loseTurn: true, autoCritAgainst: true, cc: 'freeze', dispel: 'magic' }),
    def({ id: 'chilled', name: 'CHILLED', kind: 'debuff', description: '-30% haste (stacks 3; 3 stacks freeze).', mods: { haste: -30 }, maxStacks: 3, cc: 'slow', dispel: 'magic' }),
    def({ id: 'rooted', name: 'ROOTED', kind: 'condition', description: 'Held in place: no dodging.', mods: { dodge: -100 }, cc: 'root', dispel: 'magic' }),
    def({ id: 'feared', name: 'FEARED', kind: 'condition', description: 'Fleeing in terror: lose turns.', loseTurn: true, breaksOnDamage: true, cc: 'fear', dispel: 'magic' }),
    def({ id: 'charmed', name: 'CHARMED', kind: 'condition', description: 'Beguiled: lose turns until hurt.', loseTurn: true, breaksOnDamage: true, cc: 'charm', dispel: 'magic' }),
    def({ id: 'dazed', name: 'DAZED', kind: 'condition', description: 'Reeling: -3 accuracy, -20% damage.', mods: { hit: -3, dmg: -20 }, cc: 'daze' }),
    def({ id: 'knockdown', name: 'KNOCKED DOWN', kind: 'condition', description: 'On the ground: lose a turn; 20% more damage taken.', loseTurn: true, takenPct: 20, cc: 'knockdown' }),
    def({ id: 'taunted', name: 'TAUNTED', kind: 'condition', description: 'Must attack the taunter: -10% damage.', mods: { dmg: -10 }, cc: 'charm' }),
    // damage over time
    def({ id: 'ignited', name: 'IGNITED', kind: 'debuff', description: '2d4 fire damage per stack each turn.', tick: { dice: [ 2, 4 ] }, maxStacks: 3, dispel: 'magic' }),
    def({ id: 'corroded', name: 'CORRODED', kind: 'debuff', description: '1d6 acid per stack, -1 armour per stack.', tick: { dice: [ 1, 6 ] }, mods: { acb: -1 }, maxStacks: 4, dispel: 'poison' }),
    def({ id: 'diseased', name: 'DISEASED', kind: 'debuff', description: '1d4 per stack and 50% less healing.', tick: { dice: [ 1, 4 ] }, mods: { heal: -50 }, maxStacks: 3, dispel: 'disease' }),
    def({ id: 'hemorrhage', name: 'HEMORRHAGE', kind: 'debuff', description: '2d6 bleeding per stack each turn.', tick: { dice: [ 2, 6 ] }, maxStacks: 3, dispel: 'bleed' }),
    def({ id: 'holyfire', name: 'HOLY FIRE', kind: 'debuff', description: '1d8 holy damage per stack each turn.', tick: { dice: [ 1, 8 ] }, maxStacks: 3, dispel: 'magic' }),
    def({ id: 'decay', name: 'DECAY', kind: 'debuff', description: '1d6 shadow per stack; -5% resist all per stack.', tick: { dice: [ 1, 6 ] }, mods: { resist: -5 }, maxStacks: 4, dispel: 'curse' }),
    // debuffs
    def({ id: 'exposed', name: 'EXPOSED', kind: 'debuff', description: '-25% resist all.', mods: { resist: -25 }, dispel: 'curse' }),
    def({ id: 'enfeebled', name: 'ENFEEBLED', kind: 'debuff', description: '-30% damage and -15% crit.', mods: { dmg: -30, crit: -15 }, dispel: 'curse' }),
    def({ id: 'hexed', name: 'HEXED', kind: 'debuff', description: 'Cannot be buffed well: -20% healing, 10% more damage taken.', mods: { heal: -20 }, takenPct: 10, dispel: 'curse' }),
    def({ id: 'drained', name: 'DRAINED', kind: 'debuff', description: 'Fury and mana regain halved.', mods: { resourceGen: -50 }, dispel: 'magic' }),
    // buffs
    def({ id: 'unstoppable', name: 'UNSTOPPABLE', kind: 'buff', description: 'Immune to crowd control; control is cleansed.', unstoppable: true, mods: { tenacity: 100 } }),
    def({ id: 'empowered', name: 'EMPOWERED', kind: 'buff', description: '+25% spell power and +10% damage.', mods: { spellPower: 25, dmg: 10 }, dispel: 'magic' }),
    def({ id: 'berserking', name: 'BERSERKING', kind: 'buff', description: '+25% damage and +15% haste.', mods: { dmg: 25, haste: 15 }, dispel: 'enrage' }),
    def({ id: 'fortified', name: 'FORTIFIED', kind: 'buff', description: '15% less damage taken and +10 tenacity.', mods: { resist: 15, tenacity: 10 }, dispel: 'magic' }),
    def({ id: 'lucky', name: 'LUCKY', kind: 'buff', description: '+15% lucky hit and +10% crit.', mods: { luckyHit: 15, crit: 10 }, dispel: 'magic' }),
    def({ id: 'invigorated', name: 'INVIGORATED', kind: 'buff', description: '+50% resource generation, 3% regen.', mods: { resourceGen: 50 }, tick: { healPct: 3 }, dispel: 'magic' }),
    def({ id: 'stealthed', name: 'STEALTHED', kind: 'buff', description: 'Unseen: +30% dodge, next hits crit more.', mods: { dodge: 30, critdmg: 40 }, breaksOnDamage: true, dispel: 'magic' }),
    def({ id: 'overpowering', name: 'OVERPOWERING', kind: 'buff', description: '+30% overpower chance.', mods: { overpower: 30 }, dispel: 'magic' }),
    // auras (long buffs, usually from gear or allies)
    def({ id: 'aura_valor', name: 'AURA OF VALOR', kind: 'buff', description: '+8% damage, +4% versatility.', mods: { dmg: 8, versatility: 4 } }),
    def({ id: 'aura_warding', name: 'AURA OF WARDING', kind: 'buff', description: '+10% resist all, +10 tenacity.', mods: { resist: 10, tenacity: 10 } }),
    def({ id: 'aura_swiftness', name: 'AURA OF SWIFTNESS', kind: 'buff', description: '+10% haste and dodge.', mods: { haste: 10, dodge: 10 } }),
];
for (const d of MORE_EFFECTS) {
    EFFECTS[d.id] = d;
}

/** Ids of the crowd control effects. */
export const isCrowdControl = (id: string): boolean => !!EFFECTS[id]?.cc;

export interface ActiveEffect {
    id: string;
    turns: number;
    stacks: number;
    /** Remaining absorb pool for barrier-like effects. */
    pool?: number;
    /** Extra damage per tick from the applier's level. */
    bonus?: number;
}

export interface TickResult {
    damage: number;
    heal: number;
    expired: string[];
}

/**
 * Tracks the active effects on a single combatant.
 */
export class EffectSet {

    private readonly effects: ActiveEffect[] = [];
    /** How many times each crowd control family has landed this battle. */
    private readonly ccCounts: Partial<Record<CcCategory, number>> = {};
    private realtimeRemainder = 0;

    /**
     * Applies crowd control with tenacity and diminishing returns. Tenacity % both shortens
     * the control and gives a tenacity/2 % chance to shrug it off. Unstoppable bearers and a
     * 4th control of one family are immune. Returns the turns applied (0 if resisted).
     */
    applyCc(id: string, turns: number, tenacity: number, rng: Rng): number {
        const d = EFFECTS[id];
        if (!d?.cc) {
            return this.apply(id, turns) ? turns : 0;
        }
        if (this.isUnstoppable()) {
            return 0;
        }
        const count = this.ccCounts[d.cc] ?? 0;
        const diminish = CC_DIMINISH[count];
        if (diminish === undefined) {
            return 0;
        }
        const ten = Math.max(0, Math.min(80, tenacity));
        if (ten > 0 && rng() * 100 < ten / 2) {
            return 0;
        }
        const applied = Math.max(1, Math.round(turns * diminish * (1 - ten / 100)));
        this.ccCounts[d.cc] = count + 1;
        this.apply(id, applied);
        return applied;
    }

    isUnstoppable(): boolean {
        return this.effects.some((e) => EFFECTS[e.id].unstoppable);
    }

    /** Whether any crowd control is on the bearer. */
    isControlled(): boolean {
        return this.effects.some((e) => !!EFFECTS[e.id].cc);
    }

    /** Removes every effect of a dispel type (or every crowd control with 'cc'). Returns the ids removed. */
    dispel(type: DispelType | 'cc', kind?: EffectKind): string[] {
        const removed: string[] = [];
        for (let i = this.effects.length - 1; i >= 0; i--) {
            const d = EFFECTS[this.effects[i].id];
            const match = type === 'cc' ? !!d.cc : d.dispel === type;
            if (match && (!kind || d.kind === kind)) {
                removed.push(d.id);
                this.effects.splice(i, 1);
            }
        }
        return removed;
    }

    apply(id: string, turns: number, opts: { stacks?: number; pool?: number; bonus?: number } = {}): ActiveEffect | undefined {
        const d = EFFECTS[id];
        if (!d) {
            return undefined;
        }
        const existing = this.effects.find((e) => e.id === id);
        const maxStacks = d.maxStacks ?? 1;
        if (existing) {
            existing.turns = Math.max(existing.turns, turns);
            existing.stacks = Math.min(maxStacks, existing.stacks + (opts.stacks ?? 1));
            if (opts.pool) {
                existing.pool = (existing.pool ?? 0) + opts.pool;
            }
            existing.bonus = Math.max(existing.bonus ?? 0, opts.bonus ?? 0);
            return existing;
        }
        if (d.unstoppable) {
            this.dispel('cc');
        }
        const effect: ActiveEffect = {
            id, turns,
            stacks: Math.min(maxStacks, opts.stacks ?? 1),
            pool: opts.pool,
            bonus: opts.bonus,
        };
        this.effects.push(effect);
        return effect;
    }

    has(id: string): boolean {
        return this.effects.some((e) => e.id === id);
    }

    remove(id: string) {
        const index = this.effects.findIndex((e) => e.id === id);
        if (index > -1) {
            this.effects.splice(index, 1);
        }
    }

    clear() {
        this.effects.length = 0;
        for (const key of Object.keys(this.ccCounts) as CcCategory[]) {
            // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
            delete this.ccCounts[key];
        }
    }

    list(): readonly ActiveEffect[] {
        return this.effects;
    }

    /** Combined modifiers of every active effect, multiplied by stacks. */
    getMods(): StatMods {
        return addMods(...this.effects.map((e) => {
            const d = EFFECTS[e.id];
            return d.mods ? scaleMods(d.mods, e.stacks) : undefined;
        }));
    }

    /** Total % extra damage taken. */
    getTakenPct(): number {
        return this.effects.reduce((sum, e) => sum + (EFFECTS[e.id].takenPct ?? 0) * e.stacks, 0);
    }

    losesTurn(): boolean {
        return this.effects.some((e) => EFFECTS[e.id].loseTurn);
    }

    cannotCast(): boolean {
        return this.effects.some((e) => EFFECTS[e.id].cannotCast);
    }

    attacksAutoCrit(): boolean {
        return this.effects.some((e) => EFFECTS[e.id].autoCritAgainst);
    }

    /**
     * Runs absorb pools and break-on-damage effects for incoming damage.
     * Returns the damage that gets through to HP.
     */
    absorbDamage(damage: number): number {
        let remaining = damage;
        for (const e of this.effects) {
            if (EFFECTS[e.id].absorbs && (e.pool ?? 0) > 0 && remaining > 0) {
                const absorbed = Math.min(e.pool ?? 0, remaining);
                e.pool = (e.pool ?? 0) - absorbed;
                remaining -= absorbed;
            }
        }
        if (damage > 0) {
            for (let i = this.effects.length - 1; i >= 0; i--) {
                const e = this.effects[i];
                const d = EFFECTS[e.id];
                if (d.breaksOnDamage || d.absorbs && (e.pool ?? 0) <= 0) {
                    this.effects.splice(i, 1);
                }
            }
        }
        return remaining;
    }

    /**
     * Advances turn-authored effect durations and damage-over-time on a real-time clock.
     * One authored effect turn equals 1.5 seconds; repeated frame updates are accumulated.
     */
    tickRealtime(maxHp: number, rng: Rng, deltaSeconds: number, secondsPerTick = 1.5): TickResult {
        const result: TickResult = { damage: 0, heal: 0, expired: [] };
        this.realtimeRemainder += Math.max(0, deltaSeconds);
        while (this.realtimeRemainder >= secondsPerTick) {
            this.realtimeRemainder -= secondsPerTick;
            const tick = this.tick(maxHp, rng);
            result.damage += tick.damage;
            result.heal += tick.heal;
            result.expired.push(...tick.expired);
        }
        return result;
    }

    /**
     * Applies per-turn ticks and counts down durations.
     */
    tick(maxHp: number, rng: Rng): TickResult {
        const result: TickResult = { damage: 0, heal: 0, expired: [] };
        for (const e of this.effects) {
            const d = EFFECTS[e.id];
            if (d.tick?.healPct) {
                result.heal += Math.max(1, Math.floor(maxHp * d.tick.healPct / 100));
            }
            if (d.tick?.dice) {
                const [ count, sides ] = d.tick.dice;
                for (let s = 0; s < e.stacks; s++) {
                    for (let c = 0; c < count; c++) {
                        result.damage += rollInt(rng, 1, sides);
                    }
                    result.damage += e.bonus ?? 0;
                }
            }
            e.turns--;
        }
        for (let i = this.effects.length - 1; i >= 0; i--) {
            if (this.effects[i].turns <= 0) {
                result.expired.push(this.effects[i].id);
                this.effects.splice(i, 1);
            }
        }
        return result;
    }
}
