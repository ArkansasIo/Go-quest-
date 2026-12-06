import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DwGame } from '@/app/dw/DwGame';
import { createStoryState } from '@/app/dw/aelmoor/story';
import { PeerProfile } from '@/app/dw/multiplayer/protocol';

const peer: PeerProfile = {
    id: 'p1', name: 'RIVAL', level: 20, job: 'hero', role: 'dps', look: 0, itemLevel: 30, power: 100, attack: 10, defense: 10, maxHp: 50, agility: 5,
};

describe('Social PvP rules and inspect', () => {
    let game: DwGame;
    let mapName: string;

    beforeEach(() => {
        game = new DwGame();
        game.story = createStoryState();
        game.hero.level = 20;
        mapName = 'overworld';
        vi.spyOn(game, 'getMap').mockImplementation(() => ({ name: mapName }) as never);
        vi.spyOn(game.multiplayer, 'peerInfo').mockReturnValue({ map: 'overworld', partied: false });
        vi.spyOn(game.realms, 'warModeLocked').mockReturnValue(false);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    const flagPeer = () => {
        game.social.receive(peer, { t: 'war', on: true });
    };

    it('turns down an attack when we are not in war mode, whatever the attacker claims', () => {
        flagPeer();
        expect(game.social.checkIncomingAttack(peer).ok).toBe(false);
        game.social.state.warMode = true;
        expect(game.social.checkIncomingAttack(peer).ok).toBe(true);
    });

    it('turns down every attack in a sanctuary', () => {
        flagPeer();
        game.social.state.warMode = true;
        mapName = 'brecconary';
        vi.spyOn(game.multiplayer, 'peerInfo').mockReturnValue({ map: 'brecconary', partied: false });
        expect(game.social.currentZone()).toBe('sanctuary');
        expect(game.social.checkIncomingAttack(peer).reason).toMatch(/sanctuary/);
    });

    it('lets anyone attack on a PvP realm outside sanctuaries', () => {
        vi.spyOn(game.realms, 'warModeLocked').mockReturnValue(true);
        expect(game.social.currentZone()).toBe('hostile');
        expect(game.social.checkIncomingAttack(peer).ok).toBe(true);
    });

    it('only offers ATTACK when the rules allow it', () => {
        const labels = () => game.social.peerItems(peer).map((i) => i.label);
        expect(labels()).not.toContain('ATTACK (WAR MODE)');
        flagPeer();
        game.social.state.warMode = true;
        expect(labels()).toContain('ATTACK (WAR MODE)');
        expect(labels()).toContain('INSPECT');
    });

    it('hides gear from inspect by privacy setting', () => {
        vi.spyOn(game, 'equippedGear').mockReturnValue([]);
        expect(game.social.inspectReply(false)).toEqual({ t: 'inspect', op: 'reply', hidden: false, pieces: [] });
        game.social.state.inspectPrivacy = 'party';
        expect(game.social.inspectReply(false)).toMatchObject({ hidden: true });
        expect(game.social.inspectReply(true)).toMatchObject({ hidden: false });
    });
});
