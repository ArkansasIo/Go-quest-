import { describe, expect, it } from 'vitest';
import { seededRng } from '../systems/rng';
import {
    FISH, MEALS, RODS, anglingSkillGain, canCook, createAnglingState, fishHere, fishTimeMatches, getBait, getRod, isWaterTile, landChance, planCast,
    recordCatch, rollWeight, strikeOutcome, tickWellFed,
} from './angling';
import {
    COLLECTION_MILESTONES, MAX_OUTFITS, claimableMilestones, collectLooks, createAppearanceState, lookKey, looksForSlot, missingLooks, parseLookKey,
    saveOutfit,
} from './appearance';
import { PendingDrop, canNeed, createGroupLootState, memberChoice, recordHistory, resolveDrop, HISTORY_SIZE } from './lootRolls';
import { REFORGE_STATS, planReforge, reforgeBudget, reforgeMods } from './reforging';
import {
    EMOTE_WHEEL, MAX_IGNORED, blockedFromIgnored, createSocialToolsState, friendsFeed, ignore, inspectCard, isIgnored, npcReaction, unignore,
} from './socialTools';
import { CHAT_COMMANDS, parseChatInput } from './chatRules';

/** An rng that returns the given numbers in turn, then repeats the last. */
const seq = (...values: number[]) => {
    let i = 0;
    return () => values[Math.min(i++, values.length - 1)];
};

describe('angling', () => {

    it('knows water tiles', () => {
        expect(isWaterTile(48)).toBe(true);
        expect(isWaterTile(71)).toBe(true);
        expect(isWaterTile(47)).toBe(false);
        expect(isWaterTile(72)).toBe(false);
    });

    it('every fish maps to its own material slot', () => {
        expect(new Set(FISH.map((f) => f.slot)).size).toBe(FISH.length);
        FISH.forEach((f) => {
            expect(f.kg[0]).toBeLessThan(f.kg[1]);
        });
    });

    it('fish bite only at their time, in their waters and at their skill', () => {
        expect(fishTimeMatches('twilight', 'dusk')).toBe(true);
        expect(fishTimeMatches('twilight', 'day')).toBe(false);
        const novice = fishHere({ region: 'elderwood', phase: 'day', skill: 1 }).map((f) => f.id);
        expect(novice).toEqual([ 'smallfish' ]);
        const trout = fishHere({ region: 'elderwood', phase: 'day', skill: 20 }).map((f) => f.id);
        expect(trout).toContain('trout');
        expect(fishHere({ region: 'elderwood', phase: 'night', skill: 20 }).map((f) => f.id)).not.toContain('trout');
        expect(fishHere({ region: undefined, phase: 'night', skill: 300 }).map((f) => f.id)).toEqual([ 'smallfish' ]);
    });

    it('plans a cast that ends in a dive', () => {
        const cast = planCast(seededRng(7), { region: 'elderwood', phase: 'day', skill: 50 });
        expect(cast.signs[cast.biteAt]).toBe('dive');
        expect(cast.signs.slice(0, cast.biteAt)).not.toContain('dive');
        expect(cast.biteAt).toBeGreaterThanOrEqual(1);
        expect(cast.biteAt).toBeLessThanOrEqual(5);
    });

    it('can bring up junk', () => {
        // bite at step 1, a still float, then the junk roll
        const cast = planCast(seq(0, 0.1, 0.01, 0), { phase: 'day', skill: 1 });
        expect(cast.junkId).toBeDefined();
        expect(cast.fishId).toBeUndefined();
    });

    it('a strike hooks only on the dive, or a step later with a better rod', () => {
        const cast = { fishId: 'smallfish', signs: [ 'still', 'bob', 'dive' ] as const, biteAt: 2 };
        const c = { ...cast, signs: [ ...cast.signs ] };
        expect(strikeOutcome(c, 1, getRod('willow'))).toBe('early');
        expect(strikeOutcome(c, 2, getRod('willow'))).toBe('hooked');
        expect(strikeOutcome(c, 3, getRod('willow'))).toBe('late');
        expect(strikeOutcome(c, 3, getRod('silverline'))).toBe('hooked');
    });

    it('better skill and rods land fish more often, within bounds', () => {
        const pike = FISH.find((f) => f.id === 'pike')!;
        expect(landChance(pike, 300, RODS[3])).toBeGreaterThan(landChance(pike, 110, RODS[0]));
        expect(landChance(pike, 0, RODS[0])).toBeGreaterThanOrEqual(0.15);
        expect(landChance(FISH[0], 300, RODS[3])).toBeLessThanOrEqual(0.97);
        expect(landChance(FISH[0], 1, RODS[0])).toBeGreaterThanOrEqual(0.75);
    });

    it('rolls weights inside the size range, bigger with a spinner on average', () => {
        const whale = FISH.find((f) => f.id === 'whale')!;
        const plain = seededRng(3);
        const spun = seededRng(3);
        let a = 0;
        let b = 0;
        for (let i = 0; i < 200; i++) {
            const w1 = rollWeight(plain, whale);
            const w2 = rollWeight(spun, whale, getBait('spinner'));
            expect(w1).toBeGreaterThanOrEqual(whale.kg[0]);
            expect(w2).toBeLessThanOrEqual(whale.kg[1]);
            a += w1;
            b += w2;
        }
        expect(b).toBeGreaterThan(a);
    });

    it('records catches and personal bests', () => {
        const s = createAnglingState();
        const trout = FISH[1];
        expect(recordCatch(s, trout, 1)).toEqual({ firstCatch: true, record: true });
        expect(recordCatch(s, trout, 0.5)).toEqual({ firstCatch: false, record: false });
        expect(recordCatch(s, trout, 2)).toEqual({ firstCatch: false, record: true });
        expect(s.journal.trout).toEqual({ caught: 3, bestKg: 2 });
    });

    it('trivial fish teach nothing', () => {
        expect(anglingSkillGain(FISH[0], 200)).toBe(0);
        expect(anglingSkillGain(FISH[0], 1)).toBeGreaterThan(0);
    });

    it('cooks only with the ingredients', () => {
        const grilled = MEALS[0];
        expect(canCook(Object.fromEntries([ [ 'fish_0', 1 ] ]), grilled)).toBe(false);
        expect(canCook(Object.fromEntries([ [ 'fish_0', 2 ] ]), grilled)).toBe(true);
        MEALS.forEach((m) => {
            m.needs.forEach((n) => {
                expect(n.id).toMatch(/^(fish|herb)_\d$/);
            });
        });
    });

    it('Well Fed wears off after its fights', () => {
        const s = createAnglingState();
        s.wellFed = { meal: 'grilled', fights: 2 };
        expect(tickWellFed(s)).toBeUndefined();
        expect(tickWellFed(s)).toMatch(/no longer Well Fed/);
        expect(s.wellFed).toBeUndefined();
        expect(tickWellFed(s)).toBeUndefined();
    });
});

describe('appearance', () => {

    it('round-trips look keys, even with colons in the gear key', () => {
        expect(parseLookKey(lookKey('helm', 'Iron: Helm'))).toEqual({ slot: 'helm', key: 'Iron: Helm' });
    });

    it('collects each look once', () => {
        const s = createAppearanceState();
        expect(collectLooks(s, [ 'helm:A', 'helm:B', 'helm:A' ])).toEqual([ 'helm:A', 'helm:B' ]);
        expect(collectLooks(s, [ 'helm:B', 'ring:C' ])).toEqual([ 'ring:C' ]);
        expect(looksForSlot(s, 'helm')).toEqual([ 'A', 'B' ]);
    });

    it('offers milestones once reached and not claimed', () => {
        const s = createAppearanceState();
        collectLooks(s, [ ...Array(30).keys() ].map((i) => `helm:H${i}`));
        expect(claimableMilestones(s).map((m) => m.count)).toEqual([ 10, 25 ]);
        s.claimed.push(10);
        expect(claimableMilestones(s).map((m) => m.count)).toEqual([ 25 ]);
        expect(COLLECTION_MILESTONES.every((m, i, a) => i === 0 || m.count > a[i - 1].count)).toBe(true);
    });

    it('keeps a limited number of outfits and replaces by name', () => {
        const s = createAppearanceState();
        for (let i = 0; i < MAX_OUTFITS; i++) {
            expect(saveOutfit(s, { name: `O${i}`, looks: {} }).ok).toBe(true);
        }
        expect(saveOutfit(s, { name: 'ONE TOO MANY', looks: {} }).ok).toBe(false);
        expect(saveOutfit(s, { name: 'O1', looks: { helm: 'A' } }).ok).toBe(true);
        expect(s.outfits.length).toBe(MAX_OUTFITS);
        expect(s.outfits[1].looks.helm).toBe('A');
    });

    it('notices outfit looks that are no longer collected', () => {
        const s = createAppearanceState();
        collectLooks(s, [ 'helm:A' ]);
        expect(missingLooks(s, { name: 'X', looks: { helm: 'A', ring: 'Gone', amulet: undefined } })).toEqual([ 'Gone' ]);
    });
});

describe('group loot rolls', () => {

    const drop = (rolls: PendingDrop['rolls']): PendingDrop => ({ id: 'd1', key: 'k', slot: 'helm', name: 'Helm', rarity: 4, dropRole: 'tank', rolls });

    it('only the suited role may need', () => {
        expect(canNeed('tank', drop([]))).toBe(true);
        expect(canNeed('dps', drop([]))).toBe(false);
    });

    it('members need on their role, otherwise greed or pass', () => {
        expect(memberChoice('tank', 'tank', () => 0.1)).toBe('need');
        expect(memberChoice('dps', 'tank', () => 0.1)).toBe('greed');
        expect(memberChoice('dps', 'tank', () => 0.9)).toBe('pass');
    });

    it('any need beats every greed', () => {
        const r = resolveDrop(drop([ { name: 'Bram', role: 'dps', choice: 'greed', roll: 100 } ]), 'Ash', 'tank', 'need', () => 0);
        expect(r.heroWins).toBe(true);
        expect(r.lines.at(-1)).toMatch(/Thou winnest Helm \(NEED 1\)/);
    });

    it('the highest roll wins among the same choice', () => {
        const r = resolveDrop(drop([ { name: 'Bram', role: 'tank', choice: 'need', roll: 80 } ]), 'Ash', 'tank', 'need', () => 0.5);
        expect(r.winner).toBe('Bram');
        expect(r.winnerChoice).toBe('need');
        expect(r.heroWins).toBe(false);
    });

    it('a pass never wins, and if all pass nobody does', () => {
        const won = resolveDrop(drop([ { name: 'Bram', role: 'dps', choice: 'greed', roll: 2 } ]), 'Ash', 'tank', 'pass', () => 0.99);
        expect(won.winner).toBe('Bram');
        const none = resolveDrop(drop([ { name: 'Bram', role: 'dps', choice: 'pass', roll: 0 } ]), 'Ash', 'tank', 'pass', () => 0.99);
        expect(none.winner).toBeUndefined();
        expect(none.lines.at(-1)).toMatch(/Everyone passed/);
    });

    it('keeps a short history, newest first', () => {
        const s = createGroupLootState();
        for (let i = 0; i < HISTORY_SIZE + 3; i++) {
            recordHistory(s, { name: `Item ${i}`, winner: 'Ash', choice: 'greed' });
        }
        expect(s.history.length).toBe(HISTORY_SIZE);
        expect(s.history[0].name).toBe(`Item ${HISTORY_SIZE + 2}`);
    });
});

describe('reforging', () => {

    it('moves more points at higher item levels', () => {
        expect(reforgeBudget(1)).toBe(2);
        expect(reforgeBudget(200)).toBe(20);
    });

    it('loses a tenth in the move and respects stat worth', () => {
        const even = planReforge(100, 'crit', 'dodge')!;
        expect(even).toEqual({ from: 'crit', to: 'dodge', amount: 10, gain: 9 });
        // armour is worth 1.5 crit; crit damage only half a crit
        expect(planReforge(100, 'crit', 'acb')?.gain).toBe(6);
        expect(planReforge(100, 'critdmg', 'crit')?.gain).toBe(4);
        expect(reforgeMods(even)).toEqual({ crit: -10, dodge: 9 });
    });

    it('needs two different reforgeable stats', () => {
        expect(planReforge(100, 'crit', 'crit')).toBeUndefined();
        expect(planReforge(100, 'crit', 'hp')).toBeUndefined();
        expect(REFORGE_STATS).not.toContain('hp');
    });

    it('is never a free gain', () => {
        REFORGE_STATS.forEach((from) => {
            REFORGE_STATS.filter((to) => to !== from).forEach((to) => {
                const r = planReforge(150, from, to)!;
                expect(r.gain).toBeGreaterThanOrEqual(1);
            });
        });
    });
});

describe('social tools', () => {

    it('ignores and unignores by name, case-insensitively', () => {
        const s = createSocialToolsState();
        expect(ignore(s, 'bram', 'Ash')).toMatch(/BRAM is now ignored/);
        expect(isIgnored(s, 'Bram')).toBe(true);
        expect(ignore(s, 'BRAM', 'Ash')).toMatch(/already/);
        expect(ignore(s, 'ash', 'Ash')).toMatch(/thyself/);
        expect(unignore(s, 'Bram')).toMatch(/no longer/);
        expect(isIgnored(s, 'bram')).toBe(false);
    });

    it('caps the ignore list', () => {
        const s = createSocialToolsState();
        for (let i = 0; i < MAX_IGNORED; i++) {
            ignore(s, `P${i}`, 'Ash');
        }
        expect(ignore(s, 'ONE MORE', 'Ash')).toMatch(/full/);
    });

    it('blocks what an ignored player starts, not replies to us', () => {
        expect(blockedFromIgnored({ t: 'chat', text: 'hi' })).toBe(true);
        expect(blockedFromIgnored({ t: 'whisper', text: 'hi' })).toBe(true);
        expect(blockedFromIgnored({ t: 'emote', emote: 'WAVE' })).toBe(true);
        expect(blockedFromIgnored({ t: 'party', op: 'invite' })).toBe(true);
        expect(blockedFromIgnored({ t: 'party', op: 'leave' })).toBe(false);
        expect(blockedFromIgnored({ t: 'duel', op: 'challenge' })).toBe(true);
        expect(blockedFromIgnored({ t: 'duel', op: 'accept' })).toBe(false);
        expect(blockedFromIgnored({ t: 'trade', op: 'open' })).toBe(true);
        expect(blockedFromIgnored({ t: 'pos', map: 'm', row: 1, col: 1, dir: 'down' } as never)).toBe(false);
        expect(blockedFromIgnored({ t: 'bye' })).toBe(false);
    });

    it('has unique emotes, the networked ones from the protocol', () => {
        expect(new Set(EMOTE_WHEEL.map((e) => e.id)).size).toBe(EMOTE_WHEEL.length);
        expect(EMOTE_WHEEL.filter((e) => e.wire).length).toBe(8);
        const wave = EMOTE_WHEEL[0];
        expect(npcReaction(wave, 'innkeeper', 3)).toBe(npcReaction(wave, 'innkeeper', 3));
    });

    it('builds the same inspect card for the same adventurer', () => {
        const who = { id: 'x1', name: 'Bram', job: 'Knight', role: 'tank', level: 12, itemLevel: 40 };
        expect(inspectCard(who)).toEqual(inspectCard(who));
        expect(inspectCard(who)[1]).toBe('Level 12 Knight (TANK), item level 40.');
    });

    it('fills every line of the inspect card for any adventurer', () => {
        for (let i = 0; i < 500; i++) {
            const card = inspectCard({ id: `member-${i}-${i * 7919}`, name: 'X', job: 'Knight', role: 'dps', level: 1, itemLevel: 1 });
            expect(card.join(' ')).not.toMatch(/undefined|NaN/);
        }
    });

    it('builds a steady friends feed for recent days', () => {
        const friends = [ ...Array(6).keys() ].map((i) => ({ id: `f${i}`, name: `F${i}`, level: 10 }));
        const feed = friendsFeed(friends, 9);
        expect(feed).toEqual(friendsFeed(friends, 9));
        expect(feed.length).toBeGreaterThan(0);
        expect(feed.every((e) => e.day >= 7 && e.day <= 9)).toBe(true);
        expect(friendsFeed(friends, 1).every((e) => e.day === 1)).toBe(true);
    });

    it('reads /ignore, /unignore and emotes typed in chat', () => {
        expect(parseChatInput('/ignore bram', 'say')).toEqual({ kind: 'ignore', name: 'BRAM' });
        expect(parseChatInput('/unignore Bram', 'say')).toEqual({ kind: 'unignore', name: 'BRAM' });
        expect(parseChatInput('/ignore', 'say').kind).toBe('error');
        expect(parseChatInput('/dance', 'say')).toEqual({ kind: 'emote', id: 'dance' });
        expect(CHAT_COMMANDS).toContain('/ignore');
        expect(CHAT_COMMANDS).toContain('/wave');
    });
});
