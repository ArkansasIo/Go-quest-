# Vendors and NPC behaviour

## Vendors

Shops depend on your standing with the faction that holds the region:

| Standing | Service |
| --- | --- |
| HATED, HOSTILE | Refused. The shopkeeper won't deal with you. |
| UNFRIENDLY | 15% surcharge |
| NEUTRAL | List price |
| FRIENDLY to EXALTED | 5-20% discount (unchanged) |

- **Daily limits:** each shop sells **5 of each supply** (elixirs, bandages, kits, oils and so
  on) per in-game day. The menu shows how many are left. Each gear item in stock can be bought
  once, as before.
- **Saved purchases:** what you bought today is saved with your character, so reloading no
  longer restocks a shop.
- **Restock:** every shop resets at the start of the next in-game day. Each shop's menu shows
  **RESTOCKS IN 5H 20M**, and choosing it explains the rules.

## NPC behaviour

Each NPC uses one of these behaviours. An NPC with no behaviour set in its map now gets a
default from its sprite type: wandering soldiers patrol, wandering children investigate, and
the rest wander or stand still as before.

| Behaviour | What it does |
| --- | --- |
| stationary | Stands still. |
| wander | Steps in random directions. |
| guard | Watches its post. It chases you only if you're **unwelcome** (HATED or HOSTILE with the region's faction). It stops one tile away from you, and goes back to its post once you leave its detection radius or it gets twice that far from its post (its leash). Before this change, guards chased every hero. |
| patrol | Walks a square loop of four waypoints around its post. |
| flee | Moves away from you when you come near, then goes home. |
| investigate | Remembers where it last saw you (for 8 steps), walks over to look, then goes home. |

If a wall blocks an NPC three times in a row, it skips to its next waypoint or forgets what it
was looking at, then steps around the obstacle. It never gets stuck pushing against a wall.

## Code

- `src/app/dw/systems/vendorRules.ts`: service by standing, surcharge, daily limits, the saved ledger and restock time
- `src/app/dw/InventoryMenus.ts` and `src/app/dw/Community.ts`: shop menus and the region's standing
- `src/app/dw/systems/npcTactics.ts`: movement choices (pure functions): guard leash and welcome check, patrol routes, investigate, and defaults by type
- `src/app/dw/Npc.ts`: patrol progress, investigation memory, blocked-move recovery
