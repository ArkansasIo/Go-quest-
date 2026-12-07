// Tests for the realm server's crash-safe storage: run with `npm run test:server`.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const net = require('node:net');
const { createStore } = require('./storage.cjs');

const tempDir = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aelmoor-store-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test('writes atomically and reads back what it wrote', (t) => {
  const dir = tempDir(t);
  const store = createStore({ file: path.join(dir, 'realm.json') });
  assert.deepEqual(store.load(), { data: null, source: 'empty' });
  store.write({ accounts: { a: { id: 1 } } });
  assert.deepEqual(store.load(), { data: { accounts: { a: { id: 1 } } }, source: 'file' });
  assert.equal(fs.existsSync(path.join(dir, 'realm.json.tmp')), false, 'no temporary file is left behind');
});

test('keeps an unreadable realm.json aside and restores the newest backup', (t) => {
  const dir = tempDir(t), file = path.join(dir, 'realm.json');
  const store = createStore({ file });
  store.write({ accounts: { old: true } });
  store.backup(new Date('2026-12-01T00:00:00Z'));
  store.write({ accounts: { newer: true } });
  store.backup(new Date('2026-12-02T00:00:00Z'));
  fs.writeFileSync(file, '{"accounts": {"half'); // a torn write
  const r = store.load(new Date('2026-12-03T00:00:00Z'));
  assert.deepEqual(r.data, { accounts: { newer: true } });
  assert.equal(r.source, 'backup:realm-20261202T000000Z.json');
  assert.equal(fs.readFileSync(`${file}.corrupt-20261203T000000Z`, 'utf8'), '{"accounts": {"half', 'the broken file is kept, not overwritten');
});

test('treats realm data that is not an object as unreadable', (t) => {
  const dir = tempDir(t), file = path.join(dir, 'realm.json');
  const store = createStore({ file });
  fs.writeFileSync(file, 'null');
  assert.deepEqual(store.load(), { data: null, source: 'empty' });
  assert.equal(fs.readdirSync(dir).filter((n) => n.startsWith('realm.json.corrupt-')).length, 1);
});

test('recovers a finished temporary file left by a crash mid-save', (t) => {
  const dir = tempDir(t), file = path.join(dir, 'realm.json');
  const store = createStore({ file });
  fs.writeFileSync(`${file}.tmp`, JSON.stringify({ accounts: { saved: true } }));
  assert.deepEqual(store.load(), { data: { accounts: { saved: true } }, source: 'tmp' });
});

test('deleting realm.json on purpose still resets the realm', (t) => {
  const dir = tempDir(t), file = path.join(dir, 'realm.json');
  const store = createStore({ file });
  store.write({ accounts: { a: 1 } });
  store.backup();
  fs.unlinkSync(file);
  assert.equal(store.load().source, 'empty');
});

test('keeps only the newest backups', (t) => {
  const dir = tempDir(t);
  const store = createStore({ file: path.join(dir, 'realm.json'), keepBackups: 2 });
  store.write({ n: 1 });
  for (let d = 1; d <= 4; d++) store.backup(new Date(Date.UTC(2026, 11, d)));
  assert.deepEqual(store.listBackups().map((f) => path.basename(f)), ['realm-20261204T000000Z.json', 'realm-20261203T000000Z.json']);
});

test('the realm server keeps player data when realm.json is damaged', async (t) => {
  const dir = tempDir(t), data = path.join(dir, 'data');
  const freePort = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
  const run = async () => {
    const port = await freePort();
    const proc = spawn(process.execPath, [path.join(__dirname, 'server.cjs')], { env: { ...process.env, PORT: String(port), GBQ_DATA: data, GBQ_CLIENT_DIR: dir, GBQ_LOG_QUIET: '1' }, stdio: 'ignore' });
    const base = `http://127.0.0.1:${port}`;
    for (let i = 0; i < 100; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch (e) { /* starting */ } await new Promise((r) => setTimeout(r, 100)); }
    const stop = async () => { const done = new Promise((r) => proc.once('exit', r)); proc.kill('SIGTERM'); await done; };
    return { base, stop };
  };
  // first run: make an account (written on shutdown), then a second run backs it up at start
  let srv = await run();
  const reg = await fetch(srv.base + '/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'keeper', password: 'correct horse' }) });
  assert.equal(reg.status, 201);
  await srv.stop();
  srv = await run();
  await srv.stop();
  // damage realm.json, as a torn write or a full disk might
  fs.writeFileSync(path.join(data, 'realm.json'), '{"accounts":');
  srv = await run();
  t.after(() => srv.stop().catch(() => {}));
  const login = await fetch(srv.base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'keeper', password: 'correct horse' }) });
  assert.equal(login.status, 200, 'the account came back from the backup');
  assert.equal(fs.readdirSync(data).filter((n) => n.startsWith('realm.json.corrupt-')).length, 1);
});
