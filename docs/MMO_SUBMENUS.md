# MMO sub-menu features

Four systems added to the Adventurer menu. Each has a rules module in `src/app/dw/aelmoor/`
and a controller with its menus in `src/app/dw/`. Their state is saved on the story.

| Feature | Menu | Rules | Controller |
|---|---|---|---|
| Fishing & cooking | CRAFTING > FISHING & COOKING | `angling.ts` | `Angling.ts` |
| Appearance & transmog | CHARACTER > APPEARANCE & TRANSMOG | `appearance.ts` | `Appearance.ts` |
| Group loot rolls | PARTY & GROUPS > LOOT ROLLS | `lootRolls.ts` | `GroupLoot.ts` |
| Reforging | GEAR & INVENTORY > REFORGE | `reforging.ts` | `Reforging.ts` |
| Social tools | SOCIAL & COMPANIONS > SOCIAL TOOLS | `socialTools.ts` | `SocialTools.ts` |

## Fishing & cooking

- **CAST LINE** works only beside a water tile. Then **WAIT** while the float sits, ripples or bobs, and **STRIKE** when it dives. Strike too early and the fish flees; too late and it takes the bait. The Silverline and Moonthread rods give one extra step to strike.
- There are 10 fish, each with its own waters, time of day (day, night, dawn and dusk) and the angling skill it needs. **BITING HERE** shows what can bite where you stand.
- Rods and baits are bought in towns. You start with 5 earthworms. Baits favour certain fish; the Silver Spinner makes catches bigger.
- Catches go into the materials bag as `fish_0` to `fish_9`. The fishing journal keeps a count and a record weight for each species.
- 10 meals combine fish and herbs. Eating one makes you **Well Fed** for 8 to 20 won fights. Only one meal is active at a time.

## Appearance & transmog

- Every gear look you have owned (worn, carried or in the vault) is collected for good.
- A slot can show any collected look of the same slot, for 25 gold in a town. Showing the true look again is free.
- Up to 4 outfits save your looks and dyes together, and can be put on anywhere, for free.
- Collection milestones at 10, 25, 50, 100 and 200 looks give titles and gold.
- The existing dyes, weapon look and barber are linked from here.

## Group loot rolls

- When a group dungeon, trial, tower or raid is cleared, the boss's drop waits for you to roll **NEED**, **GREED** or **PASS**. The rest of the group has already chosen.
- Only the role the piece suits may NEED it. Any NEED beats every GREED, and the highest roll wins within a choice. If everyone passes, nobody gets it.
- Up to 5 drops can wait. Past that, the oldest is greeded for you.

## Reforging

- In a town, move part of one secondary stat on a worn piece into another. A piece moves item level ÷ 10 points (at least 2), and a tenth is lost in the move.
- You can only take from a stat you have enough of. Reforging again replaces the old reforge, and restoring is free. A reforge only counts while that piece is worn.

## Social tools

- **Ignore list** (up to 50): ignored players' chat, emotes, whispers, party invites, duel challenges, trade and co-op requests are dropped, and the Group Finder never matches you with them. Also `/ignore NAME` and `/unignore NAME` in the chat box.
- **Emote wheel**: 16 emotes. The 8 the multiplayer protocol knows are sent to other players; the rest show only on your screen. Facing a townsperson makes them react. Each emote is also a chat command, e.g. `/wave`.
- **Inspect**: cards for yourself, your party, friends, group, Group Finder adventurers and online players.
- **Friends activity**: what your friends have done over the last 3 in-game days.
