# Realms, accounts and the world's service NPCs (1.10.0)

## Title flow

TITLE → **ACCOUNT** → **REALMS** → characters (CONTINUE / NEW / LOAD / DELETE / CHANGE REALM).

## Accounts (`aelmoor/accounts.ts`, `AccountState.ts`)

* **Create an account, log in, or play as a guest.** The last account is remembered (ENTER AS ...).
* **Online accounts:** register and sign in through the configured realm API. The server hashes
  passwords with scrypt and stores only a digest of each session token. The browser stores the
  bearer token and a local profile link, never the online password.
* **Local accounts:** available for offline play; passwords are salted and hashed with
  PBKDF2-SHA256 (120,000 rounds) in the browser. The password itself is never stored.
* **Password changes:** online changes verify the current password, rotate the session token and
  revoke other active sessions. Local account passwords remain device-only.
* **Account settings** (on the realm screen):
  * account info (created, last login, characters per realm)
  * change the display name or password
  * claim guest saves (characters made before accounts, or as a guest, move onto the account)
  * delete the account, which needs the password and also deletes its characters
* **Account-wide progress** (titles, pets, shapeshift forms and the XP and gold bonus for
  veteran heroes) is now kept per account.
* Online account identity is verified by the realm backend; local-only accounts and guest saves remain device-specific. Static deployments need the HTTPS realm API configured with `VITE_REALM_URL` to enable online sign-in.

## Realms (`RealmSelectState.ts`, `Realms.ts`)

| Realm | Type | Rules |
| --- | --- | --- |
| EMBERFALL | Normal | Players only fight by agreement (duels). |
| LANTERNHOLD | Normal | |
| DUSKMOOR | PvP | War mode is always on (+10% XP and gold); war-mode players can attack each other. |
| SILVERMERE | RP | Roleplay. No rule changes. |
| IRONVOW | Hardcore | Every hero has hardcore on: one death deletes the character. |
| STARFALL | Seasonal | +25% XP and gold. |
| Private | Normal | Type any name. Friends who enter a realm of the same name meet thee. |

* Each row shows the realm type, its **population** and how many of thy characters live there.
  Population is LOW, MED, HIGH or FULL, counted from the games seen online in this browser:
  every running game announces its realm every 4 seconds. The details under the list name who
  is online.
* Characters belong to one account on one realm, with 5 per realm. Saves from before this
  version belong to the guest on EMBERFALL until an account claims them.
* **Entering a realm** applies its rules and opens its multiplayer room. Other tabs on the same
  realm join each other automatically; friends on other computers still connect with an
  invite code (MULTIPLAYER).

## The systems in the world (`WorldServices.ts`)

These NPCs stand in every town (both the hand-made towns and the generated ones). The ones
marked * also stand in villages:

| NPC | Opens |
| --- | --- |
| Auctioneer* | Auction house |
| Flight master* | Flights to visited towns |
| Battlemaster | Battlegrounds, guild siege, war mode |
| Keystone warden | Keystone dungeons, raid, Gauntlet, weekly vault, Bloodtide chests |
| Pet tamer | Pet battles, pet expeditions |
| Mercenary captain | Mercenaries |
| Mission steward | Follower missions |
| Artisan | Crafting orders and specializations |
| Lorekeeper* | Lore codex, stories and choices, world quests |
| Barber | Appearance, shapeshift tomes |
| Holiday herald* | Holidays (only while a festival is on, in hand-made towns) |

On the overworld:

* Each stronghold not yet liberated has a gate in its region.
* The day's elite world-quest foe prowls in one zone.

## Placeholder NPCs that now work

* The old man in Kolvane has his real line once thou art ready for the Dusk King.
* The Kolvane tools merchant, the Brecconary item merchant and the merchant outside the
  castle now sell supplies through the item vendor. Before, they sold weapons or nothing.
* The treasury soldier and the woman outside the castle now say real lines.
