# Generated 8-bit art gallery integration

> **Note (2026-12-04):** This page describes *Lost Kingdom of Shadowbane Chronicles*, a separate plain-JavaScript project. Paths it mentions, such as `backend/`, `client/`, `server/server.cjs`, `tools/build.py` and `npm run build:itch`, do not exist in this repository. This repo is a TypeScript game built with Vite: see the root `README.md` and `package.json` (`npm run dev`, `npm run build`, `npm test`). Treat this page as design reference, not as a description of the code here.

The main menu now includes **ART GALLERY**, backed by `src/art_gallery.js`. The gallery expects these PNGs in `assets/`:

- `gbq_asset_sheet_01.png`
- `gbq_asset_sheet_02.png`
- `gbq_asset_sheet_03.png`

Install them by extracting the companion `GB-Quest-8bit-Art-Pack.zip` at the repository root. The existing `tools/build.cjs` asset scan automatically includes PNGs in `assets/` and regenerates `assets/index.json` during the normal build. Then build and open the game; choose **ART GALLERY** from the main menu and use left/right to browse.

These generated images are reference boards, not individual transparent animation frames. They are displayed in the gallery; existing sliced runtime sprites remain responsible for live characters, items, terrain, and combat rendering. This avoids treating a labeled concept sheet as a production sprite atlas.
