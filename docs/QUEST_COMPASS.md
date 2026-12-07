# Quest compass

A compass rose on the HUD, under the minimap (or in the top-right corner when the minimap is
off). Its needle points at the next objective of the quest it follows, and the lines under it
show the quest name and the distance and direction, such as `18 NW`.

- **Which quest:** choose FOLLOW WITH COMPASS on a quest in the quest log (STOP FOLLOWING
  undoes it). Otherwise the compass follows the first tracked quest whose next step has a
  place on the map.
- **Arrived:** within 1 tile, the needle turns green and pulses, and it reads YOU ARE HERE.
- **No needle:** inside towns and dungeons it reads FOLLOW OUTSIDE. A step with no place on
  the map, such as reaching a level, reads NO PLACE ON MAP.
- **Turn it off:** SETTINGS > HUD LAYOUT > COMPASS.

Code: `aelmoor/questCompass.ts` holds the bearing, the 16 compass points and which quest to
follow. `UiSystems.renderCompass` draws it, using the existing `questTarget()`.
