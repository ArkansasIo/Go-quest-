# GB Quest Seasonal Systems

## Annual calendar

The live game year is divided into four consecutive UTC calendar quarters. Each season begins at 00:00 UTC on the first day of its quarter and ends when the next quarter begins.

| Quarter | Season | Theme | Seasonal currency | Keystone affix at +10 |
|---|---|---|---|---|
| January–March | Emberfall | Ash, flame and ancient forges | Ember Sigils | Cinderbound |
| April–June | Frostwake | Winter, ice and northern hunts | Frost Marks | Permafrost |
| July–September | Greentide | Worldroot, wild growth and corruption | Bloom Seals | Overgrown |
| October–December | Suncrown | Solar relics, storms and eclipse | Solar Crests | Eclipsed |

The existing 50-tier free season pass remains part of the client game. Its presentation follows the quarterly season calendar.

## Season Journey

Each season has a 12-chapter story journey. The client presentation covers kills, elites, dungeons, quests, world bosses, raids, trials, crafting and keystone runs. The PostgreSQL MMO service now owns the 12 objective definitions, progress records, one-time reward claims, seasonal token wallet and renown wallet.

The server-side objective catalogue currently defines:

| Chapter | Objective | Target | Authoritative event wired |
|---|---|---:|---|
| 1 | Defeat enemies | 60 | Mob defeat |
| 2 | Defeat elites | 8 | Explicit `world_mobs.mob_rank = 'elite'` defeat |
| 3 | Complete dungeons | 2 | Pending trusted dungeon-clear hook |
| 4 | Complete quests | 5 | Quest completion |
| 5 | Defeat world bosses | 1 | Explicit `world_mobs.mob_rank = 'world_boss'` defeat |
| 6 | Complete a raid encounter | 1 | Raid encounter completion |
| 7 | Complete trials | 2 | Pending trial completion hook |
| 8 | Craft items | 12 | Pending crafting completion hook |
| 9 | Complete keystone runs | 2 | Pending keystone completion hook |
| 10 | Defeat enemies | 250 | Mob defeat |
| 11 | Complete dungeons | 6 | Pending trusted dungeon-clear hook |
| 12 | Defeat world bosses | 3 | Explicit `world_mobs.mob_rank = 'world_boss'` defeat |

Migration `019_world_mob_rank.sql` adds `world_mobs.mob_rank` with `normal`, `elite`, and `world_boss` values. Existing mobs default to `normal`; content/spawn data must explicitly mark elite and world-boss spawns. The combat transaction reads this field from the locked mob row and awards the corresponding objectives only after the mob reaches zero HP. No name- or level-based guessing is used. Progress is recorded by trusted server code, not client-submitted counters. Raid encounter completion credits every current raid member in the same transaction as the completion record and lockouts. Mob defeats and quest completions are recorded in the authoritative combat transaction. The existing public dungeon completion endpoint accepts a client-requested status and does not yet verify a server-recorded boss clear, so it deliberately does not grant seasonal dungeon progress. Add that hook only after dungeon completion is server-verified.

## Weekly seasonal quests

The game offers three weekly objectives, picked the same way every time from a pool of nine. Weeks are **ISO weeks** that start on Monday 00:00 UTC, with keys like `2026-W49`. The game and the realm server pick the objectives the same way, so both always show the same three. Weekly progress is kept in your save. When you're signed in to a realm, the realm server records each claim (see [Realm server season API](#realm-server-season-api)).

Weekly raid lockouts and guild weekly goals use the same week key. Updating to the ISO weeks starts one new week early, for weekly quests and raid lockouts alike.

## Monthly events

Each three-month season has three monthly event themes. The event calendar changes on the first day of each month. Event caches can be claimed once per event month after defeating a world boss during that month. When you're signed in to a realm, the realm server records each event cache claim, so each account can open an event's cache only once. The realm server can't confirm that you actually defeated a world boss.

## Renown and seasonal currency

Server-side chapter claims grant a fixed reward defined by the backend catalogue. The reward settlement credits the character's seasonal token wallet, renown wallet and gold in a single transaction. Renown milestone claims are protected against duplicate claims. The browser seasonal vendor, item grants and seasonal title unlocks are still presentation/client-save features and must not be treated as authoritative MMO entitlements until server endpoints are added.

## Seasonal keystone affixes

At keystone level +10 and above, the weekly keystone affix rotation gains one seasonal affix:
- Cinderbound: increased enemy health and damage; enemies begin Mighty.
- Permafrost: increased enemy health; enemies begin Fortified.
- Overgrown: increased enemy health; enemies begin with Thornskin.
- Eclipsed: increased enemy health and damage; enemies begin Hasted.

Existing fortified/tyrannical and rotating weekly affixes remain active.

## Seasonal rank

The season journey displays a personal activity score and rank: Initiate, Adventurer, Champion, Veteran or Paragon. This rank comes from your own save. Signed in to a realm, you can also send your season scores to the realm's **season rankings**: **SEASON > REALM RANKINGS**.

## Persistence and multiplayer API

The authoritative MMO API is documented in the [seasonal progression pull request](https://github.com/ArkansasIo/GB-Quest/pull/44):

- `GET /api/characters/:characterId/season?seasonId=Y2027_emberfall` returns the seasonal wallet and all server-defined objective records.
- `POST /api/characters/:characterId/season/claim` claims a completed objective using fixed server rewards.
- `POST /api/characters/:characterId/season/progress` is an internal-only progress hook protected by `GBQ_INTERNAL_SECRET`. Never expose that secret in browser code.

Apply migration `018_seasonal_progression.sql` with `npm run mmorpg:migrate` before deploying the MMO service. Back up PostgreSQL first. The client seasonal UI may remain useful for presentation, but server currency, objective progress and reward eligibility must come from the authoritative API.

## Realm server season API

The realm server in `server/` (code in `server/season.cjs`) owns the season calendar, keeps its own copy of each account's season progress, checks claims against it, and makes claims idempotent. Every route except `GET /api/season` needs you to be signed in.

| Route | What it does |
| --- | --- |
| `GET /api/season` | The calendar from the server's clock: season (key, start, end), ISO week (key, start, end, the three objectives) and monthly event (key, start, end). |
| `POST /api/season/claim` `{ kind, id, progress }` | `kind` is `weekly` (an objective id from this week), `event` (this month's key), `pass` (tier 1-50) or `chapter` (journey chapter 1-12, in order). `progress` is the game's progress report (below). The server records each claim once per account and cycle, and says `duplicate: true` if you claim it again. It answers `409` with `needs: { objective, have, target }` when its copy of your progress does not cover the claim yet. The server sets the reward; any reward value the client sends is ignored. Accepts an `Idempotency-Key` header. |
| `PUT /api/season/scores` `{ progress }` | Updates the server's copy of your progress and puts your scores on the board. The server works out the scores (below) and returns them, with any counters it had to cap in `clamped`. Scores the client sends are ignored. At most once every 5 seconds. |
| `GET /api/season/progress` | The server's copy of your progress this season, this week and this event month, and your scores. |
| `GET /api/season/history` | Every season claim the account has made, newest first, with its reward. |
| `GET /api/season/rankings?category=` | The top 50 and your own rank. Ties go to whoever reached the score first, then to the lower account id. Accounts hidden from rankings are left out. |
| `POST /api/season/privacy` `{ hidden }` | Hides you from, or shows you in, the season rankings. |
| `GET /api/season/snapshot?season=` | Final standings of a season that has ended. The server freezes them once, the first time a season route is called after that season ends. |

**Progress report.** The game sends `{ key, progress, weekKey, weekBaseline, eventKey, eventBossKills }` from its season state (`seasonReport` in `src/app/dw/systems/seasons.ts`). The server keeps the highest value it has accepted for each counter, so a second device with less progress never lowers it. Each counter is capped by how fast play can raise it: a small burst plus one every few seconds (kills, crafts) to one every few minutes (world bosses, raids, trials) since the season began. This week's progress is capped by the time since Monday, and this month's world bosses by the time since the event began and by the season's world-boss count. The rates are in `RATES` in `server/season.cjs`.

**Checks.** A weekly claim needs this week's progress to reach the quest's target. An event cache needs a world boss this event month. A pass tier needs enough pass XP, worked out from the counters the way the game does (2 per kill, 15 per anything else). A journey chapter needs its objective's target and the chapter before it claimed on the realm.

**Scores.** Renown is 15 per weekly claim plus each journey chapter's renown, counting only claims the realm recorded this season. Journey is the number of chapters claimed on the realm. Pass is the tier from the server's pass XP. Bosses is world bosses, raids and trials from the server's counters. Claims made offline do not count toward realm scores.

In the game, when you're signed in, WEEKLY QUESTS, EVENT CACHE, SEASON PASS and JOURNEY check with the realm server before granting a reward. If the server says you already claimed it, perhaps on another device, the game marks it claimed without granting it again. If the server refuses the claim, the game grants nothing and shows why. When the server can't be reached, or you aren't signed in, claims stay on this device as before.

**Limits:** no combat runs on the server, so it cannot prove a counter was earned. It can only refuse counters that rise faster than play allows. The MySQL backend (`server/mysql/`) uses the same checks, with progress in its `season_progress` table.
