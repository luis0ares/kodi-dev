---
id: FDD-0006
slug: azure-boards-mirroring-and-iterations
name: Azure Boards mirroring and iterations
artifact: fdd
type: integration
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 21:06 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0005
related_adrs:
  - ADR-0002
  - ADR-0008
  - ADR-0009
superseded_by:
---

# Azure Boards mirroring and iterations

## Skeleton

1. **Overview** — The azure provider mirrors ticket files on Azure DevOps Boards.
2. **Scope** — Mirroring, status, links, Done filter, iterations; PR linking out.
3. **References** — HLD-0004, PRD-0004, FDD-0003, FDD-0005, ADR-0002, ADR-0008, ADR-0009.
4. **Actors** — Human at init, agents, `az` CLI, Azure DevOps Boards.
5. **Functional Requirements** — Discovery, mirror, links, file wins, status, WIQL, iterations.
6. **Integration Flows** — Discovery, create, content change, status move, listing, iterations.
7. **Interface Specification** — The `az` commands kodi runs, through the logged-in session.
8. **Data Mapping** — Ticket to Issue, sub task to Task, status to column.
9. **Business Rules** — File wins content; Boards holds status; iterations azure only.
10. **Data Requirements** — The `azure:` front matter and the sub task work item.
11. **Error Handling** — Clear refusals for iterations on local and unknown names.
12. **Non-Functional Requirements** — No stored credentials; one home per fact; dry run.
13. **Assumptions and Dependencies** — `az` logged in; a basic board with Issues and Tasks.
14. **Diagrams** — Provider components, and what a change through kodi does.
15. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The `azure` board provider: each ticket file is mirrored by an Issue on Azure DevOps Boards and each sub task by a child Task; the file holds the content, Boards holds every status, and listings follow the current iteration. |
| Purpose | Details the discovery, mirroring, status, listing and iteration topics of PRD-0005 to the level of flows, `az` commands, field mappings and refusals. |

## 2. Scope

### In Scope

- The discovery of the basic board's columns at `kodi init`, and their mapping to kodi's states.
- The Issue that mirrors each ticket file, and the child Task that mirrors each sub task.
- The Predecessor links that mirror `depends_on`.
- The rewrite of the issue's title and description from the file on every content change.
- Status moves on Boards, and the assignment of the issue on `start`.
- The `Done` filter inside the WIQL of a listing.
- Iterations: the default listing filter, `--iteration`, `--all-iterations`, `kodi tickets iterations`, and assigning an iteration.
- The `azure:` block of the ticket's front matter.

### Out of Scope

- The ticket lifecycle common to both providers (transitions, slice branches, listings): FDD-0005 holds it.
- The `azure` fields of `kodi-dev.yaml` (`organization`, `project`, `team`, `board`, `columns`, `columnStates`): FDD-0003 holds them.
- Linking a work item from a pull request (`--issue` on `kodi pr create`): it belongs to the "Pull requests" FDD.
- What the board UI shows when Boards cannot be reached: it belongs to the "kodi server, board and gallery" HLD.
- Iterations on `local`: `local` has no such concept.

## 3. References

| Reference | Description |
|---|---|
| HLD-0004 | The tickets and board providers module this integration belongs to. |
| PRD-0004 | The ticket lifecycle the `azure` provider mirrors. |
| FDD-0003 | The `azure` fields of `kodi-dev.yaml`, `columns` and `columnStates` among them. |
| FDD-0005 | Ticket lifecycle, slice branches and listings. |
| ADR-0002 | The CLI is the only path to the board and PRs. |
| ADR-0008 | A ticket is a file; its status lives with the provider. |
| ADR-0009 | Remote mutations are dry-run unless `--yes`. |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Human | user | Runs `kodi init` with the `azure` provider and maps kodi's states to the board's columns. |
| Agent | user | Runs the `kodi tickets` commands with `--yes`; each change is mirrored on Boards. |
| `az` CLI | system | Carries every call to Azure DevOps; its logged-in session gives the auth. |
| Azure DevOps Boards | system | A basic board with Issues and Tasks; holds every status, the links and the iterations. |

## 5. Functional Requirements

| ID | Requirement | Source |
|---|---|---|
| FR-01 | On `azure`, `kodi init` lists the real columns of a basic board, in board order, with the state each maps the Issue to, and maps them to kodi's states; the fields it writes are in FDD-0003 (`src/providers/azure-discovery.ts`, lines 187-273). | PRD-0005#FR-01 |
| FR-02 | Auth is inherited from the logged-in `az` CLI; kodi never stores credentials (`src/providers/azure.ts`, lines 22-39). | PRD-0005#NFR-01 |
| FR-03 | `kodi tickets create --yes` creates an Issue that mirrors the ticket file, and the file records it as `azure.work_item` (`src/providers/azure.ts`, lines 723-736). | PRD-0005#FR-02 |
| FR-04 | Each sub task is mirrored by a child Task of the issue; a sub task added to a ticket already scheduled joins the issue's iteration (`src/providers/azure.ts`, lines 739-777). | PRD-0005#FR-03 |
| FR-05 | A ticket in `depends_on` becomes a Predecessor link between the two issues; the links follow `depends_on`, one per dependency and no other (`src/providers/azure.ts`, lines 478-508). | PRD-0005#FR-04 |
| FR-06 | The file wins on content: every content change through kodi rewrites the issue's title and description from the file, so an edit made on Boards is overwritten (`src/providers/azure.ts`, lines 716-722 and 795-801). | PRD-0005#FR-05 |
| FR-07 | Boards alone holds every status, of the ticket and of each sub task; the ticket file holds none (`src/templates/ticket.ts`, lines 47-53; `src/providers/azure.ts`, lines 811-847; ADR-0008). | PRD-0005#FR-06 |
| FR-08 | What only Azure DevOps knows sits under `azure:` in the ticket's front matter: `work_item`, the issue that mirrors the ticket, and `pr`, the pull request once there is one (`src/templates/ticket.ts`, lines 58-68). | PRD-0005#FR-07 |
| FR-09 | `kodi tickets start` moves the issue to the in-progress column and assigns it to the signed-in `az` user (`src/providers/azure.ts`, lines 419-432 and 811-830). | PRD-0005#FR-08 |
| FR-10 | Listings read every status in one WIQL query over the issues the ticket files name, with the `Done` filter inside the query (`src/providers/azure.ts`, lines 101-123 and 589-638). | PRD-0005#FR-09 |
| FR-11 | Iterations exist on `azure` only; `local` rejects `--iteration` and `kodi tickets iterations` with a clear error (`src/providers/local.ts`, lines 56-67). | PRD-0005#FR-10 |
| FR-12 | `kodi tickets list` defaults to the current iteration plus anything not scheduled into any iteration (`src/providers/azure.ts`, lines 558-587 and 605-609). | PRD-0005#FR-11 |
| FR-13 | `--iteration <name>` shows one iteration instead of the current one; `--all-iterations` disables the filter (`src/commands/tickets.ts`, lines 104-137; `src/providers/azure.ts`, lines 605-609). | PRD-0005#FR-12 |
| FR-14 | `kodi tickets iterations` lists every iteration with its dates and marks the current one (`src/commands/tickets.ts`, lines 139-155; `src/providers/azure.ts`, lines 857-875). | PRD-0005#FR-13 |
| FR-15 | A ticket goes into an iteration only through `--iteration` on `create` or `amend`, a board step that sets the iteration of the issue and of its child Tasks and never touches the ticket file (`src/commands/tickets.ts`, lines 89-92 and 325; `src/providers/azure.ts`, lines 877-895). | PRD-0005#FR-14 |
| FR-16 | Every board mutation proxies `az` and is a dry run unless `--yes`; a dry run prints each command it would run and writes no ticket file (`src/providers/index.ts`, lines 16-28; `src/exec.ts`, lines 57-64; `src/providers/base.ts`, lines 211-213; ADR-0009). | PRD-0005#FR-15 |

## 6. Integration Flows

| Flow | Trigger | Source | Target | Frequency |
|---|---|---|---|---|
| Board discovery | `kodi init` with the `azure` provider | Azure DevOps Boards | `.claude/kodi-dev.yaml` | Each run of `kodi init` |
| Ticket mirror | `kodi tickets create --yes` | Ticket file | Azure DevOps Boards | Each command run |
| Content change | `amend`, `deps --add`, `subtask add` or `subtask promote`, with `--yes` | Ticket file | Azure DevOps Boards | Each command run |
| Status move | `start`, `hand-off`, `set-status` or `subtask set`, with `--yes` | kodi | Azure DevOps Boards | Each command run |
| Listing | `list`, `list-ready`, `tree` or `get` | Azure DevOps Boards | kodi | Each command run |
| Iteration listing | `kodi tickets iterations` | Azure DevOps Boards | kodi | Each command run |
| Iteration assignment | `--iteration <name>` on `create` or `amend`, with `--yes` | kodi | Azure DevOps Boards | Each command run |

### Board discovery

| Step | System | Action |
|---|---|---|
| 1 | kodi | Lists the team's boards through `az devops invoke --area work --resource boards`. |
| 2 | kodi | Lists the columns of the chosen board, in board order, with the state each maps the Issue to, through `az devops invoke --area work --resource columns`. |
| 3 | kodi | Asks the human which column stands for each of kodi's states. |
| 4 | kodi | Writes `columns` and `columnStates` to `.claude/kodi-dev.yaml`, as FDD-0003 describes. |

### Ticket mirror

| Step | System | Action |
|---|---|---|
| 1 | kodi | Validates the ticket whole, before anything is created on Boards (`src/providers/base.ts`, lines 180-209). |
| 2 | Azure DevOps Boards | Creates an Issue: the ticket's name as title, its body as description, the state of the to-do column. |
| 3 | kodi | Records the issue's ID as `azure.work_item` in the ticket's front matter. |
| 4 | Azure DevOps Boards | Creates a Task per sub task, in the `To Do` state, and links it as a child of the issue. |
| 5 | Azure DevOps Boards | Adds a Predecessor link to the issue of each ticket in `depends_on`. |
| 6 | Azure DevOps Boards | Rewrites the issue's description, now holding the Task numbers. |
| 7 | kodi | Writes the ticket file; with `--iteration`, then runs the iteration assignment. |

### Content change

| Step | System | Action |
|---|---|---|
| 1 | kodi | Changes the ticket file's content in memory and validates it whole. |
| 2 | Azure DevOps Boards | Creates a child Task for each new sub task, in the issue's iteration; retitles the Task of a sub task whose text changed; deletes the Task of a sub task that is gone or promoted. |
| 3 | Azure DevOps Boards | Adds or removes Predecessor links until they match `depends_on`. |
| 4 | Azure DevOps Boards | Rewrites the issue's title and description from the file. |
| 5 | kodi | Writes the ticket file. |

### Status move

| Step | System | Action |
|---|---|---|
| 1 | kodi | Checks the transition, as FDD-0005 describes. |
| 2 | Azure DevOps Boards | Sets the issue's state, and its board column, to the column the status maps to through `columns` and `columnStates`. |
| 3 | Azure DevOps Boards | On `start`, sets the issue's assignee to the signed-in `az` user. |
| 4 | Azure DevOps Boards | On `subtask set`, sets the child Task's state: `To Do`, `Doing` or `Done`. |

### Listing

| Step | System | Action |
|---|---|---|
| 1 | kodi | Collects the `azure.work_item` of every ticket file. |
| 2 | Azure DevOps Boards | Answers one `az boards query --wiql` over those issues, of type Issue, in the project, without the state of the `Done` column unless `list --all` or `get`, and, for `list`, in the iteration filter. |
| 3 | kodi | Maps each issue's column, or its state, back to a kodi status. |
| 4 | kodi | Leaves out every ticket whose issue the query did not return. |

### Iteration listing

| Step | System | Action |
|---|---|---|
| 1 | Azure DevOps Boards | Answers `az boards iteration team list` with every iteration of the team. |
| 2 | kodi | Prints each iteration with its start and end dates, the current one marked `*`. |

### Iteration assignment

| Step | System | Action |
|---|---|---|
| 1 | kodi | Finds the named iteration among the team's iterations, ignoring case; refuses an unknown name, listing those available. |
| 2 | Azure DevOps Boards | Sets the iteration path of the issue and of each of its child Tasks. |
| 3 | kodi | Leaves the ticket file untouched. |

## 7. Interface Specification

| Operation | Endpoint / Channel | Method / Protocol | Format | Authentication |
|---|---|---|---|---|
| List a team's boards | `az devops invoke --area work --resource boards` | `az` CLI, read | JSON | The logged-in `az` session |
| List a board's columns | `az devops invoke --area work --resource columns` | `az` CLI, read | JSON | The logged-in `az` session |
| Create an Issue or a Task | `az boards work-item create --type Issue`, or `--type Task` | `az` CLI, mutation, dry run unless `--yes` | Title, state and an HTML description in; JSON out | The logged-in `az` session |
| Update fields | `az boards work-item update --id <id> --fields <field>=<value>` | `az` CLI, mutation, dry run unless `--yes` | Field pairs on one `--fields` flag | The logged-in `az` session |
| Read a work item | `az boards work-item show --id <id>`, with `--expand relations` for its links | `az` CLI, read | JSON | The logged-in `az` session |
| Link two work items | `az boards work-item relation add`, or `remove`, `--relation-type parent` or `predecessor` | `az` CLI, mutation, dry run unless `--yes` | JSON | The logged-in `az` session |
| Delete a Task | `az boards work-item delete --id <id> --yes` | `az` CLI, mutation, dry run unless `--yes` | JSON | The logged-in `az` session |
| Query statuses | `az boards query --wiql <query>` | `az` CLI, read | WIQL in; JSON out | The logged-in `az` session |
| List iterations | `az boards iteration team list`, with `--timeframe Current` for the default filter | `az` CLI, read | JSON | The logged-in `az` session |
| Read the unscheduled iteration | `az boards iteration team show-backlog-iteration` | `az` CLI, read | JSON | The logged-in `az` session |
| Read the caller | `az ad signed-in-user show` | `az` CLI, read | JSON | The logged-in `az` session |

## 8. Data Mapping

| Source field | Target field | Transformation | Required |
|---|---|---|---|
| Ticket `name` | Issue `System.Title` | As is, rewritten on every content change (`src/providers/azure.ts`, lines 797-799). | yes |
| Ticket body | Issue `System.Description` | The Markdown body rendered to HTML, rewritten on every content change (`src/providers/azure.ts`, lines 688-692). | yes |
| Issue `System.Id` | Ticket `azure.work_item` | Written once, when the issue is created (`src/providers/azure.ts`, line 735). | yes |
| Sub task row `id` and `subTask` | Task `System.Title` | `ST-NN — <sub task>` (`src/providers/azure.ts`, lines 317-320). | yes |
| Sub task row `notes` | Task description | Rendered to HTML (`src/providers/azure.ts`, line 755). | no |
| Task `System.Id` | Sub task row `workItem` | Written once, when the Task is created (`src/providers/azure.ts`, line 766). | yes |
| Sub task row | Parent link from the Task to the issue | Added when the Task is created (`src/providers/azure.ts`, lines 758-764). | yes |
| Ticket status | Issue `System.State` and board column | Status to column through `columns`, column to state through `columnStates` (FDD-0003); a column with no state recorded is taken as the state (`src/providers/azure.ts`, lines 142-166 and 257-269). | yes |
| Issue board column, or `System.State` | Ticket status | The inverse of `columns`; an issue in no mapped column reads as `Pending` (`src/providers/azure.ts`, lines 194-201 and 627-633). | yes |
| Sub task status | Task `System.State` | `todo` to `To Do`, `in progress` to `Doing`, `done` to `Done`; an unknown state reads as `todo` (`src/providers/azure.ts`, lines 302-315). | yes |
| Ticket `depends_on` | Predecessor links of the issue | One link to the issue of each ticket it names, and no other (`src/providers/azure.ts`, lines 322-323 and 478-508). | no |
| `--iteration <name>` | `System.IterationPath` of the issue and its Tasks | The name resolved to the team iteration's path (`src/providers/azure.ts`, lines 877-895). | no |
| The signed-in `az` user | Issue `System.AssignedTo` | Set on `start` (`src/providers/azure.ts`, lines 419-432 and 826). | no |
| The pull request reference | Ticket `azure.pr` | Recorded by `kodi tickets link-pr` and `hand-off --pr` (FDD-0005). | no |

## 9. Business Rules

| ID | Rule |
|---|---|
| BR-01 | The file wins on content: an edit made on Boards to an issue's title or description is overwritten at the next content change through kodi (`src/providers/azure.ts`, lines 795-801). |
| BR-02 | Boards alone holds every status, of the ticket and of each sub task; on `azure` the ticket file carries no `status` field and its Sub Tasks rows carry no status (`src/templates/ticket.ts`, lines 47-53; ADR-0008). |
| BR-03 | One Issue per ticket file, and one child Task per sub task (`src/providers/azure.ts`, lines 723-777). |
| BR-04 | A sub task's Task is scheduled in the same iteration as its issue (`src/providers/azure.ts`, lines 742-776 and 880-892). |
| BR-05 | The Predecessor links of an issue match `depends_on` exactly (`src/providers/azure.ts`, lines 478-508). |
| BR-06 | A listing applies the `Done` filter inside the WIQL, over the issues the ticket files name; a ticket whose issue the query leaves out is not listed (`src/providers/azure.ts`, lines 101-123 and 589-638). |
| BR-07 | Iterations exist on `azure` only (`src/providers/local.ts`, lines 56-67). |
| BR-08 | By default `list` shows the current iteration plus what is not scheduled; `--iteration <name>` shows one iteration; `--all-iterations` shows every one (`src/providers/azure.ts`, lines 605-609). |
| BR-09 | Assigning an iteration is a board step; it never changes the ticket file (`src/providers/azure.ts`, lines 877-895). |
| BR-10 | Every mutation on Boards needs `--yes`; without it, it is a dry run (`src/providers/index.ts`, line 26; ADR-0009). |
| BR-11 | kodi stores no credential for Azure DevOps; every call goes through the logged-in `az` CLI (`src/providers/azure.ts`, lines 22-39). |

## 10. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| Ticket front matter | `azure.work_item` | integer | yes | Positive; the issue that mirrors the ticket; written at creation (`src/templates/ticket.ts`, lines 63-68). |
| Ticket front matter | `azure.pr` | string | no | Not empty; the pull request, once there is one (`src/templates/ticket.ts`, line 66). |
| Ticket front matter | `status` | none | no | Absent on `azure`: Boards holds it (`src/templates/ticket.ts`, lines 47-49). |
| Sub task row | `workItem` | integer | yes | Positive: the child Task; or the ticket the sub task was promoted to (`src/templates/ticket.ts`, lines 52-53). |
| Sub task row | `status` | none | no | Absent on `azure`: the child Task's state holds it (`src/templates/ticket.ts`, line 51). |
| kodi-dev.yaml | `columns`, `columnStates` and the other `azure` fields | map | yes | Written by `kodi init`; FDD-0003 holds them. |

## 11. Error Handling

| Condition | System response | Message |
|---|---|---|
| `--iteration` or `kodi tickets iterations` on `local` | Rejects the command (`src/providers/local.ts`, lines 56-67). | `the local provider has no iterations (azure only).` |
| An iteration name the team does not have | Refuses, listing the iterations available (`src/providers/azure.ts`, lines 550-554). | `no iteration named "<name>" (available: <names>)` |
| No team configured for iterations | Refuses `--iteration` and `kodi tickets iterations` (`src/providers/azure.ts`, lines 540-544). | ``no team configured for iterations — re-run `kodi init` for an azure board (sets `team` in kodi-dev.yaml).`` |
| A ticket file names no issue | Refuses the status move (`src/providers/azure.ts`, lines 804-808). | `<key> names no work item (azure.work_item) in its front matter` |
| A sub task names no child Task | Refuses `subtask set` (`src/providers/azure.ts`, lines 837-839). | `<key> <ST-NN> names no child work item` |
| A project still set to `provider: github` | Refused; `kodi init` switches it (`src/config.ts`, lines 189-195; ADR-0008). | ``provider "github" is not supported: kodi drives local and azure. Run `kodi init` to switch this project.`` |
| A mutating command without `--yes` | Dry run: prints each `az` command, runs none and writes no ticket file (`src/exec.ts`, lines 57-64). | `[dry-run] <command>` then `(re-run with --yes to execute)`; `create` adds `(dry-run) would create <key> — <name>` and `Re-run with --yes to create it.` |
| An issue's title or description edited on Boards | Overwritten at the next content change through kodi. | N/A: no message. |

## 12. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Security | Auth is inherited from the logged-in `az` CLI; kodi never stores credentials (`src/providers/azure.ts`). |
| NFR-02 | Integrity | Each fact has one home: the content in the ticket file, every status on Boards (`src/providers/azure.ts`, lines 716-722; ADR-0008). |
| NFR-03 | Performance | A listing is one WIQL query over the issues the files name, with the `Done` filter inside it, so `Done` issues are never fetched by a default listing (`src/providers/azure.ts`, lines 101-123 and 610-621). |
| NFR-04 | Safety | A mistaken call without `--yes` changes nothing on Boards (`src/providers/index.ts`; ADR-0009). |

## 13. Assumptions and Dependencies

### Assumptions

- The `az` CLI is installed and logged in.
- The project uses a basic board, with Issues and Tasks.

### Dependencies

| Dependency | Owner |
|---|---|
| Azure DevOps Boards | External |
| `az` CLI | External |
| PRD-0005: Azure DevOps Boards | kodi |
| FDD-0003: kodi-dev.yaml configuration | kodi |
| FDD-0005: ticket lifecycle, slice branches and listings | kodi |
| ADR-0002: the CLI is the only path to the board and PRs | kodi |
| ADR-0008: a ticket is a file; its status lives with the provider | kodi |
| ADR-0009: remote mutations are dry-run unless `--yes` | kodi |

## 14. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for the azure provider
    Container_Boundary(azure, "azure provider") {
        Component(base, "Provider base", "src/providers/base.ts", "Drafts, transitions, sub tasks")
        Component(prov, "Azure provider", "src/providers/azure.ts", "Issues, Tasks, links, WIQL, iterations")
        Component(disc, "Azure discovery", "src/providers/azure-discovery.ts", "Boards, columns, iterations")
    }
    Component_Ext(az, "az CLI", "az", "Logged-in session")
    Component_Ext(boards, "Azure DevOps Boards", "Basic board", "Issues, Tasks, statuses, iterations")
    Rel(prov, base, "Extends")
    Rel(prov, disc, "Lists iterations")
    Rel(prov, az, "Runs commands")
    Rel(disc, az, "Runs commands")
    Rel(az, boards, "Reads and writes")
```

### Other Diagrams

```mermaid
sequenceDiagram
    participant A as Agent
    participant K as kodi tickets
    participant F as Ticket file
    participant B as Azure DevOps Boards
    A->>K: amend with --yes
    K->>F: Change content in memory, validate whole
    K->>B: Create, retitle or delete child Tasks
    K->>B: Match Predecessor links to depends_on
    K->>B: Rewrite the issue title and description
    K->>F: Write the file
```

## 15. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
