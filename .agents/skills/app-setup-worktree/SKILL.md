---
name: app-setup-worktree
description: Configure PostPony in a git worktree for parallel development — per-worktree .env (branch-derived ports + SQLite path), certs, deps. Use when setting up a fresh worktree.
---

# Setup Worktree (PostPony)

The main worktree's `.env`, `developer-local-settings/`, certs, and SQLite DB are git-ignored, so a fresh worktree starts bare. This skill rebuilds them per worktree with parallel-safe ports and a dedicated DB so multiple worktrees can run dev, unit tests, and e2e concurrently.

Create worktress in the `./worktrees` directory.

## Steps

1. From the worktree root, run the setup script:

   ```bash
   ./scripts/setup-worktree.sh            # HTTPS on the default hostname (must be in /etc/hosts)
   ./scripts/setup-worktree.sh --quick    # plain HTTP on localhost, no certs, no hosts check
   ```

   The script derives everything from the branch name: `APP_PORT=3000+hash`, `E2E_APP_PORT=3100+hash`, DB `developer-local-settings/data/postpony-<branch>.db`. A detached HEAD falls back to the short commit hash.

2. Confirm the app serves on its own port:

   ```bash
   npm run dev
   ```

3. Run e2e. `npm run e2e` runs in the E2E container with its own fixed port, hostname and certs, so it needs nothing from the worktree's `.env` and is parallel-safe as is. Only the host run uses the worktree's `E2E_APP_PORT` (Playwright loads `.env` itself):

   ```bash
   npm run e2e        # container
   npm run e2e:host   # host, on the worktree's E2E_APP_PORT
   ```

## Conventions and Gotchas

- The script overwrites `.env` from `.env-template` and rebuilds `developer-local-settings/` from the committed template; unrelated files in an existing `developer-local-settings/` are kept. Re-running regenerates certs and re-migrates the DB — both idempotent.
- Running it in the main worktree swaps the DB to `postpony-<branch>.db`; back up `.env` first if it holds custom values.
- Ports hash the branch, so the same branch always gets the same ports. If `APP_PORT` or `E2E_APP_PORT` is already taken, export a different value in the shell before `npm run dev` / `npm run e2e:host`.
- The script only reads `/etc/hosts` — it fails fast when the hostname is missing (skipped by `--quick`). `npm run e2e:host` always needs the hosts entry plus TLS, since Playwright pins the `game-scheduler.localhost` hostname; the container brings its own.
