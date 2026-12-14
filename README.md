# kodi

**kodi.dev** — a Claude Code-native agent orchestrator. It installs a thin harness into
any project — a `SessionStart` bootstrap, phase skills, and a neutral team of sub-agents —
plus a deterministic CLI that proxies your **ticket board** and **pull requests**. It runs
**inside** a Claude Code session: you drive the phases, the agents do the work, and the CLI
is the only thing that touches your board or opens a PR.

---

## Quick start

No global install needed — run it through `npx`:

```bash
cd your-project
npx kodi-dev init          # required once per project (see below)
npx kodi-dev tickets list
```

Prefer a global binary?

```bash
npm install -g kodi-dev
kodi init
```

Or build & install from a local clone (no npm registry) — see the `Makefile`:

```bash
make install               # build + install the kodi binary globally from source
```

---

## `kodi init` — required in every project

`kodi init` is the one command you must run before anything else. It:

- records the **kodi version** and asks where each **artifact folder** goes;
- wires **six hooks**, each a `kodi hook <name>` subcommand (see [Hooks](#hooks));
- installs the **commands** (`/kodi-discover`, `/kodi-design`, `/kodi-plan`, `/kodi-clarify`,
  `/kodi-tasks`, `/kodi-build`, `/kodi-autopilot`) plus the on-demand ones
  (`/kodi-security`, `/kodi-refactor`), the **sub-agents**, and a `docs/` scaffold;
- configures your **board provider**, and writes `.claude/kodi-dev.yaml` — every field
  it can write, and every field it can't, is listed in full in [Configuration
  reference](#configuration-reference-kodi-devyaml) below.

It is **safe to re-run** — and re-running is how you upgrade a project or change its
board provider. Every run **reinstalls the kodi baseline**: the packaged agents, skills
and rules are copied over the installed ones (so a project picks up the agents and
skills of your current kodi version, and local edits to them are replaced), and kodi's
`.claude/settings.json` block — the hooks and the permission rules — is re-asserted,
restoring anything that was deleted or edited away.

Everything kodi does **not** ship is left alone: your own agents and skills, your own
hooks, permission rules and env vars all survive a re-run untouched. Agents and skills a
previous kodi shipped and the current one **retired** ARE deleted on re-run, so an
upgraded project ends up with exactly the current roster. In 1.5.0 that is the whole
hub-and-spoke planning roster (`architect`, `ux-lead`, `detail`, `phases`, `qa-planning`
and their leaves), the briefing agents (`brief`, `brownfield-wu`, `greenfield-wu`) and
the skills `discover`, `oplan`, `oreplan`, `tickets`, `retickets`, `ticket-start`,
`security`, `refactor`. In 1.7.0 it was the nested build roster (`build-orchestrator`,
`backend-engineer`, `frontend-engineer`, `backend-qa`, `frontend-qa`), the rule
`ticket-completion.md`, and the `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH: "5"` env entry
an earlier init wrote (a value you set yourself is kept). In 1.9.0 the commands were
renamed from `kodi.<name>` to `kodi-<name>` (`/kodi.build` is now `/kodi-build`), so the
old `.claude/skills/kodi.*` folders are removed. In 1.10.0 `ui-designer` was retired:
design moved before planning, as the `/kodi-design` artifact.

### Hooks

Every hook is a `kodi hook <name>` subcommand, versioned and tested with the CLI. All
but the first read the ` ```kodi-gate ` block in `CLAUDE.md` (see `kodi gate` below) or
the file being edited, and do nothing when there is nothing to enforce.

| Event                     | Hook            | What it does                                                                                                              |
| ------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `SessionStart`            | `session-start` | injects the kodi persona, commands and laws                                                                               |
| `Stop`                    | `stop-gate`     | runs the scoped checks for every path the slice changed; red continues the turn with the failing output. No diff, no run. |
| `PreToolUse` Bash         | `guard-gate`    | refuses the project's full gate unless `KODI_FULL_GATE=1` (set by `kodi gate --full --confirm`)                           |
| `PreToolUse` Bash         | `guard-push`    | refuses a forced push except to `slice/kodi-*` or a running autopilot run's branch; fails closed                          |
| `PreToolUse` Edit\|Write  | `guard-adr`     | refuses an edit to an ADR whose status reads `Accepted`; fails closed                                                     |
| `PostToolUse` Edit\|Write | `format`        | runs the formatter the block declares for the edited file                                                                 |

These hooks live in `.claude/settings.json`, so they are the repository's: everyone who
opens it in Claude Code runs them, under Claude Code's workspace-trust rules for
settings-file hooks. Review them like any other code you run.

### Choose a board provider

kodi tracks work on a board and drives ticket status through it. Pick one at init:

| Provider    | Where tickets live                               | Status is driven by                        |
| ----------- | ------------------------------------------------ | ------------------------------------------ |
| **`local`** | one file per ticket under **`docs/tickets/`**    | a local status index — no external service |
| **`azure`** | Azure DevOps **work items** on a **basic board** | the board columns                          |

Auth is inherited from your already-logged-in `az` CLI — kodi never stores credentials.

A project still set to `provider: github` is refused with that message. Run `kodi init` to
switch it.

#### Local

Nothing to authenticate. Tickets are plain files under `docs/tickets/`, so the whole
backlog is visible in your repo and versioned with your code. Browse it visually with the
**read-only board app** (see [The local board](#the-local-board)).

#### Azure DevOps

The `azure` provider stores tickets as work items on a **basic board**. `kodi init` lists
the real board columns and maps them to kodi's states; auth is inherited from `az login`.

---

## Configuration reference (`kodi-dev.yaml`)

Everything kodi knows about a project lives in one file, `.claude/kodi-dev.yaml`. Some of
it is written for you by the `kodi init` wizard; the rest is intentionally **not**
prompted for — it exists for cases the common path doesn't need, and you set it by hand
editing the YAML.

### Set by `kodi init`

| Field          | Meaning                                                                            | Set for |
| -------------- | ---------------------------------------------------------------------------------- | ------- |
| `provider`     | Board provider: `local` \| `azure`                                                 | always  |
| `kodiVersion`  | The kodi version that last installed this project's harness (`init`, `upgrade`)    | always  |
| `paths`        | Where each kind of artifact is written — see [Artifact folders](#artifact-folders) | always  |
| `organization` | Azure DevOps org URL                                                               | `azure` |
| `project`      | Azure DevOps project name                                                          | `azure` |
| `team`         | Azure team that owns the board                                                     | `azure` |
| `board`        | Azure board name (e.g. `Issues`)                                                   | `azure` |
| `columnStates` | Chosen column name → work-item state, discovered from the real board               | `azure` |
| `repository`   | Repo for PRs (bare name)                                                           | `azure` |
| `columns`      | Status → column map (`todo`/`inProgress`/`toReview`/`done`)                        | `azure` |
| `prTarget`     | Default target branch for `kodi pr create`, chosen from the remote's real branches | `azure` |

### Artifact folders

`kodi init` asks for each folder, one at a time, prefilled with what the project
already uses or the default below (`--path <kind>=<folder>` answers one without a
prompt). These are the only place the folders are defined: `CLAUDE.md` and the agents
name none. The CLI, the hooks and the SessionStart context read them from here, and the
skills and agents write `<prd>/`, `<plan>/`… for the folder configured here.

| Kind        | Holds                                                           | Default          |
| ----------- | --------------------------------------------------------------- | ---------------- |
| `prd`       | PRDs, the product vision (PRD 0000) included                    | `docs/prd`       |
| `plan`      | technical plans and their tasks files                           | `docs/plan`      |
| `adr`       | architecture decision records (guarded by the `guard-adr` hook) | `docs/adr`       |
| `tickets`   | tickets on the local board (asked only for `local`)             | `docs/tickets`   |
| `autopilot` | autopilot run reports                                           | `docs/autopilot` |
| `security`  | security audit reports                                          | `docs/security`  |
| `diagrams`  | diagrams                                                        | `docs/diagrams`  |

A kind missing from the file takes its default, so a config written by an older kodi
keeps working. Changing a folder does not move what is already in the old one.

**Ticket keys.** `kodi init` no longer asks for a key prefix: a new local board numbers
its tickets `1`, `2`, `3`, like an Azure board. A config that already has a `prefix`
(say `KODI`) keeps it, and keeps minting `KODI-007`; re-running `init` or `upgrade`
preserves it.

### Additional configuration (not set by `kodi init`)

These exist for cases the wizard deliberately doesn't ask about — there's no sensible
default to prompt for, so they're opt-in, hand-edited fields:

| Field          | Meaning                                                                                                                                                                   | Default when unset                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `worktreesDir` | Where `kodi tickets start --worktree` creates worktrees, relative to the project root                                                                                     | `.claude/worktrees`                              |
| `sourceBranch` | The branch `kodi tickets start` bases a **new** `slice/kodi-<id>` branch (or worktree) on. Ignored when the slice branch already exists — reusing one keeps its own base. | the current active branch (default git behavior) |

Example — a project on the `azure` board provider, with both additional fields set:

```yaml
provider: azure
kodiVersion: 1.8.0
paths:
  prd: docs/prd
  plan: docs/plan
  adr: docs/architecture/decisions
  tickets: docs/tickets
  autopilot: docs/autopilot
  security: docs/security
  diagrams: docs/diagrams
organization: https://dev.azure.com/acme
project: MyProject
team: MyProject Team
board: Issues
columns:
  todo: To Do
  inProgress: Doing
  toReview: To Review
  done: Done
columnStates:
  To Do: To Do
  Doing: Doing
  To Review: Doing
  Done: Done
repository: MyProject
prTarget: main
worktreesDir: .claude/worktrees # optional — this is the default anyway
sourceBranch: develop # optional — every new slice branches from develop
```

---

## How it works

kodi runs five explicit commands — **no auto-advancing pipeline** — each run by the
human, grilled on the main thread, and written by one sub-agent. Every hand-off is a
durable artifact, so a command can be re-run or resumed after a `/clear` or `/compact`.
The owner's words are copied verbatim into every artifact; nothing is paraphrased on the
way from the prompt to the ticket.

| Command                            | Writer                | Output                                                                                                                                                                                           |
| ---------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/kodi-discover`                   | `discover-writer`     | thin `CLAUDE.md`, rules, PRD 0000, founding ADRs; brownfield: as-built PRDs and ADRs                                                                                                             |
| `/kodi-design <user story>`        | the session           | the visual artifact for anything a user sees — canvas, Figma, static HTML — approved before the plan, saved under `docs/artifacts/`                                                              |
| `/kodi-plan <user story>`          | `plan-writer`         | `docs/prd/NNNN` (WHAT/WHY) + `docs/plan/NNNN` (caveman technical plan)                                                                                                                           |
| `/kodi-clarify <prd>`              | `plan-writer`         | answers written back, ambiguous sentences replaced                                                                                                                                               |
| `/kodi-tasks <prd>`                | `tasks-writer`        | `docs/plan/NNNN.tasks.md` + one ticket per user story on the board, each with a track and its own regression; a full-gate ticket only for a structural change                                    |
| `/kodi-build <ticket>`             | the session           | the session builds the slice from the approved artifact; a read-only `reviewer` when the track asks → PR to To Review                                                                            |
| `/kodi-followup <user story>`      | the session           | one small change without a plan: the story becomes one ticket, every question asked, a Start or Change it go-ahead, then built, reviewed when its track asks, and closed with a PR or a hand-off |
| `/kodi-autopilot`                  | `engineer` per ticket | a range of tickets, unattended, in parallel waves merged `--no-ff` into one slug branch; one PR, a report in `docs/autopilot/`                                                                   |
| `/kodi-security`, `/kodi-refactor` | main-loop             | audit reports / a tidied target                                                                                                                                                                  |

`/kodi-plan` is spec-kit's `specify` + `plan` in one pass: the story verbatim, at most
five questions with a recommended answer each, then a short PRD with inline
`[NEEDS CLARIFICATION]` markers and a plan that names files, contracts and data.
`/kodi-tasks` is spec-kit's `tasks` + tasks-to-issues: one vertical-slice ticket per
user story, its `T0nn` steps with exact paths, a requirement-to-ticket matrix the human
approves, then `kodi tickets create` in the current iteration.

Agents know their **role**, not your stack — the stack lives in the thin `CLAUDE.md`
and in installable **skill-packs** (`kodi add`). No agent pins a model: every sub-agent
inherits the session's model. No sub-agent spawns another: the session spawns every
agent, one level deep.

> [!TIP]
> For the full agent roster, per-phase diagrams, and how the agents communicate, see
> **[docs/agents.md](docs/agents.md)**.

---

## CLI reference

All board/PR mutations proxy `az` and are **dry-run unless you pass `--yes`**. The
provider is read from `.claude/kodi-dev.yaml`.

Every command also checks — at most once a day, capped at 1.5s, never on the critical
path — whether a newer kodi is published on npm, and installs it directly
(`npm install -g kodi-dev@latest`) rather than just telling you to. Set
`KODI_NO_AUTO_UPDATE=1` to opt out (CI is skipped automatically).

### Update

```bash
kodi update            # force the self-update now, without waiting for the daily check
kodi update --force    # …and reinstall even when already on the latest version
```

Asking for the update is the opt-in, so `kodi update` ignores both the once-a-day cache
and `KODI_NO_AUTO_UPDATE`/CI. It also waits up to 10s for the registry, where the daily check gives up after 1.5s. It exits non-zero when an update was wanted but could not be
installed (registry unreachable, no npm, permissions, …).

### Upgrade a project

```bash
kodi upgrade                   # latest kodi from npm, then this project's harness with it
kodi upgrade --no-self-update  # the project only, to the kodi already installed
```

`upgrade` installs the latest kodi first (as `kodi update` does) and, when the binary
changed, re-runs itself with the new one, since only the new one carries the new agents
and skills. It then reinstalls everything kodi ships into the project — agents, skills,
hooks, permissions, retired assets removed — keeps `kodi-dev.yaml` as it is, and records
the new `kodiVersion`. A project with no `kodiVersion` (set up before 1.8.0, or never)
goes through `kodi init` again, its current answers offered as defaults. A project set up
by a newer kodi than the installed one is refused. Like `init`, it is denied to agents.

When the installed kodi differs from a project's `kodiVersion`, the SessionStart context
says so, so the session can point you at `kodi upgrade`.

### Tickets

```bash
kodi tickets create -t "Title" -s "Summary" --ac "criterion" --dep 1 \
  --track standard --touch src/api/users/   # track: trivial | standard | risky
kodi tickets list                    # open tickets (Done is not fetched)
kodi tickets list --all              # …including the Done column
kodi tickets list-ready              # dependency-aware readiness (+ the blocked set)
kodi tickets get 1            # any ticket, Done or not (alias: `tickets show`)
kodi tickets deps 1 --add 2   # read or declare dependencies
KODI_HUMAN=1 kodi tickets set-status 1 Done --human   # Done is the human's
kodi tickets amend 1 --file patch.yaml
kodi tickets start 1 --yes             # → In progress, assigns you, cuts slice/kodi-1
kodi tickets start 1 --push --yes      # …and publish it (`git push -u origin`) so a PR can open
kodi tickets start 1 --worktree --yes  # …or an isolated worktree instead
kodi tickets start 2 --no-branch --yes # bundling onto a branch another `start` already cut
kodi tickets start 3 --autopilot proposal-links --base origin/develop --yes  # the run's worktree
kodi tickets start 4 --autopilot proposal-links --wave --yes  # one ticket's own worktree in a wave
kodi tickets waves --from 3 --to 9 --parallel 2       # an autopilot range as waves (read-only)
kodi guard 1                           # what the ticket's track asks of its build (read-only)
kodi tickets hand-off 1 --yes          # → To Review; the local board's close (azure: kodi pr create)
kodi tickets iterations                       # list every iteration/sprint (azure only)
kodi tickets list --iteration "Sprint 12"     # one specific iteration instead of the current one
kodi tickets list --all-iterations            # disable iteration filtering — every ticket, every sprint
kodi tickets create ... --iteration "Sprint 12" --yes   # assign to an iteration on create
kodi tickets amend 1 --iteration "Sprint 12" --yes   # …or after the fact
```

`start` always cuts (or reuses) a `slice/kodi-<id>` git branch, based on the current
active branch — or, if `sourceBranch` is set in `kodi-dev.yaml`, on that fixed ref every
time, regardless of what's currently checked out (see [Configuration
reference](#configuration-reference-kodi-devyaml)). With `--worktree` it creates that
branch as a separate worktree instead of switching the current checkout — under
`.claude/worktrees/` by default, overridable per-project via `worktreesDir`.
`--no-branch` skips branch/worktree creation entirely, for bundling several tickets onto
one branch (`--worktree` and `--no-branch` together are rejected).

The branch `start` cuts is **local only** unless you pass `--push`, which publishes it with
upstream tracking (`git push -u origin <branch>`, or `--remote <name>` for another remote).
A PR's head branch has to exist on the remote before `kodi pr create` can open against it,
so without `--push` there is a manual `git push` between `start` and `pr create`; `start`
says so in its output, and `pr create` refuses with the exact push command rather than
surfacing the provider's "unknown ref" error.

Every git command kodi runs is anchored at the **project root** — the directory holding
`.claude/kodi-dev.yaml` — so `start` works from any subdirectory of a configured project.
If that root is not inside a git repository, `start` says exactly that and names the
directory, on the dry run as well as the real one, instead of failing with git's bare
`exit 128`.

Every ticket is validated against a strict template before it is written or sent to the
provider.

**Listings stop at the Done column.** Done is the one column that only grows, and nothing
that reads a listing renders it — `tree` drops Done nodes, and a dependency that has left
the listing is treated as satisfied rather than re-fetched to prove it. So `list`, `tree`
and `list-ready` pull open work only: on Azure the Done filter is applied inside the WIQL,
so finished descriptions never cross the wire. Done tickets are fetched on demand with `tickets list --all`, or individually
with `tickets get <key>`, which never filters. The trade-off: a dependency key that
matches nothing now reads as satisfied instead of blocking forever — `create` and `amend`
warn about unknown keys at write time, confirming each one with a targeted lookup so a
dependency on finished work stays silent.

**Iterations/sprints — `azure` only** (`local` has no such concept and
rejects `--iteration`/`iterations` with a clear error). `list` defaults to the **current**
iteration plus anything not yet scheduled into any sprint; `--iteration <name>` views one
specific (e.g. past) iteration instead, and `--all-iterations` disables the filter
entirely. `kodi tickets iterations` lists every iteration with its dates and marks the
current one. Assigning a ticket to an iteration is a separate, board-native step — via
`--iteration` on `create`/`amend` — never part of the portable ticket record itself, the
same way `status` is always trusted from the board rather than a stored copy.

**PR links on a ticket are kodi bookkeeping.** `tickets link-pr` and `hand-off --pr` write
a `**PR:** <ref>` line into the ticket's body and nothing else. The work-item link itself
comes from `--issue` on `kodi pr create`. `hand-off` is idempotent: re-running it on a ticket
already in **To review** leaves the status alone and just (re-)writes the line.

### The local board

With the `local` provider, tickets are separate files under `docs/tickets/`. Browse them
in a **read-only board application** built for navigating tickets and their dependencies,
on the kodi server at `/<project>/tickets` (see below):

```bash
kodi server             # every project, each with its Tickets and its Artifacts
```

The board updates live as the CLI moves tickets. It is intentionally read-only — a fast
way to _see_ the backlog and its dependency graph, not to edit it. Mutations always go
through the CLI. (Until 1.17.0 it ran on its own with `kodi tickets serve`.)

### Artifacts and the kodi server

The design folder (`paths.design`, default `docs/artifacts`) holds one folder per approved
`/kodi-design` artifact, each with its row in the folder's `README.md`.

```bash
kodi artifacts                    # pick: the gallery in the browser, or one artifact
kodi artifacts pr-edit-links      # open one directly
kodi artifacts --gallery          # the gallery, without asking
kodi artifacts --list             # one line per artifact (also what a non-TTY gets)

kodi server                       # open the kodi server: every project
kodi server --install-service     # start it at boot
kodi server --uninstall-service
kodi server --stop
```

One **kodi server** serves every project on the machine, on `http://127.0.0.1:41000`
(`KODI_SERVER_PORT` changes it):

| Path                               | Shows                                                      |
| ---------------------------------- | ---------------------------------------------------------- |
| `/`                                | every project kodi knows                                   |
| `/<project>/artifacts`             | the project's gallery                                      |
| `/<project>/tickets`               | the project's board (the `local` provider)                 |
| `/<project>/artifacts/<artifact>/` | one artifact: a saved canvas as its canvas, else its entry |

**Canvases open as canvases.** An artifact saved from Claude Design (`canvas/canvas.json`
beside its `*.dc.html` artboards, as `/kodi-design` saves it) opens the way it was made:
the artboards where they were placed, with their names, and the notes and titles. A
canvas with several pages gets a **Page** picker. As on Claude's canvas, the artboards are
previews there: a drag with the left or the wheel button pans from anywhere, over the
artboards too, the wheel pans, and Ctrl/⌘ + wheel zooms (`+` `−`, `0` to fit). An artboard
opens full window from its name strip or a double click, and works there when it is
interactive; `←` `→` step through them, and Esc or the browser's Back returns to the
canvas. Artifacts open in the same tab, so Back also returns from a canvas to the gallery.
kodi renders the artboards with its own runtime, so a design system's mounted components
show as labelled outlines. **Open original** opens the canvas the README row links.

A project is registered, under its folder name, the first time `kodi artifacts` or `kodi
server` runs in it (`~/.kodi/projects.json`). Whatever needs the server and finds none
starts it in the background (logs in `~/.kodi/server.log`). `--install-service` starts it
at boot instead: a systemd user unit on Linux (`loginctl enable-linger $USER` starts it
before you log in) or a launchd agent on macOS.

A server left running by an older kodi is restarted on the new one the next time a command
needs it (through the service when it is installed), and the per-project galleries 1.13.0
started are stopped.

Every command opens its page in the browser (through Windows under WSL) and prints the URL
only when no browser could be opened.

The gallery shows each artifact as a card with a live miniature (its own HTML in a scaled,
sandboxed iframe, or its image), its status and date from the README row, and a **stale**
badge when its files changed after that date. Search and status chips filter it. A folder
with no README row shows as **Unlisted**. The server is read-only, listens on `127.0.0.1`
only, and serves nothing outside a registered project's design folder.

### Pull requests

Every PR follows a **strict template validated in code** (summary, type of change,
included changes → features/fixes/improvements, related issues / work items, testing —
`unit` / `integration` / `e2e` / `manual` / `na` — and a checklist). Every section is always
rendered — only notes is optional — so the created PR never collapses to a bare summary.
Bodies are portable and capped so no provider truncates them.

```bash
kodi pr create --source slice/kodi-3 -t "Title" -s "Summary" --yes  # opens it, then hands off ticket 3
kodi pr create --source run-branch --ticket 3 --ticket 4 --link 5 ... --yes   # 3, 4 → To review; 5 linked
kodi pr create --source release --without-ticket ... --yes          # a PR that hands off nothing
kodi pr edit <id> <template fields> --issue 1780 --ticket 1780 --yes  # re-render, link 1780, hand it off
kodi pr list                 # id, state, source → target, title
kodi pr list --json          # machine-readable, same rows
kodi pr abandon <id>
```

`pr list` shows each PR's **base** branch, not just its head — when `prTarget` is overridden
per-PR there is otherwise no way to confirm through kodi what a PR actually targets — and
`--json` gives the same rows machine-readably, matching the `tickets` commands.

`--issue` links a work item when it reads `123`, `#123` or `AB#123`, through
`az repos pr create --work-items`; anything else is kept as plain text in the body.

`pr edit` re-renders the whole body from a fresh draft, and links each work item it now
references that the PR does not link yet (`az repos pr update` cannot link them), so a
ticket joins an open PR without the PR being recreated. Its `--ticket` / `--link` hand off
the same way `create`'s do.

A PR and its hand-off always go together, so `pr create` does both: once the PR exists,
each ticket it names records the PR and moves to To review. A PR that names no ticket —
no `--ticket` and no `slice/kodi-<id>` source — is refused unless `--without-ticket`.

### The gate

```bash
kodi gate                       # the scoped checks for everything the slice changed
kodi gate --scoped src/a.ts     # …for these paths
kodi gate --full --confirm      # the project's full gate — the closing ticket only
```

The checks come from a fenced ` ```kodi-gate ` block in `CLAUDE.md` (`/kodi-discover`
writes it; add one by hand to an existing project):

````markdown
```kodi-gate
full: make ci
heavy: [make gate-backend, make gate-frontend]
scoped:
  - name: backend
    paths: ['backend/**/*.py']
    cwd: backend
    run: uv run ruff check {files} && uv run pytest -q {tests}
format:
  - paths: ['backend/**/*.py']
    cwd: backend
    run: uv run ruff format {files}
```
````

`{files}` is the changed paths an entry matched, relative to its `cwd`; `{tests}` the
changed test files among them. One test process runs at a time across every worktree
of the repository, so parallel autopilot builds queue their checks instead of
overloading the machine. Output is cut to the tail of each failure.

### Skill-packs

```bash
kodi add ./packs/fastapi-backend    # install a skill-pack (skills + CLAUDE.md fragment)
```

---

## Everyday flow

```bash
kodi init                    # once per project — wires the harness + board
# in a Claude Code session:
/kodi-discover                       # → thin CLAUDE.md, rules, PRD 0000, founding ADRs
/kodi-design I want a rate limiter…  # → docs/artifacts/<slug>/, the screens, approved by you
/kodi-plan I want a rate limiter…    # → docs/prd/0001 + docs/plan/0001 from it, approved by you
/kodi-clarify 0001                   # → up to five questions, answers written back
/kodi-tasks 0001                     # → docs/plan/0001.tasks.md + tickets on the board
/kodi-build 1                 # → build one slice, scoped checks, PR to To Review
/kodi-autopilot                      # → a range of tickets in parallel waves, one PR, a report
/kodi-followup make the cards open in the same tab  # → one small change, one ticket, a PR
/kodi-security diff                  # → audit a scope you name → docs/security/ reports
/kodi-refactor src/api/users.ts      # → behavior-preserving cleanup of a target you name
```
