# Guild hall and guild bank

Open both from **COMMUNITY > GUILD**, once you've founded a guild.

## Guild hall

**GUILD HALL** shows your hall and builds the next level. Each level is paid for with gold
from the guild bank, and each one keeps the perks of the levels below it.

| Level | Hall | Cost | Bank space | New perk |
| --- | --- | --- | --- | --- |
| 0 | RENTED ROOM | 0 | 1 tab x 8 slots | None |
| 1 | MEETING HALL | 2,000 | 2 x 10 | +2% XP |
| 2 | GUILD HOUSE | 6,000 | 3 x 12 | +3% gold find |
| 3 | FORTIFIED HALL | 15,000 | 4 x 14 | +25 max HP |
| 4 | GREAT HALL | 35,000 | 5 x 16 | +5% healing received |
| 5 | LANTERN CITADEL | 80,000 | 6 x 20 | +3% damage |

## Guild bank

- **Gold:** deposit or withdraw 100, 500 or 1,000 gold.
- **Tabs:** store gear from your pack and take it back out. Each tab lists which ranks may
  use it.
- **Audit log:** every deposit, withdrawal, hall upgrade and permission change, newest first,
  with the day and who did it. The log keeps the last 100 entries.

## Rank permissions

The guild master always has every permission. You can change the other ranks under **RANK
PERMISSIONS**:

| Rank | Gold a day | Tabs | Invite | Remove | Promote |
| --- | --- | --- | --- | --- | --- |
| INITIATE | 0 | 1 | No | No | No |
| MEMBER | 200 | 1 | No | No | No |
| VETERAN | 500 | 2 | Yes | No | No |
| OFFICER | 2,000 | 3 | Yes | Yes | Yes |

Your simulated guildmates use the bank every day within these limits. Most deposit a little,
and a few take gold out. All of it shows in the audit log.

## Roster

The roster lists members by rank, then by level. A `*` marks guildmates who are online now:
each one keeps the same few hours of the in-game day. The GUILD menu shows how many are online.

## Code

- `src/app/dw/aelmoor/guildBank.ts`: hall levels, tabs, permissions, the audit log, gold limits, online status and simulated bank days
- `src/app/dw/Community.ts` and `src/app/dw/CommunityMenus.ts`: the game side and the menus
