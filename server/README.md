# Realm server

`server.cjs` is a small Node.js realm server for Lanterns of Aelmoor. It was ported from `backend/server.cjs` in [ArkansasIo/Lost-Kingdoms-of-ShadowBane](https://github.com/ArkansasIo/Lost-Kingdoms-of-ShadowBane). It has no dependencies and needs Node 18 or later.

It serves the built game and an API on the same origin. The API covers:

- **Accounts:** register, log in, log out and change password. Passwords are hashed with scrypt, and logins are throttled.
- **Cloud saves:** 3 slots per account.
- **Leaderboard:** a realm leaderboard.
- **Social:** friends and invite codes.
- **Live play:** presence and chat, with updates pushed to the browser over Server-Sent Events.
- **Auction house:** listings and proceeds.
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
| `GBQ_DATA` | `server/data` | Data folder. `realm.json` is written atomically once a second and on shutdown. Delete it to reset the realm. |
| `GBQ_CLIENT_DIR` | `dist` | Folder of the built game to serve |
| `GBQ_LOG_DIR`, `GBQ_LOG_LEVEL`, `GBQ_LOG_QUIET` | `<data>/logs`, `info`, off | Logs (see below) |
| `GBQ_ENABLE_ADMIN`, `GBQ_ADMIN_ID`, `GBQ_ROOT_ID` | off | Staff API access |
| `GBQ_LOOT_TABLES`, `GBQ_EQUIPMENT` | the repository's copies | Loot tables and gear data for `/api/loot` |
| `GBQ_LOOT_ROLLS_PER_MINUTE` | `60` | Server loot rolls allowed per account per minute |

`server/data/` is git-ignored.

## Logs and admin

`logs.cjs` writes two append-only JSON-lines logs to `<GBQ_DATA>/logs/`. Passwords, tokens, hashes and salts are redacted before anything is written.

- **`audit.log`** records who did what: sign-ins, saves, auction activity and staff actions. Each entry is hash-chained to the one before it, so edits are detectable.
- **`debug.log`** records what went wrong, by level. Every response carries an `X-Request-Id` header for matching player reports to log lines.

`npm run server:admin -- list|create|promote|demote` manages staff accounts while the server is stopped.

## Seasons

The server owns the season calendar (UTC season, ISO week and monthly event), records seasonal claims once per account, and keeps season rankings with fixed tie-breaks and a hide-me option. See [docs/SEASONAL_SYSTEMS.md](../docs/SEASONAL_SYSTEMS.md#realm-server-season-api).

## Trust model

This server stores what the client sends. Cloud saves, leaderboard entries and auction gold are not checked against game rules, so a modified client can cheat. It is fine for friends and LAN play. A public MMO needs the server-authoritative work in `docs/REMAINING_CONTENT_INTEGRATION_BACKLOG.md`.

## Tests

```sh
npm run test:server
```

The tests start the real server on a free port, with a throwaway data folder and client folder.
