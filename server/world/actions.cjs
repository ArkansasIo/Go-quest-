'use strict';

const { DEFAULT_ITEMS } = require('./authority.cjs');

function createWorldActionHandler({ authority, log = console }) {
  if (!authority) throw new Error('World action authority is required.');

  function reply(player, payload) {
    if (player.conn.readyState !== 1) return;
    player.conn.send(JSON.stringify({
      type: 'message',
      from: 'world-server',
      data: JSON.stringify({ t: 'worldResult', ...payload }),
    }));
  }

  return async function handleWorldAction(player, message, world) {
    const uid = String(player.account.uid);
    try {
      if (message.op === 'catalog') {
        reply(player, { ok: true, op: 'catalog', items: Object.entries(DEFAULT_ITEMS).map(([id, item]) => ({
          id, name: item.name, price: item.price, sellPrice: Math.floor(item.price / 2), stackable: item.stackable,
        })) });
        return;
      }
      if (message.op === 'buy') {
        const out = await authority.purchase(uid, message.itemId, message.quantity);
        reply(player, { ok: true, op: 'buy', result: out.result, state: out.state });
        return;
      }
      if (message.op === 'sell') {
        const out = await authority.sell(uid, message.itemId, message.quantity);
        reply(player, { ok: true, op: 'sell', result: out.result, state: out.state });
        return;
      }
      if (message.op === 'trade-open') {
        const target = [...world.players].find(p => p.peerId === message.target);
        if (!target || target === player || !target.peerId) throw Object.assign(new Error('That player is not in this world.'), { status: 404 });
        const trade = await authority.createTrade(uid, String(target.account.uid));
        reply(player, { ok: true, op: 'trade-open', tradeId: trade.tradeId, target: target.peerId });
        reply(target, { ok: true, op: 'trade-invite', tradeId: trade.tradeId, target: uid });
        return;
      }
      if (message.op === 'trade-offer') {
        const result = await authority.offerTrade(message.tradeId, uid, { gold: message.gold, items: message.items });
        reply(player, { ok: true, op: 'trade-offer', result });
        return;
      }
      if (message.op === 'trade-accept') {
        const result = await authority.acceptTrade(message.tradeId, uid);
        reply(player, { ok: true, op: 'trade-accept', result });
        if (result.complete) {
          for (const participant of world.players) {
            if (participant.account.uid === message.otherUid || participant.account.uid === uid) {
              reply(participant, { ok: true, op: 'trade-complete', result: await authority.snapshot(String(participant.account.uid)) });
            }
          }
        }
        return;
      }
      throw Object.assign(new Error('Unknown world action.'), { status: 400 });
    } catch (error) {
      log.warn?.('world action rejected', { uid, op: message.op, error: error.message });
      reply(player, { ok: false, op: message.op, error: error.message, status: error.status || 400 });
    }
  };
}

module.exports = { createWorldActionHandler };
