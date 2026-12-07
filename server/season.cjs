// Seasonal schedule, claims and rankings for the realm server (docs/SEASONAL_SYSTEMS.md).
//
// The server owns the calendar (UTC season, ISO week, monthly event and their start/end times),
// the weekly objective rotation and the reward catalogue. Claims are idempotent per account,
// cycle and objective, so the same reward cannot be taken twice from two devices. Rankings use
// deterministic tie-breaks and can be hidden per account; the final standings are snapshotted
// when a season closes.
//
// Progress: the game reports its season counters with each claim or score update, and the server
// keeps its own copy. That copy only ever rises, and each counter is capped by how fast the game
// can earn it since the season (or week, or event month) began. Claims are checked against the
// server's copy, and ranking scores are worked out from it and from the claims the server
// recorded; scores the client sends are ignored. There is still no server-owned combat, so this
// bounds progress rather than proving it.
'use strict';

const SEASONS = [
  { id: 'emberfall', name: 'EMBERFALL', events: ['Forge Festival', 'Ashen Hunt', 'Kindling Night'] },
  { id: 'frostwake', name: 'FROSTWAKE', events: ['Thaw Fair', 'Frost Hunt', 'Long Night Vigil'] },
  { id: 'greentide', name: 'GREENTIDE', events: ['Bloom Day', 'Rootwalk', 'Harvest Moon'] },
  { id: 'suncrown', name: 'SUNCROWN', events: ['Sunfair', 'Storm Chase', 'Eclipse Eve'] },
];

// must match WEEKLY_POOL in src/app/dw/systems/seasons.ts (ids, objectives and targets)
const WEEKLY_DEFS = {
  w_kills: { objective: 'kills', target: 40 },
  w_elites: { objective: 'eliteKills', target: 5 },
  w_boss: { objective: 'worldBosses', target: 1 },
  w_craft: { objective: 'crafts', target: 5 },
  w_discover: { objective: 'dungeons', target: 1 },
  w_trial: { objective: 'trials', target: 1 },
  w_kills2: { objective: 'kills', target: 80 },
  w_key: { objective: 'keystones', target: 1 },
  w_raid: { objective: 'raids', target: 1 },
};
const WEEKLY_POOL = Object.keys(WEEKLY_DEFS);
const WEEKLY_REWARD = { currency: 5, renown: 15 };

// must match JOURNEY in src/app/dw/systems/seasons.ts
const JOURNEY = [
  { chapter: 1, objective: 'kills', target: 60, reward: { currency: 10, renown: 20, gold: 200 } },
  { chapter: 2, objective: 'eliteKills', target: 8, reward: { currency: 10, renown: 25, gold: 250 } },
  { chapter: 3, objective: 'dungeons', target: 2, reward: { currency: 12, renown: 30, gold: 300 } },
  { chapter: 4, objective: 'quests', target: 5, reward: { currency: 12, renown: 30, gold: 300 } },
  { chapter: 5, objective: 'worldBosses', target: 1, reward: { currency: 15, renown: 40, gold: 400 } },
  { chapter: 6, objective: 'raids', target: 1, reward: { currency: 15, renown: 40, gold: 500 } },
  { chapter: 7, objective: 'trials', target: 2, reward: { currency: 15, renown: 45, gold: 500 } },
  { chapter: 8, objective: 'crafts', target: 12, reward: { currency: 18, renown: 50, gold: 600 } },
  { chapter: 9, objective: 'keystones', target: 2, reward: { currency: 18, renown: 55, gold: 700 } },
  { chapter: 10, objective: 'kills', target: 250, reward: { currency: 20, renown: 60, gold: 800 } },
  { chapter: 11, objective: 'dungeons', target: 6, reward: { currency: 22, renown: 70, gold: 900 } },
  { chapter: 12, objective: 'worldBosses', target: 3, reward: { currency: 30, renown: 100, gold: 1500 } },
];

/**
 * How fast each counter can rise: `burst` at once plus one every `every` seconds. These are
 * generous on purpose (an honest player never meets them); they stop impossible numbers.
 */
const RATES = {
  kills: { burst: 40, every: 4 },
  eliteKills: { burst: 5, every: 30 },
  dungeons: { burst: 3, every: 60 },
  quests: { burst: 3, every: 3600 },
  worldBosses: { burst: 2, every: 180 },
  raids: { burst: 1, every: 300 },
  trials: { burst: 2, every: 180 },
  crafts: { burst: 20, every: 5 },
  keystones: { burst: 2, every: 120 },
};
const OBJECTIVES = Object.keys(RATES);
/** The most a counter can have reached `ms` after its cycle began. */
const ceilingFor = (objective, ms) => RATES[objective].burst + Math.floor(Math.max(0, ms) / 1000 / RATES[objective].every);
// must match recordSeasonProgress in seasons.ts: kills give 2 pass XP, everything else 15
const passXpOf = (progress) => OBJECTIVES.reduce((sum, o) => sum + (progress[o] || 0) * (o === 'kills' ? 2 : 15), 0);
const PASS_XP_PER_TIER = 100;

const CATEGORIES = ['renown', 'journey', 'pass', 'bosses'];
const SCORE_MAX = { renown: 100000, journey: 12, pass: 50, bosses: 10000 };
const PASS_TIERS = 50;

// same FNV-1a hash and mulberry32 generator as src/app/dw/systems/rng.ts, so both sides pick the
// same weekly objectives
const hashString = (str) => {
  let h = 0x811C9DC5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
};
const seededRng = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = a + 0x6D2B79F5 >>> 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
};

/** ISO 8601 week (weeks start Monday 00:00 UTC; week 1 holds the year's first Thursday). */
function isoWeek(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day); // the Thursday of this week decides its year
  const year = d.getUTCFullYear();
  const week = Math.ceil(((d - Date.UTC(year, 0, 1)) / 86400000 + 1) / 7);
  const start = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - ((date.getUTCDay() || 7) - 1) * 86400000;
  return { year, week, key: `${year}-W${String(week).padStart(2, '0')}`, start, end: start + 7 * 86400000 };
}

function seasonOf(date) {
  const q = Math.floor(date.getUTCMonth() / 3);
  const s = SEASONS[q];
  const year = date.getUTCFullYear();
  return { ...s, key: `Y${year}_${s.id}`, start: Date.UTC(year, q * 3, 1), end: Date.UTC(year, q * 3 + 3, 1) };
}

function eventOf(date) {
  const year = date.getUTCFullYear(), month = date.getUTCMonth();
  return { name: seasonOf(date).events[month % 3], key: `${year}-${month + 1}`, start: Date.UTC(year, month, 1), end: Date.UTC(year, month + 1, 1) };
}

function weeklyObjectives(weekKey) {
  const rng = seededRng(hashString(weekKey));
  const pool = WEEKLY_POOL.slice(), picked = [];
  for (let i = 0; i < 3; i++) picked.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return picked;
}

/** Everything a client needs about the current cycles, from the server's clock. */
function schedule(now = new Date()) {
  const season = seasonOf(now), week = isoWeek(now), event = eventOf(now);
  return {
    serverTime: now.getTime(),
    season: { id: season.id, name: season.name, key: season.key, start: season.start, end: season.end },
    week: { key: week.key, start: week.start, end: week.end, objectives: weeklyObjectives(week.key) },
    event: { name: event.name, key: event.key, start: event.start, end: event.end },
    categories: CATEGORIES,
  };
}

const toInt = (v) => { const n = Math.floor(+v); return Number.isFinite(n) && n > 0 ? n : 0; };

/** The server's copy of an account's season progress (one per season, the best across devices). */
function progressOf(db, uid, now = new Date()) {
  const key = seasonOf(now).key;
  db.seasonProgress ||= {};
  const board = db.seasonProgress[key] ||= {};
  return board[uid] ||= { progress: {}, weekKey: null, week: {}, eventKey: null, eventBoss: 0, at: 0 };
}

/**
 * Takes a progress report from the game and folds it into the server's copy.
 *   report: { key, progress: { kills, ... }, weekKey, weekBaseline: { ... }, eventKey, eventBossKills }
 * Counters never go down, and each is capped by how fast it can rise since its cycle began.
 * Returns { ok, clamped: [objective...] } or { error }.
 */
function recordProgress(db, uid, report, now = new Date()) {
  if (!report || typeof report !== 'object' || Array.isArray(report)) return { error: 'Progress must be an object.' };
  const season = seasonOf(now), week = isoWeek(now), event = eventOf(now);
  if (report.key !== undefined && report.key !== season.key) return { error: `That progress is for season ${String(report.key).slice(0, 32)}, not ${season.key}.` };
  const mine = progressOf(db, uid, now), t = now.getTime(), clamped = new Set();
  const reported = report.progress && typeof report.progress === 'object' ? report.progress : {};
  for (const o of OBJECTIVES) {
    const want = toInt(reported[o]), cap = ceilingFor(o, t - season.start);
    if (want > cap) clamped.add(o);
    mine.progress[o] = Math.max(mine.progress[o] || 0, Math.min(want, cap));
  }
  // this week: what the game counted since the week began, capped by the time since Monday
  if (mine.weekKey !== week.key) { mine.weekKey = week.key; mine.week = {}; }
  if (report.weekKey === week.key) {
    const base = report.weekBaseline && typeof report.weekBaseline === 'object' ? report.weekBaseline : {};
    for (const o of OBJECTIVES) {
      const want = Math.max(0, toInt(reported[o]) - toInt(base[o])), cap = Math.min(ceilingFor(o, t - week.start), mine.progress[o] || 0);
      if (want > cap) clamped.add(o);
      mine.week[o] = Math.max(mine.week[o] || 0, Math.min(want, cap));
    }
  }
  // this month's event: world bosses defeated during it
  if (mine.eventKey !== event.key) { mine.eventKey = event.key; mine.eventBoss = 0; }
  if (report.eventKey === event.key) {
    const want = toInt(report.eventBossKills), cap = Math.min(ceilingFor('worldBosses', t - event.start), mine.progress.worldBosses || 0);
    if (want > cap) clamped.add('worldBosses');
    mine.eventBoss = Math.max(mine.eventBoss, Math.min(want, cap));
  }
  mine.at = t;
  return { ok: true, clamped: [...clamped] };
}

const claimsOf = (db, uid) => { db.seasonClaims ||= {}; return db.seasonClaims[uid] ||= {}; };
// older realms stored a claim as its time only
const claimRecord = (v) => typeof v === 'number' ? { at: v } : v;

/**
 * What the server would grant for a claim, checked against the calendar and the server's copy of
 * the account's progress. kind: weekly | event | pass | chapter.
 * Returns { cycle, reward } or { error } (bad request) or { unverified, needs } (not earned yet).
 */
function verifiedReward(db, uid, kind, id, now = new Date()) {
  const mine = progressOf(db, uid, now);
  const short = (objective, have, target) => ({ unverified: `The realm has ${have} of ${target} for that; play on, then claim again.`, needs: { objective, have, target } });
  if (kind === 'weekly') {
    const week = isoWeek(now);
    if (!weeklyObjectives(week.key).includes(id)) return { error: 'That is not one of this week\'s objectives.' };
    const def = WEEKLY_DEFS[id], have = mine.weekKey === week.key ? (mine.week[def.objective] || 0) : 0;
    if (have < def.target) return short(def.objective, have, def.target);
    return { cycle: week.key, reward: WEEKLY_REWARD };
  }
  if (kind === 'event') {
    const event = eventOf(now);
    if (id !== event.key) return { error: 'That event is not running.' };
    const have = mine.eventKey === event.key ? mine.eventBoss : 0;
    if (have < 1) return short('worldBosses', have, 1);
    return { cycle: event.key, reward: { currency: 15 } };
  }
  if (kind === 'pass') {
    const tier = Number(id);
    if (!Number.isInteger(tier) || tier < 1 || tier > PASS_TIERS) return { error: `Pass tiers run from 1 to ${PASS_TIERS}.` };
    const have = Math.min(PASS_TIERS, Math.floor(passXpOf(mine.progress) / PASS_XP_PER_TIER));
    if (have < tier) return short('passTier', have, tier);
    return { cycle: seasonOf(now).key, reward: { gold: 50 + tier * 20, currency: tier % 5 === 0 ? 10 : 2 } };
  }
  if (kind === 'chapter') {
    const n = Number(id), ch = JOURNEY.find((c) => c.chapter === n);
    if (!ch) return { error: `Journey chapters run from 1 to ${JOURNEY.length}.` };
    const season = seasonOf(now).key;
    if (n > 1 && !claimsOf(db, uid)[`chapter:${season}:${n - 1}`]) return { unverified: `Claim chapter ${n - 1} first.`, needs: { objective: 'chapter', have: n - 1, target: n } };
    const have = mine.progress[ch.objective] || 0;
    if (have < ch.target) return short(ch.objective, have, ch.target);
    return { cycle: season, reward: ch.reward };
  }
  return { error: 'Claim kind must be weekly, event, pass or chapter.' };
}

/**
 * Records a claim once. A claim already recorded answers `duplicate: true` before anything else is
 * checked, so a second device learns it was claimed. Returns { ok, duplicate, reward, claimedAt },
 * { error } or { unverified, needs }. Mutates db.
 */
function claim(db, uid, kind, id, now = new Date()) {
  id = String(id ?? '');
  const mine = claimsOf(db, uid);
  const cycle = kind === 'weekly' ? isoWeek(now).key : kind === 'event' ? eventOf(now).key : seasonOf(now).key;
  const key = `${kind}:${cycle}:${id}`;
  if (mine[key]) { const c = claimRecord(mine[key]); return { ok: true, duplicate: true, reward: c.reward, claimedAt: c.at }; }
  const r = verifiedReward(db, uid, kind, id, now);
  if (r.error || r.unverified) return r;
  mine[key] = { at: now.getTime(), season: seasonOf(now).key, kind, cycle: r.cycle, id, reward: r.reward };
  return { ok: true, duplicate: false, reward: r.reward, claimedAt: mine[key].at };
}

/** Every claim the account has made, newest first: for players and support. */
function history(db, uid, limit = 200) {
  return Object.entries(claimsOf(db, uid)).map(([key, v]) => {
    const c = claimRecord(v), [kind, cycle, ...rest] = key.split(':');
    return { kind, cycle, id: rest.join(':'), at: c.at, reward: c.reward || null };
  }).sort((a, b) => b.at - a.at).slice(0, limit);
}

/** The account's season scores, worked out by the server from its claims and its copy of progress. */
function scoresFor(db, uid, now = new Date()) {
  const season = seasonOf(now).key, mine = progressOf(db, uid, now);
  let renown = 0, journey = 0;
  for (const [key, v] of Object.entries(claimsOf(db, uid))) {
    const c = claimRecord(v), kind = key.split(':')[0];
    const inSeason = c.season ? c.season === season : seasonOf(new Date(c.at)).key === season;
    if (!inSeason) continue;
    if (kind === 'weekly') renown += WEEKLY_REWARD.renown;
    if (kind === 'chapter') { journey++; renown += (c.reward && c.reward.renown) || 0; }
  }
  const p = mine.progress;
  return {
    renown: Math.min(SCORE_MAX.renown, renown),
    journey: Math.min(SCORE_MAX.journey, journey),
    pass: Math.min(SCORE_MAX.pass, Math.floor(passXpOf(p) / PASS_XP_PER_TIER)),
    bosses: Math.min(SCORE_MAX.bosses, (p.worldBosses || 0) + (p.raids || 0) + (p.trials || 0)),
  };
}

/** Puts the server's scores for an account on this season's board. The time a score last rose breaks ties. */
function refreshScores(db, uid, name, now = new Date()) {
  const key = seasonOf(now).key, scores = scoresFor(db, uid, now);
  db.seasonScores ||= {};
  const board = db.seasonScores[key] ||= {};
  const entry = board[uid] ||= { name, scores: {}, at: {} };
  entry.name = name;
  for (const cat of CATEGORIES) {
    if (scores[cat] > (entry.scores[cat] ?? -1)) { entry.scores[cat] = scores[cat]; entry.at[cat] = now.getTime(); }
  }
  return { ok: true, season: key, scores };
}

/**
 * The catalogue reward for a claim, checked against the calendar only (no progress check). The
 * MySQL service (server/mysql/api.cjs) still uses this; it has no progress records yet.
 */
function rewardFor(kind, id, now = new Date()) {
  if (kind === 'weekly') {
    const week = isoWeek(now);
    if (!weeklyObjectives(week.key).includes(id)) return { error: 'That is not one of this week\'s objectives.' };
    return { cycle: week.key, reward: WEEKLY_REWARD };
  }
  if (kind === 'event') {
    const event = eventOf(now);
    if (id !== event.key) return { error: 'That event is not running.' };
    return { cycle: event.key, reward: { currency: 15 } };
  }
  if (kind === 'pass') {
    const tier = Number(id);
    if (!Number.isInteger(tier) || tier < 1 || tier > PASS_TIERS) return { error: `Pass tiers run from 1 to ${PASS_TIERS}.` };
    return { cycle: seasonOf(now).key, reward: { gold: 50 + tier * 20, currency: tier % 5 === 0 ? 10 : 2 } };
  }
  return { error: 'Claim kind must be weekly, event or pass.' };
}

/** Client-sent scores, bounded per category (MySQL service only; the realm server uses refreshScores). */
function submitScores(db, uid, name, scores, now = new Date()) {
  if (!scores || typeof scores !== 'object' || Array.isArray(scores)) return { error: 'Scores must be an object.' };
  const key = seasonOf(now).key;
  db.seasonScores ||= {};
  const board = db.seasonScores[key] ||= {};
  const entry = board[uid] ||= { name, scores: {}, at: {} };
  entry.name = name;
  for (const cat of CATEGORIES) {
    const n = Math.floor(+scores[cat]);
    if (!Number.isFinite(n)) continue;
    const v = Math.max(0, Math.min(SCORE_MAX[cat], n));
    if (v > (entry.scores[cat] ?? -1)) { entry.scores[cat] = v; entry.at[cat] = now.getTime(); }
  }
  return { ok: true, season: key };
}

/** A ranking: score high to low, then who got there first, then account id. Hidden accounts are left out. */
function rankings(db, category, seasonKey, uid) {
  if (!CATEGORIES.includes(category)) return { error: `Category must be one of ${CATEGORIES.join(', ')}.` };
  const board = (db.seasonScores || {})[seasonKey] || {};
  const hidden = db.seasonHidden || {};
  const rows = Object.entries(board)
    .filter(([id, e]) => !hidden[id] && typeof e.scores[category] === 'number')
    .map(([id, e]) => ({ id, name: e.name, score: e.scores[category], at: e.at[category] ?? 0 }))
    .sort((a, b) => b.score - a.score || a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const top = rows.slice(0, 50).map((r, i) => ({ rank: i + 1, name: r.name, score: r.score }));
  const myIndex = rows.findIndex((r) => r.id === uid);
  return { category, season: seasonKey, top, you: myIndex >= 0 ? { rank: myIndex + 1, score: rows[myIndex].score } : undefined, hidden: !!hidden[uid] };
}

/** Freezes the standings of seasons that have ended (once each). Mutates db. */
function snapshotClosedSeasons(db, now = new Date()) {
  const current = seasonOf(now).key;
  db.seasonSnapshots ||= {};
  let made = 0;
  for (const key of Object.keys(db.seasonScores || {})) {
    if (key === current || db.seasonSnapshots[key]) continue;
    db.seasonSnapshots[key] = { at: now.getTime(), standings: Object.fromEntries(CATEGORIES.map((c) => [c, rankings(db, c, key).top])) };
    made++;
  }
  return made;
}

module.exports = {
  CATEGORIES, WEEKLY_POOL, WEEKLY_DEFS, JOURNEY, RATES, isoWeek, seasonOf, eventOf, weeklyObjectives, schedule, ceilingFor,
  progressOf, recordProgress, verifiedReward, rewardFor, submitScores, claim, history, scoresFor, refreshScores, rankings, snapshotClosedSeasons, hashString, seededRng,
};
