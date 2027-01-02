---
id: PRD-0012
slug: tickets-and-sub-tasks
name: Tickets and sub tasks
artifact: prd
type: module
status: superseded
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 23:38 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0009
related_adrs:
  - ADR-0015
  - ADR-0002
  - ADR-0005
  - ADR-0016
  - ADR-0008
  - ADR-0009
superseded_by: PRD-0016
supersedes:
  - PRD-0004
---

# Tickets and sub tasks

## Skeleton

1. **Overview** — Ticket files, sub tasks, transitions, slice branches and listings.
2. **Problem Statement** — N/A: no problem recorded beyond HLD-0004's stated reason.
3. **Goals and Non-Goals** — Checked status moves, sub tasks first; providers and PRs out.
4. **Users and Use Cases** — Agents create, start, hand off; the human decides Done.
5. **Module Capabilities** — Create, amend, deps, sub tasks, transitions, slices, listings.
6. **Module Boundaries and Interfaces** — Owns the ticket lifecycle; consumes spec ready, providers, git.
7. **Requirements** — Tickets and sub tasks as present-tense facts.
8. **Success Metrics** — N/A: no metric is recorded.
9. **Dependencies** — git, PRD-0005, PRD-0010, FDD-0003; binding ADRs.
10. **Assumptions and Constraints** — Chain approved first; one ticket, one slice branch.
11. **Risks** — Slice branch left unpushed; an agent mutates by mistake.
12. **Milestones** — N/A: the module is built.
13. **Diagrams** — System context and the ticket transitions.
14. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The ticket capability: `kodi tickets` creates a ticket from a JSON draft, splits it into sub tasks, moves it through its statuses, cuts its slice branch and lists open work. |
| For whom | The agents that create, start and hand off tickets, and the human who decides the move to `Done`. |
| Why now | Replaces PRD-0004 (HLD-0009): the human now signs off `Done` by answering a mandatory question (PRD-0010); the rest of the module is as built (kodi-dev 2.0.0). |

## 2. Problem Statement

- **Problem:** N/A: no problem is recorded beyond the reason HLD-0004 gives: tickets come last, once the whole chain of an HLD is approved, and the CLI is the only path to the board, so every status move is checked the same way on either provider.
- **Who is affected:** the agents that create, start and hand off tickets, and the human who signs off `Done`.
- **Impact of not solving it:** N/A: the module is built; no impact is recorded.

### Evidence

| Evidence | Source (data, research, feedback) |
|---|---|
| The CLI is the only path to the board and PRs | ADR-0002 |
| PRD-0004 FR-14 names the approval path this replacement rewrites | HLD-0009 §2 |

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | A ticket is always a file in its HLD folder, whatever the provider. |
| G-02 | No ticket exists before the whole chain of its HLD is approved with no open question. |
| G-03 | Every status move is checked by the CLI: dependencies before start, sub tasks before review, the human's answer to the approval question for `Done`. |
| G-04 | Work is split into sub tasks first; a sub task becomes a ticket only when it is too big to be one. |
| G-05 | Each started ticket gets its own slice branch, in place or in a worktree. |
| G-06 | Listings carry open work only; `Done` tickets are read on demand. |

### Non-Goals

- Azure DevOps mirroring and iterations are out: PRD-0005 holds them.
- Where the status lives on each provider is out: ADR-0008 decides it.
- Pull request behaviour (`kodi pr create`, the hand-off a pull request carries, the work-item link) is out: it belongs to the "Pull requests" HLD.
- The board UI is out: it belongs to the "kodi server, board and gallery" HLD.
- The `kodi-dev.yaml` fields (`worktreesDir`, `sourceBranch`) are out: they are in FDD-0003.
- `kodi spec ready` itself is out: it belongs to HLD-0003.
- The approval question, the approval token and their guards are out: PRD-0010 holds them.
- Field-level detail is out: the FDD "Ticket lifecycle, slice branches and listings" that derives from this PRD (replacement of FDD-0005) holds it.

## 4. Users and Use Cases

| User / Persona | Need | Use case |
|---|---|---|
| Agent | Create the tickets of a ready HLD | Runs `kodi tickets create -f <draft.json> --hld <HLD> --yes` once the whole chain is approved. |
| Agent | Change a ticket or its dependencies | Runs `kodi tickets amend` from a draft, or `kodi tickets deps --add`. |
| Agent | Start work on a ticket | Runs `kodi tickets start`, with `--worktree` for an isolated worktree and `--push` to publish the branch. |
| Agent | Track and split the work inside a ticket | Runs `kodi tickets subtask add`, `subtask set` and, for a sub task too big to be one, `subtask promote`. |
| Agent | Hand a finished ticket to review | Runs `kodi tickets hand-off`, the close on `local`. |
| Human | Sign off a reviewed ticket | Answers the mandatory approval question; on Approve the session runs `kodi tickets set-status <key> Done` (PRD-0010; ADR-0015). |
| Agent or human | See what is open and what is ready | Runs `kodi tickets list`, `list-ready` or `tree`; reads any ticket with `kodi tickets get`. |

## 5. Module Capabilities

| Capability | Description | Priority |
|---|---|---|
| Ticket creation | `kodi tickets create` from a JSON draft, validated whole, under an HLD for which `kodi spec ready` passes. | Must |
| Ticket content | `amend` replaces content from a draft; `deps` reads or declares dependencies. | Must |
| Sub tasks | `subtask add`, `set` and `promote`; a promoted sub task becomes a ticket the original depends on. | Must |
| Transitions | `Pending → In progress → To review → Done`, each with its check; `Done` is the human's, decided by the approval question. | Must |
| Slice branches | `start` cuts or reuses `slice/<key>`, in place or as a worktree, local unless `--push`. | Must |
| Listings | `list`, `list-ready` and `tree` carry open work only; `list --all` and `get` read `Done` tickets. | Must |
| Dry run | Every mutating command takes `--yes`; without it, remote mutations and the git steps of `start` are a dry run (ADR-0009). | Must |

## 6. Module Boundaries and Interfaces

### Responsibilities

- Owns the ticket file: its draft, its sections, its sub tasks and its dependencies.
- Owns the transitions and the check each one needs.
- Owns the slice branch `start` cuts, and the listings.
- Does not own where the status lives: the provider does (ADR-0008), and PRD-0005 holds the `azure` side.
- Does not own pull requests: the "Pull requests" HLD does.
- Does not own the board UI: the "kodi server, board and gallery" HLD does.
- Does not own the approval question or the approval token: PRD-0010 does.

### Interfaces

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| `kodi spec ready` (HLD-0003) | consumes | The chain check before a ticket exists |
| Board provider (`local`, or `azure` in PRD-0005) | consumes | Where the status of a ticket and its sub tasks is read and written |
| git | consumes | The slice branch, the worktree and the push; the approver of a local ticket |
| Project configuration (FDD-0003) | consumes | The provider, `sourceBranch` and `worktreesDir` |
| Human | consumes | The decision on `Done`, as the answer to the mandatory approval question (PRD-0010) |
| Approval by a mandatory question (PRD-0010) | consumes | The approval token the move to `Done` needs |
| "Pull requests" HLD | provides | The ticket a pull request closes on `azure` |
| "kodi server, board and gallery" HLD | provides | The ticket files the read-only board shows |

## 7. Requirements

### Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | A ticket is the smallest verifiable piece of work: ID `TASK-NNNN`, type `task`, statuses `Pending`, `In progress`, `To review` and `Done` (`src/templates/ticket.ts`, `src/spec/store.ts`). | Must |
| FR-02 | A ticket is always a file in the `tickets/` folder of its HLD, whatever the provider (`src/providers/base.ts`; ADR-0005, ADR-0008). | Must |
| FR-03 | `kodi tickets create -f <draft.json> --hld <HLD>` is the only way to create a ticket; it runs the check of `kodi spec ready` first and refuses when the HLD is not ready (`src/providers/base.ts`, lines 438-447; ADR-0016). | Must |
| FR-04 | The JSON draft has the ticket's shape: name, the PRDs and FDDs it derives from, the ADRs that bind it, its dependencies, a one-line skeleton and the sections (`src/providers/base.ts`). | Must |
| FR-05 | A draft is always validated whole; a ticket has no draft status (`src/providers/base.ts`). | Must |
| FR-06 | The ticket body holds Description, Scope, Acceptance Criteria, Sub Tasks, Technical Notes, Diagrams and Open Questions (`src/templates/ticket.ts`). | Must |
| FR-07 | `kodi tickets amend` replaces a ticket's content from a draft (`src/commands/tickets.ts`, lines 313-330). | Must |
| FR-08 | `kodi tickets deps` reads a ticket's dependencies, and declares new ones with `--add` (`src/commands/tickets.ts`, lines 343-359). | Must |
| FR-09 | Work is split into sub tasks inside one ticket, `ST-NN` in execution order; `subtask add` adds one (`src/commands/tickets.ts`, lines 379-399). | Must |
| FR-10 | `subtask set` moves a sub task to `todo`, `in progress` or `done` (`src/commands/tickets.ts`, lines 400-419). | Must |
| FR-11 | `subtask promote` turns a sub task too big to be one into a ticket of its own, and the original ticket then depends on the new one (`src/providers/base.ts`, lines 637-690). | Must |
| FR-12 | `Pending → In progress` needs every ticket in `depends_on` `Done`; `kodi tickets start` refuses before any branch is cut (`src/commands/tickets.ts`, lines 251-260; `src/providers/base.ts`, lines 553-564). | Must |
| FR-13 | `In progress → To review` needs every sub task `done` or promoted; `kodi tickets hand-off` and `kodi tickets set-status` both check it (`src/providers/base.ts`, lines 573-578). | Must |
| FR-14 | `To review → Done` needs the human: a valid approval token minted from the human's Approve on the mandatory approval question; the session runs the command; on a local ticket the approver and date are recorded, on an Azure DevOps ticket they are not (PRD-0010; ADR-0015). | Must |
| FR-15 | `kodi tickets hand-off` moves a ticket to `To review` and is the close on `local`; on `azure` the close is `kodi pr create`, in the "Pull requests" HLD (`src/commands/tickets.ts`, lines 359-375). | Must |
| FR-16 | `kodi tickets start` moves a ticket to `In progress` and, on `azure`, assigns it to you (`src/commands/tickets.ts`, lines 222-289). | Must |
| FR-17 | `start` always cuts or reuses a `slice/<key>` branch, the key in lower case (`slice/task-0012`); one ticket, one branch (`src/git.ts`, lines 14 and 49-50). | Must |
| FR-18 | The slice branch is based on the current branch or, when `sourceBranch` is set, on that fixed ref every time (`src/git.ts`, lines 118-121 and 168-169; FDD-0003). | Must |
| FR-19 | With `--worktree`, `start` creates the branch as a separate worktree under `worktreesDir`, in a folder named `slice-<key>`, instead of switching the current checkout (`src/git.ts`, lines 101-102; FDD-0003). | Must |
| FR-20 | The slice branch is local only unless `--push`, which publishes it with `git push -u origin <branch>`, or `--remote <name>` for another remote; without it, `start` says the branch must be pushed before a pull request opens (`src/git.ts`, line 97; `src/commands/tickets.ts`, lines 279-283). | Must |
| FR-21 | Every git command kodi runs is anchored at the project root, the directory holding `.claude/kodi-dev.yaml`, so `start` works from any subdirectory (`src/git.ts`, lines 30-43). | Must |
| FR-22 | When the project root is not inside a git repository, `start` says so and names the directory, on the dry run as well as the real one (`src/git.ts`, line 164). | Must |
| FR-23 | `kodi tickets list` shows open tickets; `--all` adds the `Done` column (`src/commands/tickets.ts`, lines 105-139). | Must |
| FR-24 | `kodi tickets list-ready` gives dependency-aware readiness and the blocked set (`src/commands/tickets.ts`, lines 158-173; `src/providers/ready.ts`). | Must |
| FR-25 | `kodi tickets tree` shows not-done tickets down to their base and drops `Done` nodes (`src/commands/tickets.ts`, lines 174-185; `src/providers/ready.ts`). | Must |
| FR-26 | `kodi tickets get`, alias `show`, reads any ticket, `Done` or not, and never filters (`src/commands/tickets.ts`, lines 186-202). | Must |
| FR-27 | A dependency that has left the listing is treated as satisfied (`src/providers/ready.ts`, `src/providers/base.ts`). | Must |
| FR-28 | Every mutating ticket command takes `--yes`; without it, remote mutations and the git steps of `start` are a dry run (`src/commands/tickets.ts`, line 265; `src/providers/index.ts`; ADR-0009). | Must |

### Non-Functional Requirements

| ID | Category | Requirement | Priority |
|---|---|---|---|
| NFR-01 | Performance | Listings stop at the `Done` column, the one column that only grows (`src/providers/ready.ts`, `src/providers/base.ts`). | Must |
| NFR-02 | Security | A move to `Done` requires a valid approval token minted from the human's answer to the mandatory approval question, so no habit of an agent reaches it (PRD-0010; ADR-0015). | Must |
| NFR-03 | Safety | A mistaken call without `--yes` changes nothing remote and cuts no branch (`src/providers/index.ts`; ADR-0009). | Must |
| NFR-04 | Usability | `start` says when the branch is local only, and names the directory when the project root is not inside a git repository (`src/commands/tickets.ts`, lines 279-283; `src/git.ts`, line 164). | Must |

## 8. Success Metrics

- N/A: no success metric is recorded; this PRD records the module as built, and PRD-0010 carries the metrics of the approval change.

## 9. Dependencies

| Dependency | Type | Owner | Status |
|---|---|---|---|
| git | system | External | In use |
| PRD-0005: Azure DevOps Boards | artifact | kodi | Exists |
| PRD-0010: approval by a mandatory question | artifact | kodi | Draft |
| FDD-0003: kodi-dev.yaml configuration | artifact | kodi | Exists |
| ADR-0002: the CLI is the only path to the board and PRs | artifact | kodi | Exists |
| ADR-0015: approval by a mandatory question | artifact | kodi | Draft |
| ADR-0005: one folder per HLD, global numbering, the CLI owns front matter | artifact | kodi | Exists |
| ADR-0016: everything derives from an approved HLD | artifact | kodi | Draft |
| ADR-0008: a ticket is a file; its status lives with the provider | artifact | kodi | Exists |
| ADR-0009: remote mutations are dry-run unless `--yes` | artifact | kodi | Exists |

## 10. Assumptions and Constraints

### Assumptions

- The project root, the directory holding `.claude/kodi-dev.yaml`, is inside a git repository when a ticket starts.
- The human, not an agent, decides the move to `Done`, by answering the approval question; the session runs the command.

### Constraints

| Constraint | Type |
|---|---|
| A ticket is created only through `kodi tickets create`, under an HLD for which `kodi spec ready` passes. | technical |
| A ticket starts only when every ticket in `depends_on` is `Done`. | technical |
| A ticket goes to `To review` only when every sub task is `done` or promoted. | technical |
| A ticket moves to `Done` only on the human's Approve to the approval question. | technical |
| One ticket, one slice branch. | technical |

## 11. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| A slice branch stays local and a pull request cannot open | Medium | Low | `start` says the branch is local only; `--push` publishes it. |
| An agent changes the board or a branch by mistake | Low | Medium | Every mutation is a dry run unless `--yes` (ADR-0009); the raw board commands are denied to agents (ADR-0002). |

## 12. Milestones

- N/A: the module is built; the approval change ships with the milestones of PRD-0010.

## 13. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for tickets and sub tasks
    Person(human, "Human", "Decides the move to Done")
    System_Ext(agent, "Agents", "Create, start and hand off tickets")
    System(tickets, "Tickets and sub tasks", "kodi tickets")
    System_Ext(spec, "Spec engine", "kodi spec ready")
    System_Ext(provider, "Board provider", "Status in the file, or on Azure DevOps Boards")
    System_Ext(git, "git", "Slice branches and worktrees")
    Rel(agent, tickets, "Creates, starts, hands off; sets Done on Approve")
    Rel(human, agent, "Answers the approval question")
    Rel(tickets, spec, "Checks the chain before create")
    Rel(tickets, provider, "Reads and writes status")
    Rel(tickets, git, "Cuts slice branches")
```

### Other Diagrams

```mermaid
stateDiagram-v2
    [*] --> Pending: kodi tickets create, chain ready
    Pending --> InProgress: start, every dependency Done
    InProgress --> ToReview: hand-off, every sub task done or promoted
    ToReview --> Done: human answers Approve, approval token valid
```

## 14. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
