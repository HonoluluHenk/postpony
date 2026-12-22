# e2e run time: measure, diagnose, cut

Numbers are from 2026-12-22 on a 12-core / 24-thread machine, 12 workers, in the e2e container. They date; the method does not.

## Measure first

1. Run the suite once: `npm run e2e` (writes `playwright-report/index.html`).
2. Print where the time went:

   ```bash
   python3 -I .agents/skills/app-testing/scripts/e2e-timings.py
   ```

   It reads the report's embedded step timings: assertions by matcher, steps by kind, steps by source line, slowest tests, single steps of 3 s or more.

3. Compare runs by wall time and by **summed** test time. A failing test adds a retry and a 5 s assertion timeout twice: a run with a red test is no timing sample.
4. Change one thing, run again. State what is measured and what is estimated.

## Read the output

| Sign                                             | Cause                                                                                                                                                                                                                         |
|--------------------------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| A step takes a round 5 or 10 s                   | A timeout, not work. 10 s on every `page.request` call was the resolver never answering the IPv6 lookup of `game-scheduler.localhost`; the container runs with `--network none` since. Check with `dns.promises.lookup(host, { family: 6 })`. |
| "first test after" well above 3 s                | Playwright waits for the server: the same lookup stall, or a slow build in `npm run start`.                                                                                                                                   |
| `npm run e2e` sits before any Playwright output  | Image work: the daily base pull, or a rebuild after a `package.json` / `package-lock.json` change (`app-npm-scripts` skill).                                                                                                  |
| One source line of a page object leads the list  | Setup every test repeats. Move it to HTTP (`e2e-tests/seed-session.ts`) or drop the step.                                                                                                                                     |
| `toBeAccessible` leads the matchers              | More than one scan per page state (`SKILL.md`, _One scan per page state_).                                                                                                                                                    |

## What the suite costs

The suite is **CPU-bound in Chromium**: 12 workers keep all 12 cores busy (70–75 % of 24 threads), so wall time is about summed test time / 12. Under that load:

- a full page load: about 0.2 s;
- an axe scan: 0.7–0.8 s;
- a test: 1.75 s on average; the whole suite (205 tests): 34–39 s;
- one test end to end through `npm run e2e`: about 7 s.

## What worked (92 s → 34 s)

| Change                                                              | Wall time   |
|---------------------------------------------------------------------|-------------|
| Start                                                               | 92 s        |
| `--network none` for the container (resolver stall)                 | 58 s        |
| `createSession` seeds by HTTP, renders one page instead of eight    | 42 s        |
| PBKDF2 at 1 000 iterations on the e2e server, one axe scan per page state (178 → 88) | 34 s |

## Dead ends: measured, no gain

- More workers: 16 and 24 gave the time of 12; 6 took 84 s instead of 58 s.
- `UV_THREADPOOL_SIZE=16` for the server's crypto pool.
- `Cache-Control` on static assets.
- `docker run --ipc=host`.
- A cheaper server alone: cheap hashes cut the server's CPU from 102 s to 38 s but the suite by 3 s, while the browsers held every core. It paid off (5 s) only after the browser work had shrunk.

Whatever does not remove browser work will not shorten the suite on this machine. CI (4 vCPUs, 2 workers) was never measured.

## Experiments

Run a variant in a throwaway worktree (`git worktree add --detach worktrees/<probe>`), with the e2e script pointed at it, and remove it afterwards; keep the diff as a patch if it is worth showing. The e2e lock (`flock` in `scripts/docker-e2e.sh`) runs one suite per machine, so variants queue: run them in sequence from one shell.
