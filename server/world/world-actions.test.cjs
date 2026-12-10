'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { World } = require('./world.cjs');

function connection() {
  return {
    readyState: 1, sent: [], closed: null,
    send(raw) { this.sent.push(JSON.parse(raw)); },
    close(code, reason) { this.closed = { code, reason }; this.readyState = 3; },
  };
}

const send = (player, message) => player.world.receive(player, JSON.stringify({
  type: 'broadcast', data: JSON.stringify(message),
}));

test('routes validated world actions only to the configured server action handler', async () => {
  const calls = [];
  const world = new World({
    id: 'ardenhold-world-01',
    actionHandler: async (player, message, context) => calls.push({ uid: player.account.uid, message, context }),
  });
  const conn = connection();
  const { player } = world.admit(conn, { uid: 'account-123', name: 'Hero' });
  world.receive(player, JSON.stringify({ type: 'broadcast', data: JSON.stringify({
    t: 'hello', v: 1, profile: { id: 'client-hero', name: 'Hero' },
  }) }));
  world.receive(player, JSON.stringify({ type: 'broadcast', data: JSON.stringify({
    t: 'worldAction', op: 'catalog', requestId: 'catalog123',
  }) }));
  world.receive(player, JSON.stringify({ type: 'broadcast', data: JSON.stringify({
    t: 'worldAction', op: 'interact', requestId: 'talk123', entityId: 'brecconary:wayfarer',
  }) }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length, 2);
  assert.equal(calls[0].uid, 'account-123');
  assert.equal(calls[0].message.op, 'catalog');
  assert.equal(calls[1].message.op, 'interact');
  assert.equal(calls[1].message.entityId, 'brecconary:wayfarer');
  assert.equal(calls[0].context, world);
});

test('returns a service-unavailable response instead of silently dropping economy actions', () => {
  const world = new World({ id: 'ardenhold-world-01' });
  const conn = connection();
  const { player } = world.admit(conn, { uid: 'account-123', name: 'Hero' });
  world.receive(player, JSON.stringify({ type: 'broadcast', data: JSON.stringify({
    t: 'hello', v: 1, profile: { id: 'client-hero', name: 'Hero' },
  }) }));
  world.receive(player, JSON.stringify({ type: 'broadcast', data: JSON.stringify({
    t: 'worldAction', op: 'catalog',
  }) }));
  const response = conn.sent.map(frame => frame.type === 'message' ? JSON.parse(frame.data) : null).find(message => message?.t === 'worldResult');
  assert.equal(response.ok, false);
  assert.equal(response.status, 503);
});

test('rejects malformed world action payloads before invoking server handlers', async () => {
  let calls = 0;
  const world = new World({ id: 'ardenhold-world-01', actionHandler: async () => { calls++; } });
  const conn = connection();
  const { player } = world.admit(conn, { uid: 'account-123', name: 'Hero' });
  world.receive(player, JSON.stringify({ type: 'broadcast', data: JSON.stringify({
    t: 'hello', v: 1, profile: { id: 'client-hero', name: 'Hero' },
  }) }));
  world.receive(player, JSON.stringify({ type: 'broadcast', data: JSON.stringify({
    t: 'worldAction', op: 'buy', requestId: 'badbuy123', itemId: '../admin', quantity: 1,
  }) }));
  world.receive(player, JSON.stringify({ type: 'broadcast', data: JSON.stringify({
    t: 'worldAction', op: 'trade-offer', requestId: 'badtrade123', tradeId: 'x', gold: -1, items: [],
  }) }));
  world.receive(player, JSON.stringify({ type: 'broadcast', data: JSON.stringify({
    t: 'worldAction', op: 'interact', requestId: 'badtalk123', entityId: '../admin',
  }) }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 0);
  assert.equal(conn.closed, null);
});
