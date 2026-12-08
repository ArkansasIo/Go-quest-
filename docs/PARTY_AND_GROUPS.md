# Party and group play

Open the ADVENTURER menu (ENTER) and choose **PARTY & GROUPS**. Instance lists also offer
**ENTER WITH GROUP**.

Aelmoor supports simulated Group Finder members and direct WebRTC friends. Simulated
adventurers have a name, class, role, level, item level, look and skill rating, and act on
their own in battle. Directly connected friends appear as remote players and can join the
open-world party; this peer-to-peer mode does not provide an authoritative shared-world
server or relay traffic between guests.

## Open-world party

- Up to 8 total (the hero plus seven members). Invite from the **Group Finder**, thy hired companions, or connected friends.
  **QUICK PARTY** seats a tank, a healer and a damage dealer at once.
- Party members follow the hero on the map, each drawn with their own look and with a weapon,
  armour and shield that suit their class and item level.
- They fight in every battle. Each member adds 10% experience (up to +70%), and foes get
  60% more health per member to match.
- Members knocked out in a fight stand back up afterwards at half health.

Connected browser multiplayer accepts up to seven direct peers per player. The host can
therefore connect to seven guests, but guests are not automatically meshed together; use a
dedicated authoritative room server for a fully shared eight-player world.

## Group content

| Content  | Default size | Other sizes | Seats for 4 / 6 / 12        |
|----------|--------------|-------------|-----------------------------|
| Dungeons | 4            | 6           | 4: 1 tank, 1 healer, 2 DPS  |
| Trials   | 6            | 4, 12       | 6: 1 tank, 2 healers, 3 DPS |
| Towers   | 6            | 4, 12       | 12: 2 tanks, 3 healers, 7 DPS |
| Raids    | 12           | 6           |                             |

The Group Finder seats the hero in their class's role (tank, healer or damage) and fills the
other seats, keeping party members and friends who fit. The ready check flags anyone below
80% of the needed item level. Bosses get 85% more health per member, ordinary foes 60%.

## Group battles

Each round, after the hero acts:

- **Damage dealers** strike hard, tanks lightly and healers barely. Item level and skill
  scale their hits, and they can land critical hits.
- **Healers** mend thee if thou art the most hurt and below 75% health, otherwise the most
  hurt ally.
- **The foe** goes after the hero only 10% of the time while a tank stands (85% if the hero
  is the tank). Otherwise it strikes the tank, who takes 55% damage. Bosses sometimes cleave
  everyone who fails to dodge the mechanic, based on their skill.
- If every ally falls, the hero fights on alone. Dying or fleeing ends the run.

The right side of the battle screen lists every member with a health bar.

## Rewards

- Valor for each clear: 10 for a 4-player run, 20 for 6, 30 for 12.
- A need/greed roll on the boss's drop. Need beats greed. If the hero wins, they get a piece
  with a rarity bonus of +1 for 6-player and +2 for 12-player content.
- After a clear, an adventurer from the group may ask to stay friends (up to 20 friends).
- The group record counts clears at each size and total wipes.

## Code

- `src/app/dw/aelmoor/groups.ts`: formats, member generation, the Group Finder, battle rounds,
  loot rolls (pure and seeded, tested in `groups.spec.ts`)
- `src/app/dw/Groups.ts`: game wiring (party, friends, runs, rewards)
- `src/app/dw/GroupMenus.ts`: menus
- `src/app/dw/PartyTrail.ts`: followers on the map
- `src/app/dw/BattleState.ts`: `groupTurn`, `foeAttacksGroup`, the group HUD
