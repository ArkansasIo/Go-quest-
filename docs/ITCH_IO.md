# Publishing on itch.io

itch.io plays HTML games from a zip that has `index.html` at the top. The game must be the
**built** files, not the source: the repository's own `index.html` loads `src/app/dw.ts`,
which only runs under the vite dev server, so uploading the source (or GitHub's "Download
ZIP") shows the page with no game.

## Make the zip

```bash
npm ci
npm run build:itch
```

This writes `itch/lanterns-of-aelmoor-web.zip` (about 30 MB, 365 files) and checks it
against itch.io's limits (1,000 files, 200 MB a file, 500 MB in all). Every push to `main`
also builds it: open the **Package for itch.io** run under the Actions tab and download
the `lanterns-of-aelmoor-web` artifact. GitHub wraps artifacts in a zip of their own, so
unzip that once and upload the `lanterns-of-aelmoor-web.zip` inside it.

## Project settings on itch.io

1. **Kind of project:** HTML.
2. Upload `lanterns-of-aelmoor-web.zip` and tick **This file will be played in the browser**.
3. **Embed options:** Embed in page, with a viewport of at least **640 × 565**
   (the game's own size is 544 × 480; larger sizes scale it up).
4. Tick **Mobile friendly** if you want phones to get the touch controls, and
   **Fullscreen button**.
5. Leave **SharedArrayBuffer support** off; the game doesn't need it.

Inside itch.io's frame the page shows only the game, scaled to fit the frame. The full
site around it (story, controls list) appears only when the page is opened on its own.
Add `?embed` to any URL to preview the framed layout, e.g. `npm run serve` then
`http://localhost:4173/?embed`.

## Upload automatically (optional)

The workflow `.github/workflows/itch-io.yml` uploads each build with
[butler](https://itch.io/docs/butler/) when the repository has:

- a secret `BUTLER_API_KEY`, from <https://itch.io/user/settings/api-keys>
- a variable `ITCH_TARGET`, your `user/game` on itch.io, e.g. `arkansasio/lanterns-of-aelmoor`

It pushes to the `html5` channel. After the first upload, open the upload's settings on
itch.io once and tick **This file will be played in the browser**.

Saves live in the browser's local storage for the itch.io page, separate from saves made
on GitHub Pages.
