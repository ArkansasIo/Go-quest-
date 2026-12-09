# MySQL realm server

The optional Node.js backend in `server/mysql/` provides online accounts, cloud saves, health
and realm endpoints, and authenticated WebSocket room-message relay. The relay is not an
authoritative game server: movement, combat, party stats, raid results, and local saves remain
client-controlled.

## Run locally

Requirements: Docker with Compose, Node.js 22+, and npm.

```sh
npm ci
npm run build
cp .env.example .env
```

Replace both example passwords in `.env`, then start the MySQL database and API:

```sh
docker compose up --build
```

The game and API are available at `http://127.0.0.1:8787`. MySQL is published only on
`127.0.0.1:3306`; Compose persists its data in the `aelmoor-mysql` volume. Stop the services
with `docker compose down`; use `docker compose down -v` only when intentionally deleting the
database volume.
The local Compose network enables MySQL public-key retrieval for its unencrypted internal
connection. For a hosted database, configure TLS with `DB_SSL=1` and a trusted server
certificate; the retrieval option is disabled whenever TLS is enabled.

The MySQL realm also supports the dedicated live-world process. Set a random shared secret
(at least 32 characters) in `GBQ_WORLD_SECRET`, then configure the public WebSocket URL
that players can reach through your TLS reverse proxy:

```sh
# Put these in .env; use the same GBQ_WORLD_SECRET on the realm and world server.
GBQ_WORLD_SECRET=<random-secret-of-at-least-32-characters>
GBQ_WORLD_PUBLIC_URL=wss://world.example.com/ws
GBQ_WORLDS=local-world-01..10
```

Start the realm and its world server with:

```sh
docker compose --profile worlds up --build
```

The world server sends authenticated heartbeats to the MySQL realm over the private Compose
network. The realm only marks worlds online while a valid heartbeat is fresh, and issues
short-lived, single-use join tickets to authenticated accounts. Put the realm API behind HTTPS
and the world server behind a WebSocket-capable TLS proxy. Open the public world WebSocket
endpoint on the proxy, not the database or internal container port.

For Vite development against this local backend, set the API origin before starting Vite:

```sh
VITE_REALM_URL=http://127.0.0.1:8787 npm run dev
```

## Host the backend

Deploy the container behind an HTTPS reverse proxy and keep MySQL private on a persistent
volume. Set `DB_PASSWORD` and `MYSQL_ROOT_PASSWORD` to different strong secrets. Set
`ALLOWED_ORIGINS` to the exact browser origins that should access the API, comma-separated.
The WebSocket endpoint uses the same origin allowlist.

When serving the browser game from another host, set `VITE_REALM_URL` to the realm's public HTTPS origin before building (for example in the GitHub Actions repository variable of the same name):

```sh
VITE_REALM_URL=https://realm.example.com npm run build
```

If the backend itself serves the game from `dist/`, leave `VITE_REALM_URL` unset so the
browser uses the current origin. A static itch.io or GitHub Pages build must use an HTTPS
realm URL; browsers block insecure HTTP connections from HTTPS pages.

## API and multiplayer

The MySQL API currently exposes:

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Backend identity, account count, and connected player count |
| GET | `/api/realms` | The single configured realm |
| GET | `/api/regions`, `/api/worlds`, `/api/matchmaking` | Region directory, hosted-world status and least-populated hosted world |
| POST | `/api/internal/world-servers/heartbeat` | Register/update a world server (shared secret required) |
| POST | `/api/worlds/join` | Issue a one-use world join ticket to a signed-in account |
| POST | `/api/register`, `/api/login` | Create an online account or start a session |
| POST | `/api/logout` | Revoke the current authenticated session |
| POST | `/api/password` | Verify the current password, update the password hash, revoke all sessions and return a replacement session token |
| GET | `/api/me` | Account details and filled save-slot summaries |
| GET | `/api/saves` | List the three cloud-save slots |
| GET / PUT / DELETE | `/api/saves/0..2` | Read, write, or delete an authenticated cloud save |
| GET | `/api/season` | Season calendar |
| POST | `/api/season/claim` | Claim a weekly quest, event cache, pass tier or journey chapter, checked against the server's copy of season progress |
| PUT | `/api/season/scores` | Update season progress; the server works out the ranking scores |
| GET | `/api/season/progress`, `/api/season/history`, `/api/season/rankings` | Season progress, claim history and rankings |
| POST | `/api/season/privacy` | Hide from or show in the rankings |
| WebSocket | `/ws` | Authenticated relay for room messages |

Use the in-game **ONLINE** menu to register or sign in, and **MULTIPLAYER → JOIN REALM ROOM**
to connect to a room. Everyone joining the same room name meets in that room. The service
validates sessions, room identifiers, frame size, message rate, and player hello messages; it
does not validate the game messages as authoritative world state. Rooms are held in memory and
are cleared when the backend restarts.

Passwords are hashed with scrypt; the database stores a digest of each bearer session token,
and expired sessions are deleted every hour. Cloud saves are limited to 1 MiB per slot and
checked against the game's rules before they are stored (`server/authority.cjs`; see
[server/README.md](../server/README.md#what-the-server-checks-authoritycjs)): a refused save
answers `422` with a `reason`. The slot list is read from the save, and each hero's last
accepted level is kept in `hero_progress` for the level-gain limit. Season work for an account
runs in one transaction that locks the account row, so two devices cannot claim the same
reward at once.

**Schema changes:** the backend applies `schema.sql` at startup and adds columns introduced
since a table first shipped, so an existing database upgrades itself. Back up the
`aelmoor-mysql` volume before upgrading. The MySQL server is separate from the legacy
JSON-backed `server/server.cjs` server and does not provide its extra endpoints. In particular,
neither implementation currently provides authoritative MMORPG simulation.

## Accounts and the two backends

The Node realm server (`npm run server`) and the MySQL backend (`server/mysql/`) answer the
same account routes, so the game works the same against either:

| Route | Node | MySQL |
| --- | --- | --- |
| register, login, logout, me | yes | yes |
| cloud saves (3 slots) | yes | yes |
| season calendar, verified claims, server scores, progress, history, rankings, privacy | yes | yes (tables `season_claims`, `season_progress`, `season_scores`, `season_hidden`) |
| cloud-save rule checks and level-gain limit | yes | yes (table `hero_progress`) |
| Idempotency-Key, economy ledger, auction house | yes | no (season claims are idempotent by their key) |
| crash-safe storage with backups | yes (`realm.json`, `backups/`) | MySQL's own (back up the volume) |
| regions, worlds, matchmaking | yes (many realms, overflow realms) | yes (one realm, its own region) |
| world servers and join tickets ([World server](WORLD_SERVER.md)) | yes | yes (one configured realm and region) |
| login throttling (10 failures in 10 minutes per IP and per name) | yes | yes |

To test the MySQL repository against a real database, point `GBQ_TEST_MYSQL` at an empty
database you can throw away (its tables are dropped):
`GBQ_TEST_MYSQL=mysql://user:pass@127.0.0.1:3306/aelmoor_test npm run test:server`.

Set `GBQ_TRUST_PROXY=1` behind a reverse proxy so throttling sees the real client address, and
`GBQ_REGION_ID` for the region a backend hosts.

**While developing:** `npm run dev` forwards `/api` and `/ws` to a realm server on port 8787
(`REALM_PORT` changes it). Start `npm run server` alongside it to use accounts, cloud saves
and seasons. Without a server, the game shows the realm as offline.

**Local accounts** (the ACCOUNT screen after the title) hash passwords in the browser. That
needs a secure page: https, or `localhost` / `127.0.0.1`. On a plain-http LAN address the
screen says so, and guests can still play.
