'use strict';

const { DEFAULT_ITEMS } = require('./authority.cjs');

function createWorldActionHandler({ authority, log = console, now = () => Date.now() }) {
  if (!authority) throw new Error('World action authority is required.');
  const trades = new Map();
  const pvpEnabled = new WeakSet();

  function reply(player, payload) {
    if (player?.conn?.readyState !== 1) return;
    player.conn.send(JSON.stringify({
      type: 'message', from: 'world-server',
      data: JSON.stringify({ t: 'worldResult', ...payload }),
    }));
  }

  function participants(trade) {
    return [trade.from, trade.to].filter(player => player?.conn?.readyState === 1);
  }

  function notifyTrade(trade, payload) {
    for (const player of participants(trade)) reply(player, payload);
  }

  return async function handleWorldAction(player, message, world) {
    const uid = String(player.account.uid);
    try {
      if (message.op === 'pvp-toggle') {
        if (message.enabled) pvpEnabled.add(player);
        else pvpEnabled.delete(player);
        reply(player, { requestId: message.requestId, ok: true, op: 'pvp-toggle', result: { enabled: pvpEnabled.has(player) } });
        return;
      }
      if (message.op === 'pvp-attack' || message.op === 'pvp-ranged-attack') {
        if (!pvpEnabled.has(player)) throw Object.assign(new Error('Enable world PvP before attacking.'), { status: 403 });
        const target = [...world.players].find(candidate => candidate !== player && (candidate.clientPeerId === message.target || candidate.peerId === message.target));
        if (!target || !pvpEnabled.has(target)) throw Object.assign(new Error('That player is not online with PvP enabled.'), { status: 403 });
        const attackerPos = player.pos, targetPos = target.pos;
        if (!attackerPos || !targetPos || attackerPos.map !== targetPos.map) {
          throw Object.assign(new Error('Both players must be on the same map.'), { status: 409 });
        }
        const distance = Math.abs(attackerPos.row - targetPos.row) + Math.abs(attackerPos.col - targetPos.col);
        const maxRange = message.op === 'pvp-ranged-attack' ? 8 : 2;
        const result = await authority.pvpAttack(uid, String(target.account.uid), distance, maxRange);
        const event = { requestId: message.requestId, ok: true, op: 'pvp-hit', result: {
          attacker: player.clientPeerId, target: target.clientPeerId, damage: result.damage, hp: result.hp,
          maxHp: result.maxHp, knockedOut: result.knockedOut,
        } };
        reply(player, { ...event, role: 'attacker' });
        reply(target, { ...event, role: 'target' });
        return;
      }
      if (message.op === 'catalog') {
        reply(player, { requestId: message.requestId, ok: true, op: 'catalog',
          items: Object.entries(DEFAULT_ITEMS).map(([id, item]) => ({
            id, name: item.name, price: item.price, sellPrice: Math.floor(item.price / 2), stackable: item.stackable,
          })),
          state: await authority.snapshot(uid),
        });
        return;
      }
      if (message.op === 'buy') {
        const out = await authority.purchase(uid, message.itemId, message.quantity);
        reply(player, { requestId: message.requestId, ok: true, op: 'buy', result: out.result, state: out.state });
        return;
      }
      if (message.op === 'sell') {
        const out = await authority.sell(uid, message.itemId, message.quantity);
        reply(player, { requestId: message.requestId, ok: true, op: 'sell', result: out.result, state: out.state });
        return;
      }
      if (message.op === 'interact') {
        const entity = world.entityRegistry?.get(message.entityId);
        if (!entity || entity.kind !== 'npc') {
          throw Object.assign(new Error('That is not a known NPC.'), { status: 404 });
        }
        const position = player.pos;
        if (!position || position.map !== entity.map) {
          throw Object.assign(new Error('That NPC is not on your current map.'), { status: 409 });
        }
        const distance = Math.abs(position.row - entity.row) + Math.abs(position.col - entity.col);
        if (distance > 2) throw Object.assign(new Error('Move within 2 tiles to speak with this NPC.'), { status: 409 });
        const conversations = {
          wayfarer: { dialogue: ['The roads beyond these walls grow dangerous.', 'Seek the old paths, and watch for creatures drawn to the rifts.'], service: 'travel' },
          quartermaster: { dialogue: ['Welcome to the quartermaster store.', 'I trade in practical supplies. Open WORLD SHOP to browse my stock.'], service: 'shop' },
          watch: { dialogue: ['Keep your weapon ready beyond the settlement lights.', 'If a creature bears a high rank, do not face it unprepared.'], service: 'guard' },
          scribe: { dialogue: ['Aelmoor was shaped by ancient vows and broken kingdoms.', 'The rifts are scars in the world. Their keepers are not ordinary beasts.'], service: 'lore' },
        };
        const conversation = conversations[entity.id.split(':').pop()] || { dialogue: ['Greetings, adventurer. May your road be safe.'], service: 'none' };
        reply(player, { requestId: message.requestId, ok: true, op: 'npc-interact', result: {
          entityId: entity.id, name: entity.name, title: entity.title,
          dialogue: conversation.dialogue, service: conversation.service,
        } });
        return;
      }
      if (message.op === 'monster-strike') {
        const entity = world.entityRegistry?.get(message.entityId);
        if (!entity || entity.kind !== 'monster' || !entity.hostile || !entity.mobId || entity.hp <= 0) {
          throw Object.assign(new Error('That hostile monster is not active.'), { status: 404 });
        }
        const position = player.pos;
        if (!position || position.map !== entity.map) {
          throw Object.assign(new Error('The monster is not on your current map.'), { status: 409 });
        }
        const distance = Math.abs(position.row - entity.row) + Math.abs(position.col - entity.col);
        const result = await authority.monsterStrike(uid, entity.mobId, distance, entity.id, 1);
        reply(player, { requestId: message.requestId, ok: true, op: 'monster-strike', result, state: await authority.snapshot(uid) });
        return;
      }
      if (message.op === 'attack' || message.op === 'ranged-attack') {
        const entity = world.entityRegistry?.get(message.entityId);
        if (!entity || entity.kind !== 'monster' || !entity.hostile || !entity.mobId) {
          throw Object.assign(new Error('That is not a live hostile monster.'), { status: 404 });
        }
        const position = player.pos;
        if (!position || position.map !== entity.map) {
          throw Object.assign(new Error('The monster is not on your current map.'), { status: 409 });
        }
        const distance = Math.abs(position.row - entity.row) + Math.abs(position.col - entity.col);
        const maxRange = message.op === 'ranged-attack' ? 8 : 2;
        const result = await authority.attack(uid, entity.mobId, distance, entity.id, maxRange);
        world.entityRegistry.updateCombat(entity.id, { hp: result.hp, respawnAt: result.respawnAt || 0 });
        for (const viewer of world.players) {
          if (viewer.pos?.map === entity.map) world.sendWorldEntities(viewer);
        }
        reply(player, { requestId: message.requestId, ok: true, op: message.op, result, state: await authority.snapshot(uid) });
        return;
      }
      if (message.op === 'trade-open') {
        const target = [...world.players].find(p => p.peerId === message.target && p !== player);
        if (!target) throw Object.assign(new Error('That player is not in this world.'), { status: 404 });
        const trade = await authority.createTrade(uid, String(target.account.uid));
        const session = {
          tradeId: trade.tradeId, from: player, to: target,
          offers: { from: { gold: 0, items: [] }, to: { gold: 0, items: [] } },
          expiresAt: trade.expiresAt,
        };
        trades.set(trade.tradeId, session);
        reply(player, { requestId: message.requestId, ok: true, op: 'trade-open', tradeId: trade.tradeId, target: target.account.name || 'Adventurer' });
        reply(target, { ok: true, op: 'trade-invite', tradeId: trade.tradeId, target: player.account.name || 'Adventurer' });
        return;
      }
      if (message.op === 'trade-offer' || message.op === 'trade-accept' || message.op === 'trade-cancel') {
        const trade = trades.get(message.tradeId);
        if (!trade || trade.expiresAt <= now()) {
          trades.delete(message.tradeId);
          throw Object.assign(new Error('Trade expired or no longer exists.'), { status: 410 });
        }
        const side = trade.from === player ? 'from' : trade.to === player ? 'to' : null;
        if (!side) throw Object.assign(new Error('You are not part of this trade.'), { status: 403 });

        if (message.op === 'trade-offer') {
          const offer = { gold: message.gold, items: message.items };
          await authority.offerTrade(message.tradeId, uid, offer);
          trade.offers[side] = offer;
          notifyTrade(trade, { requestId: message.requestId, ok: true, op: 'trade-offer', tradeId: message.tradeId, offers: trade.offers });
          return;
        }
        if (message.op === 'trade-cancel') {
          await authority.cancelTrade(message.tradeId, uid);
          trades.delete(message.tradeId);
          notifyTrade(trade, { requestId: message.requestId, ok: true, op: 'trade-cancel', tradeId: message.tradeId });
          return;
        }
        const out = await authority.acceptTrade(message.tradeId, uid);
        if (!out.complete) {
          notifyTrade(trade, { requestId: message.requestId, ok: true, op: 'trade-accept', tradeId: message.tradeId, complete: false });
          return;
        }
        trades.delete(message.tradeId);
        for (const participant of participants(trade)) {
          const state = await authority.snapshot(String(participant.account.uid));
          reply(participant, { requestId: message.requestId, ok: true, op: 'trade-complete', tradeId: message.tradeId, complete: true, state });
        }
        return;
      }
      throw Object.assign(new Error('Unknown world action.'), { status: 400 });
    } catch (error) {
      log.warn?.('world action rejected', { uid, op: message.op, error: error.message });
      reply(player, { requestId: message.requestId, ok: false, op: message.op, error: error.message, status: error.status || 400 });
    }
  };
}

module.exports = { createWorldActionHandler };
