---
id: ADR-0010
slug: hooks-are-kodi-subcommands-guards-fail-closed
name: Hooks are kodi subcommands; guards fail closed
artifact: adr
type: lightweight
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 20:46 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0005
superseded_by:
---

# Hooks are kodi subcommands; guards fail closed

## Skeleton

1. **Context** — Five hooks, each a `kodi hook` subcommand, in repository settings.
2. **Decision** — Hooks ship as subcommands; guard-push and guard-adr fail closed.
3. **Consequences** — Hook logic versioned with the CLI; uncleared actions refused.
4. **Diagrams** — How a hook answers an event.
5. **Open Questions** — None.

## 1. Context

- Every hook is a `kodi hook <name>` subcommand, versioned and tested with the CLI (`src/commands/hook.ts`, lines 16-56).
- There are five: `session-start` on `SessionStart`, `stop-gate` on `Stop`, `guard-push` on `PreToolUse` for Bash, `guard-adr` on `PreToolUse` for Edit and Write, and `format` on `PostToolUse` for Edit and Write (`src/commands/init.ts`, lines 63-82).
- Every hook but `session-start` reads the `kodi-gate` block in `CLAUDE.md` or the file being edited, and does nothing when there is nothing to enforce (`src/hooks.ts`, lines 19-23; `src/gate.ts`, lines 60-72).
- `guard-push` and `guard-adr` fail closed: when the hook itself fails, the action is blocked (`src/commands/init.ts`, lines 58-61, 74 and 79).
- `guard-push` also refuses a forced push whose branch cannot be read (`src/hooks.ts`, lines 157-186).
- The hooks live in `.claude/settings.json`, so they are the repository's: everyone who opens it in Claude Code runs them, under Claude Code's workspace-trust rules for settings-file hooks (`src/commands/init.ts`, lines 63-82).
- `kodi init` wires them (HLD-0002, FDD-0002).

## 2. Decision

- We will ship every hook as a `kodi hook <name>` subcommand, versioned and tested with the CLI.
- We will have every hook but `session-start` read only the `kodi-gate` block or the file being edited, and do nothing when there is nothing to enforce.
- We will make `guard-push` and `guard-adr` fail closed: a forced push or an ADR edit they cannot clear is refused.
- We will wire the hooks into the repository's `.claude/settings.json`, under Claude Code's workspace-trust rules.

## 3. Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
| Hook logic is versioned and tested with the CLI that runs it. | positive |
| A forced push or an ADR edit a guard cannot clear is refused. | positive |
| A project without a `kodi-gate` block gets nothing from `stop-gate` or `format`. | neutral |
| Everyone who opens the repository in Claude Code runs its hooks; they are reviewed like any other code that runs. | neutral |

## 4. Diagrams

### Other Diagrams

```mermaid
flowchart TD
    E[Claude Code event] --> H[kodi hook name]
    H --> R{Anything to enforce?}
    R -- no --> A[Allow]
    R -- yes --> C{Check passes?}
    C -- yes --> A
    C -- no --> B[Block, reason on stderr]
    H -. guard-push or guard-adr fails .-> B
```

## 5. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
