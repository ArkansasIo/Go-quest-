# Realm server

`server.cjs` is a small Node.js realm server for Lanterns of Aelmoor. It was ported from `backend/server.cjs` in [ArkansasIo/Lost-Kingdoms-of-ShadowBane](https://github.com/ArkansasIo/Lost-Kingdoms-of-ShadowBane). It has no dependencies and needs Node 18 or later.

It serves the built game and an API on the same origin. The API covers:

- **Accounts:** register, log in, log out and change password. Passwords are hashed with scrypt, and logins are throttled.
- **Cloud saves:** 3 slots per account.
- **Leaderboard:** a realm leaderboard.
- **Social:** friends and invite codes.
- **Live play:** presence and chat, with updates pushed to the browser over Server-Sent Events.
- **Auction house:** listings and proceeds, with replay-safe writes (see below).
- **Economy ledger:** every movement of gold, items and seasonal rewards.
- **Loot tables:** the dungeon, raid, world boss and arch-boss tables, and server-side loot rolls (see `docs/LOOT_TABLES.md`).
- **Admin API:** off unless `GBQ_ENABLE_ADMIN=1`.

## Run it

```sh
npm run build      # build the game into dist/
npm run server     # http://127.0.0.1:8787
PORT=9000 HOST=0.0.0.0 REALM="ARKANSAS REALM" npm run server   # LAN play
```

Open the server's address in a browser to play. In game, **INTERFACE & STORY > REALM SERVER** shows whether a server was found. From there you can create an online account or log in, and use **CLOUD SAVES** to upload the current save or download one into a free save slot.

When the game is opened from anywhere else, such as `npm run dev`, GitHub Pages or itch.io, it finds no server and plays offline as before. Online accounts are separate from the accounts kept in the browser, and those keep working either way.

For play over the internet, put the server behind an HTTPS reverse proxy. Set `GBQ_TRUST_PROXY=1` only in that case.

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `PORT`, `HOST` | `8787`, `127.0.0.1` | Where to listen |
| `REALM` | `LOCAL REALM` | Realm name shown to players |
| `GBQ_DATA` | `server/data` | Data folder. `realm.json` is saved once a second and on shutdown (see Storage). Delete it to reset the realm. |
| `GBQ_BACKUP_KEEP` | `24` | How many copies of `realm.json` to keep in `<data>/backups/` |
| `GBQ_CRON_<JOB>` | see [docs/SERVER_JOBS.md](../docs/SERVER_JOBS.md) | Move a scheduled job (`"*/5 * * * *"`) or turn it off (`off`) |
| `GBQ_CLIENT_DIR` | `dist` | Folder of the built game to serve |
| `GBQ_LOG_DIR`, `GBQ_LOG_LEVEL`, `GBQ_LOG_QUIET` | `<data>/logs`, `info`, off | Logs (see below) |
| `GBQ_ENABLE_ADMIN`, `GBQ_ADMIN_ID`, `GBQ_ROOT_ID` | off | Staff API access |
| `GBQ_LOOT_TABLES`, `GBQ_EQUIPMENT` | the repository's copies | Loot tables and gear data for `/api/loot` |
| `GBQ_LOOT_ROLLS_PER_MINUTE` | `60` | Server loot rolls allowed per account per minute |

`server/data/` is git-ignored.

## Storage

All accounts, sessions and cloud saves live in `realm.json` (`storage.cjs`):

- **Saving** writes a temporary file, syncs it to disk, then renames it over `realm.json`, so a crash or power cut leaves the old file or the new one, never half of one. The shutdown save works the same way.
- **Backups:** a copy goes to `<data>/backups/realm-<UTC time>.json` when the server starts and then by the hourly `backup` job (`GBQ_CRON_BACKUP`); the newest `GBQ_BACKUP_KEEP` are kept.
- **Damaged file:** if `realm.json` can't be read at startup, it is renamed to `realm.json.corrupt-<time>` (never overwritten) and the newest readable backup is loaded and saved back. A finished temporary file left by a crash mid-save is used the same way. Deleting `realm.json` on purpose still starts a new realm; backups are only used when the file is there but unreadable.

## Scheduled jobs

`cron.cjs` runs the realm's housekeeping on cron schedules (UTC): hourly backups, expired sessions, auction expiry, season-close snapshots, old Idempotency-Keys, expired invites, a nightly check of the audit and ledger chains, and the world-server registry. Staff see them at `GET /api/admin/jobs` and run one with `POST /api/admin/jobs/<name>/run`. See [docs/SERVER_JOBS.md](../docs/SERVER_JOBS.md).

## Logs and admin

`logs.cjs` writes two append-only JSON-lines logs to `<GBQ_DATA>/logs/`. Passwords, tokens, hashes and salts are redacted before anything is written.

- **`audit.log`** records who did what: sign-ins, saves, auction activity and staff actions. Each entry is hash-chained to the one before it, so edits are detectable.
- **`debug.log`** records what went wrong, by level. Every response carries an `X-Request-Id` header for matching player reports to log lines.

`npm run server:admin -- list|create|promote|demote` manages staff accounts while the server is stopped.

## World servers

Live worlds can run on separate world servers (`server/world/`): set the same `GBQ_WORLD_SECRET` (32+ characters) here and on each world server. The realm then issues one-use join tickets (`POST /api/worlds/join`) and shows a world as online only while a world server hosts it. See [docs/WORLD_SERVER.md](../docs/WORLD_SERVER.md).

## Seasons

The server owns the season calendar (UTC season, ISO week and monthly event). It keeps its own copy of each account's season progress, checks claims against it, records each claim once, and works out season rankings itself, with fixed tie-breaks and a hide-me option. See [docs/SEASONAL_SYSTEMS.md](../docs/SEASONAL_SYSTEMS.md#realm-server-season-api).

## What the server checks (`authority.cjs`)

- **Cloud saves** must follow the game's rules: a hero id, a whole-number level from 1 to 720, at least the XP that level needs (the curve in `src/app/dw/systems/progression.ts`), finite stats, gold from 0 to a billion, and at most 200 bag items and 2,000 armory pieces. Between two uploads of the same hero, it can gain at most 5 levels plus one per minute; uploading an older save is always allowed. A hero the realm has not seen before (a new hero id) is accepted at any level the rules allow, so heroes played offline can be uploaded; the gain limit applies from its first upload on. Refused saves answer `422` with a `reason` (`level`, `xp`, `stats`, `gold`, `inventory` or `rate`) and are written to the audit log. The slot list is read from the save, not from the client's summary fields.
- **Leaderboard:** `PUT /api/hero` cannot show a level above the account's best checked cloud save.
- **Auction listings** must be a stack with a plain id, or an item of plain data (under 2 KB, nested at most 3 deep, with a name or id). Each account can list at most `GBQ_LISTINGS_PER_MINUTE` (default 10) items a minute. The seller name is the signed-in account.
- **Idempotency-Key:** `POST /api/market`, `/api/market/buy`, `/api/market/cancel`, `/api/market/claim` and `/api/season/claim` accept an `Idempotency-Key` header (8-64 letters, digits, `-` or `_`). A retry with the same key gets the first answer again, with `Idempotent-Replayed: true`, instead of buying, listing or claiming twice. A key belongs to one account and one route and is kept for 24 hours. `GET /api/market/claim` still works for older clients.
- **Economy ledger:** `ledger.log`, next to `audit.log`, records listings, sales, purchases, cancellations, expiries, proceeds paid out and season rewards. It is hash-chained the same way. `GET /api/ledger` returns the caller's own entries; staff with `audit.view` use `GET /api/admin/ledger` and `GET /api/admin/ledger/verify`.

## Tests

```sh
npm run test:server
```

The tests start the real server on a free port, with a throwaway data folder and client folder.
