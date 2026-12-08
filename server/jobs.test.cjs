// The realm server's scheduled jobs through the staff API: run with `npm run test:server`.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

test('lists the realm jobs and runs them on demand for staff', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aelmoor-jobs-'));
  const port = await new Promise((resolve) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
  const proc = spawn(process.execPath, [path.join(__dirname, 'server.cjs')], {
    env: { ...process.env, PORT: String(port), GBQ_DATA: path.join(dir, 'data'), GBQ_CLIENT_DIR: dir, GBQ_LOG_QUIET: '1', GBQ_ENABLE_ADMIN: '1', GBQ_CRON_INVITES_PRUNE: 'off' },
    stdio: 'ignore',
  });
  t.after(async () => { if (proc.exitCode === null) { const d = once(proc, 'exit'); proc.kill(); await d; } fs.rmSync(dir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch (e) { /* starting */ } await new Promise((r) => setTimeout(r, 100)); }
  const api = async (method, p, token, body) => {
    const res = await fetch(base + p, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, json: await res.json().catch(() => undefined) };
  };

  const player = (await api('POST', '/api/register', null, { username: 'plain_player', password: 'correct horse' })).json.token;
  const staff = (await api('POST', '/api/register', null, { username: 'realm_root', password: 'correct horse' })).json.token;
  assert.equal((await api('POST', '/api/admin/claim', staff)).status, 200); // first-run claim from this computer
  assert.equal((await api('GET', '/api/admin/jobs', player)).status, 403);

  const list = (await api('GET', '/api/admin/jobs', staff)).json.jobs;
  assert.deepEqual(list.map((j) => j.name).sort(), ['backup', 'chain-verify', 'idempotency-prune', 'invites-prune', 'market-expiry', 'season-close', 'sessions', 'world-registry']);
  const invites = list.find((j) => j.name === 'invites-prune');
  assert.equal(invites.enabled, false, 'GBQ_CRON_INVITES_PRUNE=off turns it off');
  assert.ok(list.find((j) => j.name === 'backup').next > Date.now());

  const backup = await api('POST', '/api/admin/jobs/backup/run', staff);
  assert.equal(backup.status, 200);
  assert.match(backup.json.result.file, /^realm-\d{8}T\d{6}Z\.json$/);
  assert.ok(fs.existsSync(path.join(dir, 'data', 'backups', backup.json.result.file)));
  const verify = await api('POST', '/api/admin/jobs/chain-verify/run', staff);
  assert.equal(verify.json.ok, true);
  assert.ok(verify.json.result.audit > 0);
  assert.equal((await api('POST', '/api/admin/jobs/sessions/run', staff)).json.ok, true);
  assert.equal((await api('POST', '/api/admin/jobs/nope/run', staff)).status, 404);
  assert.equal((await api('POST', '/api/admin/jobs/backup/run', player)).status, 403);
  assert.equal((await api('GET', '/api/admin/jobs', staff)).json.jobs.find((j) => j.name === 'backup').runs, 1);
});
