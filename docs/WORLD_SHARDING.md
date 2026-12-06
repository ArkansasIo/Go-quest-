# Realm, region and world topology

GB Quest's realm HTTP service exposes a bounded directory of worlds and their regional placement.

## Capacity model

- Each realm has **1–100 world instances** (default 100).
- Each world admits **1–100 concurrent live connections** (default 100).
- The nine built-in realms therefore expose 900 logical world instances at the default configuration.
- World IDs are stable and realm-scoped: `ardenhold-world-01` through `ardenhold-world-100`.
- A full world rejects a new live connection with HTTP 409.
- Presence and live event fan-out are isolated by realm and world.

## Regional topology

Each realm's 100 world numbers are distributed across four regions and eleven logical data centers:

| Region | World numbers | Worlds per realm | Data centers |
|---|---:|---:|---:|
| North America | 01–38 | 38 | 4 |
| Europe | 39–57 | 19 | 2 |
| Japan & Asia-Pacific | 58–95 | 38 | 4 |
| Oceania | 96–100 | 5 | 1 |
| **Total** | **01–100** | **100** | **11** |

The world directory returns `regionId`, `regionName`, `dataCenterId` and `dataCenterName` for each world. Region summaries include world counts, online players, aggregate configured capacity and hosting status.

A deployment identifies the region it actually serves with `GBQ_REGION_ID=north-america|europe|japan|oceania`. It defaults to North America for backward compatibility. Optional public regional URLs can be configured with `GBQ_REGION_ENDPOINT_NORTH_AMERICA`, `GBQ_REGION_ENDPOINT_EUROPE`, `GBQ_REGION_ENDPOINT_JAPAN` and `GBQ_REGION_ENDPOINT_OCEANIA`. Only the region matching `GBQ_REGION_ID` is marked online by that process. Other regions are marked unconfigured unless an endpoint is supplied. A join request for a world hosted in another region receives HTTP 503 with the configured regional endpoint (if present), rather than silently joining the wrong region.

## API

- `GET /api/realms` includes the configured world count and player cap.
- `GET /api/regions?realm=ardenhold` returns the four regional summaries and eleven data centers for a realm.
- `GET /api/worlds?realm=ardenhold` returns all worlds for a realm.
- `GET /api/worlds?realm=ardenhold&region=europe` returns only worlds assigned to Europe.
- `GET /api/stream?realm=ardenhold&world=ardenhold-world-01&region=north-america` opens a live session on the selected regional host.
- The TypeScript `RealmClient` exposes `regions()`, `worlds()` and `regionalWorlds()` for client-side region/world discovery.

Staff may change `worldCount` and `worldPlayerCapacity` through the existing `PUT /api/admin/settings` endpoint; both are validated as integers from 1 through 100.

## Production deployment boundary

The current live connection registry is process-local, matching the existing JSON-file realm server. Capacity admission is enforced only among connections handled by that process; it is **not** a distributed reservation service across multiple replicas. Regional endpoint metadata and world placement are implemented, but separate regional server deployments, shared atomic reservations (PostgreSQL/Redis), cross-region account/session routing, distributed presence/event fan-out, failover, measured latency selection and 100-player load tests are still required for production-grade global hosting.

The browser's separate peer-to-peer `Multiplayer` rooms also retain their existing mesh limits. The server-side region directory does not turn those WebRTC rooms into 100-player meshes. The 100-player value is a configured admission ceiling, not a claim that the game simulation has passed a 100-player load test.
