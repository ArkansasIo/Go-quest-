// Seasonal schedule, claims and rankings for the realm server (docs/SEASONAL_SYSTEMS.md).
//
// The server owns the calendar (UTC season, ISO week, monthly event and their start/end times),
// the weekly objective rotation and the reward catalogue. Claims are idempotent per account,
// cycle and objective, so the same reward cannot be taken twice from two devices. Rankings use
// deterministic tie-breaks and can be hidden per account; the final standings are snapshotted
// when a season closes.
//
// What the server cannot do yet: verify that an objective was really completed. Progress still
// comes from the player's own game (there is no server-owned combat), so claims and scores are
// bounded and de-duplicated, not proven.
'use strict';

const SEASONS = [
  { id: 'emberfall', name: 'EMBERFALL', events: ['Forge Festival', 'Ashen Hunt', 'Kindling Night'] },
  { id: 'frostwake', name: 'FROSTWAKE', events: ['Thaw Fair', 'Frost Hunt', 'Long Night Vigil'] },
  { id: 'greentide', name: 'GREENTIDE', events: ['Bloom Day', 'Rootwalk', 'Harvest Moon'] },
  { id: 'suncrown', name: 'SUNCROWN', events: ['Sunfair', 'Storm Chase', 'Eclipse Eve'] },
];

// must match WEEKLY_POOL ids in src/app/dw/systems/seasons.ts
const WEEKLY_POOL = ['w_kills', 'w_elites', 'w_boss', 'w_craft', 'w_discover', 'w_trial', 'w_kills2', 'w_key', 'w_raid'];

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

/** The server's reward for a claim, or an error. kind: weekly | event | pass. */
function rewardFor(kind, id, now = new Date()) {
  if (kind === 'weekly') {
    const week = isoWeek(now);
    if (!weeklyObjectives(week.key).includes(id)) return { error: 'That is not one of this week\'s objectives.' };
    return { cycle: week.key, reward: { currency: 5, renown: 15 } };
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

/** Records a claim once. Returns { ok, duplicate, reward } or { error }. Mutates db. */
function claim(db, uid, kind, id, now = new Date()) {
  const r = rewardFor(kind, String(id ?? ''), now);
  if (r.error) return r;
  db.seasonClaims ||= {};
  const mine = db.seasonClaims[uid] ||= {};
  const key = `${kind}:${r.cycle}:${id}`;
  if (mine[key]) return { ok: true, duplicate: true, reward: r.reward, claimedAt: mine[key] };
  mine[key] = now.getTime();
  return { ok: true, duplicate: false, reward: r.reward, claimedAt: mine[key] };
}

/** Takes a player's season scores, bounded per category. The time a score last rose breaks ties. */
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

module.exports = { CATEGORIES, WEEKLY_POOL, isoWeek, seasonOf, eventOf, weeklyObjectives, schedule, rewardFor, claim, submitScores, rankings, snapshotClosedSeasons, hashString, seededRng };
