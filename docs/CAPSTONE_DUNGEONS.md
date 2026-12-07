# Capstone dungeons

Eight hard dungeons stand between the nine world tiers. Clearing capstone N, on world tier N or
higher, opens world tier N + 1.

| # | Capstone | Boss | Affixes | Level | Opens |
| --- | --- | --- | --- | --- | --- |
| 1 | The Gate of Ash | Warden Cindral | Fortified, Volcanic | 5 | 2 Hard |
| 2 | The Hollow Cathedral | The Faceless Abbot | Tyrannical, Necrotic | 9 | 3 Veteran |
| 3 | The Drowned Vault | Leviathan Mother | Bolstering, Shrouded | 13 | 4 Expert |
| 4 | Frostfang Bastion | Jarl Vintergrim | Fortified, Raging | 17 | 5 Master |
| 5 | The Ember Forge | Forgemaster Pyrrhel | Volcanic, Tyrannical | 21 | 6 Nightmare |
| 6 | The Withered Crown | The Rot Queen | Necrotic, Bolstering | 25 | 7 Hell |
| 7 | The Starless Spire | The Hollow Star | Shrouded, Savage | 29 | 8 Torment |
| 8 | The Endless Night | Nocturne, the Last Shadow | Savage, Raging | 33 | 9 Apocalypse |

- **A run:** four guarded halls, then the boss. Foes are 1.3x + 0.1x per capstone, plus their
  affixes; the boss gets its own affix bonus.
- **Reward:** the first clear opens the next tier and pays `1000 x tier²` gold plus a guaranteed
  Legendary (grade 6) piece. Capstones can be run again without the reward.
- **World tiers:** a tier needs both its level and the capstone below it. Saves from before
  capstones keep their tier, and the capstones below it count as cleared.

Menu: WORLD & ADVENTURE > DUNGEONS, RAIDS & BOSSES > CAPSTONE DUNGEONS.
Code: `systems/capstones.ts` (catalogue and rules), wired into `systems/Extended.ts` runs.
