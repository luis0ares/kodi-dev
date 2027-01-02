---
id: PRD-0016
slug: tickets-and-sub-tasks
name: Tickets and sub tasks
artifact: prd
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2027-01-01 12:58 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2027-01-01 13:18 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0011
related_adrs:
  - ADR-0021
  - ADR-0002
  - ADR-0005
  - ADR-0022
  - ADR-0008
  - ADR-0009
  - ADR-0020
superseded_by:
supersedes:
  - PRD-0012
---

# Tickets and sub tasks

## Skeleton

1. **Overview** — Tickets with mandatory sub tasks that declare their dependencies.
2. **Problem Statement** — Sub tasks are optional and their order is only hinted.
3. **Goals and Non-Goals** — Checked moves, explicit sub task dependencies; build loop out.
4. **Users and Use Cases** — Agents create, start, hand off; the human decides Done.
5. **Module Capabilities** — Create, amend, deps, sub tasks, transitions, slices, listings.
6. **Module Boundaries and Interfaces** — Owns the ticket and its sub tasks; serves the build.
7. **Requirements** — Tickets, sub tasks, dependencies, old shape, board links.
8. **Success Metrics** — No new ticket without sub tasks; old tickets readable.
9. **Dependencies** — git, PRD-0005, PRD-0010, PRD-0015, PRD-0018, FDD-0003; binding ADRs.
10. **Assumptions and Constraints** — Chain in force first; one ticket, one slice branch.
11. **Risks** — Unpushed branch, mistaken mutation, loss of promote, wrong dependencies.
12. **Milestones** — Specifications, then the ticket model, then board links.
13. **Diagrams** — System context and the ticket transitions.
14. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The ticket capability: `kodi tickets` creates a ticket from a JSON draft, always split into sub tasks with declared dependencies, moves it through its statuses, cuts its slice branch and lists open work. |
| For whom | The agents that create, start and hand off tickets, and the human who decides the move to `Done`. |
| Why now | Replaces PRD-0012 (HLD-0011): sub tasks become mandatory and declare what they depend on, so they can be built in parallel (PRD-0015); promoting a sub task is removed. The rest of the module stays. |

## 2. Problem Statement

- **Problem:** A ticket can exist with no sub task, and sub tasks cannot say what they depend on: parallel work is only hinted by a `parallel:` prefix in their notes, so nothing can tell safely which ones may be built at once.
- **Who is affected:** The agents that plan, start and build tickets, and the human who waits for them.
- **Impact of not solving it:** The sub tasks of a ticket keep being built one after the other.

### Evidence

| Evidence | Source (data, research, feedback) |
|---|---|
| "eu quero que agora os subtasks sejam obrigatórios, e que exista uma lista de dependências entre os sub tasks" | Owner's story, HLD-0011 |
| "mas quando uma sub task se torna grande de mais a criação de outras tasks e árvore de dependência ainda é necessário" | Owner's story, HLD-0011 |
| Planning asks for at least one sub task per ticket, but the CLI accepts a ticket with none | HLD-0011, discovery |
| Sub tasks have no dependencies of their own | HLD-0011, discovery |
| The CLI is the only path to the board and PRs | ADR-0002 |

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | A ticket is always a file in its HLD folder, whatever the provider. |
| G-02 | No ticket exists before the chain of its HLD is ready (ADR-0022). |
| G-03 | Every status move is checked by the CLI: dependencies before a ticket or a sub task starts, sub tasks before review, the human's answer to the approval question for `Done`. |
| G-04 | Every new or edited ticket has at least one sub task, and the dependencies between its sub tasks are explicit and valid. |
| G-05 | Each started ticket gets its own slice branch, in place or in a worktree. |
| G-06 | Listings carry open work only; `Done` tickets are read on demand. |
| G-07 | Existing tickets stay readable. |

### Non-Goals

- Azure DevOps mirroring and iterations are out, except the links between sub tasks (FR-37): PRD-0005 holds them.
- Where the status lives on each provider is out: ADR-0008 decides it.
- Pull request behaviour (`kodi pr create`, the hand-off a pull request carries, the work-item link) is out: it belongs to the "Pull requests" HLD.
- The board UI is out: PRD-0019 and the "kodi server, board and gallery" HLD hold it.
- The `kodi-dev.yaml` fields (`worktreesDir`, `sourceBranch`) are out: they are in FDD-0003.
- `kodi spec ready` itself, and which documents a ticket may cite, are out: PRD-0018 holds them.
- The approval question, the approval token and their guards are out: PRD-0010 holds them.
- How sub tasks are built, judged and merged, their worktrees and the foundation sub task are out: PRD-0015 holds them.
- Splitting or promoting a sub task into a ticket is out: work is split into tickets only when it is planned, by `/kodi-tasks`.
- New ticket statuses are out.
- Field-level detail is out: the FDD "Ticket lifecycle, slice branches and listings" that derives from this PRD holds it.

## 4. Users and Use Cases

| User / Persona | Need | Use case |
|---|---|---|
| Agent | Create the tickets of a ready HLD | Runs `kodi tickets create -f <draft.json> --hld <HLD> --yes` once the chain is ready, each ticket with its sub tasks and their dependencies. |
| Agent | Change a ticket or its dependencies | Runs `kodi tickets amend` from a draft, or `kodi tickets deps --add`. |
| Agent | Start work on a ticket | Runs `kodi tickets start`, with `--worktree` for an isolated worktree and `--push` to publish the branch. |
| Agent | Track the work inside a ticket | Runs `kodi tickets subtask add` and `subtask set`. |
| Session | Know what can be built now | Asks which sub tasks of the ticket are ready. |
| Agent | Hand a finished ticket to review | Runs `kodi tickets hand-off`, the close on `local`. |
| Human | Sign off a reviewed ticket | Answers the mandatory approval question; on Approve the session runs `kodi tickets set-status <key> Done` (PRD-0010; ADR-0021). |
| Human | See the order of the work on Azure DevOps | Opens a child Task and sees its Predecessor links. |
| Agent or human | See what is open and what is ready | Runs `kodi tickets list`, `list-ready` or `tree`; reads any ticket with `kodi tickets get`. |

## 5. Module Capabilities

| Capability | Description | Priority |
|---|---|---|
| Ticket creation | `kodi tickets create` from a JSON draft, validated whole, under an HLD for which `kodi spec ready` passes. | Must |
| Ticket content | `amend` replaces content from a draft; `deps` reads or declares dependencies. | Must |
| Sub tasks | At least one per ticket; `subtask add` and `subtask set`. | Must |
| Sub task dependencies | Each sub task says what it depends on; kodi validates it and tells which sub tasks are ready. | Must |
| Old shape | Tickets with no sub task, with no dependency column or with a promoted sub task stay readable. | Must |
| Transitions | `Pending → In progress → To review → Done`, each with its check; `Done` is the human's, decided by the approval question. | Must |
| Slice branches | `start` cuts or reuses `slice/<key>`, in place or as a worktree, local unless `--push`. | Must |
| Listings | `list`, `list-ready` and `tree` carry open work only; `list --all` and `get` read `Done` tickets. | Must |
| Board links | On Azure DevOps, sub task dependencies show as Predecessor links between child Tasks. | Must |
| Dry run | Every mutating command takes `--yes`; without it, remote mutations and the git steps of `start` are a dry run (ADR-0009). | Must |

## 6. Module Boundaries and Interfaces

### Responsibilities

- Owns the ticket file: its draft, its sections, its sub tasks, and the dependencies of both.
- Owns the transitions and the check each one needs.
- Owns which sub tasks are ready.
- Owns the slice branch `start` cuts, and the listings.
- Does not own where the status lives: the provider does (ADR-0008), and PRD-0005 holds the `azure` side.
- Does not own the worktrees and temporary branches of sub tasks, or the order in which a build runs: PRD-0015 does.
- Does not own pull requests: the "Pull requests" HLD does.
- Does not own the board UI: PRD-0019 and the "kodi server, board and gallery" HLD do.
- Does not own the approval question or the approval token: PRD-0010 does.

### Interfaces

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| Documents (PRD-0018) | consumes | The chain check before a ticket exists, and which documents a ticket may cite |
| Board provider (`local`, or `azure` in PRD-0005) | consumes | Where the status of a ticket and its sub tasks is read and written |
| Board provider `azure` | provides | The sub task dependencies, as Predecessor links |
| git | consumes | The slice branch, the worktree and the push; the approver of a local ticket |
| Project configuration (FDD-0003) | consumes | The provider, `sourceBranch` and `worktreesDir` |
| Human | consumes | The decision on `Done`, as the answer to the mandatory approval question (PRD-0010) |
| Approval by a mandatory question (PRD-0010) | consumes | The approval token the move to `Done` needs |
| Parallel build (PRD-0015) | provides | The sub tasks, their dependencies and which are ready; takes their status |
| "Pull requests" HLD | provides | The ticket a pull request closes on `azure` |
| Board (PRD-0019) | provides | The ticket files the read-only board shows |

## 7. Requirements

FR-11 of PRD-0012, promoting a sub task to a ticket, is removed; its number is not reused.

### Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | A ticket is the smallest verifiable piece of work: ID `TASK-NNNN`, type `task`, statuses `Pending`, `In progress`, `To review` and `Done`. | Must |
| FR-02 | A ticket is always a file in the tickets folder of its HLD, whatever the provider (ADR-0005, ADR-0008). | Must |
| FR-03 | `kodi tickets create -f <draft.json> --hld <HLD>` is the only way to create a ticket; it runs the check of `kodi spec ready` first and refuses when the HLD is not ready (ADR-0022). | Must |
| FR-04 | The JSON draft has the ticket's shape: name, the PRDs and FDDs it derives from, the ADRs that bind it, its dependencies, a one-line skeleton and the sections; which documents it may cite is in PRD-0018#FR-32. | Must |
| FR-05 | A draft is always validated whole; a ticket has no draft status. | Must |
| FR-06 | The ticket body holds Description, Scope, Acceptance Criteria, Sub Tasks, Technical Notes, Diagrams and Open Questions. | Must |
| FR-07 | `kodi tickets amend` replaces a ticket's content from a draft. | Must |
| FR-08 | `kodi tickets deps` reads a ticket's dependencies on other tickets, and declares new ones with `--add`. | Must |
| FR-09 | Work is split into sub tasks inside one ticket, numbered `ST-NN`; `subtask add` adds one, with what it depends on. Their order comes from their dependencies, not from their numbers. | Must |
| FR-10 | `subtask set` moves a sub task to `todo`, `in progress` or `done`; it refuses `in progress` while a sub task it depends on is not `done` (or promoted, in an old ticket), and names the missing one. | Must |
| FR-12 | `Pending → In progress` needs every ticket in `depends_on` `Done`; `kodi tickets start` refuses before any branch is cut. | Must |
| FR-13 | `In progress → To review` needs every sub task `done`, or promoted in an old ticket; `kodi tickets hand-off` and `kodi tickets set-status` both check it. | Must |
| FR-14 | `To review → Done` needs the human: a valid approval token minted from the human's Approve on the mandatory approval question; the session runs the command; on a local ticket the approver and date are recorded, on an Azure DevOps ticket they are not (PRD-0010; ADR-0021). | Must |
| FR-15 | `kodi tickets hand-off` moves a ticket to `To review` and is the close on `local`; on `azure` the close is `kodi pr create`, in the "Pull requests" HLD. | Must |
| FR-16 | `kodi tickets start` moves a ticket to `In progress` and, on `azure`, assigns it to you. | Must |
| FR-17 | `start` always cuts or reuses a `slice/<key>` branch, the key in lower case (`slice/task-0012`); one ticket, one branch, which is the only one published. The temporary branches of its sub tasks are local and belong to PRD-0015. | Must |
| FR-18 | The slice branch is based on the current branch or, when `sourceBranch` is set, on that fixed ref every time (FDD-0003). | Must |
| FR-19 | With `--worktree`, `start` creates the branch as a separate worktree under `worktreesDir`, in a folder named `slice-<key>`, instead of switching the current checkout (FDD-0003). | Must |
| FR-20 | The slice branch is local only unless `--push`, which publishes it with `git push -u origin <branch>`, or `--remote <name>` for another remote; without it, `start` says the branch must be pushed before a pull request opens. | Must |
| FR-21 | Every git command kodi runs is anchored at the project root, the directory holding the kodi configuration, so `start` works from any subdirectory. | Must |
| FR-22 | When the project root is not inside a git repository, `start` says so and names the directory, on the dry run as well as the real one. | Must |
| FR-23 | `kodi tickets list` shows open tickets; `--all` adds the `Done` column. | Must |
| FR-24 | `kodi tickets list-ready` gives dependency-aware readiness and the blocked set of tickets. | Must |
| FR-25 | `kodi tickets tree` shows not-done tickets down to their base and drops `Done` nodes. | Must |
| FR-26 | `kodi tickets get`, alias `show`, reads any ticket, `Done` or not, and never filters. | Must |
| FR-27 | A ticket dependency that has left the listing is treated as satisfied. | Must |
| FR-28 | Every mutating ticket command takes `--yes`; without it, remote mutations and the git steps of `start` are a dry run (ADR-0009). | Must |
| FR-29 | A ticket with no sub task is refused when it is created and when its content is edited. | Must |
| FR-30 | An existing ticket with no sub task can still be read, started and moved through its statuses. | Must |
| FR-31 | The sub task table has a "Depends on" column that lists the sub tasks of the same ticket each one depends on; a sub task that depends on nothing says so. | Must |
| FR-32 | kodi refuses a sub task dependency that names a sub task not in the ticket, and any cycle between sub tasks, one that depends on itself included. | Must |
| FR-33 | kodi tells which sub tasks of a ticket are ready: not started, with every sub task they depend on `done` (or promoted, in an old ticket). | Must |
| FR-34 | A sub task table in the old shape, without "Depends on", is still read: its sub tasks count as sequential, in table order. | Must |
| FR-35 | A `parallel:` prefix in the notes of a sub task has no effect. | Must |
| FR-36 | `kodi tickets subtask promote` no longer exists; an old ticket with a promoted sub task stays readable, and that sub task counts as settled. | Must |
| FR-37 | On `azure`, each sub task dependency is a Predecessor link between the two child Tasks, kept equal to the table: added, changed and removed with it. | Must |

### Non-Functional Requirements

| ID | Category | Requirement | Priority |
|---|---|---|---|
| NFR-01 | Performance | Listings stop at the `Done` column, the one column that only grows. | Must |
| NFR-02 | Security | A move to `Done` requires a valid approval token minted from the human's answer to the mandatory approval question, so no habit of an agent reaches it (PRD-0010; ADR-0021). | Must |
| NFR-03 | Safety | A mistaken call without `--yes` changes nothing remote and cuts no branch (ADR-0009). | Must |
| NFR-04 | Usability | `start` says when the branch is local only, and names the directory when the project root is not inside a git repository. | Must |
| NFR-05 | Compatibility | No existing ticket becomes unreadable: no sub task, the old table and a promoted sub task are all accepted on read. | Must |
| NFR-06 | Usability | The release notes announce that `subtask promote` is removed and that `parallel:` has no effect. | Must |

## 8. Success Metrics

| Metric | Baseline | Target | How it is measured |
|---|---|---|---|
| New or edited tickets with no sub task | Accepted | 0: always refused | Tests on creation and on content edit |
| Invalid dependencies between sub tasks that reach a ticket | Not expressible | 0: always refused | Tests on unknown IDs and cycles |
| Existing tickets that stop being readable | 0 | 0 | Tests on tickets in the old shape and with a promoted sub task |

## 9. Dependencies

| Dependency | Type | Owner | Status |
|---|---|---|---|
| git | system | External | In use |
| Azure DevOps Boards | system | External | In use |
| PRD-0005: Azure DevOps Boards | artifact | kodi | Exists |
| PRD-0010: approval by a mandatory question | artifact | kodi | Exists |
| PRD-0015: parallel sub task builds | artifact | kodi | Draft |
| PRD-0018: documents: kinds, types and statuses | artifact | kodi | Draft |
| FDD-0003: kodi-dev.yaml configuration | artifact | kodi | Exists |
| ADR-0002: the CLI is the only path to the board and PRs | artifact | kodi | Exists |
| ADR-0005: one folder per HLD, global numbering, the CLI owns front matter | artifact | kodi | Exists |
| ADR-0008: a ticket is a file; its status lives with the provider | artifact | kodi | Exists |
| ADR-0009: remote mutations are dry-run unless `--yes` | artifact | kodi | Exists |
| ADR-0020: sub task worktrees squashed into the ticket branch | artifact | kodi | Draft |
| ADR-0021: approval by a mandatory question | artifact | kodi | Draft |
| ADR-0022: everything derives from an approved HLD | artifact | kodi | Draft |

## 10. Assumptions and Constraints

### Assumptions

- The project root, the directory holding the kodi configuration, is inside a git repository when a ticket starts.
- The human, not an agent, decides the move to `Done`, by answering the approval question; the session runs the command.

### Constraints

| Constraint | Type |
|---|---|
| A ticket is created only through `kodi tickets create`, under an HLD for which `kodi spec ready` passes. | technical |
| A ticket starts only when every ticket in `depends_on` is `Done`. | technical |
| A ticket goes to `To review` only when every sub task is `done`, or promoted in an old ticket. | technical |
| A ticket moves to `Done` only on the human's Approve to the approval question. | technical |
| One ticket, one slice branch. | technical |
| A sub task depends only on sub tasks of its own ticket. | technical |
| A sub task starts only when every sub task it depends on is `done`, or promoted in an old ticket. | technical |

## 11. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| A slice branch stays local and a pull request cannot open | Medium | Low | `start` says the branch is local only; `--push` publishes it. |
| An agent changes the board or a branch by mistake | Low | Medium | Every mutation is a dry run unless `--yes` (ADR-0009); the raw board commands are denied to agents (ADR-0002). |
| Users depend on `subtask promote` or on `parallel:` | Low | Medium | Old tickets stay readable; the release notes state the break. |
| A dependency between two sub tasks is missing, and both are built at once | Medium | Medium | Overlapping sub tasks get a dependency at planning (PRD-0015#FR-08); the human sees the table before approving it. |
| Someone edits the Predecessor links by hand on Azure DevOps | Low | Low | The links are kept equal to the table, which is the source. |

## 12. Milestones

| Milestone | Deliverable | Target date |
|---|---|---|
| Specifications approved | This PRD and the FDD "Ticket lifecycle, slice branches and listings" | No date set in HLD-0011 |
| Ticket model | Mandatory sub tasks, dependencies, readiness, old shape, promotion removed | No date set in HLD-0011 |
| Board links | Predecessor links between child Tasks | No date set in HLD-0011 |

## 13. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for tickets and sub tasks
    Person(human, "Human", "Decides the move to Done")
    System_Ext(agent, "Agents", "Create, start, build and hand off tickets")
    System(tickets, "Tickets and sub tasks", "kodi tickets")
    System_Ext(spec, "Spec engine", "kodi spec ready")
    System_Ext(provider, "Board provider", "Status in the file, or on Azure DevOps Boards")
    System_Ext(git, "git", "Slice branches and worktrees")
    Rel(agent, tickets, "Creates, starts, asks what is ready, hands off; sets Done on Approve")
    Rel(human, agent, "Answers the approval question")
    Rel(tickets, spec, "Checks the chain before create")
    Rel(tickets, provider, "Reads and writes status; mirrors sub task dependencies")
    Rel(tickets, git, "Cuts slice branches")
```

### Other Diagrams

```mermaid
stateDiagram-v2
    [*] --> Pending: kodi tickets create, chain ready, at least one sub task
    Pending --> InProgress: start, every dependency Done
    InProgress --> ToReview: hand-off, every sub task done
    ToReview --> Done: human answers Approve, approval token valid
```

## 14. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|