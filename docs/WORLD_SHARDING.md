# Realm, region, world and overflow matchmaking

GB Quest's realm service provides a bounded directory of realms, regional data centers and world instances.

## Capacity model

- The nine built-in realms are retained.
- Up to **100 total realms** are supported, including built-in and generated realms.
- Each realm has **1–100 worlds** (default 100).
- Each world admits **1–100 concurrent live connections** (default 100).
- At default settings, 100 realms × 100 worlds × 100 connections is a theoretical configured ceiling of 1,000,000 connections. It is not a load-tested or currently provisioned capacity claim.
- World IDs are stable and realm-scoped, for example `ardenhold-world-01`.
- Presence and live-event fan-out are isolated by realm and world.

## Overflow behavior

1. The matchmaking endpoint checks the requested realm and preferred region first.
2. If that selection is full, it searches the other hosted worlds and realms, preferring the requested region and the least-populated available world.
3. If every currently hosted world is full and fewer than 100 realms exist, it creates a logical overflow realm named `Frontier Realm NNN` and returns its first available world.
4. If all 100 realms are exhausted, it returns HTTP 503 with `queueRecommended: true` and `retryAfterSeconds: 15`. The current release does not yet maintain a persistent waiting queue; the client must retry matchmaking.
5. The separate admin endpoint can create additional named realms before capacity is exhausted.

A generated overflow realm is a logical shard record using the same server deployment. It does not provision new cloud hardware or increase CPU, memory, bandwidth, or database throughput by itself.

## Regional topology

Each realm's 100 world numbers are distributed across four regions and eleven logical data centers:

| Region | World numbers | Worlds per realm | Data centers |
|---|---:|---:|---:|
| North America | 01–38 | 38 | 4 |
| Europe | 39–57 | 19 | 2 |
| Japan & Asia-Pacific | 58–95 | 38 | 4 |
| Oceania | 96–100 | 5 | 1 |
| **Total** | **01–100** | **100** | **11** |

The world directory returns each world's region and data center. Region summaries include world counts, online players, aggregate configured capacity and hosting status.

A deployment identifies its actual region with `GBQ_REGION_ID=north-america|europe|japan|oceania`. It defaults to North America for backward compatibility. Optional public regional URLs can be configured with `GBQ_REGION_ENDPOINT_NORTH_AMERICA`, `GBQ_REGION_ENDPOINT_EUROPE`, `GBQ_REGION_ENDPOINT_JAPAN` and `GBQ_REGION_ENDPOINT_OCEANIA`. A join to a world hosted by another region is rejected by this server with HTTP 503 and the configured endpoint hint.

## API

- `GET /api/realms` lists built-in and generated realms with population, configured capacity, full/available status and remaining realm slots.
- `GET /api/regions?realm=ardenhold` returns the four regional summaries and eleven data centers.
- `GET /api/worlds?realm=ardenhold` returns the realm's worlds.
- `GET /api/worlds?realm=ardenhold&region=europe` filters the directory by region.
- `GET /api/matchmaking?realm=ardenhold&region=north-america` chooses an available world, searches other realms when necessary and creates a logical overflow realm if all existing hosted worlds are full.
- `POST /api/admin/realms` creates a named realm. It requires the existing `settings.manage` staff permission and the admin API must be enabled.
- `GET /api/stream?realm=ardenhold&world=ardenhold-world-01&region=north-america` opens the authenticated live session.

The TypeScript `RealmClient` exposes `regions()`, `worlds()`, `regionalWorlds()`, `matchmaking()` and `createRealm()`.

## Production deployment boundary

Worlds can now run on separate world server processes ([World server](WORLD_SERVER.md)): the realm keeps a heartbeat registry, issues join tickets and shows unhosted worlds as offline. The rest of this section still applies to admission across several realm replicas.

The current live connection registry is process-local, matching the existing JSON-file realm server. Capacity admission is enforced only among connections handled by that process; it is **not** a distributed reservation service across replicas. Region metadata and overflow logical realm records do not provision physical regional servers. Production deployment still needs separate regional hosts, shared atomic reservations (PostgreSQL/Redis), cross-region account/session routing, distributed presence/event fan-out, failover, measured latency selection, a durable waiting queue and 100-player-per-world load tests.

The browser's separate peer-to-peer multiplayer rooms also retain their existing mesh limits. The server-side realm directory does not turn those WebRTC rooms into 100-player meshes.
