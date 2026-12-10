# Publishing and updating on itch.io

Project: [Lanterns of Aelmoor](https://arkansasio.itch.io/lanterns-of-aelmoor)

The repository includes an automated HTML5 build and itch.io deployment. Do not upload the
repository source ZIP: publish the generated browser build, which contains `index.html` at
the archive root.

## One-time GitHub setup

1. Open the repository's **Settings → Secrets and variables → Actions**.
2. Add a repository secret named `BUTLER_API_KEY`. Create/copy the key from your itch.io
   account's API key settings; it must be a Butler/Wharf key. Keep it secret and never commit
   it to the repository or print it in logs.
3. If the browser game uses a separately hosted realm server, add an Actions variable named
   `VITE_REALM_URL` containing that server's HTTPS origin. Leave the variable unset when the
   game and API share an origin.
4. In the itch.io project settings for
   [Lanterns of Aelmoor](https://arkansasio.itch.io/lanterns-of-aelmoor), set the project kind
   to **HTML**. Enable **This file will be played in the browser**. Enable **Mobile friendly**
   for touch controls; a fullscreen button is optional. The game viewport is 1200 × 800 and
   scales down to fit smaller windows.

## Automatic updates

The workflow `.github/workflows/itch-io.yml`:

- Runs after a push to `main`, or when manually started from GitHub Actions.
- Installs locked dependencies and generates missing game audio assets.
- Runs TypeScript checks, lint, and the test suite.
- Builds and validates `itch/lanterns-of-aelmoor-web.zip`, including its entry point and ZIP
  contents.
- Installs Butler and publishes the build to
  `arkansasio/lanterns-of-aelmoor:html5`.
- Uses the npm package version as the itch.io build version.

To release an update, merge the tested changes into `main`. The workflow then builds and
uploads the new HTML5 version automatically. A pull request runs validation and packages a
downloadable artifact, but it does not publish a public itch.io update.

You can also open **Actions → Build and deploy Lanterns of Aelmoor to itch.io → Run workflow**
to publish the current `main` branch manually. Check the workflow run and its **Publish to
itch.io** step for the final upload result.

## Build locally or upload manually

```sh
npm ci
npm run build:itch
```

This creates `itch/lanterns-of-aelmoor-web.zip`. The packaging script checks that the HTML
entry point references existing JavaScript/CSS files and enforces itch.io's HTML game file
and size limits.

For a separate realm server:

```sh
VITE_REALM_URL=https://realm.example.com npm run build:itch
```

For a manual upload, use Butler after authenticating your account:

```sh
butler login
butler push itch/lanterns-of-aelmoor-web.zip arkansasio/lanterns-of-aelmoor:html5 --userversion 1.12.0
```

Use the current `version` from `package.json` for `--userversion`. Reusing the `html5`
channel lets Butler upload only changed files on subsequent updates.

Static builds can use accounts, cloud saves, and multiplayer room relay only when a compatible
realm server is deployed. The HTML5 package does not include the MySQL realm server.
  
## Troubleshooting

- **Missing `BUTLER_API_KEY`:** add it as a repository Actions secret using the exact name
  above, then rerun the failed deployment.
- **Butler authentication or project error:** verify the key belongs to the account that can
  edit the itch.io project and that the project slug is `arkansasio/lanterns-of-aelmoor`.
- **Realm features unavailable:** configure `VITE_REALM_URL` as an Actions variable and make
  sure the server permits the game's origin through its CORS configuration.
- **Blank game page:** inspect the packaging step and verify the ZIP has `index.html` at its
  root; do not upload the repository archive.
