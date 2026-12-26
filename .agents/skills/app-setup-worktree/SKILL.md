---
name: app-setup-worktree
description: Configure PostPony in a git worktree for parallel development — per-worktree .env (branch-derived ports + SQLite path), certs, deps — and tear it down. Use when setting up a fresh worktree or removing one.
---

# Setup Worktree (PostPony)

The main worktree's `.env`, `developer-local-settings/`, certs, and SQLite DB are git-ignored, so a fresh worktree starts bare. This skill rebuilds them per worktree with parallel-safe ports and a dedicated DB so multiple worktrees can run dev, unit tests, and e2e concurrently.

Create worktress in the `./worktrees` directory.

## Steps

1. From the worktree root, run the setup script:

   ```bash
   ./scripts/setup-worktree.sh            # HTTPS on the default hostname (must be in /etc/hosts)
   ./scripts/setup-worktree.sh --quick    # HTTPS on localhost, no hosts check
   ```

   The script derives everything from the branch name: `APP_PORT=3000+hash`, `E2E_APP_PORT=3100+hash`, `WORKER_DEV_PORT=8800+hash`, `WORKER_DEV_DB_PORT=8900+hash` (local Worker + its `turso dev`), DB `developer-local-settings/data/postpony-<branch>.db`. A detached HEAD falls back to the short commit hash. It also builds the worktree's own CodeGraph index (`codegraph init --yes` → `.codegraph/`, git-ignored). Never symlink or copy `.codegraph/` from another checkout: the index describes one branch.

2. Confirm the app serves on its own port:

   ```bash
   npm run dev
   ```

3. Run e2e. The canonical container brings its own port, hosts entry and certificates, so parallel worktrees never clash:

   ```bash
   npm run e2e
   ```

   The worktree's `E2E_APP_PORT`, hosts entry and certs serve the host-only debugging run, `npm run e2e:host`; Playwright loads `.env` itself, so it picks up the port.

## Teardown

Before `git worktree remove`, stop the worktree's dev server and its CodeGraph daemon from its root:

```bash
[ -f .dev-server.pid ] && kill "$(cat .dev-server.pid)"
[ -f .codegraph/daemon.pid ] && kill "$(jq .pid .codegraph/daemon.pid)"
```

`npm run dev` / `dev:live` write the `tsx watch` PID to `.dev-server.pid` and delete the file when the server exits. CodeGraph starts one daemon per worktree on the first query there and deletes `.codegraph/daemon.pid` when it exits. Teardown is done when both files are gone.

Run this in the worktree only: the main checkout's `.codegraph/daemon.pid` belongs to the daemon every other session uses. Worktree already removed? The PID file went with it; the daemon exits by itself after 5 idle minutes.

## Conventions and Gotchas

- The script overwrites `.env` from `.env-template` and rebuilds `developer-local-settings/` from the committed template; unrelated files in an existing `developer-local-settings/` are kept. Re-running regenerates certs and re-migrates the DB — both idempotent.
- Running it in the main worktree swaps the DB to `postpony-<branch>.db`; back up `.env` first if it holds custom values.
- Ports hash the branch, so the same branch always gets the same ports. If `APP_PORT` or `E2E_APP_PORT` is already taken, export a different value in the shell before `npm run dev` / `npm run e2e:host`.
- Without its own `.codegraph/`, codegraph walks up the tree and silently answers from the main checkout's index. Worktree set up before the script built indexes? Run `codegraph init --yes` in its root.
- The script only reads `/etc/hosts` — it fails fast when the hostname is missing (skipped by `--quick`). `npm run e2e:host` always serves on `https://game-scheduler.localhost`: both forms create its certificate, and the name must resolve (systemd-resolved does it without a hosts entry).
