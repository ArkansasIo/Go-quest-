'use strict';

// The MySQL repository against a real database. Skipped unless GBQ_TEST_MYSQL points at an empty
// database you can throw away, e.g.
//   GBQ_TEST_MYSQL=mysql://aelmoor:secret@127.0.0.1:3306/aelmoor_test npm run test:server
// Every table is dropped first.
const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const mysql = require('mysql2/promise');
const { createRepository } = require('./repository.cjs');
const season = require('../season.cjs');

const URL_ENV = process.env.GBQ_TEST_MYSQL;
const skip = URL_ENV ? false : 'set GBQ_TEST_MYSQL to run against a real database';
let pool, repo;

const TABLES = [ 'hero_progress', 'season_progress', 'season_hidden', 'season_scores', 'season_claims', 'cloud_saves', 'sessions', 'accounts' ];

before(async () => {
  if (skip) return;
  pool = mysql.createPool({ uri: URL_ENV, connectionLimit: 5 });
  for (const t of TABLES) await pool.query(`DROP TABLE IF EXISTS ${t}`);
  repo = createRepository(pool);
});

after(async () => { if (pool) await pool.end(); });

test('migrates an older database that lacks the newer columns and tables', { skip }, async () => {
  // the season_claims table as it first shipped
  await pool.query(`CREATE TABLE accounts (id CHAR(36) NOT NULL PRIMARY KEY, username VARCHAR(16) NOT NULL, username_norm VARCHAR(16) NOT NULL,
    password_salt BINARY(16) NOT NULL, password_hash BINARY(64) NOT NULL, created_at BIGINT UNSIGNED NOT NULL, UNIQUE KEY accounts_username_norm (username_norm)) ENGINE=InnoDB`);
  await pool.query(`CREATE TABLE season_claims (account_id CHAR(36) NOT NULL, claim_key VARCHAR(96) NOT NULL, claimed_at BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (account_id, claim_key), CONSTRAINT season_claims_account_fk FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE CASCADE) ENGINE=InnoDB`);
  await repo.migrate();
  await repo.migrate(); // a second run changes nothing
  const [cols] = await pool.query("SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'season_claims'");
  assert.deepEqual(cols.map((r) => r.c).sort(), [ 'account_id', 'claim_key', 'claimed_at', 'reward', 'season_key' ]);
  const [tables] = await pool.query('SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()');
  for (const t of TABLES) assert.ok(tables.some((r) => r.t === t), t);
});

test('registers, logs in, stores saves with hero progress, and purges expired sessions', { skip }, async () => {
  const { account, token } = await repo.register('db_hero', 'correct horse');
  assert.equal((await repo.resolveSession(token)).account.id, account.id);
  await assert.rejects(repo.register('DB_HERO', 'correct horse'), { status: 409 });
  await assert.rejects(repo.login('db_hero', 'wrong pass!'), { status: 401 });

  const state = { log: { id: 'hero-db', hero: { name: 'Erdrick', level: 5, exp: 110 }, party: { gold: 1, inventory: [] } } };
  await repo.putSave(account.id, 1, state, { name: 'Erdrick', lvl: 5, cls: 'WARRIOR' }, { id: 'hero-db', level: 5, exp: 110.5 });
  const slots = await repo.listSaves(account.id);
  assert.deepEqual([ slots[1].name, slots[1].lvl, slots[1].cls ], [ 'Erdrick', 5, 'WARRIOR' ]);
  assert.deepEqual(await repo.getSave(account.id, 1), state);
  const hero = await repo.getHeroProgress(account.id, 'hero-db');
  assert.deepEqual([ hero.level, hero.exp ], [ 5, 110.5 ]);
  assert.equal(await repo.getHeroProgress(account.id, 'nobody'), undefined);

  await pool.execute('UPDATE sessions SET expires_at = 1 WHERE account_id = ?', [ account.id ]);
  assert.equal(await repo.resolveSession(token), undefined);
  assert.equal(await repo.purgeExpiredSessions(), 1);
});

test('changes account passwords and rotates all active sessions', { skip }, async () => {
  const { account, token } = await repo.register('password_db', 'correct horse');
  const changed = await repo.changePassword(account.id, 'correct horse', 'new secure password');
  assert.match(changed.token, /^[0-9a-f]{64}$/);
  assert.notEqual(changed.token, token);
  assert.equal(await repo.resolveSession(token), undefined);
  assert.equal((await repo.resolveSession(changed.token)).account.id, account.id);
  await assert.rejects(repo.changePassword(account.id, 'wrong password', 'another secure password'), { status: 401 });
  await assert.rejects(repo.changePassword(account.id, 'new secure password', 'short'), { status: 400 });
  await assert.rejects(repo.login('password_db', 'correct horse'), { status: 401 });
  assert.equal((await repo.login('password_db', 'new secure password')).account.id, account.id);
});

test('serializes concurrent password changes so only one old-password request succeeds', { skip }, async () => {
  const { account, token } = await repo.register('password_race', 'correct horse');
  const results = await Promise.allSettled([
    repo.changePassword(account.id, 'correct horse', 'first new password'),
    repo.changePassword(account.id, 'correct horse', 'second new password'),
  ]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.filter(result => result.status === 'rejected').length, 1);
  assert.equal(await repo.resolveSession(token), undefined);
  const first = await repo.login('password_race', 'first new password').then(() => true, () => false);
  const second = await repo.login('password_race', 'second new password').then(() => true, () => false);
  assert.equal(Number(first) + Number(second), 1);
});

test('keeps season progress and claims in one transaction per account', { skip }, async () => {
  const { account } = await repo.login('db_hero', 'correct horse');
  const uid = account.id, now = new Date('2026-12-06T10:00:00Z'), key = season.seasonOf(now).key;
  const objective = season.weeklyObjectives('2026-W49')[0];
  const report = { key, weekKey: '2026-W49', weekBaseline: {}, eventKey: '2026-12', eventBossKills: 1,
    progress: { kills: 300, eliteKills: 10, dungeons: 6, quests: 5, worldBosses: 3, raids: 1, trials: 2, crafts: 12, keystones: 2 } };
  const claim = (kind, id, progress) => repo.seasonTransaction(uid, key, async (v) => {
    if (progress) season.recordProgress(v, uid, progress, now);
    return season.claim(v, uid, kind, id, now);
  });
  assert.ok((await claim('weekly', objective)).unverified);
  assert.equal((await claim('weekly', objective, report)).duplicate, false);
  assert.equal((await claim('weekly', objective)).duplicate, true, 'the progress and the claim were both stored');
  assert.equal((await claim('chapter', '1')).reward.renown, 20);
  // two claims at once for the same thing: the account lock lets exactly one through
  const both = await Promise.all([ claim('chapter', '2'), claim('chapter', '2') ]);
  assert.deepEqual(both.map((r) => r.duplicate).sort(), [ false, true ]);

  const claims = await repo.listSeasonClaims(uid);
  assert.equal(Object.keys(claims).length, 3);
  assert.deepEqual(claims[`chapter:${key}:1`].reward, { currency: 10, renown: 20, gold: 200 });
  assert.equal(claims[`chapter:${key}:1`].season, key);
  const view = await repo.seasonTransaction(uid, key, async (v) => v);
  assert.deepEqual(season.scoresFor(view, uid, now), { renown: 60, journey: 2, pass: 12, bosses: 6 });

  // a failed transaction stores nothing
  await assert.rejects(repo.seasonTransaction(uid, key, async (v) => { season.claim(v, uid, 'chapter', '3', now); throw new Error('boom'); }));
  assert.equal(Object.keys(await repo.listSeasonClaims(uid)).length, 3);
});
