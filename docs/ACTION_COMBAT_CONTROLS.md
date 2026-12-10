# ACTION combat controls

The game uses one continuous real-time combat simulation. Keyboard, gamepad and virtual touch
controls all produce the same `ActionInput` consumed by `ActionArena`.

## Keyboard

- Move: arrows or WASD
- Light attack: Z, J or Space
- Heavy attack: C
- Guard: V
- Dodge: X, K or Shift
- Combat arts: 1–4
- Potion: H

## Touch UI integration

The battle exposes `setTouchInput(input)` and `clearTouchInput()`. A virtual joystick can send
`dx` and `dy` values from -1 to 1. Attack, heavy attack and guard are held controls. Dodge,
potion and skill selection are one-shot actions and are consumed on the next input read.

Example:

```ts
battle.setTouchInput({ dx: -1, dy: 0.35, attack: true });
battle.setTouchInput({ dodge: true });
battle.setTouchInput({ skill: 0 });
battle.clearTouchInput();
```

Touch input is merged with keyboard/controller input; touch direction and selected skill take
precedence, while held actions can be combined. This keeps mobile controls on the same combat
rules, cooldowns, hit detection and boss telegraphs as desktop play.
