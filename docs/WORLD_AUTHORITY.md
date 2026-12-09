# World authority: combat, inventory, gold and trading

The world authority module is the server-side rules boundary for player economy and combat. It is currently a tested rules module, not yet connected to live shop/combat/trade UI routes.

- Clients may request an action; they never choose shop prices, loot tables, enemy health, damage, or reward amounts.
- Item IDs must exist in the server catalog. Quantities, stack sizes, inventory slots and gold are bounded.
- Combat uses server-owned enemy definitions and cooldowns. Position/range must be supplied by the world simulation, not copied from client coordinates.
- Trades are not completed unless the configured persistence adapter exposes an atomic multi-account `tradeTransaction`. The default memory adapter intentionally refuses to finalize a trade.
- The included memory store is for tests and development only. It loses state on restart and is not a production persistence layer.\n- The live world relay currently rejects client-originated trade, auction, gift, cooperative-damage and duel mutation messages until durable authority handlers are connected. This prevents clients from spoofing those changes.

## Integration contract

Create one authority instance per world process and pass authenticated account IDs from verified join tickets. A production adapter must implement:

- `transaction(accountId, fn)`: lock and commit one account's state atomically.
- `read(accountId)`: read authoritative state.
- `tradeTransaction(accountIds, fn)`: lock all accounts in stable sorted order and commit or roll back all drafts together.

Do not initialize authoritative inventory, currency, level, or combat stats from the WebSocket hello/profile frame. Hydrate from the authenticated account's persisted character record. Do not enable trade completion until a durable atomic adapter and integration tests are configured. Do not re-add client-side economy/combat message types to the relay allowlist before those handlers are wired.

The initial catalog and enemy definitions are deliberately small examples. Expand them from reviewed server-owned game data; never accept client-supplied prices, damage, loot or reward values.
