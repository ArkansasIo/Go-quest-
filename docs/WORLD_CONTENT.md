# World content: world bosses, weekly target, rare hunts

Code: `src/app/dw/aelmoor/worldHunts.ts` (pure, seeded from the in-game clock, so every save
sees the same schedule), wired up in `WorldEvents.ts`. Menu: **WORLD EVENTS & WANTED**.

## World bosses
- Rise at **12:00** and **20:00** each in-game day and stay for **2 hours**.
- Each appearance is one of the 14 arch-bosses in one region.
- While it is up, about 1 fight in 4 in that region meets it (×3.5 strength).
- Pays once per appearance: gold, XP and 25 Valor.
- **WORLD BOSSES** in the menu shows the one up now and the next ones.

## Weekly target
- One big elite a week (×2.8 strength), in a region the hero can reach.
- About 1 fight in 16 there finds it. Pays about 1.5× a strong daily, plus 20 Valor.

## Rare hunts
- Every region has its own named rare (×2.2 strength).
- About 1 fight in 25 there finds it. Once slain it is gone for **6 in-game hours**.
- The first kill of each rare pays double. **RARE HUNTS** shows which are up and the hunt log (`*`).

When several could turn up, the order is: world boss, weekly, rare, daily WANTED.
