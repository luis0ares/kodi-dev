---
id: PRD-0005
slug: azure-devops-boards
name: Azure DevOps Boards
artifact: prd
type: integration
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 20:46 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0004
related_adrs:
  - ADR-0002
  - ADR-0008
  - ADR-0009
superseded_by:
---

# Azure DevOps Boards

## Skeleton

1. **Overview** — The `azure` provider: tickets mirrored on Azure DevOps Boards.
2. **Problem Statement** — N/A: no problem recorded beyond HLD-0004's stated reason.
3. **Goals and Non-Goals** — Content in the file, status on Boards; PR links out.
4. **Users and Use Cases** — Human maps the board; agents' changes mirror; sprint listings.
5. **External System** — Azure DevOps Boards, a basic board, reached through `az`.
6. **Integration Flows** — Discovery, mirroring, links, statuses, listings, iterations.
7. **Authentication and Security** — The logged-in `az` session; kodi stores no credentials.
8. **Error Handling and Limits** — Boards edits overwritten; dry run without `--yes`.
9. **Requirements** — The Azure DevOps side as present-tense facts.
10. **Success Metrics** — N/A: no metric is recorded.
11. **Dependencies** — Boards, `az`, PRD-0004, FDD-0003; ADR-0002, ADR-0008, ADR-0009.
12. **Assumptions and Constraints** — `az` logged in; basic board; iterations on azure only.
13. **Risks** — Edits on Boards lost; an agent mutates Boards by mistake.
14. **Milestones** — N/A: the integration is built.
15. **Diagrams** — System context and what a change through kodi does.
16. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The `azure` board provider: each ticket file is mirrored by an Issue on Azure DevOps Boards and each sub task by a child Task; the file holds the content and Boards holds every status. |
| For whom | The agents whose ticket commands reach Boards, and the human who sets the provider up at `kodi init` and follows the work on Boards. |
| Why now | The integration is built (kodi-dev 2.0.0); this PRD states what it offers, for whom and why. |

## 2. Problem Statement

- N/A: no problem is recorded beyond the reason HLD-0004 gives: the CLI is the only path to the board, so every status move is checked the same way on either provider.

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | Each ticket has an Issue on Boards, and each of its sub tasks a child Task. |
| G-02 | Each fact has one home: the content in the ticket file, every status on Boards. |
| G-03 | kodi never stores a credential for Azure DevOps. |
| G-04 | Listings follow the current iteration, and pull open work only. |
| G-05 | Nothing changes on Boards without `--yes`. |

### Non-Goals

- The ticket lifecycle, sub tasks, slice branches and listings common to both providers are out: PRD-0004 holds them.
- Linking a work item from a pull request is out: it belongs to the "Pull requests" HLD.
- What the board UI shows when Boards cannot be reached is out: it belongs to the "kodi server, board and gallery" HLD.
- The `azure` fields of `kodi-dev.yaml` are out: they are in FDD-0003.
- Iterations on `local` are out: `local` has no such concept.
- Field-level detail is out: the FDD "Azure Boards mirroring and iterations" of HLD-0004 holds it.

## 4. Users and Use Cases

| User / Persona | Need | Use case |
|---|---|---|
| Human | Connect a project to its board | Runs `kodi init` with the `azure` provider; init lists the real columns of the basic board and maps them to kodi's states. |
| Agent | Create, change and move tickets | Runs the `kodi tickets` commands with `--yes`; each change is mirrored on Boards. |
| Agent | Start a ticket | Runs `kodi tickets start --yes`; the issue moves to `In progress` and is assigned to the caller. |
| Agent or human | See the work of the current sprint | Runs `kodi tickets list`; `--iteration <name>` for another sprint, `--all-iterations` for every one. |
| Agent or human | Know the sprints | Runs `kodi tickets iterations`. |
| Agent | Schedule a ticket into a sprint | Passes `--iteration <name>` to `kodi tickets create` or `amend`. |

## 5. External System

| Item | Value |
|---|---|
| System | Azure DevOps Boards, a basic board with Issues and Tasks |
| Owner / Vendor | Microsoft (Azure DevOps) |
| Documentation | N/A: kodi reaches Boards only through the `az` CLI; no other reference is recorded. |
| Environments (sandbox, production) | The organization, project and team `kodi init` records (FDD-0003); no sandbox is recorded. |

## 6. Integration Flows

| Flow | Trigger | Direction | Data exchanged | Frequency |
|---|---|---|---|---|
| Board discovery | `kodi init` with the `azure` provider | Boards → kodi | The real columns of the basic board, mapped to kodi's states | Each run of `kodi init` |
| Ticket mirror | `kodi tickets create --yes` | kodi → Boards | An Issue with the ticket's title and description; a child Task per sub task, in the issue's iteration | Each command run |
| Content change | A content change through kodi, such as `amend`, with `--yes` | kodi → Boards | The issue's title and description, rewritten from the file | Each command run |
| Dependency link | A ticket in `depends_on`, such as one declared with `deps --add` | kodi → Boards | A Predecessor link between the two issues | Each command run |
| Status move | `start`, `hand-off`, `set-status`, `subtask set` with `--yes` | kodi → Boards | The status of the issue or the Task; on `start`, the assignee | Each command run |
| Listing | `list`, `list-ready`, `tree` | Boards → kodi | The statuses of the issues the ticket files name, with `Done` filtered inside the WIQL | Each command run |
| Iteration listing | `kodi tickets iterations` | Boards → kodi | Every iteration with its dates, the current one marked | Each command run |
| Iteration assignment | `--iteration <name>` on `create` or `amend` | kodi → Boards | The issue's iteration; the ticket file is not touched | Each command run |

## 7. Authentication and Security

| Aspect | Details |
|---|---|
| Authentication method | Inherited from the already-logged-in `az` CLI (`az login`) (`src/providers/azure.ts`). |
| Credential management | kodi never stores credentials. |
| Sensitive data exchanged | The ticket's title and description, the statuses of the ticket and its sub tasks, dependencies, assignee and iteration; no credential. |

## 8. Error Handling and Limits

### Failure Scenarios

| Scenario | Expected behavior |
|---|---|
| An issue's title or description is edited on Boards | The next change through kodi rewrites them from the file; the edit on Boards is overwritten. |
| A mutating command runs without `--yes` | It is a dry run; nothing changes on Boards (ADR-0009). |
| `--iteration` or `iterations` on the `local` provider | Rejected with a clear error. |
| A project still set to `provider: github` | Refused, with a message to run `kodi init` to switch (ADR-0008). |
| Boards cannot be reached while the board UI renders | N/A here: the "kodi server, board and gallery" HLD holds it. |

### Limits

| Limit | Value |
|---|---|
| Board process | A basic board, with Issues and Tasks |
| Listing scope | Open work only; `Done` is fetched on demand with `list --all` or `get` |
| Rate limits and quotas | N/A: none is recorded. |

## 9. Requirements

### Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | On `azure`, `kodi init` lists the real columns of a basic board and maps them to kodi's states (`src/providers/azure-discovery.ts`; FDD-0003). | Must |
| FR-02 | Each ticket file is mirrored by an Issue on Boards, and the file names its issue (`src/providers/azure.ts`, line 214). | Must |
| FR-03 | Each sub task is mirrored by a child Task, scheduled in the same iteration as the issue (`src/providers/azure.ts`, lines 730-753). | Must |
| FR-04 | A ticket in `depends_on` becomes a Predecessor link between the two issues (`src/providers/azure.ts`, lines 450-479). | Must |
| FR-05 | The file wins on content: a change goes through kodi, which rewrites the issue's title and description from the file, so an edit made on Boards is overwritten (`src/providers/azure.ts`, lines 278-297). | Must |
| FR-06 | Boards alone holds every status; the ticket file holds no status (`src/providers/azure.ts`; ADR-0008). | Must |
| FR-07 | What only Azure DevOps knows sits under `azure:` in the ticket's front matter: `work_item`, the issue that mirrors the ticket, and `pr`, the pull request once there is one (`src/providers/base.ts`). | Must |
| FR-08 | `kodi tickets start` assigns the issue to the caller (`src/commands/tickets.ts`, lines 222-289). | Must |
| FR-09 | Listings apply the `Done` filter inside the WIQL, over the issues the ticket files name (`src/providers/azure.ts`, line 108). | Must |
| FR-10 | Iterations exist on `azure` only; `local` rejects `--iteration` and `iterations` with a clear error (`src/providers/local.ts`, lines 56-67). | Must |
| FR-11 | `kodi tickets list` defaults to the current iteration plus anything not scheduled into any iteration (`src/providers/azure.ts`, lines 108-121). | Must |
| FR-12 | `--iteration <name>` shows one iteration instead of the current one; `--all-iterations` disables the filter (`src/commands/tickets.ts`, lines 105-139). | Must |
| FR-13 | `kodi tickets iterations` lists every iteration with its dates and marks the current one (`src/commands/tickets.ts`, lines 140-157). | Must |
| FR-14 | A ticket goes into an iteration only through `--iteration` on `create` or `amend`, a board step that never touches the ticket file (`src/commands/tickets.ts`, lines 77 and 316). | Must |
| FR-15 | Every board mutation proxies `az` and is a dry run unless `--yes` is passed; the provider is read from `.claude/kodi-dev.yaml` (`src/providers/index.ts`; ADR-0009). | Must |

### Non-Functional Requirements

| ID | Category | Requirement | Priority |
|---|---|---|---|
| NFR-01 | Security | Auth is inherited from the logged-in `az` CLI; kodi never stores credentials (`src/providers/azure.ts`). | Must |
| NFR-02 | Integrity | Each fact has one home: the content in the ticket file, every status on Boards (`src/providers/azure.ts`, lines 278-297; ADR-0008). | Must |
| NFR-03 | Performance | Listings stop at the `Done` column, and the filter runs inside the WIQL (`src/providers/azure.ts`, line 108). | Must |
| NFR-04 | Safety | A mistaken call without `--yes` changes nothing on Boards (`src/providers/index.ts`; ADR-0009). | Must |

## 10. Success Metrics

- N/A: no success metric is recorded; this PRD records the integration as built.

## 11. Dependencies

| Dependency | Type | Owner | Status |
|---|---|---|---|
| Azure DevOps Boards | service | External | In use |
| `az` CLI | system | External | In use |
| PRD-0004: tickets and sub tasks | artifact | kodi | Exists |
| FDD-0003: kodi-dev.yaml configuration | artifact | kodi | Exists |
| ADR-0002: the CLI is the only path to the board and PRs | artifact | kodi | Exists |
| ADR-0008: a ticket is a file; its status lives with the provider | artifact | kodi | Exists |
| ADR-0009: remote mutations are dry-run unless `--yes` | artifact | kodi | Exists |

## 12. Assumptions and Constraints

### Assumptions

- The `az` CLI is installed and logged in.
- The project uses a basic board, with Issues and Tasks.

### Constraints

| Constraint | Type |
|---|---|
| An edit made on Boards to a ticket's content is overwritten by the file. | technical |
| Iterations exist on `azure` only. | technical |
| A ticket goes into an iteration only through `--iteration` on `create` or `amend`. | technical |
| Every mutation on Boards needs `--yes`. | technical |

## 13. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| An edit made directly on Boards is lost | Medium | Low | The file wins on content and every change goes through kodi, which rewrites the issue from the file. |
| An agent changes Boards by mistake | Low | Medium | Every mutation is a dry run unless `--yes` (ADR-0009); the raw board commands are denied to agents (ADR-0002). |

## 14. Milestones

- N/A: the integration is built; no milestone is recorded.

## 15. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for the Azure DevOps Boards provider
    Person(human, "Human", "Sets up the provider, follows Boards")
    System_Ext(agent, "Agents", "Run kodi tickets with --yes")
    System(azure, "azure provider", "kodi tickets on azure")
    System_Ext(az, "az CLI", "Logged-in session gives the auth")
    System_Ext(boards, "Azure DevOps Boards", "Issues, Tasks, statuses, iterations")
    Rel(human, azure, "Runs kodi init")
    Rel(agent, azure, "Creates, changes, moves tickets")
    Rel(azure, az, "Proxies every call")
    Rel(az, boards, "Reads and writes")
```

### Other Diagrams

```mermaid
flowchart LR
    F[Ticket file: content] -->|change through kodi, --yes| K[kodi tickets]
    K -->|rewrite title and description| I[Issue on Boards]
    K -->|one child Task per sub task, same iteration| T[Tasks]
    K -->|depends_on| P[Predecessor link]
    I -->|every status| S[Boards holds status]
```

## 16. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
