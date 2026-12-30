---
id: ADR-0008
slug: a-ticket-is-a-file-its-status-lives-with-the-provider
name: A ticket is a file; its status lives with the provider
artifact: adr
type: full
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 20:46 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0004
superseded_by:
---

# A ticket is a file; its status lives with the provider

## Skeleton

1. **Context and Problem Statement** — Ticket always a file; status location differs per provider.
2. **Decision Drivers** — Ticket beside its HLD; one home per fact; CLI-only board.
3. **Considered Options** — File plus provider status; ticket on the board; github.
4. **Decision Outcome** — File plus provider status: local file, or Azure DevOps Boards.
5. **Pros and Cons of the Options** — File always versioned; Boards edits overwritten; github refused.
6. **More Information** — HLD-0004, PRD-0004, PRD-0005, ADR-0002, ADR-0005, FDD-0003.
7. **Diagrams** — Where content and status live on each provider.
8. **Open Questions** — None.

## 1. Context and Problem Statement

- A ticket is always a file in the `tickets/` folder of its HLD (`src/providers/base.ts`; ADR-0005).
- The provider decides where the status of a ticket and of its sub tasks lives (`src/providers/base.ts`, `src/providers/index.ts`).
- The provider is `local` or `azure`, chosen at `kodi init` (HLD-0002); any other value, `github` included, is refused with a message that says to run `kodi init` to switch (`src/config.ts`, lines 5 and 189-195).
- On `local`, the file holds the content and the status; there is no external service and nothing to authenticate; the whole backlog is versioned with the code (`src/providers/local.ts`).
- On `azure`, the file holds the content and no status, and names its issue; an Issue on Azure DevOps Boards mirrors the ticket, and a child Task mirrors each sub task (`src/providers/azure.ts`, lines 214 and 730-753).
- On `azure`, the file wins on content: a change goes through kodi, which rewrites the issue's title and description from the file, so an edit made on Boards is overwritten (`src/providers/azure.ts`, lines 278-297).
- On `azure`, Boards alone holds every status (`src/providers/azure.ts`).
- What only Azure DevOps knows sits under `azure:` in the ticket's front matter: `work_item` and `pr` (`src/providers/base.ts`).
- The CLI is the only path to the board (ADR-0002).
- **Question to answer:** Where does a ticket live, and where does its status live, on each board provider?

## 2. Decision Drivers

- A ticket sits in the folder of its HLD, beside the documents it derives from (ADR-0005).
- Each fact has one home: the content in one place, the status in one place (HLD-0004, Integrity).
- On `local`, there is no external service and nothing to authenticate, and the backlog is versioned with the code.
- The CLI is the only path to the board, so every status move is checked the same way on either provider (ADR-0002; HLD-0004).

## 3. Considered Options

| # | Option | Summary |
|---|---|---|
| 1 | Ticket file plus provider status | The ticket is always a file in its HLD folder; the provider decides only where the status lives: in the file on local, on Azure DevOps Boards on azure, where the file wins on content. |
| 2 | Ticket held on the board | The board holds the ticket, its content and its status. |
| 3 | A github provider | `provider: github`; no longer driven by kodi. |

## 4. Decision Outcome

- **Chosen option:** Ticket file plus provider status
- **Justification:** It keeps every ticket in the folder of its HLD whatever the provider, gives each fact one home, keeps the `local` backlog versioned with the code and free of any service, and keeps every status move behind the CLI.

### Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
| Every ticket is a file in its HLD folder, on either provider. | positive |
| On `azure`, the content lives in the file and every status on Boards, so each fact has one home. | positive |
| On `azure`, an edit made on Boards to a ticket's title or description is overwritten by the file. | negative |
| A project still set to `github` is refused until `kodi init` switches it. | neutral |
| A project changes its provider by re-running `kodi init` (HLD-0002). | neutral |

### Confirmation

- The configuration accepts only `local` and `azure`, and refuses any other provider (`src/config.ts`, lines 189-195).
- The provider is resolved from `.claude/kodi-dev.yaml` (`src/providers/index.ts`).
- On `azure`, every change through kodi rewrites the issue from the file (`src/providers/azure.ts`, lines 278-297).

## 5. Pros and Cons of the Options

### Ticket file plus provider status

| Argument | Type (good / neutral / bad) |
|---|---|
| A ticket is a file in its HLD folder whatever the provider. | good |
| On `local`, no external service and nothing to authenticate; the backlog is versioned with the code. | good |
| On `azure`, the content has one home in the file and the status one home on Boards. | good |
| On `azure`, an edit made on Boards to the content is overwritten. | bad |
| The provider is chosen once, at `kodi init`. | neutral |

### Ticket held on the board

| Argument | Type (good / neutral / bad) |
|---|---|
| A ticket would not be a file in the `tickets/` folder of its HLD, where ADR-0005 places it. | bad |
| The backlog would not be versioned with the code. | bad |

### A github provider

| Argument | Type (good / neutral / bad) |
|---|---|
| kodi no longer drives it: a project still set to it is refused and told to run `kodi init`. | bad |

## 6. More Information

| Reference | Type (related artifact / evidence / link) | Description |
|---|---|---|
| HLD-0004 | related artifact | Tickets and board providers, where this decision is listed |
| PRD-0004 | related artifact | Tickets and sub tasks, common to both providers |
| PRD-0005 | related artifact | The Azure DevOps Boards side of this decision |
| ADR-0002 | related artifact | The CLI is the only path to the board and PRs |
| ADR-0005 | related artifact | Tickets live in the folder of their HLD |
| FDD-0003 | related artifact | The `provider` and `azure` fields of `kodi-dev.yaml` |
| `src/providers/base.ts`, `src/providers/local.ts`, `src/providers/azure.ts`, `src/config.ts` | evidence | The ticket file, the two providers and the refusal of any other |

- **Revisit when:** a board provider other than `local` and `azure` is proposed.

## 7. Diagrams

### C4: Level Affected by the Decision

```mermaid
C4Container
    title Container diagram for where a ticket and its status live
    Person(agent, "Agent or human", "Runs kodi tickets")
    System_Boundary(kodi, "Tickets and board providers") {
        Container(cmd, "kodi tickets", "src/commands/tickets.ts", "The only path to the board")
        Container(local, "Local provider", "src/providers/local.ts", "Status in the file")
        Container(azure, "Azure provider", "src/providers/azure.ts", "Status on Boards")
        ContainerDb(files, "Ticket files", "tickets/ in each HLD folder", "Content; status on local")
    }
    System_Ext(boards, "Azure DevOps Boards", "Every status on azure")
    Rel(agent, cmd, "Uses")
    Rel(cmd, local, "provider: local")
    Rel(cmd, azure, "provider: azure")
    Rel(local, files, "Reads and writes content and status")
    Rel(azure, files, "Reads and writes content")
    Rel(azure, boards, "Mirrors the file, reads and writes status")
```

### Other Diagrams

```mermaid
flowchart LR
    T[Ticket file in its HLD folder] --> P{provider}
    P -- local --> L[Content and status in the file]
    P -- azure --> A[Content in the file; every status on Boards]
    P -- any other, github included --> R[Refused: run kodi init]
```

## 8. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
