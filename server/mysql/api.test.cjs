'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { once } = require('node:events');
const WebSocket = require('ws');
const { createApiServer } = require('./api.cjs');

const TOKEN = 'a'.repeat(64);
const account = { id: 'account-1', name: 'Lantern', created: 1 };

const createServer = async t => {
  const repository = {
    async countAccounts() { return 1; },
    async resolveSession(token) {
      await new Promise(resolve => setTimeout(resolve, 10));
      return token === TOKEN ? { token, account } : undefined;
    },
  };
  const app = createApiServer({ repository });
  const address = await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  return { app, url: `ws://127.0.0.1:${address.port}/ws` };
};

const connect = async url => {
  const socket = new WebSocket(url);
  await once(socket, 'open');
  return socket;
};

const nextFrame = async socket => {
  const [data] = await once(socket, 'message');
  return JSON.parse(data.toString('utf8'));
};

const authenticate = async (socket, room = 'AELMOOR') => {
  const frame = nextFrame(socket);
  socket.send(JSON.stringify({ type: 'authenticate', token: TOKEN, room }));
  return frame;
};

const hello = (id, name) => JSON.stringify({
  t: 'hello',
  v: 1,
  profile: { id, name, level: 1, job: 'hero', role: 'tank', look: 'hero', itemLevel: 1, power: 1, attack: 1, defense: 1, maxHp: 10, agility: 1 },
});

test('authenticates asynchronously and relays room messages between clients', async t => {
  const { app, url } = await createServer(t);
  const first = await connect(url);
  t.after(() => first.readyState === WebSocket.OPEN && first.close());
  assert.deepEqual(await authenticate(first), { type: 'ready', room: 'AELMOOR' });
  first.send(JSON.stringify({ type: 'broadcast', data: hello('player-1', 'One') }));

  const second = await connect(url);
  t.after(() => second.readyState === WebSocket.OPEN && second.close());
  assert.deepEqual(await authenticate(second), { type: 'ready', room: 'AELMOOR' });

  const existingPlayer = nextFrame(second);
  const joiningPlayer = nextFrame(first);
  second.send(JSON.stringify({ type: 'broadcast', data: hello('player-2', 'Two') }));
  assert.equal((await existingPlayer).data, hello('player-1', 'One'));
  assert.equal((await joiningPlayer).data, hello('player-2', 'Two'));

  const leftRoom = nextFrame(first);
  second.close();
  assert.deepEqual(JSON.parse((await leftRoom).data), { t: 'bye' });
  assert.equal(app.roomHub.playerCount, 1);
});

test('rejects invalid authentication and malformed room frames', async t => {
  const { url } = await createServer(t);
  const unauthenticated = await connect(url);
  t.after(() => unauthenticated.readyState === WebSocket.OPEN && unauthenticated.close());
  const authError = nextFrame(unauthenticated);
  const authClosed = once(unauthenticated, 'close');
  unauthenticated.send(JSON.stringify({ type: 'authenticate', token: 'bad', room: 'AELMOOR' }));
  assert.deepEqual(await authError, { type: 'error', error: 'Log in first.' });
  assert.equal((await authClosed)[0], 1008);

  const authenticated = await connect(url);
  t.after(() => authenticated.readyState === WebSocket.OPEN && authenticated.close());
  assert.deepEqual(await authenticate(authenticated), { type: 'ready', room: 'AELMOOR' });
  const closed = once(authenticated, 'close');
  authenticated.send(JSON.stringify({ type: 'broadcast', data: 42 }));
  assert.equal((await closed)[0], 1008);
});
