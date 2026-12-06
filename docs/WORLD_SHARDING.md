# Realm world instances and player capacity

GB Quest's legacy realm HTTP service now exposes a bounded world directory for each configured realm.

## Capacity model

- A realm can be configured with **1–100 world instances** (worldCount, default 100).
- Each world can be configured for **1–100 concurrent connections** (worldPlayerCapacity, default 100).
- The default directory contains 100 worlds per realm. With the nine built-in realms, this is 900 addressable world instances.
- World IDs are stable and realm-scoped: ardenhold-world-01 through ardenhold-world-100.
- The world directory reports online player connections and marks a world full at its configured capacity.
- New SSE live-play connections are admitted only when the selected world's current connection count is below its configured capacity. A full world returns HTTP 409 and suggests choosing another world.
- Presence lists and live topic fan-out are isolated by realm and world, so players in different worlds do not receive each other's world-scoped events.

## API

- GET /api/realms includes worldCount and worldPlayerCapacity for each realm.
- GET /api/worlds?realm=ardenhold returns that realm's worlds, online counts, capacity and status.
- GET /api/stream?realm=ardenhold&world=ardenhold-world-01 opens a live session in the selected world. Existing clients that omit both query parameters continue to join the first built-in realm's first world.

Staff may change worldCount and worldPlayerCapacity through the existing PUT /api/admin/settings endpoint; both values are validated as integers from 1 through 100.

## Important deployment boundary

This implementation's live connection registry is in process memory, matching the current server/server.cjs JSON-file realm server. The capacity check is enforced for connections handled by that one process; it is **not** a distributed reservation system across multiple server replicas. Do not place multiple independent copies behind a load balancer and advertise a global 100-player cap until shared atomic reservations (PostgreSQL/Redis), lease expiry and cross-node presence/event routing are deployed. The browser's separate peer-to-peer Multiplayer rooms also retain their own mesh limits; this server world directory does not magically turn those rooms into 100-peer WebRTC meshes.

The 100-player setting is a configured admission ceiling, not a claim that the current game simulation has passed a 100-player load test.
