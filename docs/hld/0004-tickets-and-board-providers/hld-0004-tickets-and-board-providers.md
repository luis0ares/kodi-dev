---
id: HLD-0004
slug: tickets-and-board-providers
name: Tickets and board providers
artifact: hld
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 20:28 (UTC-03:00)
open_questions: 0
---

# Tickets and board providers

## Skeleton

1. **Overview** — `kodi tickets`: ticket is a file; provider holds status.
2. **Background and Problem** — As built: providers, ticket shape, transitions, slices, listings, iterations.
3. **Goals and Non-Goals** — File holds content, provider holds status; PRs and board out.
4. **Proposed Solution** — Providers, creation, sub tasks, transitions, slices, listings, iterations, dry-run.
5. **High-Level Architecture** — Tickets command, provider base, local, azure, git; all existing.
6. **External Dependencies and Integrations** — Azure DevOps Boards, the `az` CLI, git.
7. **Key Decisions** — Two ADRs: ticket as file; dry-run unless `--yes`.
8. **Non-Functional Considerations** — No stored credentials; human-only Done; listings stop at Done.
9. **Assumptions and Constraints** — `az` logged in; basic board; iterations on azure only.
10. **Risks** — Edits on Boards overwritten; slice branch left unpushed.
11. **Derived Artifacts** — Two PRDs, two FDDs, two ADRs.
12. **Diagrams** — Context, containers, and the ticket transitions.
13. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The `kodi tickets` commands and the board providers `local` and `azure`: a ticket is always a file in its HLD folder, and the provider decides where its status lives. |
| For whom | The agents that create, start and hand off tickets, and the human who moves a ticket to `Done`. |
| Why | Tickets come last, once the whole chain of an HLD is approved; the CLI is the only path to the board, so every status move is checked the same way on either provider. |

## 2. Background and Problem

- This HLD details the capability "Tickets and board providers" of HLD-0001: "The CLI proxies the ticket board; tickets come last, once the HLD and everything derived from it is approved with no open question."
- Built: a ticket is the smallest verifiable piece of work; ID `TASK-NNNN`; type `task`; statuses `Pending`, `In progress`, `To review`, `Done` (`src/templates/ticket.ts`, `src/spec/store.ts`).
- Built: a ticket is always a file in the `tickets/` folder of its HLD; the provider decides where the status of the ticket and of its sub tasks lives (`src/providers/base.ts`, `src/providers/index.ts`).
- Built: the provider is `local` or `azure`, chosen at `kodi init` (HLD-0002); any other value, `github` included, is refused with a message that says to run `kodi init` to switch (`src/config.ts`, lines 5 and 189-195).
- Built: on `local`, the file holds the content and the status; there is no external service and nothing to authenticate; the whole backlog is versioned with the code (`src/providers/local.ts`). Browsing it on the read-only board belongs to the "kodi server, board and gallery" HLD.
- Built: on `azure`, the file holds the content and no status, and names its issue; an Issue on Azure DevOps Boards mirrors each ticket, and a child Task mirrors each sub task, scheduled in the same iteration as the issue (`src/providers/azure.ts`, lines 214 and 730-753).
- Built: on `azure`, `kodi init` lists the real columns of a basic board and maps them to kodi's states (`src/providers/azure-discovery.ts`). The fields it writes are in FDD-0003.
- Built: auth is inherited from the logged-in `az` CLI; kodi never stores credentials (`src/providers/azure.ts`).
- Built: on `azure`, a ticket in `depends_on` becomes a Predecessor link between the two issues (`src/providers/azure.ts`, lines 450-479).
- Built: on `azure`, the file wins on content: a change goes through kodi, which rewrites the issue's title and description from the file, so an edit made on Boards is overwritten; Boards alone holds every status (`src/providers/azure.ts`, lines 278-297).
- Built: what only Azure DevOps knows sits under `azure:` in the ticket's front matter: `work_item`, the issue that mirrors the ticket, and `pr`, the pull request once there is one (`src/providers/base.ts`).
- Built: every board mutation proxies `az` and is a dry run unless `--yes` is passed; the provider is read from `.claude/kodi-dev.yaml` (`src/providers/index.ts`, `dryRun: !opts.yes`). The git steps of `kodi tickets start` follow the same rule (`src/commands/tickets.ts`, line 265).
- Built: `kodi tickets create -f <draft.json> --hld <HLD>` is the only way to create a ticket, and it runs the check of `kodi spec ready` first, as ADR-0006 decides (`src/providers/base.ts`, lines 438-447).
- Built: the JSON draft has the ticket's shape: name, the PRDs and FDDs it derives from, the ADRs that bind it, its dependencies, a one-line skeleton and the sections; it is always validated whole, and a ticket has no draft status (`src/providers/base.ts`).
- Built: the ticket body holds Description, Scope, Acceptance Criteria, Sub Tasks, Technical Notes, Diagrams and Open Questions (`src/templates/ticket.ts`).
- Built: `kodi tickets amend` replaces a ticket's content from a draft; `kodi tickets deps` reads a ticket's dependencies or declares new ones with `--add` (`src/commands/tickets.ts`, lines 313-357).
- Built: work is split into sub tasks inside one ticket, `ST-NN` in execution order; `subtask add` adds one; `subtask set` moves one to `todo`, `in progress` or `done` (`src/commands/tickets.ts`, lines 379-418).
- Built: `subtask promote` turns a sub task too big to be one into a ticket of its own, and the original ticket then depends on the new one (`src/providers/base.ts`, lines 637-690).
- Built: `Pending → In progress` needs every ticket in `depends_on` `Done`; `kodi tickets start` refuses before any branch is cut (`src/commands/tickets.ts`, lines 251-260; `src/providers/base.ts`, lines 553-564).
- Built: `In progress → To review` needs every sub task `done` or promoted; `kodi tickets hand-off` and `kodi tickets set-status` both check it (`src/providers/base.ts`, lines 573-578).
- Planned (HLD-0009): `To review → Done` needs a human: it is refused without the human's answer to the mandatory approval question; on Approve a hook mints a one-use approval token that `kodi tickets set-status` requires and consumes, as ADR-0003 (to be superseded by HLD-0009's ADR) decides.
- Built: `kodi tickets hand-off` moves a ticket to `To review` and is the close on `local`; on `azure` the close is `kodi pr create`, which belongs to the "Pull requests" HLD (`src/commands/tickets.ts`, lines 359-375).
- Built: `kodi tickets start` moves a ticket to `In progress` and, on `azure`, assigns it to you (`src/commands/tickets.ts`, lines 222-289).
- Built: `start` always cuts or reuses a `slice/<key>` branch, the key in lower case (`slice/task-0012`); one ticket, one branch (`src/git.ts`, lines 14 and 49-50).
- Built: the branch is based on the current branch or, when `sourceBranch` is set, on that fixed ref every time (`src/git.ts`, lines 118-121 and 168-169). The field is in FDD-0003.
- Built: with `--worktree`, `start` creates the branch as a separate worktree under `worktreesDir`, in a folder named `slice-<key>`, instead of switching the current checkout (`src/git.ts`, lines 101-102).
- Built: the branch is local only unless `--push`, which publishes it with `git push -u origin <branch>`, or `--remote <name>` for another remote; without it, `start` says the branch must be pushed before a pull request opens (`src/git.ts`, line 97; `src/commands/tickets.ts`, lines 279-283).
- Built: every git command kodi runs is anchored at the project root, the directory holding `.claude/kodi-dev.yaml`; when that root is not inside a git repository, `start` says so and names the directory, on the dry run as well (`src/git.ts`, lines 30-43 and 164).
- Built: `kodi tickets list` shows open tickets, `--all` adds the `Done` column; `list-ready` gives dependency-aware readiness and the blocked set; `tree` shows not-done tickets down to their base; `get`, alias `show`, reads any ticket and never filters (`src/commands/tickets.ts`, lines 105-200; `src/providers/ready.ts`).
- Built: listings stop at the `Done` column: `tree` drops `Done` nodes, and a dependency that has left the listing is treated as satisfied (`src/providers/ready.ts`, `src/providers/base.ts`).
- Built: on `azure`, the `Done` filter runs inside the WIQL, over the issues the ticket files name (`src/providers/azure.ts`, line 108).
- Built: iterations are `azure` only; `local` rejects `--iteration` and `iterations` with a clear error (`src/providers/local.ts`, lines 56-67).
- Built: on `azure`, `list` defaults to the current iteration plus anything not scheduled; `--iteration <name>` shows one iteration instead; `--all-iterations` disables the filter; `kodi tickets iterations` lists every iteration with its dates and marks the current one (`src/commands/tickets.ts`, lines 105-155; `src/providers/azure.ts`, lines 108-121).
- Built: a ticket goes into an iteration only through `--iteration` on `create` or `amend`, a board step that never touches the ticket file (`src/commands/tickets.ts`, lines 77 and 316).
- Built: a pull request is recorded on the ticket as `azure.pr` in its front matter, by `kodi tickets link-pr` and `kodi tickets hand-off --pr` (`src/commands/tickets.ts`, lines 331-374). The rest of the pull request behaviour belongs to the "Pull requests" HLD.

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | A ticket is always a file in its HLD folder, whatever the provider. |
| G-02 | The provider decides only where the status of a ticket and its sub tasks lives. |
| G-03 | No ticket exists before the whole chain of its HLD is approved with no open question. |
| G-04 | Every status move is checked by the CLI: dependencies before start, sub tasks before review, a human for `Done`. |
| G-05 | Work is split into sub tasks first; a sub task becomes a ticket only when it is too big to be one. |
| G-06 | Each started ticket gets its own slice branch, in place or in a worktree. |
| G-07 | Listings carry open work only; `Done` tickets are read on demand. |
| G-08 | Nothing changes on a remote board or a branch without `--yes`. |

### Non-Goals

- Pull request behaviour (`kodi pr create`, `kodi pr edit`, the hand-off a pull request carries, the work-item link) is out: it belongs to the "Pull requests" HLD.
- The board UI is out: it belongs to the "kodi server, board and gallery" HLD.
- The `kodi-dev.yaml` fields (the `azure` fields, `worktreesDir`, `sourceBranch`) are out: they are in FDD-0003.
- How `kodi init` asks for the provider is out: it belongs to HLD-0002.
- `kodi spec ready` and `kodi spec context` are out: they belong to HLD-0003.
- Iterations on `local` are out: `local` has no such concept.

## 4. Proposed Solution

| Capability | Description |
|---|---|
| Board providers | `local` keeps status in the ticket file; `azure` keeps it on Azure DevOps Boards, an Issue per ticket and a Task per sub task. |
| Azure mirroring | The file wins on content; Boards holds every status; dependencies become Predecessor links; `azure:` front matter names the issue and the pull request. |
| Ticket creation | `kodi tickets create` from a JSON draft, validated whole, under an HLD for which `kodi spec ready` passes. |
| Ticket content | `amend` replaces content from a draft; `deps` reads or declares dependencies. |
| Sub tasks | `subtask add`, `set` and `promote`; a promoted sub task becomes a ticket the original depends on. |
| Transitions | `Pending → In progress → To review → Done`, each with its check; `Done` is the human's. |
| Slice branches | `start` cuts or reuses `slice/<key>`, from the current branch or `sourceBranch`, in place or as a worktree, local unless `--push`. |
| Listings | `list`, `list-ready`, `tree` carry open work only; `list --all` and `get` read `Done` tickets. |
| Iterations | On `azure`, listings follow the current iteration; `--iteration`, `--all-iterations` and `iterations`. |
| Dry run | Every remote board mutation and branch step is a dry run unless `--yes`. |
| Pull request record | `link-pr` and `hand-off --pr` record the pull request on the ticket as `azure.pr`. |

## 5. High-Level Architecture

### Components

| Component | Responsibility | New or existing |
|---|---|---|
| `kodi tickets` (`src/commands/tickets.ts`) | The subcommands `create`, `list`, `list-ready`, `tree`, `get`, `deps`, `amend`, `start`, `subtask`, `hand-off`, `set-status`, `link-pr`, `iterations`; the human check on `Done` | existing |
| Provider resolution (`src/providers/index.ts`) | Picks the provider from `kodi-dev.yaml`; sets the dry run unless `--yes` | existing |
| Provider base (`src/providers/base.ts`) | Ticket files, draft validation, the readiness check on create, transitions, sub tasks, promotion | existing |
| Readiness (`src/providers/ready.ts`) | Dependency-aware readiness from the not-done listing | existing |
| Local provider (`src/providers/local.ts`) | Status in the ticket file; refuses iterations | existing |
| Azure provider (`src/providers/azure.ts`) | Issues and Tasks, Predecessor links, the WIQL listing, iterations, status on Boards | existing |
| Azure discovery (`src/providers/azure-discovery.ts`) | Lists the basic board's columns and maps them to kodi's states at init | existing |
| Slice git (`src/git.ts`) | Cuts or reuses `slice/<key>`, the worktree, `--push`, anchoring at the project root | existing |

### Interactions

| From | To | What is exchanged |
|---|---|---|
| Agent | `kodi tickets create` | A JSON draft and the HLD it belongs to |
| `kodi tickets create` | `kodi spec ready` (HLD-0003) | The chain check before the ticket exists |
| `kodi tickets` | Provider resolution | The provider and the dry-run flag |
| Provider base | Ticket file | Content, and on `local` the status |
| Azure provider | Azure DevOps Boards through `az` | Issues, Tasks, Predecessor links, statuses, iterations |
| `kodi tickets start` | Slice git | The ticket key, `sourceBranch`, `worktreesDir`, `--worktree`, `--push` |
| Slice git | git | Branch, worktree and push commands at the project root |
| Human | `kodi tickets set-status` | `Done`, by answering the mandatory approval question |

## 6. External Dependencies and Integrations

| Dependency | Type (system / service / team) | Purpose |
|---|---|---|
| Azure DevOps Boards | service | Holds every status on the `azure` provider; an Issue per ticket, a Task per sub task |
| `az` CLI | system | Every Azure DevOps call; its logged-in session gives the auth |
| git | system | Slice branches, worktrees and the push of a branch |
| Project configuration (FDD-0003) | system | The provider, the `azure` fields, `worktreesDir` and `sourceBranch` |

## 7. Key Decisions

| Decision | Options | Needs ADR (yes / no) |
|---|---|---|
| A ticket is always a file in its HLD folder; the provider decides only where its status lives: in the file on `local`, on Boards on `azure`, where the file wins on content | ticket file plus provider status; ticket held on the board | yes |
| Every remote board mutation and branch step is a dry run unless `--yes` is passed | dry run by default; execute by default | yes |
| The CLI is the only path to the board | rests on ADR-0002 | no |
| Only a human moves a ticket to `Done` | rests on ADR-0003 | no |
| Tickets live in the folder of their HLD and are numbered globally | rests on ADR-0005 | no |
| No ticket before the whole chain is approved | rests on ADR-0006 | no |

## 8. Non-Functional Considerations

| Category | Consideration |
|---|---|
| Security | Auth is inherited from the logged-in `az` CLI; kodi never stores credentials. |
| Security | Only the human moves a ticket to `Done`: the move is refused without the human's answer to the mandatory approval question. |
| Safety | Every remote board mutation and branch step is a dry run unless `--yes`, so a mistaken call changes nothing. |
| Performance | Listings stop at the `Done` column, the one column that only grows; on `azure` the filter runs inside the WIQL. |
| Integrity | On `azure` the file wins on content and Boards alone holds status, so each fact has one home. |
| Usability | `start` says when the branch is local only, and names the directory when the project root is not inside a git repository. |

## 9. Assumptions and Constraints

### Assumptions

- On `azure`, the `az` CLI is installed and logged in.
- On `azure`, the project uses a basic board, with Issues and Tasks.

### Constraints

| Constraint | Type |
|---|---|
| A ticket is created only through `kodi tickets create`, under an HLD for which `kodi spec ready` passes. | technical |
| A ticket starts only when every ticket in `depends_on` is `Done`. | technical |
| A ticket goes to `To review` only when every sub task is `done` or promoted. | technical |
| Only a human moves a ticket to `Done`. | technical |
| Iterations exist on `azure` only. | technical |
| One ticket, one slice branch. | technical |
| On `azure`, an edit made on Boards to a ticket's content is overwritten by the file. | technical |

## 10. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| An edit made directly on Boards is lost | Medium | Low | The file wins on content and every change goes through kodi, which rewrites the issue from the file. |
| A slice branch stays local and a pull request cannot open | Medium | Low | `start` says the branch is local only; `--push` publishes it. |
| An agent changes the board by mistake | Low | Medium | Every remote board mutation is a dry run unless `--yes`; the raw board commands are denied to agents (ADR-0002). |
## 11. Derived Artifacts

| Artifact (prd / adr / fdd) | Type | Name | ID |
|---|---|---|---|
| prd | module | Tickets and sub tasks | PRD-0004 |
| prd | integration | Azure DevOps Boards | PRD-0005 |
| fdd | module | Ticket lifecycle, slice branches and listings | FDD-0005 |
| fdd | integration | Azure Boards mirroring and iterations | FDD-0006 |
| adr | full | A ticket is a file; its status lives with the provider | ADR-0008 |
| adr | lightweight | Remote mutations are dry-run unless --yes | ADR-0009 |

## 12. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for tickets and board providers
    Person(human, "Human", "Moves a ticket to Done")
    System_Ext(agent, "Agents", "Create, start and hand off tickets")
    System(tickets, "Tickets and board providers", "kodi tickets")
    System_Ext(boards, "Azure DevOps Boards", "Status on the azure provider")
    System_Ext(git, "git", "Slice branches and worktrees")
    Rel(agent, tickets, "Creates, starts, hands off")
    Rel(human, tickets, "Approves Done by answering the approval question")
    Rel(tickets, boards, "Mirrors tickets through az")
    Rel(tickets, git, "Cuts slice branches")
```

### C4: Container (Level 2)

```mermaid
C4Container
    title Container diagram for tickets and board providers
    Person(human, "Human", "Sets Done")
    System_Boundary(tickets, "Tickets and board providers") {
        Container(cmd, "kodi tickets", "src/commands/tickets.ts", "Subcommands and the Done check")
        Container(base, "Provider base", "src/providers/base.ts", "Drafts, transitions, sub tasks")
        Container(local, "Local provider", "src/providers/local.ts", "Status in the file")
        Container(azure, "Azure provider", "src/providers/azure.ts", "Issues, Tasks, iterations")
        Container(gitc, "Slice git", "src/git.ts", "Branch, worktree, push")
        ContainerDb(files, "Ticket files", "tickets/ in each HLD folder", "Content, and status on local")
    }
    System_Ext(boards, "Azure DevOps Boards", "Status on azure")
    Rel(human, cmd, "Runs set-status Done")
    Rel(cmd, base, "Calls")
    Rel(cmd, gitc, "Starts a slice")
    Rel(base, files, "Reads and writes")
    Rel(local, base, "Extends")
    Rel(azure, base, "Extends")
    Rel(azure, boards, "Calls through az")
```

### Other Diagrams

```mermaid
stateDiagram-v2
    [*] --> Pending: kodi tickets create, chain ready
    Pending --> InProgress: start, every dependency Done
    InProgress --> ToReview: hand-off, every sub task done or promoted
    ToReview --> Done: human answers the approval question
```

## 13. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
