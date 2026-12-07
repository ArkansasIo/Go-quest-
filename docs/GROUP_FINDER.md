# Group finder

Open it from **SOCIAL > GROUP FINDER**. It matches players who are connected to each other
with **MULTIPLAYER**, so there's no central queue server.

## Dungeon Finder

Open **SOCIAL & MULTIPLAYER > PARTY & GROUPS > DUNGEON FINDER**.

- **Quick Match** selects a level-eligible dungeon at the currently selected difficulty.
- **Browse Dungeons** lists dungeons available to the hero's current level.
- Each dungeon offers STORY, NORMAL, HEROIC, MYTHIC and LEGENDARY difficulty choices. Higher tiers unlock by clearing the same dungeon on the previous tier.
- **Enter Solo** starts the selected dungeon alone. **Find Party of 4** or **Find Party of 6** builds a role-balanced group, keeping eligible party members and friends before filling open seats.
- The group roster shows each member's role and class. You can begin the run or walk into the mapped entrance where a map is available.
- The selected difficulty is saved as the default and is passed into both solo and grouped dungeon runs.

The browser build simulates unconnected group members. Live player queues and ready checks are handled by the separate Multiplayer Group Finder; this menu does not claim to connect players to a central matchmaking server.

## Activities

| Activity | Players | Roles | Needs |
| --- | --- | --- | --- |
| GAUNTLET | 3 | 1 tank, 1 healer, 1 DPS | Level 10 |
| WORLD QUESTS | 3 | Any | Level 10 |
| KEYSTONE | 5 | 1 tank, 1 healer, 3 DPS | Level 30, item level 20 |
| BATTLEGROUND | 10 | Any | Level 20 |
| RAID | 10 | 2 tanks, 2 healers, 6 DPS | Level 50, item level 40 |

Your role comes from your class. Activities you can't join yet are shown in red, and choosing
one tells you why.

## Queue

- **JOIN** puts you in the queue and tells connected players.
- **QUEUE** shows how many tanks, healers and DPS are queued against what the group needs,
  who is still missing, how long you've waited and a rough wait estimate.
- **LEAVE QUEUE** takes you out.

## Ready check

When a full group can form, the player who queued first leads it and starts a **ready check**.
Everyone else gets a panel with **READY** and **DECLINE** buttons, and 30 seconds to answer.

- **Everyone ready:** the leader sends party invites, and players who said ready accept them
  automatically.
- **Someone declines, or time runs out:** the check fails. Players who didn't say ready leave
  the leader's queue, and everyone else stays queued for the next group.

## Invitations

**INVITES (n)** lists party invitations from the last 2 minutes, newest first, with ACCEPT and
DECLINE. Your game now adds a player to your party only if you invited them. Before this
change, any player could join your party without an invite.

## Code

- `src/app/dw/systems/groupFinder.ts`: activities, eligibility, role counts, wait estimate, matching, ready checks and the inbox (pure functions)
- `src/app/dw/Social.ts`: queue, leader logic, ready-check messages and menus
- `src/app/dw/Multiplayer.ts`: invite, accept and decline, and the fix for joining a party without an invite
- `src/app/dw/multiplayer/protocol.ts`: the `lfg` message with its queue time, and the `ready` message
