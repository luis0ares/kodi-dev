---
id: PRD-0006
slug: scoped-gate-and-hooks
name: Scoped gate and hooks
artifact: prd
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 20:46 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0005
related_adrs:
  - ADR-0010
  - ADR-0011
superseded_by:
---

# Scoped gate and hooks

## Skeleton

1. **Overview** — `kodi gate` and five `kodi hook` subcommands.
2. **Problem Statement** — N/A: no problem recorded beyond HLD-0005's stated reason.
3. **Goals and Non-Goals** — Green turns, closed guards, human-only full gate; wiring out.
4. **Users and Use Cases** — Agents checked by hooks; reviewer scopes; human runs full.
5. **Module Capabilities** — Five hooks, gate block, scoped gate, test lock, full gate.
6. **Module Boundaries and Interfaces** — Owns hook behaviour and the gate; consumes Claude Code, git.
7. **Requirements** — Hooks and the gate as present-tense facts.
8. **Success Metrics** — N/A: no metric is recorded.
9. **Dependencies** — Claude Code, git, project checks; FDD-0002, ADR-0010, ADR-0011.
10. **Assumptions and Constraints** — Block present in `CLAUDE.md`; settings hooks trusted.
11. **Risks** — Missing block enforces nothing; scoped checks miss a regression.
12. **Milestones** — N/A: the module is built.
13. **Diagrams** — System context and the stop-gate flow.
14. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The project's checks as kodi runs them: `kodi gate`, the `kodi-gate` block in `CLAUDE.md`, and the five Claude Code hooks, each a `kodi hook <name>` subcommand. |
| For whom | The agents whose turns and edits the hooks check, the reviewer who runs a ticket's checks, and the human who runs the full gate by hand. |
| Why now | The module is built (kodi-dev 2.0.0); this PRD states what it offers, for whom and why. |

## 2. Problem Statement

- N/A: no problem is recorded beyond the reason HLD-0005 gives: the full gate can take hours, so the flow never runs it; each ticket's acceptance criteria name the scoped checks that stand in for it, and the hooks make the deterministic laws hold without an agent's judgement.

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | Every agent turn ends on green scoped checks for what the slice changed. |
| G-02 | A forced push lands only on a slice branch, and an approved ADR is never edited in place; both guards fail closed. |
| G-03 | Every edited file is formatted by the formatter the project declares. |
| G-04 | The project's checks are written once, in the `kodi-gate` block of `CLAUDE.md`. |
| G-05 | The full gate never runs in the flow; each ticket's acceptance criteria name the checks that stand in for it. |
| G-06 | Parallel builds never run more than one test process at a time in a repository. |

### Non-Goals

- How `kodi init` wires the hooks into `.claude/settings.json` is out: it is in HLD-0002 and FDD-0002.
- The version notice of the SessionStart context is out: it is in FDD-0004.
- Writing the `kodi-gate` block is out: `/kodi-discover` does it.
- Enforcing that the full gate is never run is out: it stays judgement (ADR-0011).
- The project's own linters, tests and leak checks are out: kodi runs them, it does not ship them.
- The block contract, scoping, tokens and lock in detail are out: the FDD "kodi-gate block, scoping and the test lock" of HLD-0005 holds them.

## 4. Users and Use Cases

| User / Persona | Need | Use case |
|---|---|---|
| Agent | End each turn on green checks | `stop-gate` runs the scoped checks for the slice's diff; red continues the turn with the failing output. |
| Agent | Push or edit only where it is safe | `guard-push` refuses a forced push off a `slice/*` branch; `guard-adr` refuses an edit to an approved ADR. |
| Agent | Keep edited files formatted | `format` runs the declared formatter after each edit. |
| Session | Know the kodi persona, commands and laws | `session-start` injects them at the start of each session. |
| Reviewer | Check what a ticket changed | Runs the checks its acceptance criteria name, through `kodi gate --scoped`. |
| Human | Run the whole gate | Runs `kodi gate --full` by hand. |
| Human | Give a project its checks | Adds a `kodi-gate` block to `CLAUDE.md` on an existing project; `/kodi-discover` writes it otherwise. |

## 5. Module Capabilities

| Capability | Description | Priority |
|---|---|---|
| Session context | `session-start` injects the kodi persona, commands and laws at the start of each session. | Must |
| Stop gate | `stop-gate` runs the scoped checks for the slice's diff at the end of each turn; red continues the turn. | Must |
| Push guard | `guard-push` refuses a forced push except to a `slice/*` branch; fails closed. | Must |
| ADR guard | `guard-adr` refuses an edit to an approved ADR; fails closed. | Must |
| Formatter | `format` runs the declared formatter on each edited file. | Must |
| Gate block | The `kodi-gate` block in `CLAUDE.md` declares `full`, `scoped` and `format`. | Must |
| Scoped gate | `kodi gate` and `kodi gate --scoped <paths>` run only the checks whose paths changed. | Must |
| Test lock | One test process at a time across every worktree of the repository. | Must |
| Short output | Output is cut to the tail of each failure. | Must |
| Full gate | `kodi gate --full` runs the project's full gate, for a human by hand; nothing in the flow runs it. | Must |

## 6. Module Boundaries and Interfaces

### Responsibilities

- Owns the behaviour of the five hooks.
- Owns `kodi gate` and how it reads the `kodi-gate` block.
- Enforces four laws by hook: every turn ends on green checks (`stop-gate`), forced pushes only on slice branches (`guard-push`), an approved ADR is not edited (`guard-adr`), and formatting (`format`).
- Does not own the wiring of the hooks: HLD-0002 and FDD-0002 do.
- Does not own the project's checks: the project declares them.

### Interfaces

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| Claude Code hook events | consumes | The hook event as JSON on stdin |
| Claude Code | provides | An exit code that allows or blocks, the reason on stderr, or the session context |
| `CLAUDE.md` | consumes | The `kodi-gate` block: `full`, `scoped`, `format` |
| git | consumes | The slice's changed paths, the current branch, the lock shared by every worktree |
| The project's checks | consumes | The commands the block declares, run by kodi |
| Reviewer and engineer | provides | The scoped gate over the paths a ticket's criteria name |
| Human | provides | The full gate, by hand |

## 7. Requirements

### Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | Every hook is a `kodi hook <name>` subcommand, versioned and tested with the CLI (`src/commands/hook.ts`, lines 16-56; ADR-0010). | Must |
| FR-02 | `session-start`, on `SessionStart`, injects the kodi persona, commands and laws (`src/commands/hook.ts`, lines 24-36; `src/bootstrap.ts`). | Must |
| FR-03 | `stop-gate`, on `Stop`, runs the scoped checks for every path the slice changed; red continues the turn with the failing output; no diff, no run (`src/hooks.ts`, lines 48-81). | Must |
| FR-04 | `guard-push`, on `PreToolUse` for Bash, refuses a forced push except to a `slice/*` branch, and fails closed (`src/hooks.ts`, lines 157-186; `src/commands/init.ts`, line 74). | Must |
| FR-05 | `guard-adr`, on `PreToolUse` for Edit and Write, refuses an edit to an ADR whose front matter says `status: approved`, and fails closed (`src/hooks.ts`, lines 203-224; `src/commands/init.ts`, line 79). | Must |
| FR-06 | `format`, on `PostToolUse` for Edit and Write, runs the formatter the `kodi-gate` block declares for the edited file (`src/hooks.ts`, lines 230-243). | Must |
| FR-07 | Every hook but `session-start` reads the `kodi-gate` block or the file being edited, and does nothing when there is nothing to enforce (`src/hooks.ts`, lines 19-23; `src/gate.ts`, lines 60-72). | Must |
| FR-08 | The hooks live in `.claude/settings.json`, so they are the repository's: everyone who opens it in Claude Code runs them, under Claude Code's workspace-trust rules for settings-file hooks (`src/commands/init.ts`, lines 63-82). | Must |
| FR-09 | `kodi gate` runs the scoped checks for everything the slice changed (`src/commands/gate.ts`). | Must |
| FR-10 | `kodi gate --scoped <paths>` runs the scoped checks for those paths (`src/commands/gate.ts`). | Must |
| FR-11 | `kodi gate --full` runs the project's full gate, for a human by hand; no skill, agent or ticket runs it (`src/commands/gate.ts`, lines 15-19; ADR-0011). | Must |
| FR-12 | The checks come from a fenced `kodi-gate` block in `CLAUDE.md`, which declares `full`, the full gate, `scoped`, the scoped checks, and `format`, the formatters (`src/gate.ts`, lines 9-49). | Must |
| FR-13 | `/kodi-discover` writes the block; on an existing project it is added by hand (`assets/agents/discovery/discover-writer.md`). | Must |
| FR-14 | A check's command takes two tokens, `files` and `tests`, each written in braces: `files` becomes the changed paths the entry matched, relative to its `cwd`, and `tests` the changed test files among them (`src/gate.ts`, lines 117-141). | Must |
| FR-15 | Each ticket's acceptance criteria name the checks that stand in for the full gate, scoped to what the ticket changes: the regression tests, the linter, the leak checks and any other gate the project defines (`assets/agents/planning/tasks-writer.md`, line 59; ADR-0011). | Must |
| FR-16 | The `reviewer` runs those checks through `kodi gate --scoped` (`assets/agents/build/reviewer.md`, lines 45-53). | Must |

### Non-Functional Requirements

| ID | Category | Requirement | Priority |
|---|---|---|---|
| NFR-01 | Scalability | One test process runs at a time across every worktree of the repository, so parallel builds queue their checks instead of overloading the machine (`src/gate.ts`, lines 238-291). | Must |
| NFR-02 | Usability | Output is cut to the tail of each failure (`src/gate.ts`, lines 199-204 and 293-300). | Must |
| NFR-03 | Performance | Only the checks whose paths changed run; the full gate, which can take hours, never runs in the flow (`src/gate.ts`; `src/commands/gate.ts`, lines 15-19). | Must |
| NFR-04 | Security | The guards fail closed: a forced push or an ADR edit they cannot clear is refused (`src/hooks.ts`, lines 157-224; `src/commands/init.ts`, lines 58-82). | Must |
| NFR-05 | Security | The hooks are the repository's and run under Claude Code's workspace-trust rules; they are reviewed like any other code that runs (`src/commands/init.ts`, lines 63-82). | Must |
| NFR-06 | Reliability | A hook with nothing to enforce does nothing: no block, no diff or no matching check means no run (`src/hooks.ts`, lines 53-62). | Must |

## 8. Success Metrics

- N/A: no success metric is recorded; this PRD records the module as built.

## 9. Dependencies

| Dependency | Type | Owner | Status |
|---|---|---|---|
| Claude Code hook events and `.claude/settings.json` | system | External | In use |
| git | system | External | In use |
| The project's linters, tests, formatters and leak checks | system | Project | In use |
| FDD-0002: init baseline and retired assets | artifact | kodi | Exists |
| FDD-0004: update and upgrade | artifact | kodi | Exists |
| ADR-0010: hooks are kodi subcommands; guards fail closed | artifact | kodi | Exists |
| ADR-0011: the full gate never runs in the flow | artifact | kodi | Exists |

## 10. Assumptions and Constraints

### Assumptions

- The project's `CLAUDE.md` carries a `kodi-gate` block that declares its scoped checks and formatter.
- The repository is opened in Claude Code with its settings-file hooks trusted.

### Constraints

| Constraint | Type |
|---|---|
| The checks are read only from the `kodi-gate` block in `CLAUDE.md`. | technical |
| One test process at a time per repository, across every worktree. | technical |
| `kodi gate --full` is for a human, by hand; no skill, agent or ticket runs it. | technical |
| A forced push is allowed only to a `slice/*` branch. | technical |
| An ADR in `approved` is never edited in place. | technical |

## 11. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| A project without a `kodi-gate` block has nothing enforced by `stop-gate` or `format` | Medium | Medium | `/kodi-discover` writes the block; `kodi gate` says when the block is missing. |
| A scoped check misses a regression the full gate would catch | Medium | Medium | Each ticket's criteria name the regression tests, linter and leak checks for what it changes; the human runs `kodi gate --full` by hand. |
| A hook in the repository's settings runs for everyone who opens it | Low | Medium | Hooks run under Claude Code's workspace-trust rules and are reviewed like any other code. |

## 12. Milestones

- N/A: the module is built; no milestone is recorded.

## 13. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for the scoped gate and hooks
    Person(human, "Human", "Runs the full gate by hand")
    System_Ext(claude, "Claude Code", "Fires hook events")
    System_Ext(reviewer, "Reviewer", "Runs a ticket's scoped checks")
    System(gate, "Scoped gate and hooks", "kodi gate, kodi hook")
    System_Ext(checks, "Project checks", "Linters, tests, formatters, leak checks")
    System_Ext(git, "git", "Changed paths, branches, shared lock")
    Rel(claude, gate, "Calls kodi hook <name>")
    Rel(reviewer, gate, "Runs kodi gate --scoped")
    Rel(human, gate, "Runs kodi gate --full")
    Rel(gate, checks, "Runs the declared commands")
    Rel(gate, git, "Reads the slice's diff")
```

### Other Diagrams

```mermaid
flowchart TD
    A[Stop event] --> B{kodi-gate block?}
    B -- no --> Z[Allow]
    B -- yes --> C{Paths changed in the slice?}
    C -- no --> Z
    C -- yes --> D{A scoped check matches?}
    D -- no --> Z
    D -- yes --> E[Take the repository's test lock]
    E --> F[Run the matching checks]
    F --> G{All green?}
    G -- yes --> Z
    G -- no --> H[Continue the turn with the tail of each failure]
```

## 14. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
