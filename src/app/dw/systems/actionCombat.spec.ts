import { describe, expect, it } from 'vitest';
import {
    ARENA_W, ATTACK_COOLDOWN, ActionArena, ActionInput, ActionSkill, DODGE_COOLDOWN, NO_INPUT, RECOVER, WINDUP, isRangedFoe, packSize,
} from './actionCombat';
import { seededRng } from './rng';

const skills: ActionSkill[] = [
    { name: 'CLEAVE', kind: 'physical', strike: 1.4, cooldown: 3 },
    { name: 'FIREBOLT', kind: 'casting', strike: 1.5, cooldown: 4.5 },
    { name: 'MEND', kind: 'casting', strike: 0, cooldown: 6, heal: true },
    { name: 'WARCRY', kind: 'physical', strike: 0, cooldown: 7.5 },
];
const arena = (adds = 0) => new ActionArena(skills, { adds, addHpShare: 0.4, leaderMaxHp: 100, agility: 30, leaderRanged: false }, seededRng(7));
const input = (over: Partial<ActionInput>): ActionInput => ({ ...NO_INPUT, ...over });
/** Steps in small slices, gathering every event. */
const run = (a: ActionArena, seconds: number, inp: ActionInput = NO_INPUT) => {
    const events = [];
    for (let t = 0; t < seconds; t += 0.05) {
        events.push(...a.step(0.05, inp));
    }
    return events;
};

describe('action arena', () => {
    it('moves the hero, keeps them inside, and faces the way they walk', () => {
        const a = arena();
        run(a, 1, input({ dx: -1 }));
        expect(a.hero.x).toBeCloseTo(0.35, 1);
        expect(a.hero.faceX).toBe(-1);
        run(a, 0.5, input({ dx: 1, dy: 1 }));
        expect(a.hero.faceX).toBeCloseTo(Math.SQRT1_2);
        expect(a.hero.faceY).toBeCloseTo(Math.SQRT1_2);
    });

    it('hits only foes in front and in reach, then waits for the cooldown', () => {
        const a = arena();
        const foe = a.leader;
        foe.x = a.hero.x + 1;
        foe.y = a.hero.y;
        foe.timer = 99; // keep it from striking back
        const first = a.step(0.01, input({ attack: true }));
        expect(first.filter((e) => e.kind === 'hit')).toHaveLength(1);
        expect(a.step(0.01, input({ attack: true })).some((e) => e.kind === 'hit')).toBe(false);
        a.step(ATTACK_COOLDOWN, NO_INPUT);
        // turned away: no hit
        a.hero.faceX = -1;
        expect(a.step(0.01, input({ attack: true })).some((e) => e.kind === 'hit')).toBe(false);
    });

    it('chains three light attacks into a stronger finisher and resets after a pause', () => {
        const a = arena();
        const foe = a.leader;
        foe.x = a.hero.x + 1;
        foe.y = a.hero.y;
        foe.timer = 99;
        const first = a.step(0.01, input({ attack: true })).find((e) => e.kind === 'hit');
        expect(first).toMatchObject({ mult: 1 });
        expect(a.hero.combo).toBe(1);
        a.step(ATTACK_COOLDOWN, NO_INPUT);
        const second = a.step(0.01, input({ attack: true })).find((e) => e.kind === 'hit');
        expect(second).toMatchObject({ mult: 1.15 });
        a.step(ATTACK_COOLDOWN, NO_INPUT);
        const third = a.step(0.01, input({ attack: true })).find((e) => e.kind === 'hit');
        expect(third).toMatchObject({ mult: 1.4 });
        expect(a.hero.combo).toBe(3);
        run(a, 1);
        expect(a.hero.combo).toBe(0);
    });

    it('makes heavy attacks a wider area finisher that clears the light combo', () => {
        const a = arena(2);
        for (const foe of a.foes) {
            foe.timer = 99;
            foe.x = a.hero.x + 1.7;
            foe.y = a.hero.y;
        }
        a.hero.combo = 2;
        const hits = a.step(0.01, input({ heavy: true })).filter((e) => e.kind === 'hit');
        expect(hits.length).toBeGreaterThan(0);
        expect(hits.every((e) => e.kind !== 'hit' || e.mult === 1.65)).toBe(true);
        expect(a.hero.combo).toBe(0);
    });

    it('guards only attacks coming from the direction the hero faces', () => {
        const front = arena();
        front.hero.faceX = 1;
        front.leader.x = front.hero.x + 1;
        front.leader.y = front.hero.y;
        front.leader.timer = 0;
        front.step(0.01, NO_INPUT);
        const frontEvents = run(front, WINDUP + 0.1, input({ guard: true }));
        expect(frontEvents.find((e) => e.kind === 'strike')).toMatchObject({ guarded: true });

        const rear = arena();
        rear.hero.faceX = 1;
        rear.leader.x = rear.hero.x - 1;
        rear.leader.y = rear.hero.y;
        rear.leader.timer = 0;
        rear.step(0.01, NO_INPUT);
        const rearEvents = run(rear, WINDUP + 0.1, input({ guard: true }));
        expect(rearEvents.find((e) => e.kind === 'strike')).toMatchObject({ guarded: false });
    });

    it('knocks struck enemies away from the hero and clamps them to the arena', () => {
        const a = arena();
        const foe = a.leader;
        foe.x = a.hero.x + 1;
        foe.y = a.hero.y;
        a.knockback(foe, 0.5);
        expect(foe.x).toBeGreaterThan(a.hero.x + 1);
        foe.x = ARENA_W - 0.1;
        a.knockback(foe, 2);
        expect(foe.x).toBeLessThanOrEqual(ARENA_W - 0.4);
    });

    it('telegraphs a strike where the hero stood, and misses if they leave the circle', () => {
        const a = arena();
        const foe = a.leader;
        foe.x = a.hero.x + 1;
        foe.y = a.hero.y;
        foe.timer = 0;
        const tele = a.step(0.01, NO_INPUT);
        expect(tele.some((e) => e.kind === 'telegraph')).toBe(true);
        expect(foe.state).toBe('windup');
        // walk out of the circle before it lands
        const out = run(a, WINDUP + 0.05, input({ dy: 1 }));
        expect(out.some((e) => e.kind === 'evade')).toBe(true);
        expect(out.some((e) => e.kind === 'strike')).toBe(false);
        expect(foe.state).toBe('recover');
    });

    it('lands the strike on a hero who stays put, but not on one who dodges', () => {
        const a = arena();
        const foe = a.leader;
        foe.x = a.hero.x + 1;
        foe.y = a.hero.y;
        foe.timer = 0;
        a.step(0.01, NO_INPUT);
        expect(run(a, WINDUP + 0.05).some((e) => e.kind === 'strike')).toBe(true);

        const b = arena();
        b.leader.x = b.hero.x + 1;
        b.leader.y = b.hero.y;
        b.leader.timer = 0;
        b.step(0.01, NO_INPUT);
        run(b, WINDUP - 0.15);
        const dodged = b.step(0.01, input({ dodge: true, dx: -1 }));
        const rest = run(b, 0.2, input({ dx: -1 }));
        expect([ ...dodged, ...rest ].some((e) => e.kind === 'strike')).toBe(false);
        expect(b.hero.dodgeCd).toBeGreaterThan(DODGE_COOLDOWN - 0.5);
    });

    it('uses skills on their own cooldowns: sweeps, casts at the nearest foe, heals and buffs', () => {
        const a = arena(2);
        for (const f of a.foes) {
            f.timer = 99;
        }
        a.leader.x = a.hero.x + 1.5;
        a.leader.y = a.hero.y;
        const sweep = a.step(0.01, input({ skill: 0 }));
        expect(sweep.find((e) => e.kind === 'hit')).toMatchObject({ mult: 1.4, skill: 0 });
        expect(a.hero.skillCd[0]).toBeCloseTo(3, 1);
        expect(a.step(0.01, input({ skill: 0 })).some((e) => e.kind === 'hit')).toBe(false);
        const cast = a.step(0.01, input({ skill: 1 }));
        expect(cast.filter((e) => e.kind === 'hit').length).toBeGreaterThanOrEqual(1);
        expect(a.step(0.01, input({ skill: 2 }))).toContainEqual({ kind: 'heal', skill: 2 });
        expect(a.step(0.01, input({ skill: 3 }))).toContainEqual({ kind: 'buff', skill: 3 });
    });

    it('does not spend a cast with nothing in range', () => {
        const a = arena();
        a.leader.x = ARENA_W - 0.5;
        a.hero.x = 0.5;
        expect(a.step(0.01, input({ skill: 1 }))).toContainEqual({ kind: 'whiff', skill: 1 });
        expect(a.hero.skillCd[1]).toBe(0);
    });

    it('brings a pack: lesser foes with a share of the health, which stop when dead', () => {
        const a = arena(3);
        expect(a.foes).toHaveLength(4);
        expect(a.foes.slice(1).every((f) => !f.leader && f.maxHp === 40)).toBe(true);
        a.kill(a.foes[1]);
        expect(a.living()).toHaveLength(3);
        run(a, 3);
        expect(a.foes[1].state).toBe('dead');
        // foes chase the hero and keep apart
        const d = Math.hypot(a.leader.x - a.hero.x, a.leader.y - a.hero.y);
        expect(d).toBeLessThan(ARENA_W - 6);
    });

    it('keeps a ranged foe finite when it overlaps the hero exactly', () => {
        const a = arena();
        const foe = a.leader;
        foe.ranged = true;
        foe.x = a.hero.x;
        foe.y = a.hero.y;
        foe.timer = 99;
        run(a, 0.5);
        expect(Number.isFinite(foe.x)).toBe(true);
        expect(Number.isFinite(foe.y)).toBe(true);
        expect(foe.x).not.toBe(a.hero.x);
    });

    it('recovers after a strike before chasing again', () => {
        const a = arena();
        a.leader.x = a.hero.x + 1;
        a.leader.y = a.hero.y;
        a.leader.timer = 0;
        a.step(0.01, NO_INPUT);
        run(a, WINDUP + 0.05);
        expect(a.leader.state).toBe('recover');
        run(a, RECOVER + 0.6);
        expect([ 'chase', 'windup' ]).toContain(a.leader.state);
    });

    it('sizes packs by the fight and spots ranged foes by name', () => {
        const rng = seededRng(1);
        expect(packSize({ boss: true, elite: false }, rng)).toBe(2);
        expect(packSize({ boss: false, elite: true }, rng)).toBe(3);
        const normal = packSize({ boss: false, elite: false }, rng);
        expect(normal).toBeGreaterThanOrEqual(1);
        expect(normal).toBeLessThanOrEqual(3);
        expect(isRangedFoe('Magician')).toBe(true);
        expect(isRangedFoe('Red Dragon')).toBe(true);
        expect(isRangedFoe('Slime')).toBe(false);
    });
});
