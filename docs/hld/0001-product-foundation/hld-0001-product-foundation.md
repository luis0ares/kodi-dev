---
id: HLD-0001
slug: product-foundation
name: Product foundation
artifact: hld
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 19:11 (UTC-03:00)
open_questions: 0
---

# Product foundation

## Skeleton

1. **Overview** — kodi.dev: Claude Code-native orchestrator, harness plus deterministic CLI.
2. **Background and Problem** — Vision verbatim; CLI, board and shipped assets exist.
3. **Goals and Non-Goals** — Human drives phases; CLI alone touches board and PRs.
4. **Proposed Solution** — Seven capability areas, from setup to agent orchestration.
5. **High-Level Architecture** — CLI, harness, board server; all existing.
6. **External Dependencies and Integrations** — Claude Code, npm, ticket board, pull request host.
7. **Key Decisions** — Distribution, CLI-only path, human approval, no artifact references.
8. **Non-Functional Considerations** — Durable hand-offs, determinism, human-only approval guard.
9. **Assumptions and Constraints** — Runs inside a session; no pipeline, no nesting.
10. **Risks** — Agent bypasses the CLI; agent self-approves.
11. **Derived Artifacts** — Product PRD and four founding ADRs.
12. **Diagrams** — Context, containers, and the HLD-first flow.
13. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | kodi.dev: a Claude Code-native agent orchestrator, shipped as the `kodi` CLI. |
| For whom | A human who works on any project inside a Claude Code session. |
| Why | The human drives the phases, the agents do the work, and only the CLI touches the board or opens a PR. |

## 2. Background and Problem

- The product vision, verbatim: "**kodi.dev** — a Claude Code-native agent orchestrator. It installs a thin harness into any project — a `SessionStart` bootstrap, phase skills, and a neutral team of sub-agents — plus a deterministic CLI that proxies your **ticket board** and **pull requests**. It runs **inside** a Claude Code session: you drive the phases, the agents do the work, and the CLI is the only thing that touches your board or opens a PR."
- Built: the CLI ships as the npm package `kodi-dev`, with the binary `kodi` (`package.json`, `bin`).
- Built: `make install` builds the board and the CLI and installs `kodi` globally from source (`Makefile`, target `install`).
- Built: `kodi init` installs the harness into a project and denies agents the raw board and PR commands (`src/commands/init.ts`, lines 157-185).
- Built: a board web UI lives in `board/` and is served by the CLI (`board/package.json`).
- Built: the artifact lifecycle gates every derivation on an approved HLD (`src/spec/lifecycle.ts`).
- Planned (HLD-0009): a human-only step is refused without the human's answer to the mandatory approval question; the session asks it, and on Approve a hook mints a one-use approval token that the CLI requires and consumes.
- Built: the board providers are `local` and `azure`; `github` is refused (`src/config.ts`, lines 177-192).

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | The human drives every phase through an explicit command, inside a Claude Code session. |
| G-02 | The CLI is the only thing that touches the ticket board or opens a pull request. |
| G-03 | Every hand-off is a durable artifact, so a command can be re-run or resumed after a `/clear` or `/compact`. |
| G-04 | Everything starts from an HLD, however small the work. |
| G-05 | Only a human approves an artifact or moves a ticket to `Done`. |
| G-06 | kodi installs into any project with one command, without a global install. |

### Non-Goals

- No auto-advancing pipeline: each command is run by the human.
- Agents do not know the project's stack: the stack lives in the project's thin `CLAUDE.md`.
- kodi does not install extra skills: they are installed apart from kodi.
- No agent pins a model.
- The full gate is not run in the flow.

## 4. Proposed Solution

| Capability | Description |
|---|---|
| Project setup, upgrade and configuration | Installs the thin harness into a project and holds its configuration. |
| Spec engine | The CLI creates every artifact (HLD, PRD, FDD, ADR): file, number, front matter and the skeleton of its type; an agent only fills the body. |
| Tickets and board providers | The CLI proxies the ticket board; tickets come last, once the HLD and everything derived from it is approved with no open question. |
| Gate and hooks | Each ticket's acceptance criteria name the scoped checks that stand in for the full gate. |
| Pull requests | The CLI opens pull requests; no agent does. |
| kodi server, board and gallery | A web UI served by the CLI. |
| Agent harness and orchestration | A `SessionStart` bootstrap, phase skills and a neutral team of sub-agents, driven by explicit commands. |

## 5. High-Level Architecture

### Components

| Component | Responsibility | New or existing |
|---|---|---|
| Project setup, upgrade and configuration | `kodi init` and the project's kodi configuration | existing |
| Spec engine | Create, link, lint and move artifacts through their statuses | existing |
| Tickets and board providers | Proxy the ticket board | existing |
| Gate and hooks | Run the scoped checks and the session hooks | existing |
| Pull requests | Open and manage pull requests | existing |
| kodi server, board and gallery | Serve the board web UI | existing |
| Agent harness and orchestration | Bootstrap the session, hold the phase skills and the sub-agents | existing |

### Interactions

| From | To | What is exchanged |
|---|---|---|
| Human | Claude Code session | Phase commands and answers to the grilling |
| Session (main thread) | Sub-agents | One brief each; the session spawns every agent, one level deep |
| Sub-agents | Artifacts | The body of an artifact the CLI created |
| Session and agents | `kodi` CLI | Artifact, ticket and pull request operations |
| `kodi` CLI | Ticket board | Ticket reads and writes |
| `kodi` CLI | Pull request host | Pull requests |
| Human | `kodi` CLI | Approvals, by answering the mandatory approval question |

## 6. External Dependencies and Integrations

| Dependency | Type (system / service / team) | Purpose |
|---|---|---|
| Claude Code | system | The session kodi runs inside; hosts the harness |
| npm registry | service | Distributes the `kodi-dev` package |
| Ticket board | service | Holds the tickets; reached only through the CLI |
| Pull request host | service | Holds the pull requests; reached only through the CLI |

## 7. Key Decisions

| Decision | Options | Needs ADR (yes / no) |
|---|---|---|
| Distributed as the `kodi-dev` npm package: run through `npx`, installed globally with `npm install -g kodi-dev`, or built and installed from source with `make install` | npm package; source install | yes |
| The CLI is the only path to the board and pull requests; agents are denied the raw board and PR commands | CLI proxy only; direct tool access | yes |
| Only a human approves an HLD, a PRD, an FDD, an ADR, a ticket table, or a ticket as `Done`; the session gives the command and never runs it | human only; agent may approve | yes |
| Code never references an artifact: no HLD, PRD, FDD, ADR or ticket, no ID, no document path, in comments, names or messages; comments say what the function or class does, briefly | no references; references allowed | yes |

## 8. Non-Functional Considerations

| Category | Consideration |
|---|---|
| Availability | Every hand-off is a durable artifact; a command can be re-run or resumed after a `/clear` or `/compact`. |
| Security | Agents cannot reach the board or a pull request except through the CLI. A human-only step is refused without the human's answer to the mandatory approval question. |
| Security | The reviewer checks each ticket's diff for security breaches. |
| Determinism | The CLI is deterministic: it creates every artifact, picks its number and writes its front matter. |
| Performance | The full gate can take hours, so the flow runs only the checks scoped to what a ticket changes. |

## 9. Assumptions and Constraints

### Assumptions

- The human works inside a Claude Code session.

### Constraints

| Constraint | Type |
|---|---|
| No auto-advancing pipeline: each command is run by the human, grilled on the main thread, and written by a sub-agent. | technical |
| Nothing derives from an HLD until a human approves it, and it cannot be approved with an open question. | technical |
| Tickets come only when the HLD and everything derived from it is approved with no open question. | technical |
| The full gate is never run in the flow; each ticket's acceptance criteria name the regression tests, linter, leak checks and other gates that stand in for it. | technical |
| Agents know their role, not the stack. | technical |
| No agent pins a model: every sub-agent inherits the session's model. | technical |
| No sub-agent spawns another: the session spawns every agent, one level deep. | technical |

## 10. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| An agent touches the board or a pull request directly | Low | High | `kodi init` denies agents the raw board and PR commands. |
| An agent approves its own work | Low | High | Only the human approves; the human-only step is refused without the human's answer to the mandatory approval question (ADR-0003, to be superseded by HLD-0009's ADR). |

## 11. Derived Artifacts

| Artifact (prd / adr / fdd) | Type | Name | ID |
|---|---|---|---|
| prd | product | kodi.dev | PRD-0001 |
| adr | lightweight | Distributed as the kodi-dev npm package | ADR-0001 |
| adr | full | The CLI is the only path to the board and PRs | ADR-0002 |
| adr | lightweight | Only a human approves | ADR-0003 |
| adr | lightweight | Code never references an artifact | ADR-0004 |

## 12. Diagrams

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
    Rel(human, kodi, "Approves by answering the approval question")
    Rel(kodi, board, "Reads and writes tickets")
    Rel(kodi, prhost, "Opens pull requests")
    Rel(npm, kodi, "Distributes")
```

### C4: Container (Level 2)

```mermaid
C4Container
    title Container diagram for kodi.dev
    Person(human, "Human", "Drives the phases")
    System_Boundary(kodi, "kodi.dev") {
        Container(harness, "Agent harness", "SessionStart bootstrap, skills, sub-agents", "Runs the phases in the session")
        Container(cli, "kodi CLI", "npm package kodi-dev", "Artifacts, tickets, gate, pull requests")
        Container(server, "kodi server", "Served by the CLI", "Board web UI and gallery")
        ContainerDb(artifacts, "Artifacts", "Files in the project", "HLDs, PRDs, FDDs, ADRs")
    }
    System_Ext(board, "Ticket board", "Holds the tickets")
    System_Ext(prhost, "Pull request host", "Holds the pull requests")
    Rel(human, harness, "Runs commands, answers questions")
    Rel(harness, cli, "Calls")
    Rel(cli, artifacts, "Creates and lints")
    Rel(harness, artifacts, "Fills the body")
    Rel(server, cli, "Is served by")
    Rel(cli, board, "Proxies")
    Rel(cli, prhost, "Proxies")
```

### Other Diagrams

```mermaid
flowchart LR
    A[Story] --> B[HLD created by the CLI and filled]
    B --> C[Open questions closed]
    C --> D[Human approves the HLD]
    D --> E[PRDs, ADRs, FDDs created and filled]
    E --> F[Human approves each]
    F --> G[Tickets derived]
    G --> H[Ticket built and reviewed]
    H --> I[Human moves ticket to Done]
```

## 13. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
