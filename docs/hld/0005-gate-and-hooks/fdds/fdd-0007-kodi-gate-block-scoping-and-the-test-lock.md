---
id: FDD-0007
slug: kodi-gate-block-scoping-and-the-test-lock
name: kodi-gate block, scoping and the test lock
artifact: fdd
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 21:06 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0006
related_adrs:
  - ADR-0010
  - ADR-0011
superseded_by:
---

# kodi-gate block, scoping and the test lock

## Skeleton

1. **Overview** — `kodi gate`, the `kodi-gate` block, scoping and the test lock.
2. **Scope** — Block contract, scoped and full gate, tokens, lock, hook reads.
3. **References** — HLD-0005, FDD-0002, ADR-0010, ADR-0011.
4. **Actors** — Human, reviewer, stop-gate and format hooks, project checks, git.
5. **Functional Requirements** — Block parse, scoped runs, tokens, lock, output cut, hooks.
6. **Functional Decomposition** — Block reader, planner, runner, lock, reporter, gate command.
7. **Process Flows** — Scoped gate, full gate, stop-gate turn, format after edit.
8. **Interfaces with Other Modules** — Consumes `CLAUDE.md`, git, project checks; provides results to hooks.
9. **Business Rules** — Matching entries only; tokens filled; one lock; full by hand.
10. **Data Requirements** — The block's keys: `full`, `scoped` and `format` entries.
11. **User Interface** — N/A: a CLI; outputs are in Error Handling.
12. **Error Handling** — Missing block, no repository, invalid block, no full gate.
13. **Non-Functional Requirements** — Checks queue per repository; tail-only output; full never in flow.
14. **Assumptions and Dependencies** — The block exists in `CLAUDE.md`; project checks installed.
15. **Diagrams** — Gate components, and the scoped gate as a flowchart.
16. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | How kodi runs the project's checks: the fenced `kodi-gate` block in `CLAUDE.md`, `kodi gate` with `--scoped` and `--full`, the `files` and `tests` tokens, the test lock shared by every worktree, the output cut, and how the `stop-gate` and `format` hooks read the block. |
| Purpose | Details the gate block, scoped gate, test lock, short output and full gate topics of PRD-0006 to the level of fields, rules, flows and messages. |

## 2. Scope

### In Scope

- The `kodi-gate` block: where kodi reads it, and the keys `full`, `scoped` and `format`.
- `kodi gate`, `kodi gate --scoped <paths>` and `kodi gate --full`.
- Which scoped entries run, and how the `files` and `tests` tokens are filled.
- The test lock: one test process at a time across every worktree of the repository.
- The output cut to the tail of each failure.
- What `stop-gate` and `format` do with the block.

### Out of Scope

- `guard-push` and `guard-adr`: the block does not drive them; PRD-0006 and ADR-0010 hold them.
- `session-start` and the context it injects: PRD-0006 and FDD-0004 hold them.
- How `kodi init` wires the hooks into `.claude/settings.json`: FDD-0002 holds it.
- How a hook answers Claude Code, and why guards fail closed: ADR-0010 decides it.
- Why the full gate never runs in the flow, and how each ticket's acceptance criteria name the checks that stand in for it: ADR-0011 decides it.
- Writing the block: `/kodi-discover` does it.
- The project's own linters, tests, formatters and leak checks: kodi runs them, it does not ship them.

## 3. References

| Reference | Description |
|---|---|
| HLD-0005 | The gate and hooks module this design belongs to. |
| FDD-0002 | How `kodi init` wires the hooks into `.claude/settings.json`. |
| ADR-0010 | Hooks are kodi subcommands; guards fail closed. |
| ADR-0011 | The full gate never runs in the flow. |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Human | user | Adds the block by hand on an existing project, and runs `kodi gate --full` by hand. |
| Reviewer | user | Runs a ticket's checks through `kodi gate --scoped`. |
| `stop-gate` hook | system | Runs the scoped checks at the end of each agent turn. |
| `format` hook | system | Runs the declared formatter after each edit. |
| Project checks | system | The linters, tests, formatters and leak checks the block's commands call. |
| git | system | Gives the repository's top level, the paths the slice changed and the git directory every worktree shares. |

## 5. Functional Requirements

| ID | Requirement | Source |
|---|---|---|
| FR-01 | `kodi gate` runs the scoped checks for every path the slice changed (`src/commands/gate.ts`, lines 50-63; `src/gate.ts`, lines 176-197). | PRD-0006#FR-09 |
| FR-02 | `kodi gate --scoped <paths>` runs the scoped checks for those paths instead (`src/commands/gate.ts`, lines 25 and 50-51). | PRD-0006#FR-10 |
| FR-03 | `kodi gate --full` runs the project's full gate at the top of the repository, for a human by hand; no skill, agent or ticket runs it, because it can take hours (`src/commands/gate.ts`, lines 15-20 and 38-47; ADR-0011). | PRD-0006#FR-11 |
| FR-04 | The checks come from a fenced code block whose info string is `kodi-gate`, in `CLAUDE.md` at the top of the repository or worktree kodi runs in; the prose around it is not executed (`src/gate.ts`, lines 9-13, 49-58 and 60-65). | PRD-0006#FR-12 |
| FR-05 | The block declares `full`, the full gate command; `scoped`, entries with `name`, `paths`, `cwd` and `run`; and `format`, entries with `paths`, `cwd` and `run` (`src/gate.ts`, lines 31-46). | PRD-0006#FR-12 |
| FR-06 | `/kodi-discover` writes the block; on an existing project it is added by hand (`assets/agents/discovery/discover-writer.md`). | PRD-0006#FR-13 |
| FR-07 | A scoped entry runs only when at least one of its `paths` globs matches a changed path; an entry that matches nothing does not run (`src/gate.ts`, lines 117-125). | PRD-0006#FR-09 |
| FR-08 | The `files` token, written in braces in `run`, becomes the changed paths the entry matched, relative to its `cwd` (`src/gate.ts`, lines 126-127 and 135). | PRD-0006#FR-14 |
| FR-09 | The `tests` token, written in braces in `run`, becomes the changed test files among those paths (`src/gate.ts`, lines 104, 128 and 136). | PRD-0006#FR-14 |
| FR-10 | One test process runs at a time across every worktree of the repository, so parallel builds queue their checks instead of overloading the machine (`src/gate.ts`, lines 238-291). | PRD-0006#NFR-01 |
| FR-11 | Output is cut to the tail of each failure: one line per check, then the tail of each failing one (`src/gate.ts`, lines 199-204 and 293-300). | PRD-0006#NFR-02 |
| FR-12 | `stop-gate`, on `Stop`, runs the scoped checks for every path the slice changed; red continues the turn with the failing output; no diff, no run (`src/hooks.ts`, lines 48-81). | PRD-0006#FR-03 |
| FR-13 | `format`, on `PostToolUse` for Edit and Write, runs the formatter the block declares for the edited file (`src/hooks.ts`, lines 230-243). | PRD-0006#FR-06 |
| FR-14 | `stop-gate` and `format` read the block, and do nothing when there is nothing to enforce: no repository, no block, no changed path or no matching entry (`src/hooks.ts`, lines 53-62 and 231-239; `src/gate.ts`, lines 60-65). | PRD-0006#FR-07 |

## 6. Functional Decomposition

| Function | Description | Related requirements |
|---|---|---|
| Block reader | Finds the `kodi-gate` block in `CLAUDE.md` and checks its keys. | FR-04, FR-05, FR-06 |
| Changed paths | Lists the paths the slice changed, or takes the paths `--scoped` names. | FR-01, FR-02 |
| Planner | Keeps the entries whose globs match, and fills the `files` and `tests` tokens. | FR-07, FR-08, FR-09 |
| Runner and lock | Runs the planned checks one after another, each in its `cwd`, under the repository's lock. | FR-10 |
| Reporter | Prints one line per check, then the tail of each failure. | FR-11 |
| Gate command | `kodi gate`, `--scoped` and `--full`. | FR-01, FR-02, FR-03 |
| Hook use | `stop-gate` and `format` call the reader, the planner and the runner. | FR-12, FR-13, FR-14 |

## 7. Process Flows

### Run the scoped gate

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Reviewer | Runs `kodi gate`, or `kodi gate --scoped <paths>`. | The CLI finds the top of the repository. |
| 2 | CLI | Reads the `kodi-gate` block from `CLAUDE.md`. | Refused when there is no repository, no block, or an invalid block. |
| 3 | CLI | Takes the named paths, or the paths the slice changed. | With no path: `kodi gate: nothing changed, nothing to check.` and exit 0. |
| 4 | CLI | Keeps the scoped entries whose globs match, and fills the `files` and `tests` tokens. | With no entry: `kodi gate: no scoped check matches these paths.` and exit 0. |
| 5 | CLI | Takes the repository's lock and runs each entry in its `cwd`, one after another. | Another build's checks wait for the lock. |
| 6 | CLI | Prints one line per check, then the tail of each failure. | Exit 1 when any check is red, 0 otherwise. |

### Run the full gate

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Human | Runs `kodi gate --full` by hand. | The CLI reads the block. |
| 2 | CLI | Checks that `--scoped` is absent and that the block declares `full`. | Refused otherwise. |
| 3 | CLI | Takes the repository's lock and runs `full` at the top of the repository. | It can take hours; nothing in the flow runs it (ADR-0011). |
| 4 | CLI | Prints `ok` or `FAIL` with the command, and the tail of the output on failure. | Exit 1 on failure, 0 otherwise. |

### End an agent turn

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Claude Code | Fires `Stop`, which runs `kodi hook stop-gate`. | The hook finds the repository and reads the block. |
| 2 | `stop-gate` hook | Lists the paths the slice changed and plans the matching scoped entries. | No repository, no block, no changed path or no matching entry: the turn ends. |
| 3 | `stop-gate` hook | Runs the checks under the repository's lock. | All green: the turn ends. |
| 4 | `stop-gate` hook | On red, blocks the stop with the failing output. | The turn continues, with the tail of each failure to fix. |

### Format an edited file

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Claude Code | Fires `PostToolUse` after an Edit or a Write, which runs `kodi hook format`. | The hook finds the repository and reads the block. |
| 2 | `format` hook | Checks that the block has `format` entries and that the file is inside the repository. | Otherwise nothing runs. |
| 3 | `format` hook | Runs each `format` entry whose globs match the file, in its `cwd`, with the `files` token filled. | The file is formatted. |

## 8. Interfaces with Other Modules

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| `CLAUDE.md` | consumes | The `kodi-gate` block: `full`, `scoped`, `format` |
| git | consumes | The top of the repository, the paths the slice changed, and the git directory every worktree shares, where the lock lives |
| The project's checks | consumes | The commands the block declares, run by kodi |
| Claude Code hook events (ADR-0010) | consumes | `Stop`, and `PostToolUse` for Edit and Write with the edited file |
| Claude Code (ADR-0010) | provides | On a red `stop-gate`, a blocked stop with the failing output |
| Reviewer | provides | The scoped gate over the paths a ticket's criteria name |
| Human | provides | The full gate, by hand |

## 9. Business Rules

| ID | Rule |
|---|---|
| BR-01 | The checks are read only from the `kodi-gate` block in `CLAUDE.md`; the prose around it is for humans (`src/gate.ts`, lines 9-13). |
| BR-02 | A scoped entry runs only when one of its `paths` globs matches a path; an entry that matches nothing does not run (`src/gate.ts`, lines 117-125). |
| BR-03 | `paths` globs are matched against paths relative to the top of the repository (`src/gate.ts`, lines 74-102 and 124). |
| BR-04 | An entry runs in its `cwd`, relative to the top of the repository; with no `cwd`, at the top itself (`src/gate.ts`, line 126). |
| BR-05 | The `files` token is replaced by the matched paths, relative to the entry's `cwd`, each shell-quoted when needed (`src/gate.ts`, lines 106-108 and 135). |
| BR-06 | The `tests` token is replaced by the matched paths whose names look like test files (`src/gate.ts`, lines 104, 128 and 136). |
| BR-07 | The paths the slice changed are its committed, uncommitted and untracked changes, without deleted files (`src/gate.ts`, lines 176-197). |
| BR-08 | Checks run one after another, under one lock per repository that every worktree shares; a second build waits for it (`src/gate.ts`, lines 238-291). |
| BR-09 | `--full` is for a human by hand; no skill, agent or ticket runs it, and nothing refuses it (ADR-0011). |
| BR-10 | `--full` and `--scoped` are not used together (`src/commands/gate.ts`, line 39). |
| BR-11 | `kodi gate` exits 1 when any check is red, and 0 otherwise (`src/commands/gate.ts`, lines 46 and 63). |
| BR-12 | A red `stop-gate` blocks the stop, so the turn continues with the failing output; how a hook answers is ADR-0010's (`src/hooks.ts`, lines 68-80). |
| BR-13 | `format` runs every `format` entry that matches the edited file, and only for a file inside the repository (`src/hooks.ts`, lines 237-241). |

## 10. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| `kodi-gate` block | `full` | string | no | Not empty; the project's full gate command, run at the top of the repository (`src/gate.ts`, line 41). |
| `kodi-gate` block | `scoped` | list of entries | no | Empty when absent (`src/gate.ts`, line 44). |
| `kodi-gate` block | `format` | list of entries | no | Empty when absent (`src/gate.ts`, line 45). |
| Scoped entry | `name` | string | no | The label of the check in the output (`src/gate.ts`, lines 32 and 132). |
| Scoped or format entry | `paths` | list of globs | yes | At least one glob, none empty (`src/gate.ts`, line 33). |
| Scoped or format entry | `cwd` | string | no | Relative to the top of the repository; the top when absent (`src/gate.ts`, lines 34 and 126). |
| Scoped or format entry | `run` | string | yes | A shell command, not empty; may hold the `files` and `tests` tokens, each written in braces (`src/gate.ts`, line 35). |

## 11. User Interface

- N/A: `kodi gate` is a CLI with no screen, and the hooks answer Claude Code; what each prints is in Error Handling and Process Flows.

## 12. Error Handling

| Condition | System response | Message |
|---|---|---|
| Not inside a git repository | `kodi gate` stops (`src/commands/gate.ts`, line 29). | `kodi gate: not inside a git repository.` |
| `CLAUDE.md` has no `kodi-gate` block | `kodi gate` stops; the hooks do nothing (`src/commands/gate.ts`, lines 31-36; `src/hooks.ts`, lines 57-58 and 236-237). | `kodi gate: CLAUDE.md has no` then the fence and `kodi-gate`, then `block, so there is no gate to run. /kodi-discover writes one.` |
| The block does not satisfy its keys | `kodi gate` and the hooks stop, listing each issue (`src/gate.ts`, lines 66-70). | `CLAUDE.md: the kodi-gate block is invalid:` then `- <key>: <issue>` per line |
| `--full` with `--scoped` | `kodi gate` stops (`src/commands/gate.ts`, line 39). | `kodi gate: --full and --scoped are mutually exclusive.` |
| `--full` with no `full` in the block | `kodi gate` stops (`src/commands/gate.ts`, line 40). | ``kodi gate: the kodi-gate block declares no `full` gate.`` |
| No path changed | `kodi gate` exits 0; `stop-gate` lets the turn end (`src/commands/gate.ts`, lines 52-55). | `kodi gate: nothing changed, nothing to check.` |
| No scoped entry matches | `kodi gate` exits 0; `stop-gate` lets the turn end (`src/commands/gate.ts`, lines 57-60). | `kodi gate: no scoped check matches these paths.` |
| A check is red | `kodi gate` exits 1 (`src/gate.ts`, lines 293-300). | `FAIL  <name>: <command>`, then `--- <name> (exit <code>)` and the last 60 lines of its output, after `… <n> lines cut` when longer |
| `stop-gate` finds a red check | Blocks the stop; the turn continues (`src/hooks.ts`, lines 73-80). | `kodi stop-gate: the scoped checks for the files this slice changed are red. Fix them, or say why they cannot be fixed here.` then the results |

## 13. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Scalability | One test process runs at a time across every worktree of the repository, so parallel builds queue their checks instead of overloading the machine (`src/gate.ts`, lines 238-291). |
| NFR-02 | Usability | Output is cut to the tail of each failure, the last 60 lines (`src/gate.ts`, lines 199-204). |
| NFR-03 | Performance | Only the entries whose paths changed run; the full gate, which can take hours, never runs in the flow (`src/gate.ts`, lines 117-141; ADR-0011). |
| NFR-04 | Reliability | A hook with nothing to enforce does nothing: no block, no changed path or no matching entry means no run (`src/hooks.ts`, lines 53-62). |

## 14. Assumptions and Dependencies

### Assumptions

- The project's `CLAUDE.md` carries a `kodi-gate` block that declares its scoped checks and its formatter.
- The commands the block declares are installed where each entry's `cwd` runs them.
- The repository is opened in Claude Code with its settings-file hooks trusted.

### Dependencies

| Dependency | Owner |
|---|---|
| PRD-0006: scoped gate and hooks | kodi |
| FDD-0002: init baseline and retired assets | kodi |
| ADR-0010: hooks are kodi subcommands; guards fail closed | kodi |
| ADR-0011: the full gate never runs in the flow | kodi |
| git | External |
| Claude Code hook events | External |
| The project's linters, tests, formatters and leak checks | Project |

## 15. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for the gate
    Container_Boundary(gate, "kodi gate and hooks") {
        Component(cmd, "Gate command", "src/commands/gate.ts", "kodi gate, --scoped, --full")
        Component(engine, "Gate engine", "src/gate.ts", "Block, changed paths, plan, lock, output cut")
        Component(hooks, "Hooks", "src/hooks.ts", "stop-gate and format")
    }
    Component_Ext(claude, "CLAUDE.md", "Markdown", "The kodi-gate block")
    Component_Ext(git, "git", "git", "Top level, changed paths, shared git directory")
    Component_Ext(checks, "Project checks", "Shell", "Linters, tests, formatters")
    Rel(cmd, engine, "Reads, plans, runs")
    Rel(hooks, engine, "Reads, plans, runs")
    Rel(engine, claude, "Reads the block")
    Rel(engine, git, "Lists changed paths, takes the lock")
    Rel(engine, checks, "Runs the commands")
```

### Other Diagrams

```mermaid
flowchart TD
    A[kodi gate] --> B{Repository and block?}
    B -- no --> X[Stop with the reason]
    B -- yes --> C{Paths named or changed?}
    C -- no --> Z[Nothing to check, exit 0]
    C -- yes --> D{A scoped entry matches?}
    D -- no --> Z
    D -- yes --> E[Fill the files and tests tokens]
    E --> F[Take the repository lock]
    F --> G[Run each entry in its cwd]
    G --> H{All green?}
    H -- yes --> I[One line per check, exit 0]
    H -- no --> J[Tail of each failure, exit 1]
```

## 16. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
