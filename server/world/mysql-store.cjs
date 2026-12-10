'use strict';

const DEFAULT_STATE = Object.freeze({
  level: 1, xp: 0, gold: 0, attack: 5, defense: 0, maxHp: 100, agility: 0,
  inventory: [], updatedAt: 0,
});
const clone = value => structuredClone(value);
const parseState = value => {
  const parsed = typeof value === 'string' ? JSON.parse(value) : value;
  return { ...DEFAULT_STATE, ...(parsed || {}), inventory: Array.isArray(parsed?.inventory) ? parsed.inventory : [] };
};

function createMySqlWorldStore({ host, port = 3306, database, user, password, ssl = false, allowPublicKeyRetrieval = false, pool } = {}) {
  if (!pool && (!host || !database || !user || !password)) {
    throw new Error('DB_HOST, DB_NAME, DB_USER and DB_PASSWORD are required by the world server.');
  }
  const mysql = pool ? null : require('mysql2/promise');
  const db = pool || mysql.createPool({
    host, port, database, user, password, waitForConnections: true,
    connectionLimit: 10, queueLimit: 100,
    ...(ssl ? { ssl: { rejectUnauthorized: true } } : {}),
    ...(allowPublicKeyRetrieval ? { authPlugins: { mysql_clear_password: () => () => Buffer.from(password + '\0') } } : {}),
  });

  async function readWith(conn, uid, lock = false) {
    const [rows] = await conn.execute(
      `SELECT state_json FROM world_player_state WHERE account_id = ? LIMIT 1${lock ? ' FOR UPDATE' : ''}`, [uid]);
    return rows[0] ? parseState(rows[0].state_json) : { ...DEFAULT_STATE, inventory: [] };
  }
  async function saveWith(conn, uid, state) {
    await conn.execute(
      `INSERT INTO world_player_state (account_id, state_json, updated_at) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE state_json = VALUES(state_json), updated_at = VALUES(updated_at)`,
      [uid, JSON.stringify(state), Date.now()]);
  }
  async function readOrSeedWith(conn, uid) {
    const [rows] = await conn.execute(
      'SELECT state_json FROM world_player_state WHERE account_id = ? LIMIT 1 FOR UPDATE', [uid]);
    if (rows[0]) return parseState(rows[0].state_json);
    const [saved] = await conn.execute(
      'SELECT character_level FROM cloud_saves WHERE account_id = ? ORDER BY saved_at DESC LIMIT 1', [uid]);
    const state = { ...DEFAULT_STATE, inventory: [] };
    if (saved[0]) state.level = Math.max(1, Math.min(720, Number(saved[0].character_level) || 1));
    await saveWith(conn, uid, state);
    return state;
  }
  async function transaction(uid, fn) {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      const [accounts] = await conn.execute('SELECT id FROM accounts WHERE id = ? FOR UPDATE', [uid]);
      if (!accounts.length) throw Object.assign(new Error('Authenticated account no longer exists.'), { status: 401 });
      const draft = await readOrSeedWith(conn, uid);
      const result = await fn(draft);
      draft.updatedAt = Date.now();
      await saveWith(conn, uid, draft);
      await conn.commit();
      return { result, state: clone(draft) };
    } catch (error) {
      await conn.rollback().catch(() => {});
      throw error;
    } finally { conn.release(); }
  }
  return {
    async initialize() {
      await db.query(`CREATE TABLE IF NOT EXISTS world_player_state (
        account_id CHAR(36) NOT NULL PRIMARY KEY,
        state_json JSON NOT NULL,
        updated_at BIGINT UNSIGNED NOT NULL,
        CONSTRAINT world_player_state_account_fk FOREIGN KEY (account_id)
          REFERENCES accounts (id) ON DELETE CASCADE
      ) ENGINE=InnoDB`);
    },
    async read(uid) {
      // Read and first-join seeding share the same account lock, so concurrent joins cannot
      // observe different defaults or overwrite a newer transaction.
      const out = await transaction(uid, state => state);
      return out.state;
    },
    transaction,
    async tradeTransaction(accountIds, fn) {
      const ids = [...new Set(accountIds)].sort();
      if (ids.length < 2 || ids.length !== accountIds.length) throw new Error('Trade requires distinct account IDs.');
      const conn = await db.getConnection();
      try {
        await conn.beginTransaction();
        const placeholders = ids.map(() => '?').join(',');
        const [accounts] = await conn.execute(
          `SELECT id FROM accounts WHERE id IN (${placeholders}) ORDER BY id FOR UPDATE`, ids);
        if (accounts.length !== ids.length) throw Object.assign(new Error('A trade account no longer exists.'), { status: 404 });
        const drafts = new Map();
        for (const uid of ids) drafts.set(uid, await readOrSeedWith(conn, uid));
        const result = await fn(drafts);
        for (const uid of ids) {
          const state = drafts.get(uid);
          state.updatedAt = Date.now();
          await saveWith(conn, uid, state);
        }
        await conn.commit();
        return { result, states: new Map([...drafts].map(([uid, state]) => [uid, clone(state)])) };
      } catch (error) {
        await conn.rollback().catch(() => {});
        throw error;
      } finally { conn.release(); }
    },
    close() { return db.end(); },
  };
}

module.exports = { createMySqlWorldStore, DEFAULT_STATE };
