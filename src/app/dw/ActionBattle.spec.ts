import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DwGame } from '@/app/dw/DwGame';
import { BattleState } from '@/app/dw/BattleState';
import { EnemyData } from '@/app/dw/Enemy';
import { ActionBattle, ActionHooks, skillsFromArts } from '@/app/dw/ActionBattle';
import { NO_INPUT, WINDUP } from '@/app/dw/systems/actionCombat';
import { createCombatSettings } from '@/app/dw/systems/combat';
import { seededRng } from '@/app/dw/systems/rng';

const slimeData: EnemyData = {
    name: 'Slime', image: 'slime', damagedImage: 'slimedamaged', str: 3, agility: 2, hp: 30, resist: {}, dodge: 0, xp: 5, gp: 4, ai: 'attackOnly',
};

/** Hooks with simple numbers, recording what the battle was asked to do. */
const fakeHooks = (over: Partial<ActionHooks> = {}) => {
    const game = new DwGame();
    vi.spyOn(game.audio, 'playSound').mockReturnValue(0);
    let leaderHp = 50;
    const calls = { victory: 0, death: 0, leaderHits: [] as number[] };
    const hooks: ActionHooks = {
        game, rng: seededRng(3), enemyName: 'Slime', agility: 10, boss: false, elite: false,
        leaderMaxHp: () => 50, leaderHp: () => leaderHp,
        foeImage: () => ({ width: 16, height: 16, drawScaled: () => {} }) as never,
        backdrop: () => ({ width: 16, height: 16, drawScaled: () => {} }) as never,
        strikeLeader: (mult) => {
            calls.leaderHits.push(mult);
            leaderHp = Math.max(0, leaderHp - 20);
            return { damage: 20, dead: leaderHp <= 0 };
        },
        addDamage: () => ({ damage: 100, crit: false }),
        foeStrikes: () => {
            game.hero.takeDamage(5);
            return { damage: 5, dodged: false };
        },
        healHero: () => 7,
        drinkPotion: () => undefined,
        victory: () => {
            calls.victory++;
        },
        death: () => {
            calls.death++;
        },
        ...over,
    };
    return { hooks, calls, game };
};

describe('ActionBattle', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('turns the equipped combat arts into skills with cooldowns in seconds', () => {
        const skills = skillsFromArts([ 'cleave', 'warcry', 'nope' ]);
        expect(skills.map((s) => s.name)).toEqual([ 'CLEAVE', 'WARCRY' ]);
        expect(skills[0]).toMatchObject({ kind: 'physical', strike: 1.4, cooldown: 3 });
        expect(skills[1].strike).toBe(0);
    });

    it('settles hits on the leader through the battle and wins once the whole pack is down', () => {
        const { hooks, calls } = fakeHooks();
        const battle = new ActionBattle(hooks, []);
        const { arena } = battle;
        for (const f of arena.foes) {
            f.x = arena.hero.x + 1;
            f.y = arena.hero.y;
            f.timer = 99;
        }
        for (let i = 0; i < 6 && !battle.finished; i++) {
            battle.update(500, { ...NO_INPUT, attack: true });
        }
        expect(calls.leaderHits.length).toBeGreaterThanOrEqual(3);
        expect(arena.living()).toHaveLength(0);
        expect(calls.victory).toBe(1);
        expect(battle.finished).toBe(true);
    });

    it('applies a stronger heavy attack on its own cooldown', () => {
        const { hooks, calls } = fakeHooks();
        const battle = new ActionBattle(hooks, []);
        battle.arena.leader.x = battle.arena.hero.x + 1;
        battle.arena.leader.y = battle.arena.hero.y;
        battle.arena.leader.timer = 99;
        battle.update(50, { ...NO_INPUT, heavy: true });
        expect(calls.leaderHits[0]).toBe(1.65);
    });

    it('passes a held guard into incoming real-time strikes', () => {
        let guarded = false;
        const { hooks } = fakeHooks({ foeStrikes: (leader, multiplier, isGuarded) => {
            guarded = !!isGuarded;
            return { damage: 1, dodged: false };
        } });
        const battle = new ActionBattle(hooks, []);
        const foe = battle.arena.leader;
        foe.state = 'windup';
        foe.target = { x: battle.arena.hero.x, y: battle.arena.hero.y };
        foe.timer = 0;
        battle.update(50, { ...NO_INPUT, guard: true });
        expect(guarded).toBe(true);
    });

    it('runs boss barriers as real-time encounter state', () => {
        const { hooks } = fakeHooks({ boss: true, bossMechanics: [ 'barrier' ], leaderHp: () => 20 });
        const battle = new ActionBattle(hooks, []);
        battle.update(50, NO_INPUT);
        expect(battle.bossState?.barrier).toBeGreaterThan(0);
        const absorbed = battle.absorbBossBarrier(999);
        expect(absorbed.broke).toBe(true);
        expect(absorbed.damage).toBeGreaterThan(0);
    });

    it('accepts party assistance as a real-time source of damage and victory', () => {
        const { hooks, calls } = fakeHooks({ partyAssist: () => true });
        const battle = new ActionBattle(hooks, []);
        battle.update(50, NO_INPUT);
        expect(battle.finished).toBe(true);
        expect(calls.victory).toBe(1);
    });

    it('launches a moving spell projectile and resolves its hit only on impact', () => {
        const { hooks, calls } = fakeHooks();
        const battle = new ActionBattle(hooks, [
            { name: 'FIREBOLT', kind: 'casting', strike: 1.5, cooldown: 2 },
        ]);
        const target = battle.arena.leader;
        target.x = battle.arena.hero.x + 4;
        target.y = battle.arena.hero.y;
        target.timer = 99;

        battle.update(50, { ...NO_INPUT, skill: 0 });
        expect(calls.leaderHits).toHaveLength(0);

        for (let i = 0; i < 10; i++) battle.update(50, NO_INPUT);
        expect(calls.leaderHits).toEqual([ 1.5 ]);
    });

    it('applies a spell impact splash to nearby pack enemies as well as its primary target', () => {
        const { hooks } = fakeHooks();
        const battle = new ActionBattle(hooks, [
            { name: 'FIREBALL', kind: 'casting', strike: 1.5, cooldown: 2 },
        ]);
        const leader = battle.arena.leader;
        const add = battle.arena.foes.find((foe) => !foe.leader);
        expect(add).toBeDefined();
        leader.x = battle.arena.hero.x + 4;
        leader.y = battle.arena.hero.y;
        leader.timer = 99;
        add!.x = leader.x + 0.5;
        add!.y = leader.y;
        add!.state = 'recover';
        add!.timer = 99;

        battle.update(50, { ...NO_INPUT, skill: 0 });
        for (let i = 0; i < 10; i++) battle.update(50, NO_INPUT);

        expect(leader.hp).toBeLessThan(leader.maxHp);
        expect(add!.state).toBe('dead');
    });

    it('applies real-time damage-over-time to pack enemies without frame-rate rounding', () => {
        const { hooks } = fakeHooks({
            addDamage: () => ({ damage: 1, crit: false }),
        });
        const battle = new ActionBattle(hooks, [
            {
                name: 'REND',
                kind: 'physical',
                strike: 1,
                cooldown: 2,
                enemyEffect: { id: 'bleeding', turns: 3 },
            },
        ]);
        const add = battle.arena.foes.find((foe) => !foe.leader);
        expect(add).toBeDefined();
        add!.x = battle.arena.hero.x + 1;
        add!.y = battle.arena.hero.y;
        add!.state = 'recover';
        add!.timer = 99;

        battle.update(50, { ...NO_INPUT, skill: 0 });
        expect(add!.statuses.some((status) => status.id === 'bleed')).toBe(true);
        const hpAfterStrike = add!.hp;
        for (let i = 0; i < 4; i++) battle.update(1000, NO_INPUT);
        expect(add!.hp).toBeLessThan(hpAfterStrike);
        expect(add!.statuses.some((status) => status.id === 'bleed')).toBe(false);
    });

    it('lets foe strikes through the battle and ends in death when the hero falls', () => {
        const { hooks, calls, game } = fakeHooks({ foeStrikes: () => {
            game.hero.hp = 0;
            return { damage: 99, dodged: false };
        } });
        game.hero.hp = 10;
        const battle = new ActionBattle(hooks, []);
        const foe = battle.arena.leader;
        foe.x = battle.arena.hero.x + 1;
        foe.y = battle.arena.hero.y;
        foe.timer = 0;
        battle.update(10, NO_INPUT);
        for (let t = 0; t < (WINDUP + 0.2) * 1000 && !battle.finished; t += 50) {
            battle.update(50, NO_INPUT);
        }
        expect(calls.death).toBe(1);
        expect(calls.victory).toBe(0);
    });
});

describe('BattleState in ACTION mode', () => {
    let game: DwGame;

    beforeEach(() => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        game = new DwGame();
        game.assets.set('font', { cellW: 8, cellH: 9 });
        game.assets.set('enemies', { slime: slimeData });
        vi.spyOn(game.audio, 'playSound').mockReturnValue(0);
        game.story.combat = { ...createCombatSettings(), mode: 'action' };
        vi.spyOn(game, 'getMap').mockReturnValue({ name: 'overworld', getProperty: (name: string, fallback: unknown) => fallback } as never);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    const actionOf = (b: BattleState) => (b as unknown as { action?: ActionBattle }).action;

    it('fights in the arena and pays out through the classic victory', () => {
        const battle = new BattleState(game, 'slime');
        battle.enter();
        const action = actionOf(battle);
        expect(action).toBeDefined();
        const hp = battle.getEnemy().hp;
        // put the pack in front of the hero and swing until it falls
        for (const f of action!.arena.foes) {
            f.x = action!.arena.hero.x + 1;
            f.y = action!.arena.hero.y;
            f.timer = 99;
        }
        const goldBefore = game.party.gold;
        for (let i = 0; i < 200 && !action!.finished; i++) {
            action!.update(500, { ...NO_INPUT, attack: true });
        }
        expect(battle.getEnemy().hp).toBeLessThan(hp);
        expect(battle.getEnemy().isDead()).toBe(true);
        expect(action!.finished).toBe(true);
        expect(game.party.gold).toBeGreaterThan(goldBefore);
    });

    it('uses action combat for arena duels too', () => {
        const battle = new BattleState(game, 'slime', { arena: 'opponent-id' });
        expect(actionOf(battle)).toBeDefined();
    });

    it('migrates old turn and active-time gauge saves into action combat', () => {
        game.story.combat = { ...createCombatSettings(), mode: 'realtime' };
        expect(actionOf(new BattleState(game, 'slime'))).toBeDefined();
        game.story.combat = { ...createCombatSettings(), mode: 'turn' };
        expect(actionOf(new BattleState(game, 'slime'))).toBeDefined();
    });
});
