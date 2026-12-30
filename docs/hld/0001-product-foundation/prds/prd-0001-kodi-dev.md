---
id: PRD-0001
slug: kodi-dev
name: kodi.dev
artifact: prd
type: product
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 19:22 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0001
related_adrs:
  - ADR-0001
  - ADR-0002
  - ADR-0003
superseded_by:
---

# kodi.dev

## Skeleton

1. **Overview** — Claude Code-native orchestrator: harness plus deterministic CLI.
2. **Problem Statement** — N/A: the product vision stands in for it.
3. **Goals and Non-Goals** — Human drives phases; CLI alone touches board and PRs.
4. **Users and Use Cases** — The human, from story to a ticket marked Done.
5. **Product Vision** — The vision, verbatim.
6. **Target Market** — Humans working on any project inside Claude Code.
7. **Competitive Landscape** — N/A: no alternative product is recorded.
8. **Key Features** — Seven capability areas, one line each.
9. **Requirements** — Harness, CLI proxy, explicit commands, durable documents.
10. **Success Metrics** — N/A: no metric is recorded.
11. **Dependencies** — Claude Code, npm registry, ticket board, pull request host.
12. **Assumptions and Constraints** — Inside a session; no pipeline; two board providers.
13. **Risks** — An agent bypasses the CLI, or approves itself.
14. **Milestones** — N/A: the product is built.
15. **Diagrams** — System context and the flow from story to Done.
16. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | kodi.dev: a Claude Code-native agent orchestrator, shipped as the `kodi` CLI. It installs a thin harness into a project, plus a deterministic CLI that proxies the ticket board and pull requests. |
| For whom | A human who works on any project inside a Claude Code session. |
| Why now | The product is built (kodi-dev 2.0.0); this PRD states what it is, for whom, and why. |

## 2. Problem Statement

- N/A: no problem is recorded apart from the product vision, which is under Product Vision.

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | The human drives every phase through an explicit command, inside a Claude Code session. |
| G-02 | The agents do the work. |
| G-03 | The CLI is the only thing that touches the ticket board or opens a pull request (ADR-0002). |
| G-04 | Every hand-off is a durable artifact, so a command can be re-run or resumed after a `/clear` or `/compact`. |
| G-05 | kodi installs into any project with one command, without a global install (ADR-0001). |

### Non-Goals

- No auto-advancing pipeline: each command is run by the human.
- Agents do not know the project's stack: the stack lives in the project's thin `CLAUDE.md`.
- kodi does not install extra skills: they are installed apart from kodi.

## 4. Users and Use Cases

| User / Persona | Need | Use case |
|---|---|---|
| Human working in a Claude Code session | Turn a story into a described piece of work | Runs a phase command; answers the questions; gets an HLD the CLI created and an agent filled. |
| Human working in a Claude Code session | Settle what the work is before it is built | Closes the HLD's open questions, approves it, then approves each PRD, ADR and FDD derived from it (ADR-0003). |
| Human working in a Claude Code session | Split approved work into verifiable pieces | Gets tickets derived from the approved documents, and approves the ticket table. |
| Human working in a Claude Code session | Get a ticket built and checked | Runs the build of a ticket: an `engineer` builds it, a `reviewer` always checks it; the human moves it to `Done`. |

## 5. Product Vision

| Item | Description |
|---|---|
| Vision statement | "**kodi.dev** — a Claude Code-native agent orchestrator. It installs a thin harness into any project — a `SessionStart` bootstrap, phase skills, and a neutral team of sub-agents — plus a deterministic CLI that proxies your **ticket board** and **pull requests**. It runs **inside** a Claude Code session: you drive the phases, the agents do the work, and the CLI is the only thing that touches your board or opens a PR." |
| Target users | A human who works on any project inside a Claude Code session. |
| Key benefit | The human drives the phases, the agents do the work, and the CLI is the only thing that touches the board or opens a PR. |

## 6. Target Market

| Segment | Persona | Key characteristics |
|---|---|---|
| Projects worked on inside Claude Code | The human who drives the phases | Works inside a Claude Code session; any project and any stack; keeps tickets on a local board or on Azure DevOps; reviews work through pull requests. |

## 7. Competitive Landscape

- N/A: no competitor or alternative product is recorded.

## 8. Key Features

| Feature | Description | Priority |
|---|---|---|
| Project setup, upgrade and configuration | Installs the thin harness into a project and holds its configuration. | Must |
| Spec engine | The CLI creates every artifact (HLD, PRD, FDD, ADR); an agent only fills the body. | Must |
| Tickets and board providers | The CLI proxies the ticket board; tickets come last. | Must |
| Gate and hooks | Each ticket's acceptance criteria name the scoped checks that stand in for the full gate. | Must |
| Pull requests | The CLI opens pull requests; no agent does. | Must |
| kodi server, board and gallery | A web UI served by the CLI. | Must |
| Agent harness and orchestration | A `SessionStart` bootstrap, phase skills and a neutral team of sub-agents, driven by explicit commands. | Must |

## 9. Requirements

### Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | kodi installs a thin harness into any project: a `SessionStart` bootstrap, phase skills, and a neutral team of sub-agents. | Must |
| FR-02 | kodi runs inside a Claude Code session. | Must |
| FR-03 | A CLI proxies the ticket board and pull requests, and is the only thing that touches the board or opens a PR (ADR-0002). | Must |
| FR-04 | Each phase is an explicit command, run by the human, grilled on the main thread, and written by a sub-agent. | Must |
| FR-05 | kodi keeps five kinds of document, each answering one question: an HLD says what the work is at a high level and what derives from it; a PRD says what is built, for whom and why; an FDD says how it behaves; an ADR says why one technical decision was made; a ticket is the smallest verifiable piece of work. | Must |
| FR-06 | Each PRD, FDD and ADR has a type that decides its sections. | Must |
| FR-07 | A project starts using kodi with `npx kodi-dev init`, once, with no global install (ADR-0001). | Must |

### Non-Functional Requirements

| ID | Category | Requirement | Priority |
|---|---|---|---|
| NFR-01 | Availability | Every hand-off is a durable artifact: a command can be re-run or resumed after a `/clear` or `/compact`. | Must |
| NFR-02 | Determinism | The CLI that proxies the board and pull requests is deterministic. | Must |

## 10. Success Metrics

- N/A: no success metric is recorded; this PRD records the product as built.

## 11. Dependencies

| Dependency | Type | Owner | Status |
|---|---|---|---|
| Claude Code | system | External | In use |
| npm registry | service | External | In use |
| Ticket board (local, or Azure DevOps) | service | External for Azure DevOps; kodi for the local board | In use |
| Pull request host (Azure DevOps) | service | External | In use |

## 12. Assumptions and Constraints

### Assumptions

- The human works inside a Claude Code session.

### Constraints

| Constraint | Type |
|---|---|
| No auto-advancing pipeline: each command is run by the human, grilled on the main thread, and written by a sub-agent. | technical |
| The board providers are `local` and `azure`; any other is refused. | technical |
| Agents know their role, not the stack. | technical |

## 13. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| An agent touches the board or a pull request directly | Low | High | `kodi init` denies agents the raw board and PR commands (ADR-0002). |
| An agent approves its own work | Low | High | Approval requires both `--human` and `KODI_HUMAN=1`; the session gives the command and never runs it (ADR-0003). |

## 14. Milestones

- N/A: the product is built; no milestone is recorded.

## 15. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for kodi.dev
    Person(human, "Human", "Drives the phases inside a Claude Code session")
    System(kodi, "kodi.dev", "Harness plus deterministic CLI")
    System_Ext(claude, "Claude Code", "The session kodi runs inside")
    System_Ext(board, "Ticket board", "Holds the tickets")
    System_Ext(prhost, "Pull request host", "Holds the pull requests")
    System_Ext(npm, "npm registry", "Distributes kodi-dev")
    Rel(human, claude, "Runs phase commands in")
    Rel(claude, kodi, "Loads the harness, calls the CLI")
    Rel(human, kodi, "Approves with --human")
    Rel(kodi, board, "Reads and writes tickets")
    Rel(kodi, prhost, "Opens pull requests")
    Rel(npm, kodi, "Distributes")
```

### Other Diagrams

```mermaid
flowchart LR
    A[Story] --> B[HLD]
    B --> C[Human approves the HLD]
    C --> D[PRDs, ADRs, FDDs]
    D --> E[Human approves each]
    E --> F[Tickets]
    F --> G[Ticket built and reviewed]
    G --> H[Human moves the ticket to Done]
```

## 16. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
