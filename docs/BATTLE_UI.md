# Battle screen

The battle screen uses a classic Final Fantasy layout, with black windows and rounded silver
borders.

- **Top strip:** battle messages, 3 lines before they scroll.
- **Battlefield:** the backdrop fills the width. The foe stands on the left, drawn up to twice
  its size. The hero and up to three group members stand on the right, facing it, in their
  worn gear. The hero steps forward while acting.
- **Bottom left:** the foe's name (wrapped to two lines if long), boss state, its effects and
  the group's health. The command menu (FIGHT, SPELL, SKILL, ITEM, GUARD, RUN) opens over
  this window when it's thy turn.
- **Bottom right:** a party row for each of the hero and up to three members: name, HP
  (yellow when low, red when nearly out), a gauge, and a detail line (level, MP and up to three
  effects; role and level for members). The hero's gauge is ATB in real-time battles,
  otherwise the Fury bar shown as LIMIT. "+N MORE" counts members past the first three.
- Skill and spell lists open just below the message strip. The skill bar sits just above the
  bottom panel.

## Code
| File | What it holds |
| --- | --- |
| `src/app/dw/FfBattleView.ts` | Layout and drawing: battlefield, foe, party, windows |
| `src/app/dw/Bubble.ts` | `skin: 'ff'` and `drawFfWindow` |
| `src/app/dw/DwGame.ts` | `withClearText`: text without the black glyph background |
| `src/app/dw/BattleState.ts` | Builds the rows and lines, and places the bubbles |

Other screens keep the classic black boxes.
