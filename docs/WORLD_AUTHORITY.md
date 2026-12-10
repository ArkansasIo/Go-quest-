# World authority: combat, inventory, gold and trading

The world authority module is the server-side rules boundary for player economy and combat. Live world processes now load each authenticated account's persistent world-player state from MySQL before admitting the player. A new world record is seeded from the last server-validated cloud save, including level, experience, gold, strength-derived attack, maximum HP, agility, and only inventory IDs present in the world catalog. Existing world records remain authoritative. Authenticated world shop purchases, two-player trading, and monster combat now run through `server/world/actions.cjs`. Combat targets come from the server-owned map spawn registry and range is calculated from the server-held player position.

- Clients may request an action; they never choose shop prices, loot tables, enemy health, damage, or reward amounts.
- Item IDs must exist in the server catalog. Quantities, stack sizes, inventory slots and gold are bounded.
- Combat uses server-owned enemy definitions and cooldowns. Position/range must be supplied by the world simulation, not copied from client coordinates.
- Trades are not completed unless the configured persistence adapter exposes an atomic multi-account `tradeTransaction`. The default memory adapter intentionally refuses to finalize a trade.
- The live world server uses `server/world/mysql-store.cjs` with MySQL transactions for persistent player state. The memory store is for tests only.
- The live world relay accepts only request-ID-tagged `worldAction` messages for the server-owned shop, trade and monster-combat handlers. Legacy client-originated trade, auction, gift, cooperative-damage and duel mutation messages remain rejected.

## Integration contract

The MySQL world store is initialized by the world-server process and hydrates persistent world-player state. Once a world record exists, it takes precedence over later client profile frames and is not overwritten by stale cloud-save metadata. Its adapter implements:

- `transaction(accountId, fn)`: lock and commit one account's state atomically.
- `read(accountId)`: read authoritative state.
- `tradeTransaction(accountIds, fn)`: lock all accounts in stable sorted order and commit or roll back all drafts together.

Do not initialize authoritative inventory, currency, level, or combat stats from the WebSocket hello/profile frame. Hydrate from the authenticated account's persisted character record. Trade completion is enabled only when the configured store exposes `tradeTransaction`; the MySQL adapter locks both accounts in stable order and commits or rolls back both states. Keep legacy client-side economy/combat message types off the relay allowlist.

The initial catalog and enemy definitions are deliberately small examples. Expand them from reviewed server-owned game data; never accept client-supplied prices, damage, loot or reward values.

## Live action protocol

- `worldAction` requests require a bounded request ID and are accepted only over an authenticated world connection.
- Shop catalog, purchase and sale operations use the server catalog and the persistent account transaction adapter. The client receives the current world gold balance after each successful transaction.
- Trade open, offer, accept and cancel requests are scoped to two players currently admitted to the same world. Gold and item offers are revalidated inside one atomic multi-account transaction; both players receive their refreshed state after completion. Per-connection action queues preserve offer/accept ordering.
- Trade offers are revalidated while both account rows are locked; each participant receives only their own refreshed state.
- The client sends action intent only. It cannot supply prices, balances, item definitions, combat damage, enemy health or rewards.

Live monster attacks are enabled only for hostile monster IDs in the server spawn registry. The server checks map and Manhattan range (two tiles), uses server-owned player stats and enemy definitions, enforces cooldowns, persists XP/gold/loot on defeat, and broadcasts updated HP/respawn snapshots. NPCs are visible but do not accept combat actions.
