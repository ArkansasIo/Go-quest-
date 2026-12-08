// A small cron scheduler for the servers' housekeeping jobs (docs/SERVER_JOBS.md).
//
// Schedules are standard 5-field cron expressions in UTC: minute hour day-of-month month day-of-week,
// with *, lists (1,15), ranges (1-5), steps (*/10, 0-30/5) and day-of-week 0-7 (0 and 7 are Sunday).
// When both day fields are restricted, a day matches if either does, as in classic cron.
//
// Each job can be moved or turned off with an environment variable: GBQ_CRON_<NAME>="*/5 * * * *" or
// GBQ_CRON_<NAME>=off (NAME in capitals, - as _). A job never overlaps itself; a run still going when
// its next time comes is skipped and counted.
'use strict';

const FIELDS = [
  { name: 'minute', min: 0, max: 59 },
  { name: 'hour', min: 0, max: 23 },
  { name: 'day of month', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12 },
  { name: 'day of week', min: 0, max: 7 },
];

/** Parses one field into a Set of allowed values. Throws on anything malformed. */
function parseField(text, { name, min, max }) {
  const out = new Set();
  for (const part of text.split(',')) {
    const m = part.match(/^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/);
    if (!m) throw new Error(`Bad ${name} "${part}".`);
    let lo = min, hi = max;
    if (m[1] !== '*') {
      const [a, b] = m[1].split('-').map(Number);
      lo = a; hi = b === undefined ? (m[2] ? max : a) : b;
    }
    const step = m[2] ? Number(m[2]) : 1;
    if (lo < min || hi > max || lo > hi || step < 1) throw new Error(`Bad ${name} "${part}" (allowed ${min}-${max}).`);
    for (let v = lo; v <= hi; v += step) out.add(v);
  }
  return out;
}

/** Parses a 5-field cron expression. Returns { matches(date), next(date), text }. Throws when malformed. */
function parseCron(expr) {
  const parts = String(expr).trim().split(/\s+/);
  if (parts.length !== 5) throw new Error(`A schedule needs 5 fields (minute hour day month weekday), not "${expr}".`);
  const [minute, hour, dom, month, dowRaw] = parts.map((p, i) => parseField(p, FIELDS[i]));
  const dow = new Set([...dowRaw].map((d) => d % 7));
  const domAny = parts[2] === '*', dowAny = parts[4] === '*';
  const dayOk = (d) => {
    const a = dom.has(d.getUTCDate()), b = dow.has(d.getUTCDay());
    return domAny && dowAny ? true : domAny ? b : dowAny ? a : a || b;
  };
  const matches = (d) => minute.has(d.getUTCMinutes()) && hour.has(d.getUTCHours()) && month.has(d.getUTCMonth() + 1) && dayOk(d);
  /** The first matching minute strictly after `from`. */
  const next = (from) => {
    const d = new Date(Math.floor(from.getTime() / 60000) * 60000 + 60000);
    for (let i = 0; i < 366 * 24 * 60 * 5; i++) { // at most five years of minutes
      if (!month.has(d.getUTCMonth() + 1)) { d.setUTCMonth(d.getUTCMonth() + 1, 1); d.setUTCHours(0, 0, 0, 0); continue; }
      if (!dayOk(d)) { d.setUTCDate(d.getUTCDate() + 1); d.setUTCHours(0, 0, 0, 0); continue; }
      if (!hour.has(d.getUTCHours())) { d.setUTCHours(d.getUTCHours() + 1, 0, 0, 0); continue; }
      if (!minute.has(d.getUTCMinutes())) { d.setUTCMinutes(d.getUTCMinutes() + 1, 0, 0); continue; }
      return d;
    }
    return null;
  };
  return { text: parts.join(' '), matches, next };
}

const envName = (name) => 'GBQ_CRON_' + name.toUpperCase().replace(/[^A-Z0-9]/g, '_');

/**
 * Creates a scheduler. add(name, schedule, run, description) registers a job (run may be async and
 * may return a short result object for the job list). start() checks every 15 seconds; tick(now) runs
 * whatever is due (used by tests). list() and runNow(name) back the admin routes.
 */
function createScheduler({ env = process.env, log = null, now = () => new Date() } = {}) {
  const jobs = new Map();
  let timer = null;

  function add(name, schedule, run, description = '') {
    if (!/^[a-z][a-z0-9-]{1,40}$/.test(name)) throw new Error(`Bad job name ${name}.`);
    const override = env[envName(name)];
    const text = override !== undefined && override !== '' ? override : schedule;
    let cron = null, error = null;
    if (String(text).trim().toLowerCase() !== 'off') {
      try { cron = parseCron(text); } catch (e) { error = e.message; if (log) log.error(`cron job ${name}: bad schedule; it will not run`, { schedule: text, env: envName(name), err: e.message }); }
    }
    jobs.set(name, { name, description, schedule: cron ? cron.text : String(text), cron, error, run, running: false, lastMinute: null,
      runs: 0, failures: 0, skipped: 0, lastStart: null, lastMs: null, lastResult: null, lastError: null });
  }

  async function execute(job, trigger) {
    if (job.running) { job.skipped++; if (log) log.warn(`cron job ${job.name} is still running; skipped this time`); return { skipped: true }; }
    job.running = true; job.lastStart = now().getTime();
    const t0 = Date.now();
    try {
      const result = await job.run();
      job.runs++; job.lastResult = result === undefined ? null : result; job.lastError = null;
      if (log) log.debug(`cron job ${job.name} done`, { trigger, ms: Date.now() - t0, result: job.lastResult });
      return { ok: true, result: job.lastResult };
    } catch (e) {
      job.failures++; job.lastError = e.message;
      if (log) log.error(`cron job ${job.name} failed`, { trigger, err: e });
      return { ok: false, error: e.message };
    } finally {
      job.running = false; job.lastMs = Date.now() - t0;
    }
  }

  /** Runs every job due in the current minute (once per minute per job). Returns the names started. */
  function tick(at = now()) {
    const minuteKey = Math.floor(at.getTime() / 60000), started = [];
    for (const job of jobs.values()) {
      if (!job.cron || job.lastMinute === minuteKey || !job.cron.matches(at)) continue;
      job.lastMinute = minuteKey;
      started.push(job.name);
      void execute(job, 'schedule');
    }
    return started;
  }

  return {
    add,
    tick,
    start() { if (!timer) { timer = setInterval(() => tick(), 15000); timer.unref?.(); } },
    stop() { if (timer) { clearInterval(timer); timer = null; } },
    async runNow(name) { const job = jobs.get(name); return job ? execute(job, 'manual') : undefined; },
    list(at = now()) {
      return [...jobs.values()].map((j) => ({
        name: j.name, description: j.description, schedule: j.schedule, enabled: !!j.cron, error: j.error, env: envName(j.name),
        next: j.cron ? j.cron.next(at)?.getTime() ?? null : null, running: j.running, runs: j.runs, failures: j.failures, skipped: j.skipped,
        lastStart: j.lastStart, lastMs: j.lastMs, lastResult: j.lastResult, lastError: j.lastError,
      }));
    },
    has: (name) => jobs.has(name),
  };
}

module.exports = { parseCron, createScheduler, envName };
