# Lanterns of Aelmoor — Voice-over and Dialogue Audio

## Runtime voice-over

The game includes a browser-native voice-over director at `src/app/dw/VoiceOverDirector.ts`, integrated into the AUDIO & MUSIC menu.
It speaks stable dialogue IDs from `src/app/dw/aelmoor/voiceover.ts` using the device's
installed Web Speech voices. It supports enable/disable, voice selection, language, volume,
interrupt/stop, and per-line rate and pitch. Settings persist in local storage.

This is a runtime speech synthesis fallback, not a collection of pre-recorded studio WAV/MP3
performances. Voice availability and quality vary by browser, operating system, installed
voices, and user gesture policy. The game must retain subtitles for accessibility and when
speech synthesis is unavailable.

## Original launch and story lines

The catalogue includes opening narration, the Elder's introduction, the hero's oath,
region introductions, Ember Codex discoveries, Duskmoor's opening, Malgreth's two battle
phases and defeat, the ending, and the credits tag. Each line has a stable ID and can be
triggered by story or cutscene code through `game.voiceOver.speak(id)`.

## Suggested recorded voice direction

- Narrator: warm, resonant, measured, mythic; clear diction and restrained gravitas.
- Elder: weathered low-mid voice, intimate and reassuring, with urgency beneath the calm.
- Hero: grounded, youthful-adult, determined; avoid exaggerated theatrical delivery.
- Oracle: airy, distant, deliberate, slight reverberant tail in post-production.
- Malgreth: deep, controlled, cold; phase two becomes more forceful but never shouted.

For recorded production, deliver each line as a separate 48 kHz / 24-bit mono WAV, peak no
higher than -3 dBFS, with 150–250 ms clean room tone at each end. Also provide a 96–128 kbps
mono Opus or AAC runtime encode. Keep music and ambience on separate stems; duck music by
approximately 4–6 dB under dialogue, then restore over 400–700 ms.

## Trigger example

```ts
game.voiceOver.speak('elder_first_meeting');
game.voiceOver.stop();
```

The opening, region campaign, Duskmoor approach and ending cutscenes now trigger the corresponding stable voice line per shot. The voice-over menu exposes enable/disable, volume, installed voice selection, a narration test and stop control. Scenes without a mapped line remain subtitle-only.
