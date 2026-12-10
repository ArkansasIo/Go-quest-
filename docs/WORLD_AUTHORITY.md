# World authority: combat, inventory, gold and trading

The world authority module is the server-side rules boundary for player economy and combat. Live world processes now load each authenticated account's persistent world-player state from MySQL before admitting the player. A new world record is seeded from the last server-validated cloud-save level; combat attributes remain server defaults until progression and equipment are connected. Shop, combat and trade action handlers are still being integrated; the relay continues to reject client mutation messages.

- Clients may request an action; they never choose shop prices, loot tables, enemy health, damage, or reward amounts.
- Item IDs must exist in the server catalog. Quantities, stack sizes, inventory slots and gold are bounded.
- Combat uses server-owned enemy definitions and cooldowns. Position/range must be supplied by the world simulation, not copied from client coordinates.
- Trades are not completed unless the configured persistence adapter exposes an atomic multi-account `tradeTransaction`. The default memory adapter intentionally refuses to finalize a trade.
- The live world server uses `server/world/mysql-store.cjs` with MySQL transactions for persistent player state. The memory store is for tests only.
- The live world relay continues to reject client-originated trade, auction, gift, cooperative-damage and duel mutation messages until durable authority handlers are connected. This prevents clients from spoofing those changes.

## Integration contract

The MySQL world store is initialized by the world-server process and hydrates persistent world-player state. Once a world record exists, it takes precedence over later client profile frames and is not overwritten by stale cloud-save metadata. Its adapter implements:

- `transaction(accountId, fn)`: lock and commit one account's state atomically.
- `read(accountId)`: read authoritative state.
- `tradeTransaction(accountIds, fn)`: lock all accounts in stable sorted order and commit or roll back all drafts together.

Do not initialize authoritative inventory, currency, level, or combat stats from the WebSocket hello/profile frame. Hydrate from the authenticated account's persisted character record. Do not enable trade completion until a durable atomic adapter and integration tests are configured. Do not re-add client-side economy/combat message types to the relay allowlist before those handlers are wired.

The initial catalog and enemy definitions are deliberately small examples. Expand them from reviewed server-owned game data; never accept client-supplied prices, damage, loot or reward values.
