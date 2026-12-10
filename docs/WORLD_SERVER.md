# World server

The world server (`server/world/`) hosts live worlds. It sits after the realm server: the realm
owns accounts, saves and the world directory, and hands signed-in players to the world server
that hosts the world they pick.

The same heartbeat and join-ticket protocol is supported by both the JSON realm server and the MySQL realm API. For the MySQL backend, the default realm ID is `local`, so use world IDs such as `local-world-01` (not `local-world-01`). Configure `GBQ_WORLD_SECRET` on the MySQL backend and the world process; the API only advertises worlds that have a fresh authenticated heartbeat.

```
browser ──login──▶ realm server ──ticket──▶ browser ──WebSocket──▶ world server
                        ▲                                              │
                        └──────────── heartbeat every 10 s ────────────┘
```

## Run it

Both servers need the same secret of at least 32 characters:

```sh
export GBQ_WORLD_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
npm run build && npm run server                                  # realm on :8787
GBQ_WORLDS=local-world-01..05 npm run server:world           # world server on :8790
```

In game: sign in under **ONLINE**, then **MULTIPLAYER > JOIN A WORLD**. The realm picks the
emptiest online world of the realm.

| Variable | Default | Meaning |
|---|---|---|
| `GBQ_WORLD_SECRET` | none | Shared with the realm. Without it (or under 32 characters) the realm has no world servers. |
| `GBQ_WORLDS` | `ardenhold-world-01` | Worlds to host: a list (`a-world-01,b-world-02`) or a range (`local-world-01..05`). Each must be a world of the realm. |
| `GBQ_REALM_URL` | `http://127.0.0.1:8787` | Where to send heartbeats |
| `GBQ_WORLD_PUBLIC_URL` | `ws://<host>:<port>/ws` | The address players connect to; behind a proxy, a `wss://` URL |
| `GBQ_WORLD_SERVER_ID` | random | A stable name for logs and the realm's registry |
| `GBQ_WORLD_CAPACITY` | `100` | Players per world (the realm's own capacity also applies) |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | none | Required MySQL connection for durable player state; world server refuses to start if storage cannot initialize |
| `PORT`, `HOST` | `8790`, `127.0.0.1` | Where to listen |

Run as many world servers as you like, each hosting different worlds. If two claim the same
world, the realm keeps the first and logs a warning. Put each behind an HTTPS proxy for
internet play, as with the realm.

## How a player gets in

1. The game calls `POST /api/worlds/join { realm?, world? }` on the realm with its session.
2. The realm checks that the world is hosted and has room, and answers with a **ticket**, the
   world server's address and the world. A ticket is HMAC-signed with the shared secret, names
   the account, realm and world, lasts 60 seconds and works once.
3. The game opens a WebSocket to the world server and sends `{ type: 'join', ticket }`. If the connection drops, the client requests a new one-use ticket and retries with bounded backoff; a consumed ticket is never reused. The
   world server checks the signature, expiry, world and that the ticket is unused, then answers
   `{ type: 'ready', world, worldName, players, maxPlayers }`.
4. From then on it is the same envelope as a realm room: `broadcast` / `direct` frames out,
   `message` frames in, each carrying one game message (`src/app/dw/multiplayer/protocol.ts`).

The world server never sees passwords or session tokens.

## What the world server does

- **Capacity:** at most `GBQ_WORLD_CAPACITY` players per world, one connection per account (a
  second one replaces the first).
- **Positions:** it keeps each player's map and tile. A jump on the same map faster than two
  tiles plus ten a second is dropped instead of relayed; 20 of those disconnect the player. Map
  changes (warps) are allowed, at most five a second.
- **Area of interest:** the game shows at most 7 other players, so each player sees the people
  they last traded direct messages with (up to 4, for 5 minutes), then the nearest players on
  their own map. Twice a second it updates every view: newcomers' hello and position arrive,
  and those who left the view send `bye` ("out of sight" in the chat log).
- **Routing:** `say` reaches players who see the speaker within 12 tiles on the same map. Other
  broadcasts (trade, lfg, emotes, positions) reach everyone who sees the sender. Direct messages
  (whispers, party invites, trades, duels) reach one player anywhere in the world and make the
  two of them contacts, so they stay in each other's view.
- **Limits:** 8 KB a message and 45 messages a second, as in realm rooms.
- `GET /health` lists its worlds, players per map, and the last heartbeat result.

## What the realm does

- `POST /api/internal/world-servers/heartbeat` (authorised by `Authorization: Bearer
  <GBQ_WORLD_SECRET>`) records the server's address, worlds and player counts. A server that
  stops reporting for 30 seconds is dropped; one that shuts down says so and its worlds go
  offline at once.
- With world servers on, `GET /api/worlds`, `GET /api/realms` and matchmaking show a world as
  `online` or `full` only while a world server hosts it (`hosted`, `endpoint`), and `offline`
  otherwise. Matchmaking no longer creates overflow realms, since nothing would host them.
- `GET /api/health` includes `worldServers`: how many are reporting (or `null` when off).

## Limits

The world server checks movement and routes messages; it does not run combat, loot or quests.
Those stay in each player's own game, as with realm rooms. World state is held in memory: when a
world server restarts, its players reconnect with a new ticket. Both the JSON realm backend and
the MySQL backend issue world tickets when `GBQ_WORLD_SECRET` is configured. The MySQL backend
hosts one configured realm and region; it does not create overflow realms.

## Code and tests

- `server/world/tickets.cjs`: issuing and checking tickets, one-use nonces
- `server/world/world.cjs`: one world (admission, positions, views, routing)
- `server/world/server.cjs`: the process (WebSocket, heartbeats, health, authenticated state hydration)
- `server/world/mysql-store.cjs`: transaction-backed MySQL player state adapter and first-join cloud-save migration\n- `server/world/entities.cjs`: deterministic server-owned NPC and monster spawn registry with per-spawn HP and respawn state\n- `server/world/authority.cjs` and `server/world/actions.cjs`: server-owned shop, inventory, monster combat and atomic player-trade actions
- `server/server.cjs`: the realm's registry, `/api/worlds/join` and directory status
- `src/app/dw/multiplayer/transport.ts` (`WorldLink`), `src/app/dw/net/realmClient.ts` (`joinWorld`)
- Tests: `server/world/world.test.cjs` and `server/world/integration.test.cjs` (a real realm and
  world server together), run by `npm run test:server`

## Server-owned world entities

Each authenticated player receives a bounded `worldEntities` snapshot after entering a map and periodically while remaining there. The world server creates stable per-map spawn placements: the overworld contains service NPCs and hostile creatures, settlement maps contain NPCs, and dungeon/instance maps contain hostile monsters. The first entrant anchors a map's spawn cluster; subsequent players on that map receive the same entity IDs and tile coordinates.

The browser validates each snapshot against the multiplayer protocol and renders the entities with the existing 8-bit NPC sprite sheet, rank-coloured nameplates and hostile health bars. Client messages cannot create, move, rename, heal or kill these entities. Server-owned monster attack requests are also enabled: the server verifies the entity ID, same-map location, two-tile Manhattan range, cooldown, player stats, damage, XP, gold and loot. Updated HP and respawn state are sent in subsequent entity snapshots. NPC dialogue/service interactions, monster AI, collision-aware roaming and pathfinding remain separate integration work.

## NPC conversations and services

The multiplayer menu includes a nearby-NPC list. Selecting an NPC sends an interaction intent containing only its server-issued entity ID. The world action handler resolves that ID against the live entity registry and checks that the player is on the same map and within two Manhattan tiles before returning dialogue. The server chooses the conversation and service classification; the client cannot submit dialogue text or grant itself a service. The quartermaster directs players to the existing world shop, while the wayfarer, watch and scribe provide travel, safety and lore dialogue. NPC movement, quest state, vendor-specific stock and persistent dialogue choices are not yet implemented.
