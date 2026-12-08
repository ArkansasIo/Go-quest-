# Remaining Content and Integration Backlog

**Target:** Lanterns of Aelmoor / Go-quest-
**Base:** main

This is an engineering backlog, not a claim that the features below are implemented. Existing project documents disagree about which backend routes and migrations are present. Verify the actual server entry point, migration directory, API client and tests on the target branch before changing runtime code.

## Existing foundations to preserve

Project documentation describes 27 jobs and level progression to 720; PostgreSQL accounts and characters; WebSocket presence, movement and basic server-calculated attacks; parties and guilds; friends and blocks; dungeon queues and instances; ready checks; mail and auction settlement; duel challenges; raid lockouts/completion; seasonal chapter objectives and rewards; rifts, boonstones, tempering/masterworking, professions, bosses and world content.

These systems still require end-to-end verification. Do not recreate them as parallel local-only systems.

## Priority 0 — authoritative service consistency

1. Verify actual backend entry points, package scripts, migrations, API client and tests against the current main tree.
   - *Checked 2026-12-06:* this repository includes `server/server.cjs`, a dependency-free Node realm service with scrypt-hashed accounts, sessions, three cloud-save slots, leaderboard, friends/invites, SSE presence/chat, auction listings/proceeds, admin controls and append-only audit logs. The browser client has a same-origin realm API client. The service still stores client-submitted saves, leaderboard values and auction item/gold payloads without validating them against authoritative character state; it is suitable for friend/LAN play, not a production MMO economy or combat authority (see `server/README.md`). There is no PostgreSQL migration layer, durable transaction ledger, zone simulation owner, or authoritative encounter runtime. Priorities 0–3 therefore remain server-hardening and authority work, not a server-from-zero task.
2. Establish one authoritative public MMO service and a versioned client/server contract.
3. Keep character ownership, realm, level, class, inventory, equipment, gold, XP, crafting outcomes, loot and reward eligibility server-owned.
4. Make economic writes transactional and idempotent, with request IDs and an append-only ledger.
5. Add database-backed integration tests for every mutation route.
6. Keep offline saves usable, but never merge offline rewards into an online character without server validation.

*Progress 2026-12-07 (realm server, `server/authority.cjs`):* cloud saves are checked against the game's rules and a per-hero level-gain limit; the leaderboard is capped by the best checked save; auction listings, purchases, cancellations, proceeds and season claims accept an `Idempotency-Key`; and a hash-chained `ledger.log` records every economic write. Gold, XP and inventory are still client-owned, and buyers still pay auction gold client-side.

**Acceptance:** a clean database migrates from zero; a new account creates a character; reconnect reloads authoritative state; tampered client values cannot grant currency, XP, loot, materials or upgrades.

## Priority 1 — complete seasonal gameplay

### Missing trusted completion hooks

| Activity | Trusted server event | Required validation |
|---|---|---|
| Dungeon clear | dungeon.run.completed | Active instance, required encounters, valid party snapshot |
| Trial clear | trial.completed | Registered trial, server-owned encounter state, eligible participants |
| Crafting | profession.craft.completed | Known recipe, profession level, server-owned materials, valid station, server-calculated output |
| Keystone | keystone.run.completed | Server-owned key/affixes, timer, encounter state and valid members |
| World event | world_event.completed | Scheduled event ID, objective state, participation contribution |

Event production and seasonal progress must share a database transaction or use a durable outbox. Never accept client-submitted objective counters.

### Weekly objectives

- Persist a weekly cycle ID based on UTC reset boundaries.
- Offer three objectives from a deterministic, versioned pool of nine.
- Track progress per character and season/week.
- Make claims idempotent with a unique character/cycle/objective key.
- Define rewards in server catalogues; reject client-provided reward values.
- Retain completed history for audit and support.

### Monthly events

- Define each event with start/end timestamps, theme, objective, eligible zones and reward catalogue.
- Require validated event participation, not merely a client-side boss-kill flag.
- Enforce one claim per character/event month.
- Make reward grants atomic with the claim record.
- Return event status from the account API; do not infer availability from local time.

### Seasonal rankings

- Add server-derived seasonal score and ranking snapshots.
- Define categories: individual renown, dungeon/keystone score, raid progression and crafting contribution.
- Use deterministic tie-breaks: score, completion timestamp, then stable character ID.
- Scope public boards by region/realm and provide privacy/opt-out controls.
- Prevent offline saves and untrusted client events from affecting ranks.
- Snapshot final standings at season close.

*Progress 2026-12-07 (realm server):* weekly objectives (three of nine, ISO-week cycles), monthly events and seasonal rankings exist. Claims are idempotent, kept as history, and checked against a server copy of season progress that is monotonic and capped by elapsed time per counter. Ranking scores are derived on the server from recorded claims and that progress, and journey chapters are claimed in order on the server. Without server-owned combat these are bounded, not proven; the trusted completion hooks above are still open, as are the dungeon/keystone, raid and crafting ranking categories.

**Acceptance:** duplicate requests cannot duplicate rewards; UTC boundary tests cover leap years and quarter transitions; event participation and rankings originate only from trusted server events.

## Priority 2 — complete the multiplayer world

### Shared world simulation

- Assign one fenced simulation owner to each realm/zone.
- Persist ownership leases with expiry and monotonically increasing fencing tokens.
- Route movement, mob state, boss phases and event state to the current owner.
- Use durable event delivery for rewards, deaths, instance completion and economy changes; transient pub/sub is presentation fan-out only.
- Reconnect from a fresh authoritative snapshot and replay only events newer than the snapshot cursor.
- Recover expired owners without duplicating boss kills or rewards.

### Encounter runtime

- Server-owned boss state machine: phase transitions, health thresholds, timers, target selection, telegraphs and enrage.
- Server-owned threat/aggro tables; validated taunt, interrupt, dispel and crowd-control effects.
- Snapshot party/raid roster at encounter start; late joiners do not inherit eligibility unless rules permit it.
- Issue loot through a separate idempotent reward transaction after verified completion.
- Record seed, difficulty, participant snapshot and completion key.

### Group finder and social UX

- Expose queue status, role counts, wait estimate and cancellation state.
- Match eligible same-realm characters; enforce tank/healer/damage composition and level/item-level requirements.
- Add reconnect-safe ready checks and invitation inboxes.
- Add guild roster pagination, online status, ranks, permissions, guild-bank audit and activity history.
- Keep party/guild/raid state server-owned; local menus are presentation only.

## Priority 3 — complete economy and professions

- Server-validate crafting recipes and material reservation.
- Calculate output quality, critical craft, specialization bonuses and profession XP on the server.
- Make tempering, masterworking, rune forging, gem fusion, salvage and repair atomic inventory transactions.
- Validate ownership, binding, slot compatibility, socket capacity and upgrade caps before mutation.
- Add trade escrow with two-party confirmation, timeout, cancellation and disconnect recovery.
- Add auction search filters, expiry worker, bid/buyout race protection, cancellation and settlement ledger.
- Add mailbox attachment claims with item-capacity checks and idempotency keys.
- Add rate limits, price bounds and suspicious-transaction detection.

## Priority 4 — remaining world and progression content

- Complete authored region/zone/biome encounter tables and explicit spawn ranks: normal, elite, champion and world boss.
- Add faction reputation sources, rank thresholds, vendor unlocks and faction services.
- Add NPC behavior profiles: patrol, assist, flee, investigate, defend, return-home, vendor schedule and guard response.
- Complete daily/weekly bounties, public events, rare spawns, world-boss schedules and zone-wide objectives.
- Complete mounts, travel routes, boats, portals, housing and collection unlocks with save migrations.
- Complete raid and dungeon journals with mechanics, role hints, loot tables, lockouts and difficulty scaling.
- Add original pixel art for missing classes, NPCs, creatures, armor sets, weapons, gathering nodes, crafting stations, map icons and UI states. Check assets into the asset pipeline with licensing metadata.

## Priority 5 — release and operations

- Run migrations against an empty PostgreSQL database and the previous supported schema.
- Run unit, API, PostgreSQL integration, WebSocket reconnect, browser boot and production build suites.
- Test backup restore, token revocation, rate limits, origin restrictions and TLS/WSS.
- Add structured logs, metrics, traces, alerts, moderation queue and player-report workflows.
- Load-test connection admission, zone ownership, chat fan-out, group queues and database pool saturation.
- Publish deployment instructions distinguishing offline, LAN realm and authoritative public MMO modes.

## Work order

1. Verify source tree and align documentation with actual runtime files.
2. Complete trusted dungeon, trial, crafting and keystone completion hooks.
3. Add weekly/monthly server ledgers and seasonal ranking snapshots.
4. Complete encounter ownership and durable world-event delivery.
5. Finish trade, auction, crafting and reward transaction coverage.
6. Run full integration and deployment validation before enabling public MMO claims.

## Definition of done

A feature is done only when its data model, server rules, API/client integration, player-facing UI, migration, tests and operational behavior are present. A catalogue, design document, UI mockup or endpoint stub alone does not count as a playable feature.
