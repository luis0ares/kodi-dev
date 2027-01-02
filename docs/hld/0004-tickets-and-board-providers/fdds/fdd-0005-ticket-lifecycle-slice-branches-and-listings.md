---
id: FDD-0005
slug: ticket-lifecycle-slice-branches-and-listings
name: Ticket lifecycle, slice branches and listings
artifact: fdd
type: module
status: superseded
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 21:06 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0004
related_adrs:
  - ADR-0002
  - ADR-0003
  - ADR-0005
  - ADR-0006
  - ADR-0008
  - ADR-0009
superseded_by: FDD-0015
---

# Ticket lifecycle, slice branches and listings

## Skeleton

1. **Overview** — Ticket commands: creation, sub tasks, transitions, slice branches, listings.
2. **Scope** — Ticket lifecycle on both providers; Azure mirroring and PRs out.
3. **References** — HLD-0004, PRD-0005, FDD-0003, FDD-0006, ADR-0002, ADR-0003, ADR-0005, ADR-0006.
4. **Actors** — Agent, human, board provider, spec readiness check, git.
5. **Functional Requirements** — Creation, sub tasks, checked transitions, slice branch, listings, PR record.
6. **Functional Decomposition** — One function per command group, traced to requirements.
7. **Process Flows** — Create, split, start, hand off, sign off, list.
8. **Interfaces with Other Modules** — Consumes spec readiness, provider, git, configuration; provides tickets.
9. **Business Rules** — What each move needs; one ticket, one branch.
10. **Data Requirements** — The JSON draft, the ticket front matter, sub task rows.
11. **User Interface** — N/A: a CLI; outcomes are in Error Handling.
12. **Error Handling** — Every refusal names its reason and exits non-zero.
13. **Non-Functional Requirements** — Human-only Done; dry run for remote and git; open listings.
14. **Assumptions and Dependencies** — Project root in a git repository; human holds `KODI_HUMAN`.
15. **Diagrams** — Components, and the ticket statuses as a state machine.
16. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The ticket lifecycle common to both providers: `kodi tickets create` from a JSON draft, `amend` and `deps`, the sub tasks (`subtask add`, `set`, `promote`), the transitions and their checks, the slice branch `start` cuts, the listings (`list`, `list-ready`, `tree`, `get`), and the pull request record (`link-pr`, `hand-off --pr`). |
| Purpose | Details the creation, sub task, transition, slice branch and listing topics of PRD-0004 to the level of rules, flows, fields and refusals. |

## 2. Scope

### In Scope

- `kodi tickets create`: the JSON draft, the readiness check, whole validation, the ticket file.
- `kodi tickets amend` and `kodi tickets deps`.
- `kodi tickets subtask add`, `subtask set` and `subtask promote`.
- The transitions `Pending → In progress → To review → Done`, and the check each one needs.
- `kodi tickets start`: the slice branch, the worktree, the push, the anchoring at the project root.
- `kodi tickets hand-off` and `KODI_HUMAN=1 kodi tickets set-status <key> Done --human`.
- `kodi tickets list`, `list --all`, `list-ready`, `tree`, and `get` with its alias `show`.
- What `--yes` changes on each command.
- `kodi tickets link-pr` and `kodi tickets hand-off --pr`, which record a pull request on the ticket.

### Out of Scope

- The Azure DevOps side (Issues, Tasks, Predecessor links, the WIQL filter, iterations): FDD-0006 holds it.
- Where the status of a ticket lives on each provider: ADR-0008 decides it.
- `kodi pr create` and the work-item link on a pull request: they belong to the "Pull requests" HLD.
- The board UI: it belongs to the "kodi server, board and gallery" HLD.
- The `kodi-dev.yaml` fields `worktreesDir` and `sourceBranch`, and their defaults as fields: FDD-0003 holds them.
- `kodi spec ready` itself: FDD-0001 holds it.

## 3. References

| Reference | Description |
|---|---|
| HLD-0004 | The tickets and board providers module this lifecycle belongs to. |
| PRD-0005 | The Azure DevOps Boards side of the same commands. |
| FDD-0001 | The readiness check `kodi tickets create` runs. |
| FDD-0003 | The `kodi-dev.yaml` fields `worktreesDir` and `sourceBranch`. |
| FDD-0006 | Azure Boards mirroring and iterations. |
| ADR-0002 | The CLI is the only path to the board and PRs. |
| ADR-0003 | Only a human approves; the two keys `--human` and `KODI_HUMAN=1`. |
| ADR-0005 | One folder per HLD and global numbering: tickets live in `tickets/` of their HLD folder. |
| ADR-0006 | Everything derives from an approved HLD: no ticket before the chain is ready. |
| ADR-0008 | A ticket is a file; its status lives with the provider. |
| ADR-0009 | Remote mutations are dry-run unless `--yes`. |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Agent | user | Creates tickets, splits them into sub tasks, starts them, hands them off, and reads the listings. |
| Human | user | Moves a ticket from `To review` to `Done`, with `--human` and `KODI_HUMAN=1`. |
| Board provider | system | `local` or `azure`, read from `.claude/kodi-dev.yaml`; holds the status of a ticket and of its sub tasks (ADR-0008). |
| Spec readiness check | system | The check of `kodi spec ready`, run before a ticket is created or a sub task is promoted. |
| git | system | Cuts or reuses the slice branch, adds the worktree and pushes the branch. |

## 5. Functional Requirements

| ID | Requirement | Source |
|---|---|---|
| FR-01 | `kodi tickets create -f <draft.json> --hld <HLD>` is the only way to create a ticket; it runs the check of `kodi spec ready` first and refuses when the HLD is not ready (`src/providers/base.ts`, lines 429-447; ADR-0006). | PRD-0004#FR-03 |
| FR-02 | The JSON draft has the ticket's shape: `name`, the PRDs and FDDs it derives from, the ADRs that bind it, its dependencies, a one-line skeleton per section and the sections (`src/providers/base.ts`, lines 64-78). | PRD-0004#FR-04 |
| FR-03 | A ticket is always validated whole, at creation and at every write; a ticket has no draft status (`src/providers/base.ts`, lines 185-219; `src/templates/ticket.ts`, lines 40-45). | PRD-0004#FR-05 |
| FR-04 | The ticket body holds Description, Scope, Acceptance Criteria, Sub Tasks, Technical Notes, Diagrams and Open Questions, in that order (`src/templates/ticket.ts`, lines 88-117 and 172-180). | PRD-0004#FR-06 |
| FR-05 | `kodi tickets amend <key> -f <draft.json>` replaces a ticket's content from a draft, keeping each sub task that keeps its ID (`src/commands/tickets.ts`, lines 312-328; `src/providers/base.ts`, lines 494-512). | PRD-0004#FR-07 |
| FR-06 | `kodi tickets deps <key>` prints a ticket's dependencies; `--add <key>`, repeatable, declares new ones (`src/commands/tickets.ts`, lines 342-357; `src/providers/base.ts`, lines 514-527). | PRD-0004#FR-08 |
| FR-07 | `kodi tickets subtask add <key> <text>` appends a sub task with the next `ST-NN` ID and the status `todo`; sub tasks are kept in execution order (`src/commands/tickets.ts`, lines 382-397; `src/providers/base.ts`, lines 596-612). | PRD-0004#FR-09 |
| FR-08 | `kodi tickets subtask set <key> <ST-NN> <status>` moves a sub task to `todo`, `in progress` or `done` (`src/commands/tickets.ts`, lines 399-417; `src/providers/base.ts`, lines 624-635). | PRD-0004#FR-10 |
| FR-09 | `kodi tickets subtask promote <key> <ST-NN>` turns a sub task too big to be one into a ticket of its own, under the same HLD, and the original ticket then depends on the new one (`src/providers/base.ts`, lines 637-694). | PRD-0004#FR-11 |
| FR-10 | `Pending → In progress` needs every ticket in `depends_on` `Done`; `kodi tickets start` refuses before any branch is cut (`src/commands/tickets.ts`, lines 251-260; `src/providers/base.ts`, lines 552-566). | PRD-0004#FR-12 |
| FR-11 | `In progress → To review` needs every sub task `done` or promoted; `kodi tickets hand-off` and `kodi tickets set-status` both check it (`src/providers/base.ts`, lines 568-580). | PRD-0004#FR-13 |
| FR-12 | `To review → Done` needs a human: `--human` and `KODI_HUMAN=1` (`src/commands/tickets.ts`, lines 213 and 451-458; `src/human.ts`, lines 17-24; ADR-0003). | PRD-0004#FR-14 |
| FR-13 | `kodi tickets hand-off <key>` moves a ticket to `To review` and is the close on `local`; on `azure` the close is `kodi pr create`, in the "Pull requests" HLD (`src/commands/tickets.ts`, lines 359-376). | PRD-0004#FR-15 |
| FR-14 | `kodi tickets start <key>` moves a ticket to `In progress` and, on `azure`, assigns it to the caller (`src/commands/tickets.ts`, lines 222-289; `src/providers/base.ts`, lines 541-543). | PRD-0004#FR-16 |
| FR-15 | `start` always cuts, or reuses when it exists, the branch `slice/<key>`, the key in lower case (`slice/task-0012`); one ticket, one branch (`src/git.ts`, lines 13-15 and 177-184). | PRD-0004#FR-17 |
| FR-16 | A new slice branch is based on the current branch or, when `sourceBranch` is set, on that fixed ref every time (`src/git.ts`, lines 166-169; `src/commands/tickets.ts`, line 266; FDD-0003). | PRD-0004#FR-18 |
| FR-17 | With `--worktree`, `start` creates the branch as a separate worktree in `<worktreesDir>/slice-<key>`, `.claude/worktrees/slice-<key>` by default, instead of switching the current checkout (`src/git.ts`, lines 100-103 and 186-202; `src/config.ts`, line 148). | PRD-0004#FR-19 |
| FR-18 | The slice branch is local only unless `--push`, which publishes it with `git push -u origin <branch>`, or `--remote <name>` for another remote; without `--push`, `start` says the branch must be pushed before `kodi pr create` (`src/git.ts`, lines 88-98; `src/commands/tickets.ts`, lines 233-239 and 279-283). | PRD-0004#FR-20 |
| FR-19 | Every git command kodi runs is anchored at the project root, the directory holding `.claude/kodi-dev.yaml`, searched upward from the current directory, so `start` works from any subdirectory (`src/git.ts`, lines 17-25; `src/config.ts`, lines 163-166; `src/commands/tickets.ts`, line 264). | PRD-0004#FR-21 |
| FR-20 | When the project root is not inside a git repository, `start` says so and names the directory, on the dry run as well as the real one (`src/git.ts`, lines 27-46 and 163-165). | PRD-0004#FR-22 |
| FR-21 | `kodi tickets list` shows open tickets and says that `Done` tickets were not fetched; `--all` adds the `Done` column (`src/commands/tickets.ts`, lines 104-137; `src/providers/base.ts`, lines 285-301). | PRD-0004#FR-23 |
| FR-22 | `kodi tickets list-ready` prints the `Pending` tickets with no unmet dependency, then the blocked set with what blocks each (`src/commands/tickets.ts`, lines 157-171; `src/providers/ready.ts`, lines 17-30). | PRD-0004#FR-24 |
| FR-23 | `kodi tickets tree` shows every not-done ticket down to its base, and drops `Done` nodes (`src/commands/tickets.ts`, lines 173-183 and 494-495). | PRD-0004#FR-25 |
| FR-24 | `kodi tickets get <key>`, alias `show`, reads any ticket, `Done` or not, and never filters (`src/commands/tickets.ts`, lines 185-200; `src/providers/base.ts`, lines 259-264). | PRD-0004#FR-26 |
| FR-25 | A dependency that has left the listing is treated as satisfied, by `list-ready` and by `tree` (`src/providers/ready.ts`, lines 17-30; `src/commands/tickets.ts`, lines 499-503). | PRD-0004#FR-27 |
| FR-26 | Every mutating ticket command takes `--yes`; without it, remote board mutations and the git steps of `start` are a dry run; on `local`, the ticket file is written without `--yes` (`src/providers/index.ts`, lines 11-32; `src/commands/tickets.ts`, line 265; `src/providers/base.ts`, lines 211-213; ADR-0009). | PRD-0004#FR-28 |
| FR-27 | `kodi tickets link-pr <key> <pr>` and `kodi tickets hand-off <key> --pr <ref>` record the pull request on the ticket as `azure.pr` in its front matter (`src/commands/tickets.ts`, lines 330-340 and 365-373; `src/providers/base.ts`, lines 529-535). |  |

## 6. Functional Decomposition

| Function | Description | Related requirements |
|---|---|---|
| Creation | Parses the draft, runs the readiness check, checks its links, validates the ticket whole and writes the file under the next `TASK-NNNN`. | FR-01, FR-02, FR-03, FR-04 |
| Content | Replaces a ticket's content from a draft; reads or adds dependencies. | FR-05, FR-06 |
| Sub tasks | Adds, moves and promotes sub tasks; a promotion creates a ticket the original depends on. | FR-07, FR-08, FR-09 |
| Transitions | Checks each move: dependencies before `In progress`, sub tasks before `To review`, a human for `Done`. | FR-10, FR-11, FR-12, FR-13, FR-14 |
| Slice git | Cuts or reuses `slice/<key>`, in place or as a worktree, pushes it on request, anchored at the project root. | FR-15, FR-16, FR-17, FR-18, FR-19, FR-20 |
| Listings | Lists open tickets, readiness and the dependency tree; reads any ticket on demand. | FR-21, FR-22, FR-23, FR-24, FR-25 |
| Dry run | Turns remote board mutations and the git steps of `start` into a preview without `--yes`. | FR-26 |
| Pull request record | Writes `azure.pr` on the ticket. | FR-27 |

## 7. Process Flows

### Create a ticket

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Agent | Runs `kodi tickets create -f <draft.json> --hld <HLD> --yes`. | The CLI reads the draft and checks its shape. |
| 2 | CLI | Runs the check of `kodi spec ready` on the HLD. | Refused, listing each blocker, when the chain is not ready. |
| 3 | CLI | Checks that each `derived_from` is a PRD or FDD, each `related_adrs` an ADR and each `depends_on` an existing ticket, and validates the ticket whole. | Refused, listing each issue, when the ticket is not valid. |
| 4 | CLI | Takes the next `TASK-NNNN` and writes the file in `tickets/` of the HLD folder. | A new ticket in `Pending`; on `local`, the file holds `status: Pending`. |
| 5 | CLI | On a remote board without `--yes`, previews instead. | Nothing is created and no file is written. |

### Split the work

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Agent | Runs `kodi tickets subtask add <key> "<text>" --yes`. | A new row `ST-NN`, the next number, in `todo`. |
| 2 | Agent | Runs `kodi tickets subtask set <key> <ST-NN> "in progress" --yes`, then `done`. | The sub task moves. |
| 3 | Agent | Runs `kodi tickets subtask promote <key> <ST-NN> --yes` for a sub task too big to be one. | A new ticket under the same HLD; the sub task is marked promoted; the original ticket depends on the new one. |

### Start a ticket

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Agent | Runs `kodi tickets start <key> --yes`, with `--worktree` and `--push` when wanted. | The CLI reads the ticket and its dependencies. |
| 2 | CLI | Checks that every ticket in `depends_on` is `Done`. | Refused, naming each unmet dependency and its status; no branch is cut. |
| 3 | CLI | Checks that the project root is inside a git repository. | Refused, naming the directory, on the dry run as well. |
| 4 | CLI | Checks out `slice/<key>`, creating it from `sourceBranch` or the current branch when it does not exist; with `--worktree`, adds the worktree `<worktreesDir>/slice-<key>` instead. | The slice branch, in place or in its worktree. |
| 5 | CLI | With `--push`, runs `git push -u origin <branch>`, or the remote `--remote` names. | The branch is published. |
| 6 | CLI | Moves the ticket to `In progress`; on `azure`, assigns it to the caller. | Prints the new status and the branch or the worktree; without `--push`, says the branch is local only. |

### Hand off and sign off

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Agent | Runs `kodi tickets hand-off <key> --yes`, with `--pr <ref>` when a pull request exists. | The CLI checks that every sub task is `done` or promoted. |
| 2 | CLI | Moves the ticket to `To review`; with `--pr`, records `azure.pr`. | The ticket waits for review. |
| 3 | Human | Runs `KODI_HUMAN=1 kodi tickets set-status <key> Done --human`. | Refused without both keys. |
| 4 | CLI | Moves the ticket to `Done`. | The ticket leaves every listing but `list --all` and `get`. |

### List open work

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Agent | Runs `kodi tickets list`. | Open tickets, with a line saying `Done` was not fetched. |
| 2 | Agent | Runs `kodi tickets list-ready`. | The ready `Pending` tickets, and the blocked ones with their blockers. |
| 3 | Agent | Runs `kodi tickets tree`. | Every not-done ticket down to its base; a `Done` dependency adds no edge. |
| 4 | Agent | Runs `kodi tickets list --all` or `kodi tickets get <key>`. | The `Done` column, or one ticket whatever its status. |

## 8. Interfaces with Other Modules

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| Spec engine (HLD-0003) | consumes | The readiness of the HLD's chain, before `create` and `subtask promote` (`src/providers/base.ts`, lines 438-447 and 646-647) |
| Human guard (HLD-0003) | consumes | Whether `--human` and `KODI_HUMAN=1` are both present (`src/human.ts`) |
| Board provider, `local` or `azure` (FDD-0006) | consumes | Where the status of a ticket and of its sub tasks is read and written |
| Project configuration (FDD-0003) | consumes | The provider, `sourceBranch` and `worktreesDir` |
| git | consumes | The slice branch, the worktree and the push, at the project root |
| "Pull requests" HLD | provides | The slice branch a pull request opens from, and the tickets it closes on `azure` |
| "kodi server, board and gallery" HLD | provides | The ticket files the read-only board shows |

## 9. Business Rules

| ID | Rule |
|---|---|
| BR-01 | A ticket is created only through `kodi tickets create`, under an HLD for which `kodi spec ready` passes (`src/providers/base.ts`, lines 438-447). |
| BR-02 | A ticket has no draft status: it is validated whole at creation and at every write (`src/providers/base.ts`, lines 185-219). |
| BR-03 | Sub tasks are numbered `ST-NN` in execution order; `subtask add` takes the next number (`src/providers/base.ts`, lines 600-606). |
| BR-04 | A promoted sub task names the ticket it became, that ticket is listed in the original's `depends_on`, and its status is that ticket's (`src/templates/ticket.ts`, lines 151-163; `src/providers/base.ts`, lines 631 and 686-690). |
| BR-05 | A ticket starts only when every ticket in `depends_on` is `Done`; the check runs before any branch is cut (`src/commands/tickets.ts`, lines 251-260). |
| BR-06 | A ticket moves to `To review` only when every sub task is `done` or promoted (`src/providers/base.ts`, lines 568-580). |
| BR-07 | Only a human moves a ticket to `Done`, with both `--human` and `KODI_HUMAN=1` (`src/commands/tickets.ts`, lines 451-458; ADR-0003). |
| BR-08 | One ticket, one branch: `slice/<key>`, the key in lower case; a second `start` reuses the branch, or the worktree when its folder exists (`src/git.ts`, lines 13-15, 178 and 191). |
| BR-09 | A new slice branch is based on `sourceBranch` when it is set, else on the current branch (`src/git.ts`, lines 166-169). |
| BR-10 | A worktree lives in `<worktreesDir>/slice-<key>`, relative to the project root; `worktreesDir` defaults to `.claude/worktrees` (`src/git.ts`, lines 100-103; `src/config.ts`, line 148). |
| BR-11 | The slice branch stays local unless `--push`; `--remote` names the remote, `origin` by default (`src/git.ts`, lines 6 and 171-175). |
| BR-12 | Every git command runs with `-C <project root>`, the directory holding `.claude/kodi-dev.yaml` (`src/git.ts`, lines 23-25). |
| BR-13 | `list`, `list-ready` and `tree` leave `Done` tickets out; `list --all` and `get` read them (`src/providers/base.ts`, lines 285-301; `src/commands/tickets.ts`, lines 185-200). |
| BR-14 | A dependency that is not in the open listing counts as satisfied (`src/providers/ready.ts`, lines 17-30). |
| BR-15 | Without `--yes`, remote board mutations and the git steps of `start` (the branch, the worktree and the push) are a dry run; on `local`, ticket file writes happen without `--yes` (`src/providers/index.ts`, lines 11-32; `src/commands/tickets.ts`, line 265; ADR-0009). |
| BR-16 | `link-pr` and `hand-off --pr` write the pull request as `azure.pr` in the ticket's front matter (`src/providers/base.ts`, lines 529-535). |

## 10. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| JSON draft | `name` | string | yes | At least 3 characters (`src/providers/base.ts`, line 70). |
| JSON draft | `derived_from` | list of IDs | yes | At least one ID, each an existing PRD or FDD (`src/providers/base.ts`, lines 72 and 366). |
| JSON draft | `related_adrs` | list of IDs | no | Each an existing ADR (`src/providers/base.ts`, lines 73 and 377). |
| JSON draft | `depends_on` | list of IDs | no | Each an existing ticket (`src/providers/base.ts`, lines 74 and 378). |
| JSON draft | `skeleton` | map | yes | One line per section of the ticket (`src/templates/ticket.ts`, lines 120-130). |
| JSON draft | `sections` | map | yes | The seven sections of the ticket body, validated whole (`src/templates/ticket.ts`, lines 88-117). |
| Ticket front matter | `id` | string | yes | `TASK-NNNN`, the next number, computed by the CLI (`src/templates/ticket.ts`, line 72; ADR-0005). |
| Ticket front matter | `status` | string | no | On `local` only: `Pending`, `In progress`, `To review` or `Done`; written `Pending` at creation (`src/templates/ticket.ts`, lines 32 and 49; `src/providers/base.ts`, line 477; ADR-0008). |
| Ticket front matter | `depends_on` | list of IDs | yes | Ticket IDs; may be empty (`src/templates/ticket.ts`, line 83). |
| Ticket front matter | `azure.pr` | string | no | Not empty; written by `link-pr` and `hand-off --pr` (`src/templates/ticket.ts`, lines 58-68). |
| Sub task row | `id` | string | yes | `ST-NN`, unique in the ticket (`src/templates/ticket.ts`, lines 100 and 145-150). |
| Sub task row | `subTask` | string | yes | Not empty (`src/providers/base.ts`, line 598). |
| Sub task row | `status` | string | no | On `local` only: `todo`, `in progress` or `done`, or the ticket it was promoted to (`src/templates/ticket.ts`, lines 34 and 51). |
| Sub task row | `notes` | string | no | Free text (`src/templates/ticket.ts`, line 104). |

## 11. User Interface

- N/A: the ticket commands are a CLI with no screen; what each command answers when it refuses is in Error Handling.

## 12. Error Handling

| Condition | System response | Message |
|---|---|---|
| Any refusal | Prints the reason on stderr and exits 1 (`src/commands/tickets.ts`, lines 23-32). | The reason, as in the rows below. |
| The draft cannot be read | Refuses. | `cannot read the draft <path>: <reason>` |
| The draft is not in the shape of a ticket | Refuses, listing each issue. | `the draft is not in the shape of a ticket:` then one line per issue |
| The HLD is not ready for tickets | Refuses `create`, listing each blocker. | `<HLD> is not ready for tickets:` then `- <ID>: <blocker>` |
| The ticket does not satisfy its type | Refuses the write, listing each issue. | `<key> is not a valid ticket:` then one line per issue |
| The ticket does not exist | Refuses. | `ticket <key> not found` |
| `amend` with neither a draft nor an iteration | Refuses. | `amend needs -f <draft> or --iteration` |
| An unknown ticket status | Refuses `set-status`. | `invalid status "<status>". One of: Pending, In progress, To review, Done` |
| `start` with a dependency not `Done` | Refuses before any branch is cut. | `<key> cannot start: it depends on <key> (<status>), and each must be Done first` |
| `To review` with a sub task still open | Refuses `hand-off` and `set-status`. | `<key> cannot move to To review: <ST-NN> (<status>) — every sub task must be done or promoted` |
| `Done` without both keys | Refuses. | `refused: Done is the human's sign-off on merge — a human runs it with --human and KODI_HUMAN=1.` |
| A sub task with no text | Refuses `subtask add`. | `a sub task needs its text` |
| An unknown sub task | Refuses. | `<key> has no sub task <ref>` |
| An unknown sub task status | Refuses `subtask set`. | `"<status>" is not a sub task status: todo, in progress, done` |
| `subtask set` on a promoted sub task | Refuses. | `<ST-NN> was promoted to <key>; its status is that ticket's` |
| `subtask promote` twice | Refuses. | `<ST-NN> was already promoted to <key>` |
| `subtask promote` under an HLD that is not ready | Refuses. | `<HLD> is not ready for tickets` |
| The project root is not inside a git repository | `start` refuses before any git step, on the dry run as well (`src/git.ts`, lines 35-46). | `<root> is not a git repository.` then how kodi finds the project root and the fix: run kodi from inside the repository, or move `.claude/kodi-dev.yaml` into it |

## 13. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Security | A move to `Done` requires both `--human` and `KODI_HUMAN=1`, so no single habit of an agent reaches it (`src/human.ts`; ADR-0003). |
| NFR-02 | Safety | A call without `--yes` changes nothing on a remote board, cuts no branch, adds no worktree and pushes nothing (`src/providers/index.ts`; `src/git.ts`, lines 147-203; ADR-0009). |
| NFR-03 | Performance | Listings stop at the `Done` column, the one column that only grows (`src/providers/base.ts`, line 292; `src/providers/ready.ts`). |
| NFR-04 | Usability | `start` says when the branch is local only, and names the directory when the project root is not inside a git repository (`src/commands/tickets.ts`, lines 279-283; `src/git.ts`, lines 39-44). |
| NFR-05 | Usability | Every refusal states what stands in its way, and exits non-zero (`src/commands/tickets.ts`, lines 23-32). |

## 14. Assumptions and Dependencies

### Assumptions

- The project root, the directory holding `.claude/kodi-dev.yaml`, is inside a git repository when a ticket starts.
- The human sets `KODI_HUMAN=1` in their own shell; an agent's session does not carry it (`src/human.ts`, lines 1-5).
- Agents create and move tickets only through `kodi tickets` (ADR-0002).

### Dependencies

| Dependency | Owner |
|---|---|
| PRD-0004: tickets and sub tasks | kodi |
| FDD-0001: document lifecycle, for `kodi spec ready` | kodi |
| FDD-0003: kodi-dev.yaml configuration | kodi |
| FDD-0006: Azure Boards mirroring and iterations | kodi |
| ADR-0002: the CLI is the only path to the board and PRs | kodi |
| ADR-0003: only a human approves | kodi |
| ADR-0005: one folder per HLD, global numbering, the CLI owns front matter | kodi |
| ADR-0006: everything derives from an approved HLD | kodi |
| ADR-0008: a ticket is a file; its status lives with the provider | kodi |
| ADR-0009: remote mutations are dry-run unless `--yes` | kodi |
| git | External |

## 15. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for the ticket lifecycle
    Container_Boundary(tickets, "kodi tickets") {
        Component(cmd, "Tickets command", "src/commands/tickets.ts", "Subcommands, the Done check, tree")
        Component(resolve, "Provider resolution", "src/providers/index.ts", "Picks the provider, dry run unless --yes")
        Component(base, "Provider base", "src/providers/base.ts", "Drafts, transitions, sub tasks, promotion")
        Component(ready, "Readiness", "src/providers/ready.ts", "Ready and blocked from the open listing")
        Component(gitc, "Slice git", "src/git.ts", "Branch, worktree, push at the project root")
    }
    Component_Ext(spec, "Spec readiness", "src/spec/chain.ts", "The check of kodi spec ready")
    Component_Ext(files, "Ticket files", "tickets/ in each HLD folder", "Content, and status on local")
    Rel(cmd, resolve, "Gets the provider")
    Rel(cmd, gitc, "Starts a slice")
    Rel(resolve, base, "Builds")
    Rel(base, ready, "Computes readiness")
    Rel(base, spec, "Checks the chain")
    Rel(base, files, "Reads and writes")
```

### Other Diagrams

```mermaid
stateDiagram-v2
    [*] --> Pending: create, chain ready
    Pending --> InProgress: start, every dependency Done
    InProgress --> ToReview: hand-off or set-status, every sub task done or promoted
    ToReview --> Done: human, --human and KODI_HUMAN=1
```

## 16. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
