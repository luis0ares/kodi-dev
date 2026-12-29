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

- records the **kodi version** and asks where the two **artifact folders** go;
- wires **five hooks**, each a `kodi hook <name>` subcommand (see [Hooks](#hooks));
- installs the **commands** (`/kodi-discover`, `/kodi-reconciliate`, `/kodi-plan`,
  `/kodi-clarify`, `/kodi-tasks`, `/kodi-build`, and the optional `/kodi-design`), the `kodi-cli` skill, the **sub-agents**,
  and the two folders;
- configures your **board provider**, and writes `.claude/kodi-dev.yaml` — every field
  it can write, and every field it can't, is listed in full in [Configuration
  reference](#configuration-reference-kodi-devyaml) below.

It is **safe to re-run** — and re-running is how you change a project's board provider.
Every run **reinstalls the kodi baseline**: the packaged agents, skills and rules are
copied over the installed ones (so a project picks up the agents and skills of your
current kodi version, and local edits to them are replaced), and kodi's
`.claude/settings.json` block — the hooks and the permission rules — is re-asserted,
restoring anything that was deleted or edited away.

Everything kodi does **not** ship is left alone: your own agents and skills, your own
hooks, permission rules and env vars all survive a re-run untouched. Agents, skills and
hooks a previous kodi shipped and the current one **retired** ARE removed on re-run, so
a project ends up with exactly the current roster. In 2.0.0 that is the skills
`kodi-followup`, `kodi-autopilot`, `kodi-security` and `kodi-refactor`, and the
`guard-gate` hook; see [CHANGELOG.md](CHANGELOG.md) for what replaced each.

A project set up by kodi 1.x is brought over with `kodi upgrade`, not `kodi init`: see
[Upgrade a project](#upgrade-a-project).

### Hooks

Every hook is a `kodi hook <name>` subcommand, versioned and tested with the CLI. All
but the first read the ` ```kodi-gate ` block in `CLAUDE.md` (see `kodi gate` below) or
the file being edited, and do nothing when there is nothing to enforce.

| Event                     | Hook            | What it does                                                                                                              |
| ------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `SessionStart`            | `session-start` | injects the kodi persona, commands and laws                                                                               |
| `Stop`                    | `stop-gate`     | runs the scoped checks for every path the slice changed; red continues the turn with the failing output. No diff, no run. |
| `PreToolUse` Bash         | `guard-push`    | refuses a forced push except to a `slice/*` branch; fails closed                                                          |
| `PreToolUse` Edit\|Write  | `guard-adr`     | refuses an edit to an ADR whose front matter says `status: approved`; fails closed                                        |
| `PostToolUse` Edit\|Write | `format`        | runs the formatter the block declares for the edited file                                                                 |

These hooks live in `.claude/settings.json`, so they are the repository's: everyone who
opens it in Claude Code runs them, under Claude Code's workspace-trust rules for
settings-file hooks. Review them like any other code you run.

### Choose a board provider

A ticket is always a file in the folder of its HLD. The provider decides where its
**status** lives. Pick one at init:

| Provider    | The ticket file                                   | Status of the ticket and of its sub tasks                         |
| ----------- | ------------------------------------------------- | ----------------------------------------------------------------- |
| **`local`** | holds the content **and** the status              | in the file — no external service                                 |
| **`azure`** | holds the content, **no status**, names its issue | on Azure DevOps Boards: an Issue mirrors it, each sub task a Task |

Auth is inherited from your already-logged-in `az` CLI — kodi never stores credentials.

A project still set to `provider: github` is refused with that message. Run `kodi init` to
switch it.

#### Local

Nothing to authenticate. The whole backlog is visible in your repo and versioned with
your code. Browse it with the **read-only board** (see [The board](#the-board)).

#### Azure DevOps

`kodi init` lists the real board columns of a **basic board** and maps them to kodi's
states; auth is inherited from `az login`. Each ticket file is mirrored by an **Issue**,
and each of its sub tasks by a child **Task**, scheduled in the same iteration as the
issue. A ticket in `depends_on` becomes a **Predecessor** link between the two issues. The file wins on content: a change goes
through `kodi`, which rewrites the issue's title and description from the file, so an
edit made on Boards is overwritten. Boards alone holds every status. What only Azure
DevOps knows sits under `azure:` in the ticket's front matter:

```yaml
azure:
  work_item: 1196 # the issue on Boards that mirrors this ticket
  pr: '42' # the pull request, once there is one
```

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
skills and agents write `<hld>/` for the folder configured here.

| Kind     | Holds                                                                    | Default          |
| -------- | ------------------------------------------------------------------------ | ---------------- |
| `design` | approved design artifacts: canvases, frames, HTML prototypes             | `docs/artifacts` |
| `hld`    | one folder per HLD, holding the HLD and its PRDs, FDDs, ADRs and tickets | `docs/hld`       |

```text
docs/hld/
└── 0001-<hld-slug>/
    ├── hld-0001-<hld-slug>.md
    ├── prds/prd-0003-<slug>.md
    ├── fdds/fdd-0002-<slug>.md
    ├── adrs/adr-0007-<slug>.md
    └── tickets/task-0012-<slug>.md
```

IDs are `HLD-NNNN`, `PRD-NNNN`, `FDD-NNNN`, `ADR-NNNN` and `TASK-NNNN`. Numbering is
global per kind — there is one `ADR-0007` in the project, whatever HLD folder holds it —
and the CLI computes every number. A kind missing from the file takes its default.
Changing a folder does not move what is already in the old one.

`docs/kodi-v1/` is where `kodi upgrade` put the folders of a kodi 1.x project. It is
history: nothing there is read, numbered or written.

### Additional configuration (not set by `kodi init`)

These exist for cases the wizard deliberately doesn't ask about — there's no sensible
default to prompt for, so they're opt-in, hand-edited fields:

| Field          | Meaning                                                                                                                                                               | Default when unset                               |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `worktreesDir` | Where `kodi tickets start --worktree` creates worktrees, relative to the project root                                                                                 | `.claude/worktrees`                              |
| `sourceBranch` | The branch `kodi tickets start` bases a **new** `slice/<key>` branch (or worktree) on. Ignored when the slice branch already exists — reusing one keeps its own base. | the current active branch (default git behavior) |

Example — a project on the `azure` board provider, with both additional fields set:

```yaml
provider: azure
kodiVersion: 2.0.0
paths:
  design: docs/artifacts
  hld: docs/hld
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

kodi runs explicit commands — **no auto-advancing pipeline** — each run by the human,
grilled on the main thread, and written by a sub-agent. Every hand-off is a durable
artifact, so a command can be re-run or resumed after a `/clear` or `/compact`.

**Everything starts from an HLD**, however small the work. The HLD replaces the plan: it
describes a feature or a module at a high level, and nothing derives from it until a
human approves it — which it cannot be with an open question. PRDs, FDDs and ADRs come
next, each of a **type** that decides its sections; tickets come last, only when the HLD
and everything derived from it is approved with no open question.

| Step | Who                    | What happens                                                                                               | Moves on when                              |
| ---- | ---------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| 1    | `/kodi-plan`           | `plan-investigator` maps what the project already has for the story                                        | every conflict with the request is settled |
| 2    | `/kodi-plan`           | at most twenty questions; the CLI creates the HLD; `plan-writer` fills it                                  | the HLD is filled                          |
| 3    | `/kodi-clarify <HLD>`  | closes the open questions, twenty at most per run                                                          | open questions = 0                         |
| 4    | the human              | approves the HLD                                                                                           | HLD `approved`                             |
| 5    | `/kodi-plan <HLD>`     | the CLI creates the PRDs and ADRs (and FDDs where a PRD topic needs more detail); `plan-writer` fills them | every one `approved`                       |
| 6    | `/kodi-tasks <HLD>`    | `tasks-writer` derives as few tickets as the work allows, each with sub tasks                              | the human approves the table               |
| 7    | `/kodi-build <ticket>` | the session orchestrates: `engineer` builds the sub tasks, `reviewer` always checks                        | every sub task and criterion is met        |

| Document | Answers                                       | Types                                                                           | Statuses                                      |
| -------- | --------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------- |
| HLD      | what is it, at a high level, and what derives | `feature`, `module`                                                             | `draft`, `approved`                           |
| PRD      | what is built, for whom, why                  | `feature`, `module`, `epic`, `product`, `enhancement`, `integration`, `general` | `draft`, `review`, `approved`, `deprecated`   |
| FDD      | how it behaves; always derives from a PRD     | `feature`, `module`, `integration`, `general`                                   | `draft`, `review`, `approved`, `deprecated`   |
| ADR      | why one technical decision was made           | `full`, `lightweight`                                                           | `draft`, `review`, `approved`, `deprecated`   |
| Ticket   | the smallest verifiable piece of work         | `task`                                                                          | `Pending`, `In progress`, `To review`, `Done` |

The CLI creates every artifact — file, number, front matter, the skeleton of its type —
and an agent only fills the body. An agent moves a document from `draft` to `review`;
**only a human** sets `approved`, or moves a ticket to `Done`. An agent may name the
replacement of an `approved` PRD, FDD or ADR; the old one records it in `superseded_by`
and becomes `deprecated` when the replacement is approved.

The other commands: `/kodi-discover` sets a project up (a thin `CLAUDE.md`, rules, a
foundation HLD, the product PRD and one ADR per stack choice) and, on a project upgraded
from kodi 1.x, migrates the artifacts under `docs/kodi-v1/` to the new layout;
`/kodi-reconciliate` only changes the format of documentation that already exists — the
`docs/kodi-v1/` folder, or wherever you say the project's documents are — into several
small HLDs and what derives from them, planned in waves you approve before anything is
created, and never touching tickets; `/kodi-design` is optional, for a visual artifact
approved before the plan.

**The full gate is never run in the flow** — it can take hours. Each ticket's acceptance
criteria name the checks that stand in for it, scoped to what the ticket changes: the
regression tests, the linter, the leak checks and any other gate the project defines.
The `reviewer` runs them, and also checks the diff for security breaches and for the
refactoring the ticket's code needs. **Code never references an artifact**: no ID, no
document path, in comments, names or messages.

Agents know their **role**, not your stack — the stack lives in the thin `CLAUDE.md`.
Extra skills are installed apart from kodi. No agent pins a model: every sub-agent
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
the new `kodiVersion`. A project with no `kodiVersion` goes through `kodi init` again,
its current answers offered as defaults. A project set up by a newer kodi than the
installed one is refused. Like `init`, it is denied to agents.

**From kodi 1.x to 2.x the upgrade also moves the project to the new layout.** There is
no compatibility with the 1.x layout:

- every 1.x artifact folder (`prd`, `plan`, `adr`, `tickets`, `autopilot`, `security`,
  `diagrams`, wherever `paths` put them) moves to `docs/kodi-v1/<kind>/`, merged into it
  when it already exists; a file whose name is taken there keeps both;
- it runs **even with tickets still open**: they move with the rest, and the report says
  how many;
- `paths` keeps only `design` and `hld`, and numbering **restarts at `0001`** for every
  kind — nothing under `docs/kodi-v1/` counts;
- nothing inside a moved file is rewritten (old links stay broken; it is history), and
  nothing on Azure DevOps Boards is touched;
- `kodi add` is gone: `.claude/kodi/packs.yaml` and the `kodi-pack` blocks of `CLAUDE.md`
  are removed, and the skills kodi does not ship are listed for you to judge.

It ends by **strongly recommending `/kodi-discover`**, which migrates the old artifacts
into HLD folders.

When the installed kodi differs from a project's `kodiVersion`, the SessionStart context
says so, so the session can point you at `kodi upgrade`.

### Documents

```bash
kodi spec new hld --type feature --name "Notification preferences"
kodi spec new prd --type feature --name "Channel opt-in" --from HLD-0001
kodi spec new fdd --type feature --name "Opt-in flow" --from PRD-0001
kodi spec new adr --type lightweight --name "Use the job queue" --from PRD-0001 --link-back
kodi spec next-id adr              # the ID the next ADR would get; creates nothing
kodi spec list [kind] [--status draft]   # ID, type, status, open questions, name
kodi spec get PRD-0001             # path and front matter
kodi spec lint [ID]                # check against the type and the rules of its status
kodi spec lint PRD-0001 --fix      # also rewrite open_questions and an HLD's Derived Artifacts
kodi spec set-status PRD-0001 review
KODI_HUMAN=1 kodi spec set-status PRD-0001 approved --human   # approval is the human's
kodi spec link PRD-0001 --adr ADR-0001 [--remove]
kodi spec supersede PRD-0001 --by PRD-0004   # PRD, FDD or ADR: PRD-0001 → deprecated when PRD-0004 is approved
kodi spec supersede PRD-0001 --cancel        # withdraw the replacement while it is not approved
kodi spec index HLD-0001           # rewrite its Derived Artifacts table from the links
kodi spec ready HLD-0001           # can tickets be created? the whole chain, approved, no open question
kodi spec context TASK-0012        # the ticket, and only what it cites of other artifacts
```

`new` checks the **creation gate** of the kind: a PRD or an ADR needs the HLD at its
root `approved`; an FDD needs each PRD it derives from `approved`. The file is scaffolded
from the template of its type — with every template comment stripped — in `draft`, with
the front matter filled: ID, slug, name, type, status, author (from `git config`), date,
`open_questions`, and the links.

`set-status` allows only the moves a kind has: `draft → review → approved → deprecated`
(and `review → draft`); an HLD goes `draft → approved` and back. Leaving `draft` needs a
clean `lint` and no open question; `approved` also needs every ADR in `related_adrs`
approved (and, for an FDD, every PRD it derives from). `approved` and reopening an HLD
take `--human` **and** `KODI_HUMAN=1`, so no single habit of an agent reaches them.
A document becomes `deprecated` only when the replacement named for it with
`kodi spec supersede` (which needs neither, and takes an artifact of the same kind) is
approved; until then the old one stays `approved` with the replacement in
`superseded_by`. Reopening an approved HLD leaves what derives from it as it is, and blocks
new derived documents and tickets until it is approved again.

`ready` walks `derived_from` from the HLD and exits non-zero unless everything is
`approved` with no open question; a `deprecated` artifact in the chain fails it.

### Tickets

```bash
kodi tickets create -f draft.json --hld HLD-0001 --yes   # the only way to create one
kodi tickets list                    # open tickets (Done is not fetched)
kodi tickets list --all              # …including the Done column
kodi tickets list-ready              # dependency-aware readiness (+ the blocked set)
kodi tickets tree                    # not-done tickets down to their base
kodi tickets get TASK-0012           # any ticket, Done or not (alias: `tickets show`)
kodi tickets deps TASK-0012 --add TASK-0009 --yes   # read or declare dependencies
kodi tickets amend TASK-0012 -f draft.json --yes    # replace its content from a draft
kodi tickets start TASK-0012 --yes             # → In progress, assigns you, cuts slice/task-0012
kodi tickets start TASK-0012 --push --yes      # …and publish it (`git push -u origin`) so a PR can open
kodi tickets start TASK-0012 --worktree --yes  # …or an isolated worktree instead
kodi tickets subtask add TASK-0012 "Validate the phone number" --yes
kodi tickets subtask set TASK-0012 ST-02 "in progress" --yes   # todo | in progress | done
kodi tickets subtask promote TASK-0012 ST-03 --yes   # a new ticket; TASK-0012 now depends on it
kodi tickets hand-off TASK-0012 --yes          # → To review; the local board's close (azure: kodi pr create)
KODI_HUMAN=1 kodi tickets set-status TASK-0012 Done --human   # Done is the human's
kodi tickets iterations                       # list every iteration/sprint (azure only)
kodi tickets list --iteration "Sprint 12"     # one specific iteration instead of the current one
kodi tickets list --all-iterations            # disable iteration filtering — every ticket, every sprint
kodi tickets create -f draft.json --hld HLD-0001 --iteration "Sprint 12" --yes
kodi tickets amend TASK-0012 --iteration "Sprint 12" --yes
```

A ticket is created only from a **JSON draft** in the ticket's shape — name, the PRDs and
FDDs it derives from, the ADRs that bind it, its dependencies, a one-line skeleton and
the sections — under an HLD for which `kodi spec ready` passes. It is always validated
whole: a ticket has no draft status. Its content lives in the body, as the template has
it: Description, Scope, Acceptance Criteria, Sub Tasks, Technical Notes, Diagrams, Open
Questions.

**Sub tasks before tickets.** Work is split into sub tasks inside one ticket (`ST-NN`,
in execution order). A sub task is promoted to a ticket of its own only when it is too
big to be one; the original ticket then **depends on** the new one.

| From          | To            | Needs                                  |
| ------------- | ------------- | -------------------------------------- |
| `Pending`     | `In progress` | every ticket in `depends_on` is `Done` |
| `In progress` | `To review`   | every sub task `done` or promoted      |
| `To review`   | `Done`        | a human: `--human` and `KODI_HUMAN=1`  |

`start` always cuts (or reuses) a `slice/<key>` git branch — the ticket key in lower case,
`slice/task-0012` — based on the current active branch or, if `sourceBranch` is set in
`kodi-dev.yaml`, on that fixed ref every time (see [Configuration
reference](#configuration-reference-kodi-devyaml)). With `--worktree` it creates that
branch as a separate worktree instead of switching the current checkout — under
`.claude/worktrees/slice-<key>` by default, overridable per-project via `worktreesDir`.
One ticket, one branch.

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

**Listings stop at the Done column.** Done is the one column that only grows, and nothing
that reads a listing renders it — `tree` drops Done nodes, and a dependency that has left
the listing is treated as satisfied. So `list`, `tree` and `list-ready` pull open work
only: on Azure the Done filter is applied inside the WIQL, over the issues the ticket
files name. Done tickets are fetched on demand with `tickets list --all`, or individually
with `tickets get <key>`, which never filters.

**Iterations/sprints — `azure` only** (`local` has no such concept and
rejects `--iteration`/`iterations` with a clear error). `list` defaults to the **current**
iteration plus anything not yet scheduled into any sprint; `--iteration <name>` views one
specific (e.g. past) iteration instead, and `--all-iterations` disables the filter
entirely. `kodi tickets iterations` lists every iteration with its dates and marks the
current one. Assigning a ticket to an iteration is a board-native step — via
`--iteration` on `create`/`amend` — never part of the ticket file.

**A pull request is recorded on the ticket** as `azure.pr` in its front matter, by
`tickets link-pr`, `hand-off --pr` and `kodi pr create`. The work-item link itself comes
from `--issue` on `kodi pr create`.

### The board

Tickets and documents are files under the HLD folders. Browse them in a **read-only
board application**, on the kodi server (see below):

```bash
kodi server             # every project, each with its Tickets, its Documents and its Artifacts
```

| Page                   | Shows                                                                                                    |
| ---------------------- | -------------------------------------------------------------------------------------------------------- |
| `/<project>/tickets`   | one column per status; each card opens the ticket whole, its sub tasks with where each stands            |
| `/<project>/documents` | each HLD as a tree of what derives from it (HLD → PRD → FDD → ADR), with type, status and open questions |

Both pages update live as the CLI writes. With Azure DevOps the statuses come from
Boards; when it cannot be reached, the tickets are still shown, with the reason. The
board is intentionally read-only — a fast way to _see_ the work, not to edit it.
Mutations always go through the CLI.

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
| `/<project>/tickets`               | the project's tickets, by status                           |
| `/<project>/documents`             | the project's HLDs and what derives from each              |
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
only, and serves nothing outside a registered project's design folder and HLD folder.

### Pull requests

Every PR follows a **strict template validated in code** (summary, type of change,
included changes → features/fixes/improvements, related issues / work items, testing —
`unit` / `integration` / `e2e` / `manual` / `na` — and a checklist). Every section is always
rendered — only notes is optional — so the created PR never collapses to a bare summary.
Bodies are portable and capped so no provider truncates them.

```bash
kodi pr create --source slice/task-0012 -t "Title" -s "Summary" --yes  # opens it, then hands off TASK-0012
kodi pr create --source run-branch --ticket TASK-0012 --ticket TASK-0013 --link TASK-0014 ... --yes
kodi pr create --source release --without-ticket ... --yes          # a PR that hands off nothing
kodi pr edit <id> <template fields> --issue 1780 --ticket TASK-0015 --yes  # re-render, link 1780, hand it off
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
no `--ticket` and no `slice/<key>` source — is refused unless `--without-ticket`. A ticket
with a sub task still open stops the PR before it opens.

### The gate

```bash
kodi gate                       # the scoped checks for everything the slice changed
kodi gate --scoped src/a.ts     # …for these paths
kodi gate --full                # the project's full gate — for a human, by hand
```

The checks come from a fenced ` ```kodi-gate ` block in `CLAUDE.md` (`/kodi-discover`
writes it; add one by hand to an existing project):

````markdown
```kodi-gate
full: make ci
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
of the repository, so parallel builds queue their checks instead of overloading the
machine. Output is cut to the tail of each failure.

`--full` can take hours, so **nothing in the flow runs it**: no skill, agent or ticket.
It stays for a human to run by hand.

---

## Everyday flow

```bash
kodi init                    # once per project — wires the harness + board
# in a Claude Code session:
/kodi-discover                       # → thin CLAUDE.md, rules, the foundation HLD, the product PRD, founding ADRs
/kodi-plan I want a rate limiter…    # → discovery, questions, HLD-0002 created and filled
/kodi-clarify HLD-0002               # → up to twenty questions, answers written into their sections
#   you:  KODI_HUMAN=1 kodi spec set-status HLD-0002 approved --human
/kodi-plan HLD-0002                  # → the PRDs, ADRs and FDDs that derive from it
#   you:  approve each one the same way
/kodi-tasks HLD-0002                 # → tickets with sub tasks, approved as a table, created on the board
/kodi-build TASK-0001                # → engineer builds, reviewer checks, PR to To review
#   you:  KODI_HUMAN=1 kodi tickets set-status TASK-0001 Done --human
```

A small change or a follow-up is planned like anything else: gather them in one HLD.

Upgrading from kodi 1.x? See [CHANGELOG.md](CHANGELOG.md).
