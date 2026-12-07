# Build and tests

## Requirements

- Node.js compatible with the versions specified by this project's dependencies
- npm

## Install and run

From the repository root:

```bash
npm install
npm run dev
```

Vite prints a local development URL. To create a production build and serve it locally:

```bash
npm run build
npm run serve
```

The production output is written to `dist/`. `npm run build:itch` also packages the build
for itch.io using `scripts/package-itch.mjs`.

For a separately hosted realm server, set `VITE_REALM_URL` at build time (for example,
`VITE_REALM_URL=https://realm.example.com npm run build`). Leave it unset when the game and
realm API are served from the same origin.

## Checks

```bash
npm run tsc          # TypeScript type check
npm run lint         # ESLint for src/
npm test             # Vitest frontend tests with coverage
npm run test:server  # Node tests for the legacy and MySQL-backed server APIs
```

Run the check most relevant to a change, and run both frontend and server test suites when a
change crosses that boundary.

## Script reference

The canonical scripts are declared in `package.json`:

| Command | Purpose |
|---|---|
| `npm run dev` | Start Vite development server |
| `npm run build` | Create the browser production build |
| `npm run build:dev` | Create a development-mode build |
| `npm run serve` | Preview the production build |
| `npm run build:itch` | Build and package the itch.io release |
| `npm run tsc` | Type-check without emitting files |
| `npm run lint` | Lint TypeScript source |
| `npm test` | Run frontend tests with coverage |
| `npm run test:server` | Run server tests |
| `npm run server` | Start the optional server |
| `npm run server:admin` | Run the server administration CLI |
