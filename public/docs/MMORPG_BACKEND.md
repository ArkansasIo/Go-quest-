# GB Quest dedicated MMORPG backend

> **Note (2026-12-04):** This page describes *Lost Kingdom of Shadowbane Chronicles*, a separate plain-JavaScript project. Paths it mentions, such as `backend/`, `client/`, `server/server.cjs`, `tools/build.py` and `npm run build:itch`, do not exist in this repository. This repo is a TypeScript game built with Vite: see the root `README.md` and `package.json` (`npm run dev`, `npm run build`, `npm test`). Treat this page as design reference, not as a description of the code here.

This service is separate from itch.io. itch.io serves the HTML5 game ZIP; this Node.js service owns online accounts, characters, world movement, combat outcomes. The browser connects to the API over HTTPS and the live realm over WSS.

## Included

- Node.js 22 service using WebSockets (ws) and PostgreSQL (pg).
- Scrypt password hashes and signed, expiring bearer tokens that the server can revoke (migration 017: signing out or changing the password invalidates every earlier token).
- Account registration/login and authenticated character listing/creation (up to three characters).
- Authenticated WSS sessions, character selection, zone snapshots and player presence.
- Server-validated tile movement with world bounds and a movement rate limit.
- Server-owned mob HP and serialized combat updates; clients cannot submit damage, XP or loot amounts.
- PostgreSQL schema, starter Aelmoor Fields enemies, Docker image and Compose deployment.

## Local deployment

1. Install Docker Engine / Docker Desktop and Docker Compose.
2. Copy .env.mmorpg.example to .env. Set unique random values for POSTGRES_PASSWORD and GBQ_TOKEN_SECRET (at least 32 characters).
3. Set `GBQ_ALLOWED_ORIGINS` to the exact HTTPS origin serving the game (for example `https://YOURNAME.itch.io`). Multiple origins are comma-separated. An empty value intentionally denies remote browser origins; localhost remains allowed for development. HTTP preflight responses and WebSocket upgrades use the same allowlist.
4. Start the service with:

    docker compose -f docker-compose.mmorpg.yml up --build -d

5. Verify:

    curl http://localhost:8788/health

The container listens on port 8788; the host publishes it on `127.0.0.1:8788` by default. Put a TLS reverse proxy on the host and keep the database private. Override `GBQ_BIND_ADDRESS` only when you intentionally need a different host interface. PostgreSQL data is kept in the named gbquest_pg volume. Back up that volume before upgrades or destructive operations.

For a public deployment, put the service behind a TLS reverse proxy or a platform that supports persistent WebSocket connections. Publish HTTPS and WSS only. Set GBQ_ALLOWED_ORIGINS to the exact HTTPS origin(s) that host the game. Use a managed PostgreSQL database with backups for production. Do not expose PostgreSQL to the public internet.

## API

All request/response bodies are JSON.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | /health | No | Service and database health |
| POST | /api/register | No | { username, password }; username 3–16 chars, password 10–72 |
| POST | /api/login | No | { username, password }; returns bearer token |
| GET | /api/me | Bearer | Account and characters |
| POST | /api/logout | Bearer | Sign out everywhere: revokes every token issued to the account so far and closes its sockets on this instance |
| POST | /api/password | Bearer | { oldPassword, newPassword }; revokes all other sessions and returns a fresh token |
| GET | /api/characters | Bearer | Character list; optional `?realm=<id>` filter |
| POST | /api/characters | Bearer | `{ name, class, realmId }`; up to three characters per realm |
| GET | /api/dungeons/catalog | No | Enabled five-player dungeons and level ranges |
| POST | /api/dungeons/queue | Bearer | `{ characterId, dungeonId, role }`; queue as tank, healer or damage |
| GET | /api/dungeons/queue/:characterId | Bearer | Queue state, role counts or matched group |
| DELETE | /api/dungeons/queue/:characterId | Bearer | Leave an unmatched queue |
| GET | /api/dungeons/groups/:groupId | Bearer | Read group details as a member |
| POST | /api/dungeons/groups/:groupId/start | Bearer | Tank-led transition from formed to started |
| POST | /api/dungeons/groups/:groupId/complete | Bearer | Tank-led completion; releases characters for future queues |

Allowed jobs: warden, berserker, vanguard, strider, shade, ascetic, arcanist, wildblood, pactbound, cantor, chaplain, verdant, necromancer, summoner, sunwarden, runeblade, ronin, shinobi, bladedancer, wyrmlancer, corsair, beastcaller, puppeteer, dreadknight, voidhunter, scalesage and stormcaller. Character progression is level 1–720 using the browser game's XP thresholds; class feature progression remains distinct from the MMO's post-20 ascension levels.

## Realm and direct-message APIs

- `GET /api/regions` lists regions and their realms; `GET /api/realms?region=<id>` filters realms by region.
- `POST /api/characters` accepts `{ name, class, realmId }`. The `class` field uses one of the 27 game jobs; optional `species` and `background` fields use the 15 playable species and six backgrounds. Existing legacy classes are mapped during migration 009; migration 010 adds species/background persistence.- WebSocket `chat.send` with `channel: "whisper"` accepts a recipient character name. An unknown name returns `whisper_target_not_found`; offline characters are valid recipients.
- WebSocket messages are processed sequentially per connection to prevent overlapping asynchronous database operations from reordering commands. More than 64 queued messages closes the connection.
- Migration `009_jobs_level_720.sql` aligns PostgreSQL class validation and XP progression with the browser game. The server exposes `gbq_level_for_xp(bigint)` for the shared 1–720 XP curve.

## Dungeon matchmaking

Migration `014_dungeon_matchmaking.sql` seeds the 20 world-map dungeons and stores queue entries, role assignments, formed groups and instance IDs in PostgreSQL. Queue entries expire after 15 minutes if no match forms. Queue formation is scoped to a realm and dungeon and atomically builds one tank, one healer and three damage roles. Character ownership and level ranges are validated by the service; the tank is group lead for starting and completing the run. Completing the group marks all five queue records complete so the characters may queue again. Instance IDs are allocated by the backend; loading the dungeon map and running encounters remain game-runtime operations.

## WebSocket protocol

Connect to wss://YOUR_HOST/ws. The client must authenticate first with an authenticate message containing the bearer token, then send character.select with a characterId UUID. The service responds with authenticated and zone.snapshot, then streams events.

| Client message | Payload | Server behavior |
|---|---|---|
| movement.input | { dx: -1..1, dy: -1..1 } | Applies bounded movement and persists position |
| combat.intent | { targetId } | Checks server-side target position/range, calculates damage and updates mob HP transactionally |
| chat.send | { text } | Validates and broadcasts zone chat |
| ping | { clientTime? } | Replies with pong |

Server events include hello, authenticated, zone.snapshot, presence.joined, presence.left, presence.moved, movement.accepted, combat.resolved, loot.reward and error. Each event includes a monotonically increasing server sequence and timestamp.

## Browser client

The new src/mmorpg/net/mmorpg-api.js exports GBQuestMMOApi. Example usage:

    import { GBQuestMMOApi } from './mmorpg/net/mmorpg-api.js';

    const realm = new GBQuestMMOApi({
      baseUrl: 'https://YOUR_HOST',
      onMessage: event => console.log('realm event', event),
      onStatus: status => console.log('realm connection', status)
    });
    await realm.login(username, password);
    const { characters } = await realm.characters();
    realm.connect();
    realm.selectCharacter(characters[0].id);
    realm.send('movement.input', { dx: 1, dy: 0 });

The API client keeps the bearer token in memory only. A page refresh requires login again until a secure account/session UI is integrated. Do not put service secrets in the HTML5 build or commit production credentials.

## Current scope and next server milestones

This is the first deployable authoritative foundation, not yet a complete MMO. It currently has one shared zone, starter enemy records, basic movement, basic server-calculated attacks. It does not yet implement party/guild membership, dungeons/raids, quest progression, inventory/equipment ownership, trading, mail, world persistence/simulation loops, matchmaking, shard routing, anti-cheat telemetry, moderation tools, or production observability. The legacy backend/server.cjs remains in place for the older account/cloud-save/SSE realm; the new service currently has its own PostgreSQL account table and token issuer. Account migration and unified login between those services must be completed before existing legacy accounts can be used on the new WSS realm.

## Security and operations

- Set a unique GBQ_TOKEN_SECRET and rotate it deliberately (rotation invalidates all current tokens). To end one account's sessions without rotating, use POST /api/logout, or increment `accounts.token_version` for that account.
- Use TLS/WSS, exact origin allowlists, firewall rules and database backups.
- Keep rate limits and payload limits enabled; monitor connection counts and database pool saturation.
- The current HTTP login endpoint is a foundation; before an open public launch add distributed IP/account login throttling, account recovery, abuse controls, structured metrics, alerting and a formal privacy/retention policy.
- Do not claim this backend is live until deployed to a public HTTPS/WSS host and the game client has been configured with that endpoint.
