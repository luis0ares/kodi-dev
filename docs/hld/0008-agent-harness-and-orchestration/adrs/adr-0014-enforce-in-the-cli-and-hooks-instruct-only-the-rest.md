---
id: ADR-0014
slug: enforce-in-the-cli-and-hooks-instruct-only-the-rest
name: Enforce in the CLI and hooks, instruct only the rest
artifact: adr
type: lightweight
status: superseded
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 21:55 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0008
superseded_by: ADR-0017
---

# Enforce in the CLI and hooks, instruct only the rest

## Skeleton

1. **Context** — Deterministic laws enforced where specified; two laws stay judgement.
2. **Decision** — Enforce what is deterministic in CLI or hooks; instruct rest.
3. **Consequences** — Deterministic laws need no judgement; instructed laws can slip.
4. **Diagrams** — Which laws the CLI, hooks and agents hold.
5. **Open Questions** — None.

## 1. Context

- The session context instructs every law to the session and its agents (`src/bootstrap.ts`, lines 60-79).
- The laws that can be checked deterministically are enforced by the CLI or a hook, each specified where its mechanism lives:
  - FDD-0001: only a human approves a document; a document is deprecated only by its replacement's approval; no PRD, ADR or FDD before its HLD is approved; no approval over an open question or a lint error; the CLI owns the front matter.
  - FDD-0005: Done is the human's sign-off; no ticket before the whole chain is approved; a ticket starts only with its dependencies Done; To review needs every sub task done or promoted.
  - FDD-0008: a PR and its hand-off go together.
  - PRD-0006 and ADR-0010: every turn ends on green checks; forced pushes only on slice branches; an approved ADR is not edited; formatting.
  - ADR-0013: no nesting: no sub-agent has the `Agent` tool.
- Two laws stay judgement:
  - Code never references an artifact (ADR-0004): the `reviewer` removes the references it finds in the files the diff touches (`assets/agents/build/reviewer.md`, lines 96-109).
  - The full gate is never run (ADR-0011): `kodi gate --full` stays for a human, by hand.

## 2. Decision

- We will enforce, in the CLI or a hook, every law that can be checked deterministically.
- We will instruct only the rest, to the session and its agents.
- We will specify each enforcement point where its mechanism lives: FDD-0001, FDD-0005, FDD-0008, PRD-0006 and ADR-0010, and ADR-0013 for no nesting.
- We will keep two laws as judgement: code never references an artifact (ADR-0004), and the full gate is never run (ADR-0011).

## 3. Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
| A deterministic law holds whether or not an agent remembers it. | positive |
| An instructed law rests on the session and its agents, and can slip. | negative |
| An artifact reference in code is caught only by the `reviewer`, and only in the files the diff touches. | negative |
| `kodi gate --full` stays available to a human, by hand. | neutral |

## 4. Diagrams

### C4: Level Affected by the Decision

```mermaid
C4Container
    title Container diagram for where each law is held
    Person(human, "Human", "Approves, moves to Done, runs the full gate by hand")
    System_Boundary(kodi, "kodi") {
        Container(cli, "kodi CLI", "kodi spec, kodi tickets, kodi pr", "Enforces the document, ticket and PR laws")
        Container(hooks, "Hooks", "kodi hook", "Enforce green checks, push guard, ADR guard, formatting")
        Container(agents, "Session and sub-agents", "Claude Code", "Hold the instructed laws")
    }
    Rel(human, cli, "Approves with --human")
    Rel(agents, cli, "Calls; refused when a law fails")
    Rel(hooks, agents, "Block or continue a turn")
```

### Other Diagrams

```mermaid
flowchart LR
    L[A law] --> Q{Checked deterministically?}
    Q -- yes --> E[Enforced by the CLI or a hook]
    Q -- no --> I[Instructed to the session and its agents]
    E --> S[FDD-0001, FDD-0005, FDD-0008, PRD-0006, ADR-0010, ADR-0013]
    I --> J[Code never references an artifact: ADR-0004]
    I --> K[The full gate is never run: ADR-0011]
```

## 5. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
