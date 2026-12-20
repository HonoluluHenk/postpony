# Dev Containers and DevPod for PostPony

Research date: 2026-12-19 (two passes, same day). Repo state: `862efb0`. Nothing in the repo or the host's Docker configuration was changed. The second pass ran a few throwaway checks in a scratch directory (listed under [What was tested](#what-was-tested-on-this-machine)); no dev container was built.

Question: PostPony will run coding agents unattended inside a container. Which container setup, and does DevPod have a role?

Markers: **[V]** read in a primary source or the repo, **[T]** tested on this machine, **[I]** my inference, **[U]** could not confirm. Versions and pages were checked on 2026-12-19.

## Owner's decisions (2026-12-19)

These answer the open questions of the first pass and are treated as fixed.

1. Agents run unattended, with permission prompts skipped.
2. The boundary must also cover non-Claude agents. A Claude-only, Docker-free sandbox is not enough, so a container is justified.
3. Rootless Docker is preferred but not fixed; alternatives were to be researched ([runtime alternatives](#runtime-alternatives)).
4. A second contributor on macOS or Windows is realistic.
5. Agents do not need the JetBrains MCP server or IntelliJ reformatting inside the container. JetBrains is a nice-to-have.
6. The dev container may be designed freely, including "everything inside, no nested Docker" ([one image](#one-image-instead-of-nested-docker)).
7. Linked worktrees live in `./worktrees/` inside the project ([worktrees](#5-git-worktrees-and-branch-derived-ports)).

## Verdict

**Adopt one small Dev Container, used from a terminal through the Dev Container CLI, with the IDE staying on the host. On this Linux host run it with rootless Podman. Do not adopt DevPod.**

1. **One `devcontainer.json`, non-root user `node`, built from the existing `Dockerfile.e2e`.** The same file works on rootless Podman (Linux), rootful Docker (Linux) and Docker Desktop (macOS/Windows). The runtime is a per-host choice (`--docker-path podman` or a VS Code user setting), not something in the file. **[V]** for each mechanism, **[I]** that they combine; untested.
2. **Rootless Docker cannot serve it.** The UID conflict the first pass inferred is real: a non-root container user cannot write the bind-mounted repo, and Claude Code refuses to skip permissions as root. Both halves were tested. No documented Docker option fixes it. **[T]**, **[V]**
3. **Rootless Podman keeps what you wanted from rootless Docker** (no root daemon, a container escape lands as your user, not as root) and maps your user to the non-root container user with `--userns=keep-id`. The Dev Container CLI adds that flag on its own for Podman on Linux. **[V]** from Podman's man page and the CLI source; untested here because Podman is not installed.
4. **Nested Docker goes away.** With one shared Dockerfile, `npm run e2e` and `npm run verify` run Playwright directly when already inside the image. `scripts/docker-e2e.sh` stays for CI and for host-side runs. About ten lines of script and Dockerfile change. **[I]**, worked out against the repo files.
5. **Worktrees work if the repo is mounted at the same absolute path as on the host.** No git changes needed. Relative worktree paths are the alternative but need git ≥ 2.48 everywhere, and the image's git is 2.39.5. **[T]**
6. **DevPod's upstream is unmaintained** and adds nothing for local use. Unchanged from the first pass. **[V]**

Before building anything: a half-day spike on this machine (install Podman, `devcontainer up --docker-path podman`, write a file as `node`, run `claude --dangerously-skip-permissions`, run the e2e suite inside). Everything about Podman below is from documentation and source, not from a run.

## What the two things are

**Dev Container.** A [specification](https://containers.dev/) for describing a development environment as a container. The config file is `.devcontainer/devcontainer.json`: base image or Dockerfile, extra tools ("Features"), mounts, env vars, ports to forward, and lifecycle hooks such as `postCreateCommand` ([reference](https://containers.dev/implementors/json_reference/)). The spec itself runs nothing. A *supporting tool* reads the file, builds the container and connects an editor. Tools listed by the spec: VS Code, Visual Studio, IntelliJ IDEA ("early support"), the Dev Container CLI ("a reference implementation for the Dev Container Spec"), GitHub Codespaces, CodeSandbox, DevPod, Ona/Gitpod ([supporting tools](https://containers.dev/supporting)). **[V]**

**DevPod.** One of those supporting tools. "DevPod is a client-only tool to create reproducible developer environments based on a devcontainer.json on any backend" ([README](https://github.com/loft-sh/devpod)). Its distinguishing feature is *providers*: the same workspace can run on local Docker, an SSH host, Kubernetes or a cloud VM ([providers](https://devpod.sh/docs/managing-providers/add-provider)). It then connects your IDE over SSH. **[V]**

**How they relate.** DevPod is a runner choice, not a second config format. It "reuses the open DevContainer standard" ([what is DevPod](https://devpod.sh/docs/what-is-devpod)) and reads the same `.devcontainer/devcontainer.json` ([devcontainer.json in DevPod](https://devpod.sh/docs/developing-in-workspaces/devcontainer-json)). So the decision has three layers: (a) the `devcontainer.json`, (b) the tool that opens it, (c) the container runtime underneath. **[V]**

## What the repo and host have today

All **[V]** from the repo or **[T]** from read-only commands on the host.

- **Toolchain:** `mise.toml` pins `node = "26"`, `mkcert = "1"`, `sqlite`, `turso`, and one npm tool. `mise.lock` resolves them with checksums, for `linux-x64` only.
- **CI:** GitHub Actions, `.github/workflows/ci.yml`. The `unit` job uses `jdx/mise-action@v4`, `npm ci`, `npx playwright install --with-deps chromium`, then lint, test, build. The `e2e` job runs `./scripts/docker-e2e.sh npm run e2e:host --`.
- **A container already exists.** `Dockerfile.e2e` is `node:26-bookworm` + `npm ci` + Playwright Chromium + an mkcert CA baked into the image and into an NSS store under `HOME=/opt/postpony-e2e-home`. `scripts/docker-e2e.sh` builds it with `--pull`, bind-mounts the repo at `/workspace`, puts `node_modules` in an anonymous volume, pins `TZ`, `LANG`, port 3001 and the DB path, and adds `game-scheduler.localhost` to the container's hosts. `npm run e2e`, `npm run e2e-baseline` and therefore `npm run verify` all go through it. `AGENTS.md` still describes `npm run e2e` as plain Playwright.
- **Host Docker is rootless** (Docker 29.10, context `rootless`, socket `/run/user/1000/docker.sock`). `docker-e2e.sh` special-cases this by running the container as `0:0`. A rootful Docker is also installed but its service is inactive, and the user is still in the `docker` group, which "grants root-level privileges to the user" once that daemon runs ([post-install](https://docs.docker.com/engine/install/linux-postinstall/)).
- **Host IDs:** UID/GID 1000, subordinate range `100000:65536`. The `node` user in `node:26-bookworm` is also UID 1000.
- **Not installed:** `podman` (apt candidate 4.9.3 on Linux Mint 22.3), `devcontainer` CLI, `devpod`, VS Code, `runsc`, Kata, Lima, Incus. `/dev/kvm` exists; the user is not in the `kvm` group. Host git is 2.56.1; Claude Code is 2.1.353.
- **TLS:** `src/index.ts` uses `APP_HOSTNAME` both as the bind address and as the cert file name. Certs live in the git-ignored `developer-local-settings/conf/certs/`, generated with the host's mkcert CA. `/etc/hosts` maps `game-scheduler.localhost` to `127.0.0.1`.
- **Worktrees:** `./worktrees/` exists (git-ignored, only a `.gitkeep`); no linked worktree exists right now. `worktree.useRelativePaths` is not set. `scripts/setup-worktree.sh` writes a per-worktree `.env` with `APP_PORT=3000+hash`, `E2E_APP_PORT=3100+hash` and a per-branch SQLite file.

## Options under the new premises

| Option | What it is | Status |
|---|---|---|
| **A. Agent container via Dev Container CLI, IDE on host** (recommended) | One `devcontainer.json` on the shared image. Agents, tests and e2e run inside; you edit on the host through the bind mount. | Meets decisions 1, 2, 5, 6, 7. |
| **B. Full Dev Container** | Same file, but the editor attaches too (VS Code; JetBrains optionally). | Same file as A. This is what a macOS/Windows contributor would use; nothing extra to maintain. |
| **C. Agent microVM instead of a container** | Docker Sandboxes (`sbx`) or a Lima VM. | Stronger boundary, more to install, not driven by `devcontainer.json`. Keep as the upgrade path. |
| **D. DevPod as runner** | Same file, opened by DevPod. | Rejected: unmaintained upstream. |
| ~~Do nothing~~, ~~Docker-free sandbox~~ | First-pass recommendations. | Ruled out by decisions 1 and 2. |

A and B are the same artefact; the difference is only which tool opens it.

## Runtime alternatives

The question: which runtime lets a **non-root** container user write the **bind-mounted** repo, with the strongest boundary for an unattended agent, on this Linux host and on a macOS/Windows machine, from one `devcontainer.json`.

### The rootless-Docker conflict is real

- **Docker's statement:** in rootless mode "container UID `0` is mapped to the host UID of the user running rootless Docker", UID `n ≥ 1` maps to `subuid + (n - 1)`, and "files owned by your host user appear as owned by `root` inside the container" ([UID/GID mapping](https://docs.docker.com/engine/security/rootless/uid-gid-mapping/)). **[V]**
- **Observed:** with a host directory bind-mounted into `busybox`, `--user 1000:1000` sees the files as `0:0` and `touch` fails with "Permission denied". As root the write succeeds and the file belongs to host UID 1000. `/proc/self/uid_map` is `0 1000 1` / `1 100000 65536`. **[T]**
- **Claude Code's rule:** "On Linux and macOS, Claude Code refuses to start with this flag when running as root, so run the container, VM, or sandbox runtime as a non-root user" ([sandbox environments](https://code.claude.com/docs/en/sandbox-environments.md)). **[V]** Observed with the installed 2.1.353 binary mounted into a `node:26-bookworm` container as root: `--dangerously-skip-permissions cannot be used with root/sudo privileges for security reasons`. **[T]**
- **`IS_SANDBOX` is not a way out.** It is not in the [environment variable reference](https://code.claude.com/docs/en/env-vars.md) or on any docs page the site search returned. The string exists in the 2.1.353 binary, but setting `IS_SANDBOX=1` did not lift the refusal in the same test. **[V]** that it is undocumented, **[T]** that it has no effect here. Do not build on it.

### Documented fixes checked, none works under rootless Docker

| Candidate fix | Result |
|---|---|
| `remoteUser` / `containerUser` | Only select the user. A non-root one hits the mapping above. **[V]** [reference](https://containers.dev/implementors/json_reference/) |
| `updateRemoteUserUID` (default `true`) | "On Linux … the user's UID/GID will be updated to match the local user's UID/GID". Under rootless Docker container UID 1000 is host UID 100999, so this aligns the wrong number. The CLI source has no rootless-Docker branch; it skips the step only when the user is root or given as a number. **[V]** [source](https://github.com/devcontainers/cli/blob/main/src/spec-node/containerFeatures.ts) |
| `docker run --userns=…` | "`host` is the only valid value for the `--userns` flag" ([reference](https://docs.docker.com/reference/cli/docker/container/run/)). **[V]** `--userns=host` changed nothing and `--userns=keep-id` was rejected. **[T]** |
| Idmapped bind mounts | Not an option of `--mount type=bind` or `-v` ([bind mounts](https://docs.docker.com/engine/storage/bind-mounts/)). **[V]** |
| Nested user namespace inside the container (`unshare --map-user`) | Blocked: "unshare failed: Operation not permitted" under the default seccomp profile. **[T]** |
| Host ACL for the subordinate UID (`setfacl u:100999:rwX`) | Works for writing, but new files belong to host UID 100999, not to you. Not documented by Docker. **[T]** Not recommended. |
| Clone into a volume instead of bind-mounting | Avoids the mapping, but the host IDE and `./worktrees/` no longer see the files. **[I]** |
| Run as container root and use something other than bypass mode | Root in the container is your unprivileged host user, so the boundary is fine. Claude Code's auto mode has no documented root restriction but is a classifier, "not an isolation boundary", and can still deny actions. Codex, Gemini CLI and OpenCode document no root restriction (see [7](#7-coding-agents)). **[V]** / **[I]** This is the only way to stay on rootless Docker, at the price of not meeting decision 1 literally for Claude Code. |

### Comparison

Isolation is rated for one question: what can a compromised or misbehaving agent inside reach on the host, beyond the mounted repo and the network (which every option shares unless a firewall is added).

| Runtime | Non-root user writes the bind mount? | Boundary for an unattended agent | Dev Container CLI / VS Code | macOS / Windows | Setup and upkeep | Effect on e2e / CI |
|---|---|---|---|---|---|---|
| **Rootless Docker** (today) | No. Only container root maps to you. **[T]** | Good: no root daemon; an escape lands as your user. | Works, but only with `remoteUser: root`. | n/a | None | None. Fails decision 1 for Claude Code. |
| **Rootless Podman + `keep-id`** (recommended on Linux) | Yes. `keep-id` "creates a user namespace where the current user's UID:GID are mapped to the same values in the container" ([podman-run](https://docs.podman.io/en/latest/markdown/podman-run.1.html)). **[V]** | Same class as rootless Docker, and no daemon or socket at all. | CLI adds `--userns keep-id` and `--security-opt label=disable` itself for Podman on Linux with a non-root user ([source](https://github.com/devcontainers/cli/blob/main/src/spec-node/singleContainer.ts)). VS Code: set Docker Path to `podman`; "Podman version 5+ is mostly compatible" ([docs](https://code.visualstudio.com/remote/advancedcontainers/docker-options)). **[V]** | Possible through `podman machine`; not needed there. | One apt package. Mint offers 4.9.3, below the "5+" VS Code names. **[U]** whether that matters for the CLI. | `docker-e2e.sh` and CI keep using Docker. The image is built once per engine (about 4 GB each) if you also run e2e on the host. |
| **Rootful Docker, non-root user** | Yes. `updateRemoteUserUID` makes the container user's UID equal yours. **[V]** | Weaker: no user namespace, so an escape lands as host root. The daemon "requires `root` privileges" and "only trusted users should be allowed to control your Docker daemon" ([security](https://docs.docker.com/engine/security/)). The agent gets no socket unless you mount one. | Fully supported; the default everyone tests. | n/a | Start the inactive rootful service and switch context. | `docker-e2e.sh` already handles it (runs as your UID). |
| **Rootful Docker + `userns-remap`** | No. Container root becomes a subordinate UID, so the same problem as rootless, daemon-wide. Docker advises against bind mounts "into areas of the filesystem that the system user cannot write to" ([userns-remap](https://docs.docker.com/engine/security/userns-remap/)). **[V]** | Better than plain rootful, daemon still root. | Works as root user only. | n/a | Daemon config, affects every container. | Would need the same root special case. |
| **Docker Desktop for Linux** | Yes, expected: files go through VirtioFS into a VM. **[V]** that it "runs a Virtual Machine" with VirtioFS ([FAQ](https://docs.docker.com/desktop/troubleshoot-and-support/faqs/linuxfaqs/)); ownership details **[U]**. | Strong: "any malware that gains root privileges is restricted to the VM environment". | Supported. | Same product as the contributor's. | Heavy: KVM, QEMU, a desktop app. Free for personal use and small businesses; paid for larger organisations ([licence](https://docs.docker.com/subscription/desktop-license/)). Mint support **[U]**. | Works with the existing script (rootful inside the VM). |
| **gVisor (`runsc`) as Docker runtime** | Unchanged from the engine underneath. | Adds a user-space kernel between container and host. | Needs `--runtime=runsc` in `runArgs`, which breaks hosts without it. | No | `runsc install` edits the daemon config and restarts it ([quick start](https://gvisor.dev/docs/user_guide/quick_start/docker/)); rootless Docker works through RootlessKit ([rootless](https://gvisor.dev/docs/user_guide/rootless/)). **[V]** Chromium under gVisor **[U]**. | Per-host branch in `devcontainer.json`. |
| **Kata Containers** | Unchanged. | VM per container. | Same `--runtime` problem. | No | Needs "nested virtualization or bare metal" ([install](https://github.com/kata-containers/kata-containers/blob/main/docs/install/README.md)). Its Docker instructions could not be found (two URLs returned 404). **[U]** | Not evaluated further. |
| **Docker Sandboxes (`sbx`)** | Workspace is shared read-write into a microVM; ownership **[U]**. | Strongest of the list: "its own Linux kernel", "a separate Docker Engine inside the sandbox", outbound traffic through a policy proxy, API keys injected by the proxy so they stay outside ([isolation](https://docs.docker.com/sandboxes/security/isolation/)). **[V]** | Not a Dev Container tool; its own CLI and "kits". Supports Claude Code, Codex, OpenCode ([get started](https://docs.docker.com/sandboxes/get-started/)). | macOS 14+ on Apple silicon, Windows 11. | Linux: "Ubuntu 24.04 or later", KVM and the `kvm` group; "Docker does not test or support Docker Sandboxes on Ubuntu derivatives" ([install](https://docs.docker.com/sandboxes-cli/install/)). Mint is a derivative. Needs a Docker login; local pricing not stated on the pages read. **[V]** / **[U]** | The private Docker daemon would run `docker-e2e.sh` unmodified. **[I]** |
| **Plain VM (Lima)** | Your choice inside the VM. | Strong: own kernel. Lima documents this use: run agents in a VM to "prevent agents from directly reading, writing, or executing the host files", mount only the project with `limactl start --mount-only .:w` ([AI agents](https://lima-vm.io/docs/examples/ai/)). **[V]** | Not directly; you would run Docker inside the VM. | macOS and Linux hosts. | A VM to keep updated. | Rootful Docker inside the VM runs everything as today. **[I]** |

Incus and systemd-nspawn were not researched. **[U]**

### Recommendation

**Rootless Podman with `keep-id` on this host, driven by the Dev Container CLI.** It is the only option that keeps a rootless boundary, a non-root container user and a writable bind mount together, the reference CLI implements it without configuration, and it costs one distro package. Rootless Docker stays installed for `docker-e2e.sh` and everything else you use it for.

Fallbacks, in order: rootful Docker with a non-root user if Podman 4.9.3 and the CLI do not get along (mainstream, weaker boundary); Docker Sandboxes or a Lima VM if the agents ever handle untrusted repositories or you want a kernel boundary.

### Installing Podman on this host

Analysis only; nothing was installed. Host: Linux Mint 22.3 (Ubuntu noble base), x86_64.

The latest Podman is 6.2.1, released 2026-11-24 ([releases](https://github.com/podman-container-tools/podman/releases/latest); `containers/podman` redirects there). **[V]** There is no official route to it on this distro: Podman's install page tells Ubuntu and Linux Mint users to `apt-get install podman` ([installation](https://podman.io/docs/installation)), and that gives 4.9.3. **[V]**

Already in place **[T]**:

- **Subordinate IDs:** `/etc/subuid` and `/etc/subgid` hold `<user>:100000:65536`; `uidmap` is installed.
- **User namespaces:** `kernel.apparmor_restrict_unprivileged_userns = 0`.
- **Docker:** rootless Docker is active and can stay. Podman has no daemon and its own image store. **[I]** that the two coexist on the same subordinate ID range.

| Route | Version | Catch |
|---|---|---|
| Ubuntu `apt` | 4.9.3 **[T]** | Two majors behind; VS Code's docs name "Podman 5+". |
| `home:alvistack` on the openSUSE Build Service | 6.2.1 **[V]** ([repo listing](https://download.opensuse.org/repositories/home:/alvistack/xUbuntu_24.04/amd64/)) | One-person community repo whose packages run as root at install. Also replaces the system `crun` (1.32), `conmon`, `passt` and `containers-common`. |
| Build from source | 6.2.1 | Go toolchain plus about 15 dev packages ([build dependencies](https://podman.io/docs/installation#building-from-source)). noble's `netavark` 1.4.0 and `passt` (2024-02) probably need building too **[I]**. Every update is manual. |
| mise (`podman` is in its registry) | 6.2.1 | Not usable. The only Linux assets upstream publishes are `podman-remote-static-linux_*`, a client without an engine. **[V]** for the asset list, **[I]** that mise installs that asset. |
| Kubic `devel:kubic:libcontainers:unstable` | none | Dead end: its 24.04 directory no longer carries a `podman` package ([repo listing](https://download.opensuse.org/repositories/devel:/kubic:/libcontainers:/unstable/xUbuntu_24.04/amd64/)). **[V]** |

Steps for the two realistic routes:

**apt (4.9.3)**

1. `sudo apt install podman`. It pulls `crun`, `conmon`, `netavark`, `aardvark-dns`, `passt` or `slirp4netns`, and the containers config.
2. Check with `podman info` and a throwaway `podman run --rm --userns=keep-id` against a mounted scratch folder.

**alvistack (6.2.1)**

1. Add the repo's signing key under `/etc/apt/keyrings`.
2. Add a `sources.list.d` entry for `home:alvistack/xUbuntu_24.04`.
3. Pin it with an apt preferences file so only the Podman packages come from there.
4. `sudo apt update && sudo apt install podman`, then the same two checks.

For either route, do not install `podman-docker`: it puts a `docker` shim in front of the real Docker.

**Start with apt 4.9.3.** The Dev Container CLI needs only `--userns=keep-id` from Podman, and that flag exists in 4.9.3 **[I]**, so "latest" may not be needed. It is one command, signed by Ubuntu, and removable with `apt remove`. Move to alvistack only if the spike shows 4.9.3 failing.

### What a compromised agent can still reach

True for every bind-mount option, the recommended one included. **[V]** from Claude Code's docs ("Claude can still modify any file in the bind-mounted workspace, which appears directly on your host"; a session "that can reach the network can leak data Claude can read"), **[I]** for the repo-specific list.

- **Everything under the mounted repo root, read-write:** all worktrees, the shared `.git` (including `.git/hooks` and `.git/config`, which run or apply on the host later and do not show in `git diff`), `.env`, the cert private keys in `developer-local-settings/`, `.envrc`, `mise.toml`, `.claude/` and `.idea/` settings, `package.json` scripts. Review these before running them on the host after an unattended session.
- **The agent's own credentials** in its config volume.
- **The network**, unrestricted unless an egress firewall is added.
- **The host kernel's attack surface** as an unprivileged user in a user namespace. An escape lands as your user, who owns the rest of your home directory.
- **Not reachable:** the rest of your home (`~/.ssh`, cloud credentials, the mkcert root key), any container engine socket, other users' processes. Keep it that way: mount nothing else.

### macOS and Windows contributor

- **Default runtime:** Docker Desktop, where the engine runs in a VM. On macOS mounted files "will act as if they are owned by the container user you specify"; on Windows they "appear as if they are owned by `root`", yet the specified user can read and write them ([VS Code](https://code.visualstudio.com/remote/advancedcontainers/add-nonroot-user)). `updateRemoteUserUID` applies "on Linux" only. **[V]**
- **So the same file serves both.** `remoteUser: node` works on Docker Desktop (VM handles ownership), on rootful Linux Docker (`updateRemoteUserUID`) and on rootless Podman (`keep-id`). Only rootless Docker on Linux is left out. No per-host branch in the file; the Linux owner passes `--docker-path podman`. **[I]** from the three sources.
- **Three things to settle when that contributor arrives:** `mise.lock` covers `linux-x64` only (matters only if mise is used in the container on Apple silicon); a native Windows checkout path is not a valid container mount target, so the same-path mount below needs the repo inside WSL2; and screenshot baselines rendered on arm64 may differ from CI's x64, so baselines should keep coming from x64. **[I]**

## One image instead of nested Docker

Question from the owner: if Node, Playwright, browser dependencies and fonts are all in the dev container, is the separate e2e container still needed?

**It holds up.** The e2e image already *is* that container. Make it the dev container's image and let the script skip Docker when it is already inside. The separate container run stays for CI and for anyone on a host shell.

What it takes:

1. **One Dockerfile, two stages.** `Dockerfile.e2e` keeps its current content as stage `e2e` and gains a short stage `dev` on top (non-root `USER node`, a pre-created `~/.claude` owned by `node`, agent CLIs if not installed by Features). `devcontainer.json` builds target `dev`; `docker-e2e.sh` builds target `e2e`. Everything that affects rendering (Chromium build, system libraries, fonts) lives in the shared stage. Nothing in `dev` may install fonts or graphics libraries.
2. **A marker baked into the image**, e.g. `ENV POSTPONY_E2E_IMAGE=1` in the `e2e` stage. This answers the right question, "am I in the canonical image?", where `/.dockerenv` or a devcontainer variable would only say "some container".
3. **`docker-e2e.sh` branches on it:**

   ```bash
   # sketch, untested
   if [[ -n "${POSTPONY_E2E_IMAGE:-}" ]]; then
     exec env HOME=/opt/postpony-e2e-home TZ=UTC LANG=C.UTF-8 LC_ALL=C.UTF-8 \
       APP_TLS_ENABLED=true APP_TLS_CERT_DIR=/opt/postpony-e2e-certs \
       NODE_EXTRA_CA_CERTS=/opt/postpony-e2e-certs/rootCA.pem \
       APP_USE_FIXTURES=true E2E_IGNORE_HTTPS_ERRORS=false \
       APP_DB_URL="file:$(mktemp -u /tmp/postpony-e2e-XXXXXX.db)" "$@"
   fi
   ```

   `package.json` does not change: `npm run e2e` still calls the script.
4. **Move `HOME=/opt/postpony-e2e-home` out of the Dockerfile's `ENV`** and into the script (both branches). The NSS store with the test CA lives there, but as a global `ENV` it would also become the dev user's home, which must be writable for agent config.
5. **Do not pin the port in the inside branch.** On the host every `docker run` has its own network, so a fixed 3001 is safe. Inside one dev container, two worktrees running e2e at once would collide. `playwright.config.ts` already reads `E2E_APP_PORT` from the worktree's `.env`, so leaving it unset does the right thing. Same reason for the per-run DB file above.
6. **`npm ci` in `postCreateCommand`** (and after lockfile changes). The host-script path gets `node_modules` from the image at `/workspace`; the inside path uses the workspace's own.

What stays different, and why it is acceptable:

| | CI / host script | Inside the dev container |
|---|---|---|
| Image freshness | Rebuilt with `--pull` every run | As old as the last dev container rebuild |
| `node_modules` | Baked at image build | Workspace copy, can go stale |
| User | Runner's UID, or `0:0` under rootless Docker | `node` |
| Workspace path | `/workspace` | Host path (see worktrees) |
| Port | Fixed 3001 | Per-worktree `E2E_APP_PORT` |

None of these change pixels; the shared stage does. **[I]**

Byte-stability caveat that exists today already: the image is not pinned. `node:26-bookworm` floats, `apt-get` installs current packages, and `--pull` refreshes the base on each run, so two builds a week apart can differ. "Same Dockerfile" is what CI and local share now, and `maxDiffPixelRatio: 0.02` absorbs the rest. Publishing one image to a registry and pulling it by digest in all three places would make it exact, at the cost of a registry to manage. Not worth it yet. **[V]** for the facts, **[I]** for the judgement.

Also unchanged: the `unit` CI job runs on the runner through mise, not in the image. `npm run verify` inside the container works end to end because the image carries Chromium for the Vitest browser project (`PLAYWRIGHT_BROWSERS_PATH`). **[I]**

## Findings per question

### 1. What a Dev Container adds over mise + `.env`

| Promise | Status here |
|---|---|
| Agent isolation for unattended runs | **The reason to adopt.** Not provided by mise. See [7](#7-coding-agents). |
| Onboarding for a second contributor on another OS | Now relevant (decision 4). The same file gives them Node, Chromium and system libraries without host setup. **[I]** |
| Reproducible tool versions | Already there: `mise.lock` with checksums, same lock used in CI. **[V]** |
| OS-level dependencies (browser libraries, fonts) | Already containerised in `Dockerfile.e2e`; the dev container reuses that image. **[V]** |
| CI parity | Already there for e2e (same script locally and in CI). **[V]** |
| Isolation from host state (`/etc/hosts`, mkcert CA) | Partly, but the host browser still needs the hosts entry and the CA. **[I]** |

### 2. mise and Dev Containers together

- **mise's own answer is "install mise inside the container".** `mise generate devcontainer` emits a `devcontainer.json` with a mise Feature and `"postCreateCommand": "mise install"` ([CLI reference](https://mise.jdx.dev/cli/generate/devcontainer.html), [Docker cookbook](https://mise.jdx.dev/mise-cookbook/docker.html)). **[V]**
- **The Feature it references is community-maintained, not official.** Running `mise generate devcontainer` with mise 2026.12.11 on this machine printed `"ghcr.io/devcontainers-extra/features/mise:1"`. That lives in [`devcontainers-extra/features`](https://github.com/devcontainers-extra/features), not in the official [`devcontainers/features`](https://github.com/devcontainers/features), and not under `jdx`. **[V]** Whether jdx publishes its own Feature elsewhere: **[U]**.
- **Without a Feature:** `COPY --from=ghcr.io/jdx/mise:<version> /usr/local/bin/mise /usr/local/bin/mise`, then `mise trust && mise install --locked` ([Docker cookbook](https://mise.jdx.dev/mise-cookbook/docker.html)). The cookbook warns that `RUN`/`CMD` do not activate mise (use shims or `mise exec --`). **[V]**
- **Conclusion under the one-image design:** Node comes from the base image `node:26-bookworm`, exactly as it does for CI's e2e job today. That keeps the existing duplication (Node major in `mise.toml` and in `FROM`) and adds no third place. Add mise to the `dev` stage only when an agent needs `sqlite`, `turso` or `mkcert` inside; use the `COPY --from` line then, not the community Feature. **[I]**

### 3. TLS, mkcert and the hostname

- **A CA created inside the container is not trusted by the host browser.** `mkcert -install` installs into the trust stores of the machine it runs on ([mkcert README](https://github.com/FiloSottile/mkcert)). **[V]** for mkcert's behaviour, **[I]** for the container consequence.
- **The documented way to share a CA** is to copy `rootCA.pem` (never `rootCA-key.pem`), set `$CAROOT`, and run `mkcert -install` on the other system. Node needs `NODE_EXTRA_CA_CERTS` ([mkcert README](https://github.com/FiloSottile/mkcert)). `Dockerfile.e2e` already does this for its own throwaway CA. **[V]**
- **Dev server certs: generate on the host, use through the mount.** The certs are in `developer-local-settings/conf/certs/` inside the repo, so the bind mount carries them in, and the host browser already trusts them. **[V]** that the files are in the workspace, **[I]** that nothing else is needed.
- **e2e certs:** the image's own CA and cert, selected by the script's env. Independent of the host. **[V]**
- **Hostname and binding.** The app binds to `APP_HOSTNAME`. Inside a container `game-scheduler.localhost` must resolve to loopback (`--add-host`, as the e2e script does), which binds the server to the container's loopback. VS Code forwarding handles that: "Forwarded ports … actually look like `localhost` to the application" ([VS Code docs](https://code.visualstudio.com/docs/devcontainers/containers)). A plain published port does not reach a loopback-bound server. **[I]** Binding to `0.0.0.0` would change the cert file name the app looks for, because one setting drives both. **[V]** from `src/index.ts`.
- **Consequence for option A:** the Dev Container CLI README does not mention port forwarding ([README](https://github.com/devcontainers/cli)), so assume a dev server started *inside* the container is not reachable from the host browser. That is fine for the intended split: agents run tests and e2e inside (which need no host access); you run `npm run dev` on the host as today. A contributor using VS Code gets forwarding. **[I]**, **[U]** for the CLI.

### 4. Playwright and Vitest browser mode

- **Official image:** `mcr.microsoft.com/playwright:v<version>-noble` contains browsers and system dependencies; the image version must match the project's Playwright version ([Playwright Docker](https://playwright.dev/docs/docker)). **[V]**
- **It ships Node 24** (`ARG NODE_VERSION=24` in [`Dockerfile.noble` at v1.63.0](https://github.com/microsoft/playwright/blob/v1.63.0/utils/docker/Dockerfile.noble)); `package.json` requires `node >=26`. So it is not a drop-in base, and `Dockerfile.e2e` (`node:26-bookworm` + `npx playwright install --with-deps chromium`) remains the right base for the shared image. **[V]** for the facts, **[I]** for the conclusion.
- **A fixed container stabilises screenshots, and Playwright says so:** "For consistent screenshots, run tests in the same environment where the baseline screenshots were generated" ([snapshots](https://playwright.dev/docs/test-snapshots)). **[V]** The docs' "hardware" caveat still applies between machines; `maxDiffPixelRatio: 0.02` absorbs that. **[I]**
- **Flags:** Playwright recommends `--init` and `--ipc=host` for Chromium. `docker-e2e.sh` uses neither and the suite passes in CI, and `--ipc=host` shares the host's IPC namespace with the agent's container, so the sketch leaves both out. **[V]** for the docs and the script, **[I]** for the choice.
- **Vitest browser mode** uses Playwright's Chromium through `@vitest/browser-playwright`, so the same image runs it. It takes no screenshots. **[V]**
- **Nested Docker:** solved by design, see [one image](#one-image-instead-of-nested-docker). The alternative, the docker-outside-of-docker Feature, needs host paths for bind mounts and a socket override under rootless ([Feature README](https://github.com/devcontainers/features/blob/main/src/docker-outside-of-docker/README.md)), and handing an unattended agent an engine socket defeats the boundary. **[V]** / **[I]**

### 5. Git worktrees and branch-derived ports

- **Pointers are absolute by default.** A linked worktree's `.git` is a file pointing at `<main>/.git/worktrees/<name>`; "Link worktrees using relative paths or absolute paths (default)" ([git-worktree](https://git-scm.com/docs/git-worktree)). In a scratch repo with host git 2.56.1: `worktrees/abs/.git` contained the full host path, and after moving the repo git failed with "gitfile does not point to a valid repository". PostPony has no linked worktree at the moment and `worktree.useRelativePaths` is unset, so new ones will be absolute. The `app-setup-worktree` skill only says to create them in `./worktrees`. **[V]**, **[T]**
- **Because worktrees live inside the project, one mount covers everything**, the main `.git` included. What remains is only whether the absolute paths resolve. Two ways:
  - **Mount at the same absolute path as on the host (recommended).** `workspaceMount` with `target=${localWorkspaceFolder}`. Absolute pointers stay valid, any git version works, the repo format does not change, and paths in tool output match between host and container. A same-path mount resolved the absolute pointer in the scratch test. **[T]** Limits: a native Windows path cannot be a mount target (use WSL2). **[I]**
  - **Relative worktree paths.** `git worktree add --relative-paths` or `worktree.useRelativePaths=true`; `git worktree repair --relative-paths` converts existing ones. Introduced in Git 2.48 together with "a new repository extension to prevent older Git versions from mis-interpreting worktrees created with relative paths" ([2.48 release notes](https://github.com/git/git/blob/master/Documentation/RelNotes/2.48.0.adoc)). In the scratch test the relative pointer (`gitdir: ../../.git/worktrees/rel`) survived the move. **[V]**, **[T]** The catch: the extension applies to the whole repository. `node:26-bookworm` ships git 2.39.5, and there every git command, in the main checkout too, failed with "fatal: unknown repository extension found: relativeworktrees". **[T]** So this route needs git ≥ 2.48 in the image and on every machine and tool that touches the repo.
- **`devcontainer up --mount-git-worktree-common-dir`** (CLI ≥ 0.81.0) exists for the other layout, where only a worktree folder is mounted, and "requires the worktree to be created with relative paths" ([source](https://github.com/devcontainers/cli/blob/main/src/spec-node/devContainersSpecCLI.ts)). Not needed here. **[V]**
- **Create worktrees from either side.** With the same-path mount, a worktree created on the host works inside and the reverse. **[I]**
- **Ports.** `forwardPorts` is a static list ([reference](https://containers.dev/implementors/json_reference/)), and the CLI documents no forwarding. Inside one shared container the branch-derived `APP_PORT` / `E2E_APP_PORT` scheme keeps doing its job: it separates parallel worktrees in the same network namespace. **[I]**
- **DevPod:** worktrees unsupported; feature request [#512](https://github.com/loft-sh/devpod/issues/512) was closed by the stale bot on 2025-05-08, and [#1597](https://github.com/loft-sh/devpod/issues/1597) reports the "not a git repository" failure. **[V]**

### 6. JetBrains

No longer a factor in the decision (decision 5): the IDE stays on the host and edits the bind-mounted files; agents in the container do not talk to it. For reference, from IntelliJ IDEA / WebStorm 2026.3 help:

- Two attach modes exist: a backend in the container with JetBrains Client, and a native in-window mode that is on by default but "still in development" ([overview](https://www.jetbrains.com/help/idea/connect-to-devcontainer.html), [native mode](https://www.jetbrains.com/help/idea/open-project-with-dev-container-natively.html)). **[V]**
- "Podman support is under development"; Colima is unsupported; rootless Docker is not mentioned ([prerequisites](https://www.jetbrains.com/help/idea/prerequisites-for-dev-containers.html)). So attaching a JetBrains IDE to the recommended Podman container is not something to count on. **[V]** / **[I]**
- Known gaps: only `label` of the port attributes, no host requirements, leftover volumes to delete by hand ([limitations](https://www.jetbrains.com/help/idea/dev-container-limitations.html), [FAQ](https://www.jetbrains.com/help/idea/faq-about-dev-containers.html)). **[V]**
- No formatting consequence: code is formatted by Prettier from `node_modules` (`npm run format`, `lint:format`, the Claude edit hook), which runs inside the container like any other npm script; the IDE is not involved. **[I]**

### 7. Coding agents

**Claude Code** ([devcontainer](https://code.claude.com/docs/en/devcontainer), [sandbox environments](https://code.claude.com/docs/en/sandbox-environments.md), [permission modes](https://code.claude.com/docs/en/permission-modes.md)), all **[V]** unless marked:

- **Install:** the Feature `ghcr.io/anthropics/devcontainer-features/claude-code:1.0`. It installs the latest release and Node if the image lacks it. Pin with `npm install -g @anthropic-ai/claude-code@X.Y.Z` in the Dockerfile plus `DISABLE_AUTOUPDATER=1`.
- **Login persistence:** a named volume at `~/.claude` and `CLAUDE_CONFIG_DIR` pointing to it. A `CLAUDE_CODE_OAUTH_TOKEN` from `claude setup-token` is the alternative.
- **Unattended mode:** `--dangerously-skip-permissions`, "Required: a container, VM, or the sandbox runtime; on Linux and macOS, run it as a non-root user". Refused as root, tested (see [above](#the-rootless-docker-conflict-is-real)).
- **Stated limits:** "dev containers do not prevent a malicious project from exfiltrating anything accessible inside the container, including the Claude Code credentials"; "Avoid mounting host secrets such as `~/.ssh`".
- **Firewall:** the reference container's `init-firewall.sh` restricts egress and needs `NET_ADMIN` and `NET_RAW` through `runArgs`; "a working example rather than a maintained base image". Whether it works under rootless Podman or rootless Docker: **[U]**.
- **Docker Sandboxes** is named in Anthropic's docs as the microVM option: "a standalone product from Docker that can run Claude Code in a microVM with its own Docker daemon".

**Other agents**, from their own docs, **[V]**:

| Agent | Unattended switch | What the docs say about containers | Root restriction |
|---|---|---|---|
| Codex CLI | `--dangerously-bypass-approvals-and-sandbox` (`--yolo`), or `--sandbox danger-full-access` | "When you run Linux in a containerized environment such as Docker, the sandbox may not work"; configure the container as the boundary and run with full access inside. Same exfiltration warning as Anthropic's ([approvals and security](https://learn.chatgpt.com/docs/agent-approvals-security.md)). | None documented |
| Gemini CLI | `--yolo` / `--approval-mode=yolo` ([configuration](https://geminicli.com/docs/reference/configuration/)) | Has its own Docker/Podman sandbox (`--sandbox`) and passes `--userns=keep-id` itself under rootless Podman ([sandbox](https://geminicli.com/docs/cli/sandbox/)). Inside a dev container that would be nested; not needed. | None documented |
| OpenCode | Permission rules in config; no skip flag. The base policy already allows everything except reading `.env` files ([permissions](https://opencode.ai/docs/permissions/)) | Nothing on containers; "`shell` runs with the host user's filesystem, process, and network authority" | None documented |

So only Claude Code forces the non-root user. The container boundary itself is agent-agnostic. How the other three behave as root or non-root at runtime was not tested. **[U]**

### 8. Costs

- **Disk.** The e2e image is 3.9 GB locally (`postpony-e2e:local`). Podman keeps its own image store, so the dev container image is a second copy of roughly that size, plus the agent layers and config volumes. **[T]** for the measurement, **[I]** for the estimate.
- **`node_modules`.** On this host the workspace copy can be shared between host and container: both are linux-x64 glibc. On macOS it cannot (different binaries); that contributor needs a volume over `node_modules` and a step that makes it writable for `node`. **[I]**, untested.
- **Build and start time.** Not measured. **[U]**
- **Bind-mount performance.** The slowdown warnings are about macOS and Windows: "Since macOS and Windows run containers in a VM, 'bind' mounts are not as fast as using the container's filesystem directly" ([VS Code performance](https://code.visualstudio.com/remote/advancedcontainers/improve-performance)). **[V]** That native Linux bind mounts are effectively free: **[I]**.
- **Maintenance.** One Dockerfile (already maintained), one `devcontainer.json`, one Feature, Podman from the distro, the Dev Container CLI (`npm i -g @devcontainers/cli`, 0.93.0, needs Node). The firewall allowlist if used. **[I]**

### 9. CI

- **No change needed.** The `e2e` job keeps calling `./scripts/docker-e2e.sh`, which builds target `e2e` of the shared Dockerfile. GitHub's runners are not "inside", so the marker branch is not taken. **[I]**
- **Not recommended now:** [`devcontainers/ci`](https://github.com/devcontainers/ci) or `devcontainer build`/`exec` in CI. They would run CI in the `dev` stage with agent tooling and add an image build or registry pull to the `unit` job for no gain in parity. `devcontainers/ci` health is moderate (latest release 2026-06-01, 78 open issues and PRs). The CLI still has `stop` and `down` unimplemented ([README](https://github.com/devcontainers/cli)). **[V]** for the facts, **[I]** for the judgement.

## DevPod

### How it works

- **Architecture:** client-only; it deploys an agent into the container, the agent runs an SSH server, and the IDE connects over SSH ([how it works](https://github.com/loft-sh/devpod/blob/main/docs/pages/how-it-works/overview.mdx)). **[V]**
- **Providers:** official ones are `docker`, `kubernetes`, `ssh`, `aws`, `gcloud`, `azure`, `digitalocean`; community ones include Hetzner, Exoscale, Scaleway, OVHcloud and others ([add provider](https://devpod.sh/docs/managing-providers/add-provider)). Machine providers create a VM; non-machine providers (Docker, SSH, Kubernetes) work with containers directly ([providers](https://devpod.sh/docs/managing-providers/what-are-providers)). Cloud providers stop idle machines after 5-10 minutes by default ([inactivity timeout](https://github.com/loft-sh/devpod/blob/main/docs/pages/developing-in-workspaces/inactivity-timeout.mdx)). **[V]**
- **JetBrains:** via JetBrains Gateway only. `devpod up <ws> --ide webstorm` (or `intellij`, `goland`, …) "will install the … server binary into the workspace and then open JetBrains Gateway"; Gateway and a JetBrains subscription are prerequisites ([connect](https://devpod.sh/docs/developing-in-workspaces/connect-to-a-workspace), [JetBrains quickstart](https://github.com/loft-sh/devpod/blob/main/docs/pages/getting-started/quickstart-jetbrains.mdx)). That is the backend + JetBrains Client model, not the native in-window mode. **[V]**, last sentence **[I]**.
- **SSH:** DevPod adds a `<workspace>.devpod` host to `~/.ssh/config`; any SSH-capable tool can connect ([connect](https://devpod.sh/docs/developing-in-workspaces/connect-to-a-workspace)). **[V]**
- **Port forwarding:** runs over that SSH session. "DevPod relies on an active SSH session to perform port forwarding to the local host"; with `--ide none` you must keep `devpod ssh <workspace>` open ([troubleshooting](https://github.com/loft-sh/devpod/blob/main/docs/pages/troubleshooting/troubleshooting.mdx)). How `forwardPorts` from `devcontainer.json` is honoured is not documented on the pages read. **[V]** / **[U]**
- **Credentials:** git HTTPS credentials through a credential helper, SSH keys through agent forwarding, Docker registry credentials through a helper, all on by default; GPG forwarding opt-in ([credentials](https://devpod.sh/docs/developing-in-workspaces/credentials)). Note this is the opposite of Anthropic's advice not to expose host credentials to an unattended agent. **[V]** / **[I]**
- **Dotfiles:** `--dotfiles <repo>` clones a dotfiles repo and runs `install.sh` or similar, else symlinks the dotfiles ([dotfiles](https://devpod.sh/docs/developing-in-workspaces/dotfiles-in-a-workspace)). **[V]**
- **Prebuilds:** `devpod build <repo> --repository <registry>` pushes an image tagged `devpod-<hash of config>`; `devpod up` uses it if found ([prebuilds](https://devpod.sh/docs/developing-in-workspaces/prebuild-a-workspace)). **[V]**
- **Local folders:** the docs say DevPod "will sync the folder into the remote machine" ([create a workspace](https://devpod.sh/docs/developing-in-workspaces/create-a-workspace)). Whether the local `docker` provider bind-mounts instead of copying: **[U]**.
- **Worktrees:** not supported; see [5](#5-git-worktrees-and-branch-derived-ports). **[V]**
- **Unsupported spec parts:** `userEnvProbe`, `waitFor`, parallel lifecycle scripts ([devcontainer.json in DevPod](https://devpod.sh/docs/developing-in-workspaces/devcontainer-json)). **[V]**

### Project health (GitHub API, 2026-12-19)

`loft-sh/devpod`, all **[V]**:

| Signal | Value |
|---|---|
| Latest stable release | v0.6.15, 2025-03-10 (21 months ago) |
| Latest prerelease | v0.7.0-alpha.34, 2025-06-23 |
| Last commit on `main` | 2025-11-14, a one-line docs clarification. Before that 2025-07-24 and 2025-06-23. |
| Commits since 2025-12-19 | 0 |
| PRs merged since 2025-12-19 | 0 |
| Open now | 5 issues, 30 PRs |
| Issues since 2025-12-19 | 23 opened, 98 closed. With no merges, the closures are the stale bot ("closed because it has been inactive for 30 days"), not fixes. Last clause **[I]**. |
| Archived | No. 15.4k stars. README still says "We are hiring!" |

- **Maintainer statement:** none in the repo. The issue ["Still Maintained?" (#1915)](https://github.com/loft-sh/devpod/issues/1915), opened 2025-09-11, got no reply from a maintainer and was closed by the stale bot on 2026-09-02. A commenter there posted a screenshot of a Slack message attributed to the vendor (now vCluster Labs): commercial DevPod work "paused", "We're not abandoning the OSS project". That is second-hand and I could not verify it. **[V]** for the issue, **[U]** for the Slack statement.
- **Active fork:** [`skevetter/devpod`](https://github.com/skevetter/devpod), 217 stars, latest release v0.26.3 on 2026-10-02, last push 2026-12-16. Its README now opens with a notice that the maintainer is working on a successor, Devsy; the pinned issue says "my primary development efforts will now be focused on Devsy" and that PRs to the fork are reviewed "when time permits" ([skevetter/devpod#773](https://github.com/skevetter/devpod/issues/773)). **[V]** Devsy itself was not evaluated. **[U]**

Plainly: upstream DevPod is unmaintained in practice, and the only active fork is in hand-over. Not a foundation to add to a project that avoids dependencies.

### Runners compared for this use case

One Linux developer today (a macOS/Windows contributor later), IDE on the host, coding agents unattended in the container.

| | JetBrains built-in | Dev Container CLI | VS Code | DevPod |
|---|---|---|---|---|
| Maintained | Yes (2026.3) | Yes (0.93.0, Dec 2026) | Yes, reference implementation | No (see above) |
| Extra install | None | `npm i -g @devcontainers/cli`, needs Node 22+ | VS Code + extension | DevPod + JetBrains Gateway |
| IDE in container | Native in-window mode ("still in development") or backend + Client | None; terminal only | Yes | JetBrains via Gateway (backend + Client) |
| Worktrees | **[U]** | Same-path mount, or `--mount-git-worktree-common-dir` + relative paths | **[U]** | Unsupported |
| Rootless Podman | "under development" | Yes, adds `keep-id` itself | Yes, via Docker Path | **[U]** |
| Port forwarding | Only `label` attribute documented | Not documented | Full, loopback-aware | Over SSH session |
| Remote machines | Via SSH Docker connection | No | Via Remote-SSH | Yes, its main feature |
| Fits "IDE on host, agent in container" | No, it moves the IDE's project | **Yes** | No | Possible via `--ide none` + SSH |

What DevPod adds over the others here: only remote providers. Locally it is another layer over the same Docker daemon, and its JetBrains path is strictly the older Gateway route. **[I]**

Are remote providers worth having? They would let agents run on another machine (a home server over the `ssh` provider, or a cloud VM that auto-stops). That is real, but Claude Code already offers cloud sessions "in an isolated, Anthropic-managed virtual machine" with no infrastructure ([sandbox environments](https://code.claude.com/docs/en/sandbox-environments.md)), and a plain `ssh` to any machine with the repo checked out needs no DevPod. **[V]** for the alternative, **[I]** for the judgement.

## Decisions left for the owner

1. **Install Podman next to rootless Docker?** It is the recommendation, and the one new host dependency. If not: rootful Docker with a non-root user (weaker boundary), or stay on rootless Docker with a root container user and accept that Claude Code then runs in auto mode instead of bypass.
2. **Which agents go into the image,** and which credential each gets. Prefer a token scoped to this use over your main login; whatever is in the container can be exfiltrated by a compromised session.
3. **Egress firewall or not.** Without it the agent can reach the whole network. With it you maintain an allowlist (model API, npm registry, GitHub, click-tt.ch for live runs) and need `NET_ADMIN`, untested under rootless.
4. **Worktree route:** same-path mount (recommended) or relative paths with git ≥ 2.48 everywhere.
5. **One container for the repo root, or one per worktree.** One is simpler and matches `./worktrees/`; it also means every agent sees every worktree and the shared `.git`.
6. **Git identity and pushing from inside.** Commits need `user.name`/`user.email` in the container; pushing needs a credential in the container. Leaving push on the host keeps one more secret out.
7. **Remove yourself from the `docker` group?** It is root-equivalent whenever the inactive rootful daemon is started. Unrelated to the dev container, found while checking.
8. **Update `AGENTS.md`.** It describes `npm run e2e` as plain Playwright on `$E2E_APP_PORT`. Under the one-image design that becomes true again inside the container and stays wrong on the host; the text should say both.

## Sketch: `devcontainer.json`

**A sketch. Not tested, not created in the repo.** It targets option A with the recommended runtime: agents in the container, IDE on the host, opened with `devcontainer up --workspace-folder . --docker-path podman` on this machine and with plain Docker Desktop elsewhere. It assumes the `dev` stage and the script change from [one image](#one-image-instead-of-nested-docker).

```jsonc
// .devcontainer/devcontainer.json — SKETCH, UNTESTED
{
  "name": "postpony",
  // Shared with CI and scripts/docker-e2e.sh (which build target "e2e").
  "build": { "dockerfile": "../Dockerfile.e2e", "context": "..", "target": "dev" },
  "features": {
    // Installs the latest Claude Code. Other agents: add to the dev stage.
    "ghcr.io/anthropics/devcontainer-features/claude-code:1.0": {}
  },
  // UID 1000 in node:26-bookworm. Non-root is what Claude Code's bypass mode
  // requires. Podman on Linux: the CLI adds --userns=keep-id. Docker Desktop:
  // the VM handles ownership. Rootless Docker: does NOT work (see document).
  "remoteUser": "node",
  // Same absolute path as on the host, so absolute worktree pointers in
  // worktrees/*/.git resolve. Not valid for a native Windows path; use WSL2.
  "workspaceMount": "source=${localWorkspaceFolder},target=${localWorkspaceFolder},type=bind",
  "workspaceFolder": "${localWorkspaceFolder}",
  "runArgs": [
    "--add-host=game-scheduler.localhost:127.0.0.1" // same as scripts/docker-e2e.sh
  ],
  "mounts": [
    // Keep the Claude login across rebuilds. The dev stage must pre-create
    // /home/node/.claude owned by node, or the fresh volume is root-owned.
    "source=postpony-claude-${devcontainerId},target=/home/node/.claude,type=volume"
  ],
  "containerEnv": {
    "CLAUDE_CONFIG_DIR": "/home/node/.claude"
  },
  // Dev-server certs come from developer-local-settings/conf/certs through the
  // workspace mount (issued by the HOST mkcert CA). e2e uses the image's own CA.
  "postCreateCommand": "npm ci"
}
```

Left out on purpose:

- **`forwardPorts`.** Agents do not need the host browser, and the CLI does not document forwarding. Add `[3000]` when someone opens the container in VS Code.
- **`--init`, `--ipc=host`.** The e2e script runs without them today.
- **A `node_modules` volume.** Not needed on a linux-x64 host. Needed on macOS, together with an ownership fix.
- **Egress firewall.** Decision 3 above.
- **mise.** Node comes from the base image, as in CI's e2e job.
- **Anything from the host home directory.** No `~/.ssh`, no git credentials, no engine socket.

## What was tested on this machine

All in a scratch directory with images already present (`busybox`, `node:26-bookworm`); nothing was built, pulled or configured.

| Check | Result |
|---|---|
| Rootless Docker, bind mount, `--user 1000:1000` | Files appear as `0:0`; write denied |
| Same, as container root | Write succeeds; file owned by host UID 1000 |
| `--userns=host`, `--userns=keep-id` on rootless Docker | No effect; rejected |
| `unshare --user` inside the container | "Operation not permitted" |
| Host ACL for UID 100999 on the mounted directory | Container UID 1000 can write; file owned by 100999 on the host |
| Claude Code 2.1.353 as root in a container, `--dangerously-skip-permissions -p` (no network) | Refused with the documented message |
| Same with `IS_SANDBOX=1` | Still refused |
| `git worktree add` (git 2.56.1), default | Absolute path in `.git` file; breaks when the repo moves |
| `git worktree add --relative-paths` | Relative pointer; survives the move; sets `extensions.relativeWorktrees` |
| git 2.39.5 in `node:26-bookworm` on that repo | "fatal: unknown repository extension found: relativeworktrees" |
| Bind mount at the identical absolute path | Absolute worktree pointer resolves |
| `apt-cache policy podman`, `/etc/subuid`, `/etc/subgid`, `sysctl kernel.apparmor_restrict_unprivileged_userns` (read-only) | Candidate 4.9.3; `<user>:100000:65536` in both; `0` |

## Could not verify

- **Anything about Podman at runtime.** It is not installed. `keep-id` ownership on the bind mount, the CLI's automatic flag, Podman 4.9.3 against Dev Container CLI 0.93.0 and against Features, volume ownership under `keep-id`, and coexistence with rootless Docker on the same subordinate ID range are from documentation and source only.
- **Podman install routes.** No route was run or simulated. Open points: 4.9.3 against the "Podman 5+" line in VS Code's docs; whether alvistack's `podman` 6.2.1 resolves against noble's `netavark` and `aardvark-dns` 1.4.0 (the listing showed neither package under those names); whether apt picks `crun` cleanly next to the `runc` that Docker's `containerd.io` ships.
- **The sketch, the two-stage Dockerfile and the script branch.** Reasoned from the repo files, not built or run. In particular: Chromium and the read-only `HOME` as user `node`, and `npm ci` into the workspace from inside.
- **Egress firewall** (`init-firewall.sh`, `NET_ADMIN`) under rootless Podman or rootless Docker.
- **Other agents at runtime.** Codex, Gemini CLI and OpenCode were checked in their docs only; none is installed here.
- **What `IS_SANDBOX` is for.** Undocumented; present as a string in the binary; no effect on the root check in 2.1.353. Its purpose is unknown.
- **Docker Desktop for Linux:** whether Linux Mint is supported, and how shared-file ownership appears to a non-root container user.
- **Docker Sandboxes:** local-use pricing and licence, behaviour on Linux Mint (documented as unsupported for Ubuntu derivatives), file ownership in the shared workspace, any `devcontainer.json` support.
- **Kata with Docker.** Both URLs tried for its Docker instructions returned 404.
- **gVisor with Chromium and Playwright.**
- **Incus and systemd-nspawn.** Not researched.
- **Dev Container CLI port forwarding.** The README does not mention it; the source was not read for it.
- **JetBrains:** attaching to a Podman-run dev container ("under development"), worktree handling, the native-mode default in WebStorm. No longer decision-relevant.
- **DevPod:** the vendor's Slack statement (second-hand screenshot only); whether the local Docker provider bind-mounts or copies a local folder; how `forwardPorts` is honoured; the Devsy successor.
- **A first-party mise Dev Container Feature.** Not found, not searched exhaustively.
- **Build, rebuild and start times; Linux bind-mount and file-watch performance.** Not measured.
- **Ubuntu's package page for Podman** was unreachable (connection reset); the 4.9.3 figure is from `apt-cache policy` on this machine.
