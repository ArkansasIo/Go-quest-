# Server jobs

The realm server and the MySQL backend run their housekeeping as scheduled jobs (`server/cron.cjs`).
Schedules are standard 5-field cron expressions in **UTC**: minute, hour, day of month, month, day of
week. A job never overlaps itself; if a run is still going when the next one is due, that one is
skipped and counted.

## Realm server jobs

| Job | Default | What it does |
|---|---|---|
| `backup` | `0 * * * *` (hourly) | Saves `realm.json` and copies it to `backups/`, keeping the newest `GBQ_BACKUP_KEEP` (24). A copy is also made when the server starts. |
| `sessions` | `*/10 * * * *` | Deletes expired sessions and old login-throttle windows |
| `market-expiry` | `* * * * *` | Returns expired auction listings to their sellers' proceeds (logged as `market.expire` in the ledger) |
| `season-close` | `5 0 * * *` | Freezes the final rankings of seasons that have ended |
| `idempotency-prune` | `30 3 * * *` | Forgets Idempotency-Keys older than a day |
| `invites-prune` | `*/15 * * * *` | Deletes expired invite codes |
| `chain-verify` | `15 4 * * *` | Checks that `audit.log` and `ledger.log` were not edited; a break is logged as an error and recorded as `system.chain.verify` with outcome `failure` |
| `world-registry` | `* * * * *` | Takes worlds offline when their world server stops reporting ([World server](WORLD_SERVER.md)) |

## MySQL backend jobs

| Job | Default | What it does |
|---|---|---|
| `sessions` | `0 * * * *` | Deletes expired sessions from the database |

Back up the MySQL database with MySQL's own tools (for example a nightly `mysqldump` from the host's
cron, or volume snapshots).

## Changing a schedule

Set `GBQ_CRON_<JOB>` with the job name in capitals and `-` as `_`:

```sh
GBQ_CRON_BACKUP="0 */6 * * *" npm run server     # every six hours
GBQ_CRON_MARKET_EXPIRY=off npm run server        # turn a job off
```

A schedule that does not parse is logged as an error and that job stays off; the server still starts.

## Seeing and running jobs

With the staff API on (`GBQ_ENABLE_ADMIN=1`):

- `GET /api/admin/jobs` (permission `logs.view`): every job with its schedule, next run, run and
  failure counts, last duration, result and error.
- `POST /api/admin/jobs/<name>/run` (permission `settings.manage`): runs a job now and answers with
  its result. Recorded in the audit log as `admin.job.run`.

## Syntax

| Field | Values | Examples |
|---|---|---|
| minute | 0-59 | `0`, `*/10`, `0,30` |
| hour | 0-23 | `4`, `9-17` |
| day of month | 1-31 | `1`, `1,15` |
| month | 1-12 | `*`, `1-3` |
| day of week | 0-7 (0 and 7 are Sunday) | `1-5`, `0` |

`*` is every value, `a-b` a range, `x/n` every n-th value from x, and lists combine them. When both day
fields are restricted, a day matches if either does, as in classic cron.
