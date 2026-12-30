---
id: ADR-0011
slug: the-full-gate-never-runs-in-the-flow
name: The full gate never runs in the flow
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

# The full gate never runs in the flow

## Skeleton

1. **Context** — The full gate can take hours; scoped checks stand in.
2. **Decision** — Never in the flow; criteria name stand-ins; humans run it.
3. **Consequences** — No session blocked for hours; a regression can slip through.
4. **Diagrams** — Which checks run in the flow and which by hand.
5. **Open Questions** — None.

## 1. Context

- The full gate can take hours (`src/commands/gate.ts`, lines 15-19).
- `kodi gate --full` runs the project's full gate, for a human by hand (`src/commands/gate.ts`).
- No skill, agent or ticket runs it (`assets/agents/build/engineer.md`, line 68; `assets/agents/build/reviewer.md`, line 45).
- Each ticket's acceptance criteria name the checks that stand in for it, scoped to what the ticket changes: the regression tests, the linter, the leak checks and any other gate the project defines (`assets/agents/planning/tasks-writer.md`, line 59; `assets/skills/kodi-tasks/SKILL.md`).
- The `reviewer` runs them through `kodi gate --scoped` (`assets/agents/build/reviewer.md`, lines 45-53).
- That the full gate is never run stays judgement: no hook or command refuses `kodi gate --full` (`src/commands/gate.ts`).

## 2. Decision

- We will never run the full gate in the flow: no skill, agent or ticket runs `kodi gate --full`.
- We will name, in each ticket's acceptance criteria, the checks that stand in for the full gate, scoped to what the ticket changes: the regression tests, the linter, the leak checks and any other gate the project defines.
- We will have the `reviewer` run those checks through `kodi gate --scoped`.
- We will leave `kodi gate --full` for a human to run by hand.
- We will keep this rule as judgement: no hook enforces it.

## 3. Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
| No session is blocked for hours by the full gate. | positive |
| A scoped check can miss a regression the full gate would catch. | negative |
| Each ticket must name the checks that stand in for the full gate. | neutral |
| Nothing refuses `kodi gate --full`; the rule rests on every agent and skill. | neutral |

## 4. Diagrams

### Other Diagrams

```mermaid
flowchart LR
    T[Ticket acceptance criteria] -->|name the stand-in checks| S[kodi gate --scoped]
    R[Reviewer] --> S
    S --> P[Regression tests, linter, leak checks, other project gates]
    H[Human, by hand] --> F[kodi gate --full]
    F --> G[The project's full gate]
```

## 5. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
