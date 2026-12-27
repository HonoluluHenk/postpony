# PostPony

A web-based application for postponing sports matches as quick and easy as the Pony Express — it calculates optimal times based on venue availability, team/player availability, and holidays.

## Tech Stack

- **Backend**: [Hono](https://hono.dev/) (TypeScript SSR)
- **Frontend**: [HTMX](https://htmx.org/), Hono JSX (server-rendered templates), Beer.css (Material Design 3), design system via CSS custom properties
- **Data Store**: SQLite via `@libsql/client` (local file in dev, [Turso](https://turso.tech) in production)
- **Testing**: [Vitest](https://vitest.dev/) (Unit), [Playwright](https://playwright.dev/) (E2E & A11y)
- **Tooling**: [Vite](https://vitejs.dev/), [mise-en-place](https://mise.jdx.dev/)

## Prerequisites

- **Node.js**: v26.1.0 or later (required for native `Temporal` API support)
- **npm**: v10+
- **mise-en-place**: Recommended for managing tools and environments.
- **Docker**: Required for the canonical E2E commands.

## Getting Started

1. **Copy Template Files**:
   Before starting, copy the template configuration files:
   ```bash
   cp -r developer-local-settings-template developer-local-settings
   cp .env-template .env
   ```
   Adjust the values in `.env` as needed — it is git-ignored, so your local configuration stays private.

2. **Setup /etc/hosts**:
   To access the application at `game-scheduler.localhost`, you need to add an entry to your hosts file.

   **Linux & macOS**:
   ```bash
   sudo sh -c 'echo "127.0.0.1 game-scheduler.localhost" >> /etc/hosts'
   ```

   Or manually edit `/etc/hosts` using your preferred text editor (requires sudo):
   ```bash
   sudo nano /etc/hosts
   ```
   Add the following line:
   ```
   127.0.0.1 game-scheduler.localhost
   ```

3. **Local SSL Certificates**:
   To generate local SSL certificates for `game-scheduler.localhost`, run:
   ```bash
   ./scripts/create-certs.sh
   ```
   This requires `mkcert` to be installed on your system.

4. **Install Dependencies**:
   ```bash
   npm install
   ```
   Docker is used by the canonical E2E commands; no host Playwright browser installation is required for them.

5. **Run Development Server**:
   ```bash
   npm run dev
   ```
   The server will be available at `https://game-scheduler.localhost:3000` if certificates are generated.


6. **Build for Production**:
   ```bash
   npm run build
   ```

7. **Start Production Server**:
   ```bash
   npm start
   ```

## Development Workflow

### Quality Assurance

We use a comprehensive verification script that runs linting, unit tests, and E2E tests:

```bash
npm run verify
```

### Individual Scripts

- `npm run lint`: Run TypeScript type checking on source code.
- `npm run lint:e2e`: Run TypeScript type checking on E2E tests.
- `npm run format`: Format the repository with Prettier.
- `npm run lint:format`: Check the Prettier formatting (part of `npm run lint`, so `verify` and CI run it too).
- `npm test`: Run unit tests using Vitest.
- `npm run e2e`: Build the E2E image from the current `node:26-bookworm` base and run the complete Playwright suite in it over HTTPS (includes accessibility audits; needs Docker).
- `npm run e2e-baseline`: Run the same containerized Playwright suite while regenerating all screenshot baselines for local maintenance; review every image before committing.
- `npm run e2e:host` / `npm run e2e-baseline:host`: Explicit host-only debugging escape hatches.
- `npm run clean`: Remove build and test artifacts.

### Watch Mode

- `npm run dev`: Watch source and restart server.
- `npm run dev:test`: Watch and run unit tests.
- `npm run dev:lint`: Watch and run TypeScript compiler.

## Guidelines & Standards

- **Accessibility**: All UI changes must adhere to **WCAG 2.2 AA**. Automated checks are integrated into Playwright tests.
- **Security**: Players join via a token-gated invitation link (invitation password). No traditional user accounts are required.
- **Tenancy**: None (multi-tenancy was withdrawn — see ADR-0001). `club_id` is the home club's click-tt id, used for Venue Occupancy.
- **Code Style**:
    - Prettier formats the code (`.prettierrc.json`, version pinned in `package.json`). Markdown is not formatted.
    - Use 2-space indentation (4 for Markdown).
    - Entity names are singular (e.g., `Venue`, `Player`).
    - Max line length: 100 characters.

### Prettier in IntelliJ

IntelliJ's own formatter does not match the committed style, so let it run Prettier instead. Turn it on once per machine:

1. Run `npm install`, so `node_modules/prettier` exists.
2. Open **Settings → Languages & Frameworks → JavaScript → Prettier**.
3. Choose **Automatic Prettier configuration**. IntelliJ then uses the project's `node_modules/prettier`, `.prettierrc.json` and `.prettierignore`.
4. Tick **Run on 'Reformat Code' action** and **Run on save**.
5. Keep the file pattern at its default (`**/*.{js,ts,jsx,tsx,cjs,cts,mjs,mts,vue,astro}`) or widen it to `**/*.{js,mjs,ts,tsx,css,json,jsonc,yml,yaml}` to format CSS, JSON and YAML on save too.

`npm run lint:format` checks the same rules, so a file the IDE missed still fails the gate.

### `git blame` past the reformat

The one-time Prettier reformat is listed in `.git-blame-ignore-revs`. Run this once per clone, so `git blame` skips it and points at the commit that changed the logic:

```sh
git config blame.ignoreRevsFile .git-blame-ignore-revs
```

GitHub's blame view reads the file on its own.

## Documentation

- [Architecture (arc42)](docs/arc42)
- [Architecture Decision Records (ADRs)](docs/adr)
- [Domain glossary](GLOSSARY.md)
