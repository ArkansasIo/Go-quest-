'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { promisify } = require('node:util');

const scrypt = promisify(crypto.scrypt);
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const DUMMY_SALT = Buffer.alloc(16, 0x5a);
const DUMMY_HASH = Buffer.alloc(64);

const publicAccount = row => ({
  id: row.id,
  name: row.username,
  created: Number(row.created_at),
});

const tokenDigest = token => crypto.createHash('sha256').update(token).digest();

const validName = name => typeof name === 'string' && /^[A-Za-z0-9_]{3,16}$/.test(name);
const validPassword = password => typeof password === 'string' && password.length >= 8 && password.length <= 72;
const validSlot = slot => Number.isInteger(slot) && slot >= 0 && slot <= 2;

const schemaStatements = () => fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8')
  .split(/;\s*(?:\r?\n|$)/)
  .map(statement => statement.trim())
  .filter(Boolean);

// Columns added after a table first shipped: CREATE TABLE IF NOT EXISTS leaves older tables as they were.
const ADDED_COLUMNS = [
  ['season_claims', 'season_key', 'VARCHAR(32) NULL'],
  ['season_claims', 'reward', 'JSON NULL'],
];

const parseJson = value => (typeof value === 'string' ? JSON.parse(value) : value);

function createRepository(pool) {
  /** Runs fn(connection) in a transaction; rolls back if it throws. */
  async function transaction(fn) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const result = await fn(conn);
      await conn.commit();
      return result;
    } catch (error) {
      try { await conn.rollback(); } catch { /* the connection may be gone */ }
      throw error;
    } finally {
      conn.release();
    }
  }

  return {
    async migrate() {
      for (const statement of schemaStatements()) await pool.query(statement);
      for (const [table, column, type] of ADDED_COLUMNS) {
        const [rows] = await pool.execute(
          'SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
          [table, column],
        );
        if (Number(rows[0].n) === 0) await pool.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
      }
    },

    /** Deletes expired sessions; returns how many. */
    async purgeExpiredSessions(now = Date.now()) {
      const [result] = await pool.execute('DELETE FROM sessions WHERE expires_at <= ?', [now]);
      return result.affectedRows;
    },

    async countAccounts() {
      const [rows] = await pool.query('SELECT COUNT(*) AS count FROM accounts');
      return Number(rows[0].count);
    },

    async register(username, password) {
      if (!validName(username)) throw Object.assign(new Error('Username: 3-16 letters, digits or _.'),
        { status: 400 });
      if (!validPassword(password)) throw Object.assign(new Error('Password: 8-72 characters.'),
        { status: 400 });
      const id = crypto.randomUUID();
      const name = username.trim();
      const salt = crypto.randomBytes(16);
      const hash = await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 });
      const created = Date.now();
      try {
        await pool.execute(
          'INSERT INTO accounts (id, username, username_norm, password_salt, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          [id, name, name.toLowerCase(), salt, hash, created],
        );
      } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') throw Object.assign(new Error('That name is already taken.'), { status: 409 });
        throw error;
      }
      const account = { id, name, created };
      return { account, token: await this.createSession(id) };
    },

    async login(username, password) {
      const name = typeof username === 'string' ? username.trim() : '';
      const [rows] = await pool.execute(
        'SELECT id, username, password_salt, password_hash, created_at FROM accounts WHERE username_norm = ? LIMIT 1',
        [name.toLowerCase()],
      );
      const row = rows[0];
      const salt = row ? row.password_salt : DUMMY_SALT;
      const expected = row ? row.password_hash : DUMMY_HASH;
      const actual = await scrypt(typeof password === 'string' ? password : '', salt, 64, { N: 16384, r: 8, p: 1 });
      if (!row || !crypto.timingSafeEqual(actual, expected) || !validPassword(password)) {
        throw Object.assign(new Error('Username or password is incorrect.'), { status: 401 });
      }
      return { account: publicAccount(row), token: await this.createSession(row.id) };
    },

    async changePassword(accountId, currentPassword, newPassword) {
      if (!validPassword(newPassword)) throw Object.assign(new Error('Password: 8-72 characters.'), { status: 400 });
      const token = crypto.randomBytes(32).toString('hex');
      await transaction(async conn => {
        // Lock and re-read the account before validating. Two concurrent password changes
        // cannot both succeed using the same old password and return competing sessions.
        const [rows] = await conn.execute(
          'SELECT password_salt, password_hash FROM accounts WHERE id = ? LIMIT 1 FOR UPDATE',
          [accountId],
        );
        const row = rows[0];
        if (!row) throw Object.assign(new Error('Account not found.'), { status: 404 });
        const actual = await scrypt(typeof currentPassword === 'string' ? currentPassword : '', row.password_salt, 64, { N: 16384, r: 8, p: 1 });
        if (!crypto.timingSafeEqual(actual, row.password_hash)) {
          throw Object.assign(new Error('Current password is incorrect. It may have changed; sign in again.'), { status: 401 });
        }
        const salt = crypto.randomBytes(16);
        const hash = await scrypt(newPassword, salt, 64, { N: 16384, r: 8, p: 1 });
        await conn.execute('UPDATE accounts SET password_salt = ?, password_hash = ? WHERE id = ?', [salt, hash, accountId]);
        await conn.execute('DELETE FROM sessions WHERE account_id = ?', [accountId]);
        await conn.execute('INSERT INTO sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)',
          [tokenDigest(token), accountId, Date.now() + SESSION_MS]);
      });
      return { token };
    },

    async createSession(accountId) {
      const token = crypto.randomBytes(32).toString('hex');
      await pool.execute(
        'INSERT INTO sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)',
        [tokenDigest(token), accountId, Date.now() + SESSION_MS],
      );
      return token;
    },

    async resolveSession(token) {
      if (typeof token !== 'string' || !/^[a-f0-9]{64}$/i.test(token)) return undefined;
      const [rows] = await pool.execute(
        `SELECT a.id, a.username, a.created_at
         FROM sessions s JOIN accounts a ON a.id = s.account_id
         WHERE s.token_hash = ? AND s.expires_at > ? LIMIT 1`,
        [tokenDigest(token), Date.now()],
      );
      if (!rows[0]) return undefined;
      return { token, account: publicAccount(rows[0]) };
    },

    async logout(token) {
      if (typeof token === 'string' && /^[a-f0-9]{64}$/i.test(token)) {
        await pool.execute('DELETE FROM sessions WHERE token_hash = ?', [tokenDigest(token)]);
      }
    },

    async listSaves(accountId) {
      const [rows] = await pool.execute(
        `SELECT slot, saved_at, character_name, character_level, character_class
         FROM cloud_saves WHERE account_id = ? ORDER BY slot`,
        [accountId],
      );
      const slots = [null, null, null];
      for (const row of rows) {
        slots[row.slot] = {
          slot: row.slot, saved: Number(row.saved_at), name: row.character_name,
          lvl: row.character_level, cls: row.character_class,
        };
      }
      return slots;
    },

    async getSave(accountId, slot) {
      if (!validSlot(slot)) return undefined;
      const [rows] = await pool.execute(
        'SELECT payload FROM cloud_saves WHERE account_id = ? AND slot = ? LIMIT 1',
        [accountId, slot],
      );
      const payload = rows[0]?.payload;
      return typeof payload === 'string' ? JSON.parse(payload) : payload;
    },

    /** The last accepted cloud save of a hero: { level, exp, at }, or undefined. */
    async getHeroProgress(accountId, heroId) {
      const [rows] = await pool.execute(
        'SELECT hero_level, hero_exp, updated_at FROM hero_progress WHERE account_id = ? AND hero_id = ? LIMIT 1',
        [accountId, String(heroId)],
      );
      return rows[0] ? { level: rows[0].hero_level, exp: Number(rows[0].hero_exp), at: Number(rows[0].updated_at) } : undefined;
    },

    /**
     * Stores a cloud save. `meta` ({ name, lvl, cls }) is what the slot list shows and `hero`
     * ({ id, level, exp }) updates the hero's progress record, both in one transaction. Without
     * `meta`, the slot list falls back to the save's summary fields.
     */
    async putSave(accountId, slot, state, meta, hero) {
      if (!validSlot(slot)) throw Object.assign(new Error('Save slot must be 0, 1 or 2.'), { status: 400 });
      const payload = JSON.stringify(state);
      if (Buffer.byteLength(payload, 'utf8') > 1024 * 1024) {
        throw Object.assign(new Error('Cloud save is too large.'), { status: 413 });
      }
      const name = String(meta ? meta.name : typeof state?.name === 'string' ? state.name : '').slice(0, 12);
      const cls = String(meta ? meta.cls : typeof state?.cls === 'string' ? state.cls : 'HERO').slice(0, 16);
      const rawLevel = meta ? meta.lvl : state?.lvl;
      const level = Number.isInteger(rawLevel) ? Math.max(0, Math.min(720, rawLevel)) : 1;
      const saved = Date.now();
      await transaction(async conn => {
        await conn.execute(
          `INSERT INTO cloud_saves
           (account_id, slot, saved_at, character_name, character_level, character_class, payload)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE saved_at = VALUES(saved_at), character_name = VALUES(character_name),
             character_level = VALUES(character_level), character_class = VALUES(character_class), payload = VALUES(payload)`,
          [accountId, slot, saved, name, level, cls, payload],
        );
        if (hero) {
          await conn.execute(
            `INSERT INTO hero_progress (account_id, hero_id, hero_level, hero_exp, updated_at) VALUES (?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE hero_level = VALUES(hero_level), hero_exp = VALUES(hero_exp), updated_at = VALUES(updated_at)`,
            [accountId, String(hero.id).slice(0, 64), hero.level, hero.exp, saved],
          );
        }
      });
      return saved;
    },

    async deleteSave(accountId, slot) {
      if (!validSlot(slot)) throw Object.assign(new Error('Save slot must be 0, 1 or 2.'), { status: 400 });
      await pool.execute('DELETE FROM cloud_saves WHERE account_id = ? AND slot = ?', [accountId, slot]);
    },

    // ---------------------------------------------------------------- seasons

    /** Every season claim of an account, as season.cjs keeps them: { [claimKey]: { at, season, reward } }. */
    async listSeasonClaims(accountId) {
      const [rows] = await pool.execute(
        'SELECT claim_key, claimed_at, season_key, reward FROM season_claims WHERE account_id = ?',
        [accountId],
      );
      return Object.fromEntries(rows.map(row => [row.claim_key, {
        at: Number(row.claimed_at), ...(row.season_key ? { season: row.season_key } : {}), ...(row.reward ? { reward: parseJson(row.reward) } : {}),
      }]));
    },

    /**
     * Season work for one account, serialized per account. Loads the account's claims and its season
     * progress into a view shaped like the realm server's db ({ seasonClaims, seasonProgress }), runs
     * fn(view), then stores the progress and any claims fn added, in one transaction. Returns fn's result.
     */
    async seasonTransaction(accountId, seasonKey, fn) {
      return transaction(async conn => {
        // lock the account row so two requests for one account cannot interleave
        await conn.execute('SELECT id FROM accounts WHERE id = ? FOR UPDATE', [accountId]);
        const [claimRows] = await conn.execute(
          'SELECT claim_key, claimed_at, season_key, reward FROM season_claims WHERE account_id = ?', [accountId]);
        const claims = Object.fromEntries(claimRows.map(row => [row.claim_key, {
          at: Number(row.claimed_at), ...(row.season_key ? { season: row.season_key } : {}), ...(row.reward ? { reward: parseJson(row.reward) } : {}),
        }]));
        const known = new Set(Object.keys(claims));
        const [progressRows] = await conn.execute(
          'SELECT data FROM season_progress WHERE season_key = ? AND account_id = ? LIMIT 1', [seasonKey, accountId]);
        const view = { seasonClaims: { [accountId]: claims }, seasonProgress: { [seasonKey]: {} } };
        if (progressRows[0]) view.seasonProgress[seasonKey][accountId] = parseJson(progressRows[0].data);
        const before = JSON.stringify(view.seasonProgress[seasonKey][accountId] ?? null);

        const result = await fn(view);

        const progress = view.seasonProgress[seasonKey]?.[accountId];
        if (progress && JSON.stringify(progress) !== before) {
          await conn.execute(
            `INSERT INTO season_progress (season_key, account_id, data, updated_at) VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE data = VALUES(data), updated_at = VALUES(updated_at)`,
            [seasonKey, accountId, JSON.stringify(progress), Date.now()],
          );
        }
        for (const [key, claim] of Object.entries(view.seasonClaims[accountId] || {})) {
          if (known.has(key)) continue;
          await conn.execute(
            'INSERT INTO season_claims (account_id, claim_key, claimed_at, season_key, reward) VALUES (?, ?, ?, ?, ?)',
            [accountId, key, claim.at, claim.season ?? null, claim.reward ? JSON.stringify(claim.reward) : null],
          );
        }
        return result;
      });
    },

    /** Records a claim once. Returns { duplicate, claimedAt }. */
    async claimSeason(accountId, claimKey, at) {
      const [result] = await pool.execute(
        'INSERT IGNORE INTO season_claims (account_id, claim_key, claimed_at) VALUES (?, ?, ?)',
        [accountId, claimKey, at],
      );
      if (result.affectedRows === 1) return { duplicate: false, claimedAt: at };
      const [rows] = await pool.execute(
        'SELECT claimed_at FROM season_claims WHERE account_id = ? AND claim_key = ? LIMIT 1',
        [accountId, claimKey],
      );
      return { duplicate: true, claimedAt: Number(rows[0]?.claimed_at ?? at) };
    },

    /** Every entry on a season's board, as season.cjs expects: { [accountId]: { name, scores, at } }. */
    async listSeasonScores(seasonKey) {
      const [rows] = await pool.execute(
        'SELECT account_id, display_name, scores, scored_at FROM season_scores WHERE season_key = ?',
        [seasonKey],
      );
      const parse = value => (typeof value === 'string' ? JSON.parse(value) : value) || {};
      return Object.fromEntries(rows.map(row => [row.account_id, { name: row.display_name, scores: parse(row.scores), at: parse(row.scored_at) }]));
    },

    async putSeasonScore(seasonKey, accountId, entry) {
      await pool.execute(
        `INSERT INTO season_scores (season_key, account_id, display_name, scores, scored_at) VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), scores = VALUES(scores), scored_at = VALUES(scored_at)`,
        [seasonKey, accountId, String(entry.name).slice(0, 16), JSON.stringify(entry.scores), JSON.stringify(entry.at)],
      );
    },

    /** Accounts hidden from the rankings: { [accountId]: true }. */
    async listSeasonHidden() {
      const [rows] = await pool.query('SELECT account_id FROM season_hidden');
      return Object.fromEntries(rows.map(row => [row.account_id, true]));
    },

    async setSeasonHidden(accountId, hidden) {
      if (hidden) {
        await pool.execute('INSERT IGNORE INTO season_hidden (account_id) VALUES (?)', [accountId]);
      } else {
        await pool.execute('DELETE FROM season_hidden WHERE account_id = ?', [accountId]);
      }
      return hidden;
    },

    close() {
      return pool.end();
    },
  };
}

module.exports = { createRepository, validName, validPassword, validSlot };
