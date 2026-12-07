# Multiplayer

Aelmoor supports direct peer connections, local browser tabs, and optional relay rooms on the
MySQL realm server. Open the ADVENTURER menu (ENTER) and choose **MULTIPLAYER**.

## Connecting

- **INVITE A PLAYER:** the game makes an INVITE code (about 600 characters). Copy it and send
  it to your friend any way you like (chat, text, email). Your friend chooses **JOIN WITH A
  CODE**, pastes it, and gets a REPLY code to send back. Paste the REPLY and you are connected.
  This uses a WebRTC data channel straight between the two browsers. A public STUN server helps
  the browsers find each other, but no game data passes through it.
- **Network limits:** some strict networks (certain office or mobile networks) block direct
  links, and with no relay server those players can't connect. Most home networks work.
- **LOCAL ROOM (TABS):** every tab of this browser that opens the same room name joins
  together. Use it for trying multiplayer on one machine.
- **JOIN A WORLD:** sign in under **ONLINE**, then enter a live world on a world server. The
  realm picks the emptiest online world and the world server shows thee the 7 nearest players
  on thy map, swapping them as thou walkest. See [World server](WORLD_SERVER.md).
- **JOIN REALM ROOM:** sign in under **ONLINE**, then use the same room name as friends. The
  authenticated server relays room messages; build the game with `VITE_REALM_URL` when the
  realm is hosted on a different origin. The server is a message relay, not an authority for
  character movement, combat, raids, or saves.
- **Group size:** up to 7 direct peers per browser, allowing a host and seven guests (8 players total). Each guest must connect to the host with their own invite/reply exchange. The current peer-to-peer topology does not automatically relay guest-to-guest movement or chat; each browser only sees peers to which it has a direct link.
- **Eight-player parties:** the open-world party supports the hero plus seven members.
  Connected players can be added as simulated companions using their shared profile stats;
  the existing world and save remain local to each player.
- **Your own world:** each player keeps their own world and save. Only the messages below
  travel between you, and everything received is checked and cleaned first.

## What you can do together

- **See each other:** other players appear on the map when they are on the same map as you,
  drawn with their own look, a name tag (gold, or blue when in your party), smooth movement
  and emotes.
- **Chat:** SAY... opens a text box. Messages show in the status line and in the CHAT LOG
  (the last 30 lines).
- **Emotes:** WAVE, CHEER, BOW, LAUGH, DANCE, SALUTE, CRY and THUMBS UP. They show above your
  head for the others.
- **Party up:** invite a player, and once they accept, their hero joins your party and theirs
  joins yours. They fight beside you in every battle as a party member with their real level,
  item level, role and HP. On their screen, your hero does the same for them. The party
  experience bonus and group content (dungeons, trials, towers and raids) count them like any
  party member. If they disconnect, they leave your party.
- **Gifts:** send 50, 200 or 1000 gold.
- **Duels:** challenge a player. When they accept, you both fight an arena duel against the
  other's real attack, defense, HP and agility. As in other arena duels, losing is a yield
  and not a death. Duels are rated: wins and losses change your arena rating and give Honor,
  and each side tells the other how it went.
- **Disconnect:** DISCONNECT says goodbye and closes every link.

## Code

- **Protocol** (`src/app/dw/multiplayer/protocol.ts`): message types, checking and cleaning of
  incoming messages, and invite codes (compressed with deflate and base64url, prefixed
  `AEL1.`)
- **Links** (`src/app/dw/multiplayer/transport.ts`): `RtcLink` (WebRTC with codes swapped by
  hand), `LocalRoom` (BroadcastChannel), and `RealmRoomLink` (authenticated WebSocket relay)
- **Overlay** (`src/app/dw/multiplayer/overlay.ts`): the HTML panel for codes and chat; keys
  typed into it never reach the game
- **Controller** (`src/app/dw/Multiplayer.ts`): players, position sync (about every 150 ms),
  drawing, party, gifts, duels and menus
- **Tests:** `protocol.spec.ts`. The WebRTC link was also tested between two separate browser
  contexts by swapping codes.
