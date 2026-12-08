// Server-side checks for what the client sends the realm server (docs/REMAINING_CONTENT_INTEGRATION_BACKLOG.md,
// priorities 0 and 3).
//
// The realm server runs no combat, so it cannot prove a hero earned a level. What it can do, and
// does here, is refuse saves that break the game's own rules, refuse progress faster than the game
// allows between two uploads of the same hero, and make every economic write replay-safe:
//
//   validateSave()        shape, level/XP curve, gold range, bag sizes, and a level-gain limit
//   createIdempotency()   Idempotency-Key handling: a retried request gets the first answer again
//   sanitizeListingItem() bounded, plain-data auction items
'use strict';

// must match src/app/dw/systems/progression.ts
const CLASSIC_XP = [
  0, 7, 23, 47, 110, 220, 450, 800, 1300, 2000,
  2900, 4000, 5500, 7500, 10000, 13000, 16000, 19000, 22000, 26000,
  30000, 34000, 38000, 42000, 46000, 50000, 54000, 58000, 62000, 65535,
];
const CLASSIC_MAX_LEVEL = 30, MAX_LEVEL = 720, PARAGON_XP_BASE = 1500, PARAGON_XP_GROWTH = 12;
// The game caps gold at 999,999 when it pays through Extended.addGold, but several rewards add to
// party.gold directly, so honest saves can go past it. A billion is past anything play can reach.
const MAX_GOLD = 1e9;
const MAX_INVENTORY = 200, MAX_ARMORY = 2000, MAX_STAT = 1e7;

/** Experience needed to reach a level (1-720), as in progression.ts. */
function xpForLevel(level) {
  if (level <= 1) return 0;
  if (level <= CLASSIC_MAX_LEVEL) return CLASSIC_XP[level - 1];
  const rank = Math.min(level, MAX_LEVEL) - CLASSIC_MAX_LEVEL;
  return CLASSIC_XP[CLASSIC_MAX_LEVEL - 1] + rank * PARAGON_XP_BASE + rank * rank * PARAGON_XP_GROWTH;
}
const MAX_XP = xpForLevel(MAX_LEVEL) * 4; // XP keeps counting past 720; anything beyond this is not from play

/** Levels a hero may gain between two uploads: a few at once, plus one a minute of real time. */
const LEVEL_BURST = 5, LEVELS_PER_MINUTE = 1;
const allowedLevelGain = (ms) => LEVEL_BURST + Math.floor(Math.max(0, ms) / 60000) * LEVELS_PER_MINUTE;

const isInt = (v) => Number.isInteger(v);
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const fail = (reason, error) => ({ ok: false, reason, error });

/**
 * Checks a cloud save against the game's rules.
 *   state     what the client uploaded: { log: AdventureLog, ... }
 *   previous  the last accepted upload of the same hero (log.id) for this account: { level, exp, at }
 * Returns { ok: true, meta, hero } or { ok: false, reason, error }. The slot list shows `meta`,
 * which is read from the save itself, not from the client's summary fields.
 */
function validateSave(state, previous, now = Date.now()) {
  if (!isPlainObject(state) || !isPlainObject(state.log)) return fail('shape', 'Not a Lanterns of Aelmoor save.');
  const log = state.log, hero = log.hero, party = log.party;
  if (typeof log.id !== 'string' || !/^[\w-]{1,64}$/.test(log.id)) return fail('shape', 'The save has no valid hero id.');
  if (!isPlainObject(hero) || typeof hero.name !== 'string' || !hero.name.trim() || hero.name.length > 24) return fail('shape', 'The save has no valid hero name.');
  if (!isInt(hero.level) || hero.level < 1 || hero.level > MAX_LEVEL) return fail('level', `Hero level must be a whole number from 1 to ${MAX_LEVEL}.`);
  // XP bonuses can leave fractions, so XP need only be a finite number
  if (!Number.isFinite(hero.exp) || hero.exp < 0 || hero.exp > MAX_XP) return fail('xp', 'Hero experience is out of range.');
  if (hero.exp < xpForLevel(hero.level)) return fail('xp', `Level ${hero.level} needs ${xpForLevel(hero.level)} experience; the save has ${hero.exp}.`);
  for (const k of ['hp', 'mp', 'maxHp', 'maxMp', 'strength', 'agility']) {
    if (hero[k] !== undefined && !(Number.isFinite(hero[k]) && hero[k] >= 0 && hero[k] <= MAX_STAT)) return fail('stats', `Hero ${k} is out of range.`);
  }
  if (!isPlainObject(party)) return fail('shape', 'The save has no party.');
  if (!Number.isFinite(party.gold) || party.gold < 0 || party.gold > MAX_GOLD) return fail('gold', `Gold must be from 0 to ${MAX_GOLD}.`);
  if (!Array.isArray(party.inventory) || party.inventory.length > MAX_INVENTORY || !party.inventory.every((i) => typeof i === 'string' && i.length <= 40)) return fail('inventory', 'The item bag is not valid.');
  if (party.armory !== undefined && (!Array.isArray(party.armory) || party.armory.length > MAX_ARMORY)) return fail('inventory', 'The armory is not valid.');

  if (previous && hero.level > previous.level) {
    const gain = hero.level - previous.level, allowed = allowedLevelGain(now - previous.at);
    if (gain > allowed) return fail('rate', `This hero gained ${gain} levels since the last upload; at most ${allowed} are possible in that time.`);
  }
  const job = log.ext && typeof log.ext.job === 'string' ? log.ext.job : (typeof state.cls === 'string' ? state.cls : 'HERO');
  return {
    ok: true,
    hero: { id: log.id, level: hero.level, exp: hero.exp, gold: party.gold },
    meta: { name: hero.name.slice(0, 12), lvl: hero.level, cls: job.toUpperCase().replace(/[^A-Z0-9_ ]/g, '').slice(0, 16) || 'HERO' },
  };
}

// ---------------------------------------------------------------- idempotency
const KEY_RE = /^[A-Za-z0-9_-]{8,64}$/;
const KEY_TTL = 24 * 3600e3, MAX_KEYS_PER_ACCOUNT = 500;

/**
 * Idempotency-Key handling over a store object (kept in realm.json). A key is tied to one account
 * and one route. begin() answers:
 *   { replay: { status, body } }   the same request already finished; send this again
 *   { conflict: message }          the key is in use (still running, or for another route)
 *   { error: message }             the key is malformed
 *   { finish(status, body), abandon() }  new request; finish remembers the answer, abandon forgets
 *                                  the key if no answer was remembered (so it can be used again)
 * Answers of 500 and above are not remembered, so a retry runs again.
 */
function createIdempotency(store, now = () => Date.now()) {
  function prune(mine) {
    const t = now(), keys = Object.keys(mine);
    for (const k of keys) if (t - mine[k].at > KEY_TTL) delete mine[k];
    const left = Object.keys(mine);
    if (left.length > MAX_KEYS_PER_ACCOUNT) left.sort((a, b) => mine[a].at - mine[b].at).slice(0, left.length - MAX_KEYS_PER_ACCOUNT).forEach((k) => delete mine[k]);
  }
  function begin(uid, key, route) {
    if (!KEY_RE.test(key)) return { error: 'Idempotency-Key must be 8-64 letters, digits, - or _.' };
    const mine = Object.hasOwn(store, uid) ? store[uid] : (store[uid] = {});
    prune(mine);
    const seen = Object.hasOwn(mine, key) ? mine[key] : undefined;
    if (seen) {
      if (seen.route !== route) return { conflict: 'That Idempotency-Key was already used for another request.' };
      if (seen.pending) return { conflict: 'A request with that Idempotency-Key is still being processed.' };
      return { replay: { status: seen.status, body: seen.body } };
    }
    mine[key] = { route, pending: true, at: now() };
    return {
      finish(status, body) {
        if (status >= 500) delete mine[key];
        else mine[key] = { route, status, body, at: now() };
      },
      abandon() {
        if (Object.hasOwn(mine, key) && mine[key].pending) delete mine[key];
      },
    };
  }
  /** Forgets expired keys for every account (the scheduler runs this). Returns how many were removed. */
  function pruneAll() {
    let removed = 0;
    for (const uid of Object.keys(store)) {
      const before = Object.keys(store[uid]).length;
      prune(store[uid]);
      const after = Object.keys(store[uid]).length;
      removed += before - after;
      if (!after) delete store[uid];
    }
    return removed;
  }
  return { begin, pruneAll };
}

// ---------------------------------------------------------------- auction items
const MAX_ITEM_BYTES = 2048, MAX_ITEM_KEYS = 32, MAX_ITEM_DEPTH = 3;

/** A listed item must be small plain data: no functions, prototypes, deep nesting or huge strings. */
function sanitizeListingItem(item) {
  if (!isPlainObject(item)) return { error: 'The item must be an object.' };
  let bytes; try { bytes = JSON.stringify(item).length; } catch (e) { return { error: 'The item is not plain data.' }; }
  if (bytes > MAX_ITEM_BYTES) return { error: `The item description is too large (over ${MAX_ITEM_BYTES} bytes).` };
  const check = (v, depth) => {
    if (v === null || typeof v === 'boolean' || typeof v === 'string') return true;
    if (typeof v === 'number') return Number.isFinite(v);
    if (depth >= MAX_ITEM_DEPTH || typeof v !== 'object') return false;
    const entries = Array.isArray(v) ? v.map((x, i) => [String(i), x]) : Object.entries(v);
    if (entries.length > MAX_ITEM_KEYS) return false;
    return entries.every(([k, x]) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype' && check(x, depth + 1));
  };
  if (!check(item, 0)) return { error: 'The item has unsupported or too deeply nested fields.' };
  const name = item.name ?? item.id;
  if (typeof name !== 'string' || !name.trim() || name.length > 40) return { error: 'The item needs a name or id of 1-40 characters.' };
  return { item: JSON.parse(JSON.stringify(item)) };
}

const STACK_ID_RE = /^[A-Za-z0-9 _'-]{1,40}$/;

module.exports = {
  MAX_GOLD, MAX_LEVEL, LEVEL_BURST, LEVELS_PER_MINUTE, STACK_ID_RE,
  xpForLevel, allowedLevelGain, validateSave, createIdempotency, sanitizeListingItem,
};
