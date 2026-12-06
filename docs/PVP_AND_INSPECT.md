# PvP rules and character inspect

This page covers war mode zones, who can attack whom, and inspecting other players' gear.

## Zones

| Zone | Where | Rules |
| --- | --- | --- |
| SANCTUARY | Towns, settlements and the Gatehall | Nobody can be attacked. |
| CONTESTED | Everywhere else on a normal realm | Both players must be in war mode. Nobody can attack a player 10 or more levels below them. |
| HOSTILE | A PvP realm, outside sanctuaries | War mode is always on. Any player can attack any player, at any level. |

Players in the same party can never attack each other, and both players must be on the same
map. When two players are in different zones, the stricter zone applies.

When you're in war mode, or you enter or leave a hostile zone, the game tells you as you cross
into a different zone. If the modern HUD is on, it shows your war mode and zone.
**SOCIAL > WAR MODE** shows the zone you're in and explains the rules.

## How attacks are checked

1. The attacker's game shows **ATTACK (WAR MODE)** only when the rules allow it, and checks
   again when you choose it.
2. The attack goes to the defender's game as a `duel` / `attack` message.
3. The defender's game checks the rules again using **its own** war mode, map, zone and party.
   It never takes the attacker's word for these. If the attack is allowed, the defender's game
   replies `accept` and the fight starts. If not, it replies `decline` with the reason, and the
   attacker sees that reason.
4. A game now starts a duel from an `accept` only if it asked for that duel. Before this change,
   a stray `accept` message could force a duel on anyone.

These checks run in each player's own game. The realm server doesn't enforce them, so they stop
an unmodified client from being attacked against the rules, but they aren't server authority.

## Inspect

Choose **MULTIPLAYER > PLAYERS > name > INSPECT** to ask to see another player's gear. Their
game decides whether to answer, based on their **INSPECT PRIVACY** setting (under
**SOCIAL > WAR MODE**):

| Setting | Who sees your gear |
| --- | --- |
| EVERYONE (default) | Any player who asks |
| PARTY ONLY | Players in your party |
| NOBODY | No one. Players who ask are told you keep your gear private. |

The inspect window shows the other player's level, class, item level, and each worn piece with
its slot, name and rarity.

## Code

- `src/app/dw/systems/pvpRules.ts`: zones, attack rules and privacy (pure functions)
- `src/app/dw/Social.ts`: zone of a map, attack checks for both sides, inspect replies and the inspect window
- `src/app/dw/Multiplayer.ts`: the attack, accept and decline handshake, and inspect requests
- `src/app/dw/multiplayer/protocol.ts`: the `duel` / `attack` and `inspect` messages and how they're checked
