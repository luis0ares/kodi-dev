---
id: HLD-0005
slug: gate-and-hooks
name: Gate and hooks
artifact: hld
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 20:28 (UTC-03:00)
open_questions: 0
---

# Gate and hooks

## Skeleton

1. **Overview** — `kodi gate` and five `kodi hook` subcommands.
2. **Background and Problem** — As built: hooks, kodi-gate block, scoped gate, lock, full gate.
3. **Goals and Non-Goals** — Every turn ends green; guards fail closed; full gate human-only.
4. **Proposed Solution** — Five hooks, scoped gate, kodi-gate block, test lock, full gate.
5. **High-Level Architecture** — Hook command, hooks, gate engine, gate command; all existing.
6. **External Dependencies and Integrations** — Claude Code hook events, git, the project's own checks.
7. **Key Decisions** — Two ADRs: hooks as subcommands; full gate never in flow.
8. **Non-Functional Considerations** — One test process per repository; output cut to failures.
9. **Assumptions and Constraints** — Block present in CLAUDE.md; hooks run under workspace trust.
10. **Risks** — Missing block enforces nothing; repository hooks run for everyone.
11. **Derived Artifacts** — One PRD, one FDD, two ADRs.
12. **Diagrams** — Context, containers, and the stop-gate flow.
13. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The project's checks as kodi runs them: `kodi gate`, the `kodi-gate` block in `CLAUDE.md`, and the five Claude Code hooks, each a `kodi hook <name>` subcommand. |
| For whom | The agents whose turns and edits the hooks check, the reviewer who runs a ticket's checks, and the human who runs the full gate by hand. |
| Why | The full gate can take hours, so the flow never runs it; each ticket's acceptance criteria name the scoped checks that stand in for it, and the hooks make the deterministic laws hold without an agent's judgement. |

## 2. Background and Problem

- This HLD details the capability "Gate and hooks" of HLD-0001: "Each ticket's acceptance criteria name the scoped checks that stand in for the full gate."
- Built: every hook is a `kodi hook <name>` subcommand, versioned and tested with the CLI (`src/commands/hook.ts`, lines 16-56). How `kodi init` wires them into `.claude/settings.json` is in HLD-0002 and FDD-0002.
- Built: `session-start`, on `SessionStart`, injects the kodi persona, commands and laws (`src/commands/hook.ts`, lines 24-36; `src/bootstrap.ts`). The version notice it carries is in FDD-0004.
- Built: `stop-gate`, on `Stop`, runs the scoped checks for every path the slice changed; red continues the turn with the failing output; no diff, no run (`src/hooks.ts`, lines 48-81).
- Built: `guard-push`, on `PreToolUse` for Bash, refuses a forced push except to a `slice/*` branch, and fails closed: a forced push whose branch cannot be read is refused (`src/hooks.ts`, lines 157-186).
- Built: `guard-adr`, on `PreToolUse` for Edit and Write, refuses an edit to an ADR whose front matter says `status: approved`, and fails closed (`src/hooks.ts`, lines 203-224). Changing a decision is a new ADR that supersedes it, through HLD-0003.
- Built: `format`, on `PostToolUse` for Edit and Write, runs the formatter the `kodi-gate` block declares for the edited file (`src/hooks.ts`, lines 230-243).
- Built: every hook but `session-start` reads the `kodi-gate` block or the file being edited, and does nothing when there is nothing to enforce (`src/hooks.ts`, lines 19-23; `src/gate.ts`, lines 60-72).
- Built: the hooks live in `.claude/settings.json`, so they are the repository's: everyone who opens it in Claude Code runs them, under Claude Code's workspace-trust rules for settings-file hooks (`src/commands/init.ts`, lines 63-82).
- Built: `kodi gate` runs the scoped checks for everything the slice changed; `kodi gate --scoped <paths>` runs them for those paths; `kodi gate --full` runs the project's full gate, for a human by hand (`src/commands/gate.ts`).
- Built: the checks come from a fenced `kodi-gate` block in `CLAUDE.md`: `full`, the full gate; `scoped`, entries with `name`, `paths`, `cwd` and `run`; `format`, entries with `paths`, `cwd` and `run` (`src/gate.ts`, lines 9-49).
- Built: `/kodi-discover` writes the block; on an existing project it is added by hand (`assets/agents/discovery/discover-writer.md`).
- Built: `run` takes two tokens, `files` and `tests`, each written in braces: `files` becomes the changed paths an entry matched, relative to its `cwd`, and `tests` the changed test files among them (`src/gate.ts`, lines 117-141). The exact syntax is in the FDD "kodi-gate block, scoping and the test lock".
- Built: one test process runs at a time across every worktree of the repository, so parallel builds queue their checks instead of overloading the machine (`src/gate.ts`, lines 238-291).
- Built: output is cut to the tail of each failure (`src/gate.ts`, lines 199-204 and 293-300).
- Built: the full gate is never run in the flow, because it can take hours: no skill, agent or ticket runs `kodi gate --full`; it stays for a human to run by hand (`src/commands/gate.ts`, lines 15-19; `assets/agents/build/engineer.md`, line 68; `assets/agents/build/reviewer.md`, line 45).
- Built: each ticket's acceptance criteria name the checks that stand in for the full gate, scoped to what the ticket changes: the regression tests, the linter, the leak checks and any other gate the project defines (`assets/agents/planning/tasks-writer.md`, line 59; `assets/skills/kodi-tasks/SKILL.md`).
- Built: the `reviewer` runs those checks through `kodi gate --scoped` (`assets/agents/build/reviewer.md`, lines 45-53).
- Built: four laws are enforced by a hook: every turn ends on green checks (`stop-gate`), forced pushes only on slice branches (`guard-push`), an approved ADR is not edited (`guard-adr`), and formatting (`format`) (`src/hooks.ts`).
- Built: that the full gate is never run stays judgement: no hook or command refuses `kodi gate --full`, which stays for a human by hand (`src/commands/gate.ts`).

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | Every agent turn ends on green scoped checks for what the slice changed. |
| G-02 | A forced push lands only on a slice branch, and an approved ADR is never edited in place; both guards fail closed. |
| G-03 | Every edited file is formatted by the formatter the project declares. |
| G-04 | The project's checks are written once, in the `kodi-gate` block of `CLAUDE.md`, and every hook and `kodi gate` read them there. |
| G-05 | The full gate never runs in the flow; each ticket's acceptance criteria name the checks that stand in for it. |
| G-06 | Parallel builds never run more than one test process at a time in a repository. |
| G-07 | Hook logic is versioned and tested with the CLI. |

### Non-Goals

- How `kodi init` wires the hooks into `.claude/settings.json` is out: it is in HLD-0002 and FDD-0002.
- The version notice of the SessionStart context is out: it is in FDD-0004.
- Writing the `kodi-gate` block is out: `/kodi-discover` does it.
- Enforcing that the full gate is never run is out: it stays judgement.
- The project's own linters, tests and leak checks are out: kodi runs them, it does not ship them.

## 4. Proposed Solution

| Capability | Description |
|---|---|
| Session context | `session-start` injects the kodi persona, commands and laws at the start of each session. |
| Stop gate | `stop-gate` runs the scoped checks for the slice's diff at the end of each turn; red continues the turn with the failing output. |
| Push guard | `guard-push` refuses a forced push except to a `slice/*` branch; fails closed. |
| ADR guard | `guard-adr` refuses an edit to an approved ADR; fails closed. |
| Formatter | `format` runs the declared formatter on each edited file. |
| Gate block | The `kodi-gate` block in `CLAUDE.md` declares `full`, `scoped` and `format`, with the `files` and `tests` tokens. |
| Scoped gate | `kodi gate` and `kodi gate --scoped <paths>` run only the checks whose paths changed. |
| Test lock | One test process at a time across every worktree of the repository. |
| Short output | Output is cut to the tail of each failure. |
| Full gate | `kodi gate --full` runs the project's full gate, for a human by hand; nothing in the flow runs it. |

## 5. High-Level Architecture

### Components

| Component | Responsibility | New or existing |
|---|---|---|
| `kodi hook` (`src/commands/hook.ts`) | The five subcommands; reads the event on stdin; the SessionStart context | existing |
| Hooks (`src/hooks.ts`) | `stop-gate`, `guard-push`, `guard-adr`, `format`: each answers allow or block | existing |
| Gate engine (`src/gate.ts`) | Reads the `kodi-gate` block, plans the scoped checks, fills the `files` and `tests` tokens, the test lock, the output cut | existing |
| `kodi gate` (`src/commands/gate.ts`) | The scoped gate over the diff or named paths; the full gate for a human | existing |
| Bootstrap (`src/bootstrap.ts`) | The persona, commands and laws `session-start` injects | existing |

### Interactions

| From | To | What is exchanged |
|---|---|---|
| Claude Code | `kodi hook <name>` | The hook event as JSON on stdin |
| `kodi hook <name>` | Claude Code | An exit code that allows or blocks, the reason on stderr, or the session context |
| `stop-gate`, `format` | Gate engine | The changed or edited paths; the checks and formatter to run |
| Gate engine | `CLAUDE.md` | The `kodi-gate` block |
| Gate engine | git | The changed paths of the slice and the shared lock location |
| Reviewer and engineer | `kodi gate --scoped` | The changed paths a ticket's criteria name |
| Human | `kodi gate --full` | The full gate, by hand |

## 6. External Dependencies and Integrations

| Dependency | Type (system / service / team) | Purpose |
|---|---|---|
| Claude Code hook events | system | `SessionStart`, `Stop`, `PreToolUse`, `PostToolUse` call the hooks |
| Claude Code `.claude/settings.json` | system | Holds the hooks, under the workspace-trust rules |
| git | system | The slice's changed paths, the current branch, the lock shared by every worktree |
| The project's linters, tests, formatters and leak checks | system | The commands the `kodi-gate` block declares |

## 7. Key Decisions

| Decision | Options | Needs ADR (yes / no) |
|---|---|---|
| Every hook is a `kodi hook <name>` subcommand, versioned and tested with the CLI, and the guards fail closed | kodi subcommands that fail closed; loose hook scripts | yes |
| The full gate never runs in the flow; each ticket's acceptance criteria name the scoped checks that stand in for it, and `kodi gate --full` stays for a human by hand | scoped stand-in checks; the full gate in the flow | yes |
| Hooks are wired by `kodi init` | rests on HLD-0002 | no |
| An approved ADR changes only through a new ADR that supersedes it | rests on HLD-0003 | no |

## 8. Non-Functional Considerations

| Category | Consideration |
|---|---|
| Performance | Only the checks whose paths changed run; the full gate, which can take hours, never runs in the flow. |
| Scalability | One test process runs at a time across every worktree of a repository, so parallel builds queue their checks instead of overloading the machine. |
| Usability | Output is cut to the tail of each failure. |
| Security | The guards fail closed: a forced push or an ADR edit they cannot clear is refused. |
| Security | The hooks are the repository's: everyone who opens it in Claude Code runs them, under the workspace-trust rules; review them like any other code you run. |
| Reliability | A hook with nothing to enforce does nothing: no block, no diff or no matching check means no run. |

## 9. Assumptions and Constraints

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

## 10. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| A project without a `kodi-gate` block has nothing enforced by `stop-gate` or `format` | Medium | Medium | `/kodi-discover` writes the block; `kodi gate` says when the block is missing. |
| A scoped check misses a regression the full gate would catch | Medium | Medium | Each ticket's criteria name the regression tests, linter and leak checks for what it changes; the human runs `kodi gate --full` by hand. |
| A hook in the repository's settings runs for everyone who opens it | Low | Medium | Hooks run under Claude Code's workspace-trust rules and are reviewed like any other code. |
| An agent runs the full gate and blocks a session for hours | Low | Medium | Every agent and skill says never to run `kodi gate --full`; the reviewer and engineer use `--scoped`. |

## 11. Derived Artifacts

| Artifact (prd / adr / fdd) | Type | Name | ID |
|---|---|---|---|
| prd | module | Scoped gate and hooks | PRD-0006 |
| fdd | module | kodi-gate block, scoping and the test lock | FDD-0007 |
| adr | lightweight | Hooks are kodi subcommands; guards fail closed | ADR-0010 |
| adr | lightweight | The full gate never runs in the flow | ADR-0011 |

## 12. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for the gate and hooks
    Person(human, "Human", "Runs the full gate by hand")
    System_Ext(claude, "Claude Code", "Fires hook events")
    System(gate, "Gate and hooks", "kodi gate, kodi hook")
    System_Ext(checks, "Project checks", "Linters, tests, formatters, leak checks")
    System_Ext(git, "git", "Changed paths, branches, shared lock")
    Rel(claude, gate, "Calls kodi hook <name>")
    Rel(human, gate, "Runs kodi gate --full")
    Rel(gate, checks, "Runs the declared commands")
    Rel(gate, git, "Reads the slice's diff")
```

### C4: Container (Level 2)

```mermaid
C4Container
    title Container diagram for the gate and hooks
    Person(human, "Human", "Runs the full gate")
    System_Boundary(gate, "Gate and hooks") {
        Container(hookcmd, "kodi hook", "src/commands/hook.ts", "Five subcommands")
        Container(hooks, "Hooks", "src/hooks.ts", "stop-gate, guard-push, guard-adr, format")
        Container(engine, "Gate engine", "src/gate.ts", "Block, plan, lock, output cut")
        Container(gatecmd, "kodi gate", "src/commands/gate.ts", "Scoped and full gate")
        ContainerDb(block, "kodi-gate block", "CLAUDE.md", "full, scoped, format")
    }
    System_Ext(claude, "Claude Code", "Hook events")
    Rel(claude, hookcmd, "Calls")
    Rel(hookcmd, hooks, "Dispatches")
    Rel(hooks, engine, "Plans and runs checks")
    Rel(gatecmd, engine, "Plans and runs checks")
    Rel(engine, block, "Reads")
    Rel(human, gatecmd, "Runs --full")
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

## 13. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
