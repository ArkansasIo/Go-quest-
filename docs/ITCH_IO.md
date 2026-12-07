# Publishing on itch.io

itch.io plays HTML games from a ZIP with `index.html` at its root. Upload the built game, not
the repository source or GitHub's source archive.

## Build and package

```sh
npm ci
npm run build:itch
```

This creates `itch/lanterns-of-aelmoor-web.zip` and validates its contents and size. The
**Validate and package itch.io build** GitHub Actions workflow runs for pushes to `main` and
pull requests, then uploads a `lanterns-of-aelmoor-html5` artifact. To use it, download and
extract GitHub's outer artifact ZIP; upload the inner
`lanterns-of-aelmoor-web.zip` to itch.io.

## Upload manually

The workflow builds and packages only; it does not publish to itch.io. In the itch.io project
settings, set the project kind to **HTML**, upload the package, and tick **This file will be
played in the browser**. The game is 1200 × 800; use an embedded viewport of 1200 × 800 (it scales down to fit smaller windows).
Enable **Mobile friendly** for touch controls and the **Fullscreen button** if desired.

For a game hosted separately from its realm server, include the server's HTTPS origin in the
build:

```sh
VITE_REALM_URL=https://realm.example.com npm run build:itch
```

Leave `VITE_REALM_URL` unset when the game and API share an origin. Static builds can use
accounts, cloud saves, and multiplayer room relay only when a compatible realm server is
deployed; they do not carry the MySQL server with them. Browser saves stored on itch.io and
GitHub Pages are separate local-storage origins.
