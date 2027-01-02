---
id: FDD-0022
slug: ticket-lifecycle-slice-branches-and-listings
name: Ticket lifecycle, slice branches and listings
artifact: fdd
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2027-01-01 13:18 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2027-01-01 13:43 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0016
  - PRD-0010
related_adrs:
  - ADR-0002
  - ADR-0021
  - ADR-0005
  - ADR-0022
  - ADR-0008
  - ADR-0009
superseded_by:
supersedes:
  - FDD-0015
---

# Ticket lifecycle, slice branches and listings

## Skeleton

1. **Overview** — Ticket commands, with mandatory sub tasks that declare dependencies.
2. **Scope** — Ticket lifecycle on both providers, and sub task links.
3. **References** — PRD-0016, PRD-0010, neighbouring FDDs, binding ADRs.
4. **Actors** — Agent, session, human, board provider, readiness check, git.
5. **Functional Requirements** — Creation, sub tasks, dependencies, transitions, slice branch, listings.
6. **Functional Decomposition** — One function per command group, traced to requirements.
7. **Process Flows** — Create, split, start, run sub tasks, sign off, list.
8. **Interfaces with Other Modules** — Readiness, approval, provider, git, build, memory, board.
9. **Business Rules** — What each move needs; how dependencies are read.
10. **Data Requirements** — The JSON draft, the front matter, sub task rows.
11. **User Interface** — Done approval question; approver on the board ticket view.
12. **Error Handling** — Every refusal names its reason and exits non-zero.
13. **Non-Functional Requirements** — Approval token, dry run, open listings, old tickets readable.
14. **Assumptions and Dependencies** — Project root in a git repository; human answers.
15. **Diagrams** — Components, and the ticket statuses as a state machine.
16. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The ticket lifecycle common to both providers: `kodi tickets create` from a JSON draft, `amend` and `deps`, the mandatory sub tasks with their dependencies (`subtask add`, `set`, `list-ready`), the transitions and their checks, the approval check on `Done` and the approver on local tickets, the slice branch `start` cuts, the listings (`list`, `list-ready`, `tree`, `get`), and the pull request record (`link-pr`, `hand-off --pr`). |
| Purpose | Details the topics of PRD-0016 to the level of rules, flows, fields and refusals; replaces FDD-0015. The approval question and token are detailed in FDD-0024. |

## 2. Scope

### In Scope

- `kodi tickets create`: the JSON draft, the readiness check, whole validation, the ticket file.
- `kodi tickets amend` and `kodi tickets deps`.
- `kodi tickets subtask add`, `subtask set` and `subtask list-ready`.
- The dependencies between sub tasks: the column, its validation, readiness, and the old shape.
- The transitions `Pending → In progress → To review → Done`, and the check each one needs.
- `kodi tickets start`: the slice branch, the worktree, the push, the anchoring at the project root.
- `kodi tickets hand-off`, and `kodi tickets set-status <key> Done` run by the session after the human's `Approve` on the approval question.
- The approver and date on a local ticket moved to `Done`; Change it on the Done question.
- `kodi tickets list`, `list --all`, `list-ready`, `tree`, and `get` with its alias `show`.
- What `--yes` changes on each command.
- `kodi tickets link-pr` and `kodi tickets hand-off --pr`, which record a pull request on the ticket.
- On `azure`, the Predecessor links between the child Tasks of one ticket.

### Out of Scope

- The rest of the Azure DevOps side (Issues, Tasks, links between tickets, the WIQL filter, iterations): FDD-0006 holds it.
- Where the status of a ticket lives on each provider: ADR-0008 decides it.
- The approval question, the approval token, the store and the guards: FDD-0024 holds them.
- `kodi spec ready` itself, and which documents a new ticket may cite: FDD-0023 holds them; what `amend` accepts on an existing ticket is here (FR-42).
- How a ticket is split and its foundation planned: FDD-0025 holds it.
- The order of a build, its agents and its judging: FDD-0019 holds them.
- The worktrees and temporary branches of sub tasks, and how a worktree is prepared, the ticket's own included: FDD-0021 holds them.
- `kodi pr create` and the work-item link on a pull request: they belong to the "Pull requests" HLD.
- The board UI: FDD-0026 and the "kodi server, board and gallery" HLD hold it.
- The `kodi-dev.yaml` fields `worktreesDir` and `sourceBranch`, and their defaults as fields: FDD-0003 holds them.

## 3. References

| Reference | Description |
|---|---|
| HLD-0011 | The change this version comes from. |
| PRD-0016 | Tickets and sub tasks: the requirements this FDD details. |
| PRD-0010 | Approval by a mandatory question. |
| PRD-0005 | The Azure DevOps Boards side of the same commands. |
| FDD-0024 | The approval question, the approval token and its check, the approver fields. |
| FDD-0023 | The readiness check `kodi tickets create` runs, and the documents a ticket may cite. |
| FDD-0019 | The build that reads which sub tasks are ready and writes their status. |
| FDD-0020 | Task memory, deleted on `Done` and on start. |
| FDD-0021 | Sub task worktrees, cut from the slice branch, and the preparation of a worktree. |
| FDD-0003 | The `kodi-dev.yaml` fields `worktreesDir` and `sourceBranch`. |
| FDD-0006 | Azure Boards mirroring and iterations. |
| ADR-0002 | The CLI is the only path to the board and PRs. |
| ADR-0021 | Only a human approves, by answering the mandatory approval question; Done needs the approval token. |
| ADR-0005 | One folder per HLD and global numbering: tickets live in `tickets/` of their HLD folder. |
| ADR-0022 | Everything derives from an approved HLD: no ticket before the chain is ready. |
| ADR-0008 | A ticket is a file; its status lives with the provider. |
| ADR-0009 | Remote mutations are dry-run unless `--yes`. |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Agent | user | Creates tickets with their sub tasks, starts them, hands them off, and reads the listings. |
| Session | system | Asks which sub tasks are ready and alone writes their status; asks the human the Done question and, on `Approve`, runs `kodi tickets set-status <key> Done`. |
| Human | user | Decides the move from `To review` to `Done` by answering the approval question. |
| Board provider | system | `local` or `azure`, read from `.claude/kodi-dev.yaml`; holds the status of a ticket and of its sub tasks (ADR-0008). |
| Spec readiness check | system | The check of `kodi spec ready`, run before a ticket is created. |
| git | system | Cuts or reuses the slice branch, adds the worktree and pushes the branch; gives the approver of a local ticket. |

## 5. Functional Requirements

FR-09 of FDD-0015, `subtask promote`, is dropped; its number is not reused.

| ID | Requirement | Source |
|---|---|---|
| FR-01 | `kodi tickets create -f <draft.json> --hld <HLD>` is the only way to create a ticket; it runs the check of `kodi spec ready` first and refuses when the HLD is not ready (ADR-0022). | PRD-0016#FR-03 |
| FR-02 | The JSON draft has the ticket's shape: `name`, the PRDs and FDDs it derives from, the ADRs that bind it, its dependencies, a one-line skeleton per section and the sections. | PRD-0016#FR-04 |
| FR-03 | A ticket is always validated whole, at creation and at every write; a ticket has no draft status. What an old ticket is excused from is in FR-33, FR-38 and FR-40. | PRD-0016#FR-05 |
| FR-04 | The ticket body holds Description, Scope, Acceptance Criteria, Sub Tasks, Technical Notes, Diagrams and Open Questions, in that order. | PRD-0016#FR-06 |
| FR-05 | `kodi tickets amend <key> -f <draft.json>` replaces a ticket's content from a draft, keeping the status of each sub task that keeps its ID. | PRD-0016#FR-07 |
| FR-06 | `kodi tickets deps <key>` prints a ticket's dependencies on other tickets; `--add <key>`, repeatable, declares new ones. | PRD-0016#FR-08 |
| FR-07 | `kodi tickets subtask add <key> <text>` appends a sub task with the next `ST-NN` ID and the status `todo`; `--depends-on <ST-NN>`, repeatable, says what it depends on, and without it the sub task depends on nothing. | PRD-0016#FR-09 |
| FR-08 | `kodi tickets subtask set <key> <ST-NN> <status>` moves a sub task to `todo`, `in progress` or `done`; it refuses `in progress` while a sub task it depends on is not settled, and names each one missing. | PRD-0016#FR-10 |
| FR-10 | `Pending → In progress` needs every ticket in `depends_on` `Done`; `kodi tickets start` refuses before any branch is cut. | PRD-0016#FR-12 |
| FR-11 | `In progress → To review` needs every sub task `done`, or promoted in an old ticket; `kodi tickets hand-off` and `kodi tickets set-status` both check it. | PRD-0016#FR-13 |
| FR-12 | `To review → Done` needs a valid approval token for the ticket's ID and the action `done`; `kodi tickets set-status` runs the approval check of FDD-0024 (ADR-0021). | PRD-0016#FR-14 |
| FR-13 | `kodi tickets hand-off <key>` moves a ticket to `To review` and is the close on `local`; on `azure` the close is `kodi pr create`, in the "Pull requests" HLD. | PRD-0016#FR-15 |
| FR-14 | `kodi tickets start <key>` moves a ticket to `In progress` and, on `azure`, assigns it to the caller. | PRD-0016#FR-16 |
| FR-15 | `start` always cuts, or reuses when it exists, the branch `slice/<key>`, the key in lower case (`slice/task-0012`); one ticket, one branch, the only one published. | PRD-0016#FR-17 |
| FR-16 | A new slice branch is based on the current branch or, when `sourceBranch` is set, on that fixed ref every time (FDD-0003). | PRD-0016#FR-18 |
| FR-17 | With `--worktree`, `start` creates the branch as a separate worktree in `<worktreesDir>/slice-<key>`, `.claude/worktrees/slice-<key>` by default, instead of switching the current checkout, and prepares it with the links and commands of `kodi-dev.yaml`, as a sub task worktree (FDD-0021#FR-18). | PRD-0016#FR-19 |
| FR-18 | The slice branch is local only unless `--push`, which publishes it with `git push -u origin <branch>`, or `--remote <name>` for another remote; without `--push`, `start` says the branch must be pushed before `kodi pr create`. | PRD-0016#FR-20 |
| FR-19 | Every git command kodi runs is anchored at the project root, the directory holding `.claude/kodi-dev.yaml`, searched upward from the current directory, so `start` works from any subdirectory. | PRD-0016#FR-21 |
| FR-20 | When the project root is not inside a git repository, `start` says so and names the directory, on the dry run as well as the real one. | PRD-0016#FR-22 |
| FR-21 | `kodi tickets list` shows open tickets and says that `Done` tickets were not fetched; `--all` adds the `Done` column. | PRD-0016#FR-23 |
| FR-22 | `kodi tickets list-ready` prints the `Pending` tickets with no unmet dependency, then the blocked set with what blocks each. | PRD-0016#FR-24 |
| FR-23 | `kodi tickets tree` shows every not-done ticket down to its base, and drops `Done` nodes. | PRD-0016#FR-25 |
| FR-24 | `kodi tickets get <key>`, alias `show`, reads any ticket, `Done` or not, and never filters. | PRD-0016#FR-26 |
| FR-25 | A ticket dependency that has left the listing is treated as satisfied, by `list-ready` and by `tree`. | PRD-0016#FR-27 |
| FR-26 | Every mutating ticket command takes `--yes`; without it, remote board mutations and the git steps of `start` are a dry run; on `local`, the ticket file is written without `--yes` (ADR-0009). | PRD-0016#FR-28 |
| FR-27 | `kodi tickets link-pr <key> <pr>` and `kodi tickets hand-off <key> --pr <ref>` record the pull request on the ticket as `azure.pr` in its front matter. |  |
| FR-28 | On `local`, a move to `Done` writes `approved_by` and `approved_at` into the ticket's front matter (FDD-0024); on `azure` neither is written. | PRD-0016#FR-14 |
| FR-29 | Change it on the Done question keeps the ticket in `To review`; the session adds a sub task holding the human's note with `kodi tickets subtask add <key> "<note>" --yes`; kodi-build resumes from that sub task; no transition is added. | PRD-0010#FR-12 |
| FR-30 | `kodi tickets set-status` has no option and reads no environment variable that stands in for the approval token. | PRD-0010#FR-29 |
| FR-31 | The board ticket view shows `approved_by` and `approved_at` of a local ticket that has them; an Azure DevOps ticket shows none. | PRD-0010#FR-25, PRD-0010#NFR-04 |
| FR-32 | `create` and `amend -f` refuse a draft with no sub task. | PRD-0016#FR-29 |
| FR-33 | An existing ticket with no sub task can still be read, started, handed off and moved through its statuses. | PRD-0016#FR-30 |
| FR-34 | The sub task table has a "Depends on" column holding the IDs of the sub tasks each one depends on, separated by commas, or `none`. | PRD-0016#FR-31 |
| FR-35 | `create`, `amend -f` and `subtask add` refuse a dependency on a sub task that is not in the ticket; `create` and `amend -f` refuse any cycle, a sub task that depends on itself included. | PRD-0016#FR-32 |
| FR-36 | `kodi tickets subtask list-ready <key>` prints the sub tasks that are ready, then the ones that wait and what each waits on; `--json` prints the same as JSON. | PRD-0016#FR-33 |
| FR-37 | A `parallel:` prefix in the notes is kept as text and has no effect. | PRD-0016#FR-35 |
| FR-38 | A sub task table without "Depends on" is still read: each sub task counts as depending on the one in the row before it. | PRD-0016#FR-34 |
| FR-39 | `kodi tickets subtask promote` does not exist. | PRD-0016#FR-36 |
| FR-40 | A promoted sub task of an old ticket is still read and counts as settled. | PRD-0016#FR-36 |
| FR-41 | On `azure`, `create`, `amend -f` and `subtask add` make the Predecessor links between the child Tasks of the ticket equal to the table: missing ones are added and the others removed. | PRD-0016#FR-37 |
| FR-42 | `amend -f` accepts a `superseded` or `deprecated` document in `derived_from` or `related_adrs` when the ticket already cited it, with a warning that names its replacement when there is one; it refuses to add one the ticket did not cite. `create` refuses any. | PRD-0016#FR-04, PRD-0016#FR-07 |

## 6. Functional Decomposition

| Function | Description | Related requirements |
|---|---|---|
| Creation | Parses the draft, runs the readiness check, checks its links, validates the ticket whole and writes the file under the next `TASK-NNNN`. | FR-01, FR-02, FR-03, FR-04, FR-32 |
| Content | Replaces a ticket's content from a draft; reads or adds dependencies on tickets; keeps sources that left force, adds none. | FR-05, FR-06, FR-32, FR-42 |
| Sub tasks | Adds and moves sub tasks. | FR-07, FR-08, FR-37, FR-39 |
| Sub task dependencies | Validates them and computes which sub tasks are ready. | FR-34, FR-35, FR-36 |
| Old shape | Reads tickets with no sub task, no dependency column or a promoted sub task. | FR-33, FR-38, FR-40 |
| Sub task links | Keeps the Predecessor links of child Tasks equal to the table. | FR-41 |
| Transitions | Checks each move: dependencies before `In progress`, sub tasks before `To review`, the human's approval token for `Done`. | FR-10, FR-11, FR-12, FR-13, FR-14, FR-30 |
| Approver record | Writes the approver and date on a local ticket moved to `Done`; the board ticket view shows them. | FR-28, FR-31 |
| Change it | Keeps the ticket in `To review` with the human's note, for kodi-build. | FR-29 |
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
| 3 | CLI | Checks that each `derived_from` is a PRD or FDD a ticket may cite, each `related_adrs` an ADR and each `depends_on` an existing ticket; checks the sub tasks and their dependencies; validates the ticket whole. | Refused, listing each issue, when the ticket is not valid. |
| 4 | CLI | Takes the next `TASK-NNNN` and writes the file in `tickets/` of the HLD folder. | A new ticket in `Pending`; on `local`, the file holds `status: Pending`. |
| 5 | CLI | On `azure`, creates the child Tasks and links them as the table says. | Each dependency shows as a Predecessor link. |
| 6 | CLI | On a remote board without `--yes`, previews instead. | Nothing is created and no file is written. |

### Add a sub task

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Agent | Runs `kodi tickets subtask add <key> "<text>" --depends-on ST-02 --yes`. | A new row `ST-NN`, the next number, in `todo`, that depends on `ST-02`. |
| 2 | CLI | When the table is in the old shape, writes it in the new one. | Each earlier row depends on the row before it, so nothing changes in meaning. |
| 3 | CLI | On `azure`, creates the child Task and updates the links. | The links equal the table. |

### Start a ticket

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Agent | Runs `kodi tickets start <key> --yes`, with `--worktree` and `--push` when wanted. | The CLI reads the ticket and its dependencies. |
| 2 | CLI | Checks that every ticket in `depends_on` is `Done`. | Refused, naming each unmet dependency and its status; no branch is cut. |
| 3 | CLI | Checks that the project root is inside a git repository. | Refused, naming the directory, on the dry run as well. |
| 4 | CLI | Checks out `slice/<key>`, creating it from `sourceBranch` or the current branch when it does not exist; with `--worktree`, adds the worktree `<worktreesDir>/slice-<key>` instead. | The slice branch, in place or in its worktree. |
| 5 | CLI | With `--worktree`, prepares the worktree unless it is already prepared (FDD-0021). | On a failure, `start` stops here: the worktree stays, nothing is pushed and the ticket is not moved. |
| 6 | CLI | With `--push`, runs `git push -u origin <branch>`, or the remote `--remote` names. | The branch is published. |
| 7 | CLI | Moves the ticket to `In progress`; on `azure`, assigns it to the caller. | Prints the new status and the branch or the worktree; without `--push`, says the branch is local only. |
| 8 | CLI | Deletes the task memory of tickets that are `Done` (FDD-0020). | Each one is named. |

### Run the sub tasks

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Session | Runs `kodi tickets subtask list-ready <key>` in the ticket checkout. | The ready sub tasks, and what each of the others waits on. |
| 2 | Session | Runs `kodi tickets subtask set <key> <ST-NN> "in progress" --yes`. | Refused, naming each one missing, when a dependency is not settled. |
| 3 | Session | Once the sub task is on the ticket branch, runs `subtask set <key> <ST-NN> done --yes`. | The sub tasks that waited only on it are ready. |

### Hand off and sign off

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Agent | Runs `kodi tickets hand-off <key> --yes`, with `--pr <ref>` when a pull request exists. | The CLI checks that every sub task is settled. |
| 2 | CLI | Moves the ticket to `To review`; with `--pr`, records `azure.pr`. | The ticket waits for review. |
| 3 | Human | Answers `Approve` to the ticket's Done question; the session runs `kodi tickets set-status <key> Done`. | The CLI runs the approval check (FDD-0024); refused without a valid approval token. |
| 4 | CLI | Moves the ticket to `Done`; on `local`, writes the approver and the date; consumes the approval token; deletes the ticket's task memory (FDD-0020). | The ticket leaves every listing but `list --all` and `get`. |
| 5 | Human | Answers `Change it` instead, with a note. | The session runs `kodi tickets subtask add <key> "<note>" --yes`; the ticket stays in `To review` with an open sub task; kodi-build resumes from it. |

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
| Document lifecycle (FDD-0023) | consumes | The readiness of the HLD's chain before `create`, and which documents a ticket may cite |
| Approval check (FDD-0024) | consumes | Whether a valid approval token exists for the ticket and `done`; its consumption after the move |
| Board provider, `local` or `azure` (FDD-0006) | consumes | Where the status of a ticket and of its sub tasks is read and written |
| Board provider, `azure` | provides | The sub task dependencies, as Predecessor links between child Tasks |
| Project configuration (FDD-0003) | consumes | The provider, `sourceBranch` and `worktreesDir` |
| git | consumes | The slice branch, the worktree and the push, at the project root; the approver of a local ticket |
| Build orchestration (FDD-0019) | provides | The ready sub tasks; takes their status |
| Sub task worktrees (FDD-0021) | provides | The slice branch they are cut from, and whether a sub task may start |
| Sub task worktrees (FDD-0021) | consumes | The preparation of the ticket's own worktree |
| Task memory (FDD-0020) | provides | The start and the move to `Done`, when memories are deleted |
| "Pull requests" HLD | provides | The slice branch a pull request opens from, and the tickets it closes on `azure` |
| Board (FDD-0026, and the "kodi server, board and gallery" HLD) | provides | The ticket files the read-only board shows, each sub task with what it depends on; `approved_by` and `approved_at` of a local ticket, none for an Azure DevOps ticket |

## 9. Business Rules

| ID | Rule |
|---|---|
| BR-01 | A ticket is created only through `kodi tickets create`, under an HLD for which `kodi spec ready` passes. |
| BR-02 | A ticket has no draft status: it is validated whole at creation and at every write. |
| BR-03 | Sub tasks are numbered `ST-NN`; `subtask add` takes the next number. Their order comes from their dependencies, not from their numbers. |
| BR-04 | A promoted sub task, found only in an old ticket, names the ticket it became, that ticket is listed in the original's `depends_on`, and its status is that ticket's. |
| BR-05 | A ticket starts only when every ticket in `depends_on` is `Done`; the check runs before any branch is cut. |
| BR-06 | A ticket moves to `To review` only when every sub task is settled (BR-19). |
| BR-07 | Only the human moves a ticket to `Done`: the move needs a valid approval token written from the human's `Approve` on the Done question; the session runs the command (ADR-0021; FDD-0024). |
| BR-08 | One ticket, one branch: `slice/<key>`, the key in lower case; a second `start` reuses the branch, or the worktree when its folder exists. The temporary branches of its sub tasks are local (FDD-0021). |
| BR-09 | A new slice branch is based on `sourceBranch` when it is set, else on the current branch. |
| BR-10 | A worktree lives in `<worktreesDir>/slice-<key>`, relative to the project root; `worktreesDir` defaults to `.claude/worktrees`. |
| BR-11 | The slice branch stays local unless `--push`; `--remote` names the remote, `origin` by default. |
| BR-12 | Every git command runs with `-C <project root>`, the directory holding `.claude/kodi-dev.yaml`. |
| BR-13 | `list`, `list-ready` and `tree` leave `Done` tickets out; `list --all` and `get` read them. |
| BR-14 | A ticket dependency that is not in the open listing counts as satisfied. |
| BR-15 | Without `--yes`, remote board mutations and the git steps of `start` (the branch, the worktree with its preparation, and the push) are a dry run, which names the links and commands it would run; on `local`, ticket file writes happen without `--yes` (ADR-0009). |
| BR-16 | `link-pr` and `hand-off --pr` write the pull request as `azure.pr` in the ticket's front matter. |
| BR-17 | The approver and date are written only on a `local` ticket moved to `Done`; an `azure` ticket gets neither. |
| BR-18 | Change it on the Done question adds no transition: the ticket stays in `To review`, and the human's note becomes a new `todo` sub task; BR-06 binds only the move into `To review`, so the open sub task does not move the ticket. |
| BR-19 | A sub task is settled when it is `done`, or promoted in an old ticket. |
| BR-20 | A sub task is ready when it is `todo` and every sub task it depends on is settled. |
| BR-21 | A sub task depends only on sub tasks of its own ticket; the ticket's own `depends_on` is the place for other tickets. |
| BR-22 | Only `create` and `amend -f` demand a sub task. `deps --add`, `link-pr`, `amend --iteration`, `hand-off` and `set-status` are not content edits, so they still work on an old ticket with none. |
| BR-23 | A write that only changes a status, a link or an iteration keeps an old table as it is; `amend -f` and `subtask add` always write the new shape. |
| BR-24 | Changing what an existing sub task depends on is a content edit, made with `amend -f`; it never changes a status. |
| BR-25 | Moving a sub task back from `done` does not move the ones that depend on it. |
| BR-26 | Only Predecessor links between child Tasks of the same ticket are added or removed; any other link of those Tasks is left alone. A link changed by hand is put right at the next content edit. |
| BR-27 | An old table names no dependency, so it gets no Predecessor links until it is written in the new shape. |
| BR-28 | On `local`, the ticket file of a sub task worktree is a copy that may be behind: the status is read and written in the ticket checkout (ADR-0008; FDD-0021). |
| BR-29 | When the ticket's own worktree cannot be prepared, `start` keeps the branch and the worktree, pushes nothing and leaves the ticket's status as it was; the next `start --worktree` reuses them and prepares again. |
| BR-30 | A source that left force after a ticket cited it does not stop that ticket from being edited; "already cited" means in the ticket as it is before the edit, so a source that was taken out cannot be put back once it is out of force. An `amended` document is in force. |

## 10. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| JSON draft | `name` | string | yes | At least 3 characters. |
| JSON draft | `derived_from` | list of IDs | yes | At least one ID, each an existing PRD or FDD that a ticket may cite (FDD-0023) or, on `amend`, that it already cited (FR-42). |
| JSON draft | `related_adrs` | list of IDs | no | Each an existing ADR that a ticket may cite (FDD-0023) or, on `amend`, that it already cited (FR-42). |
| JSON draft | `depends_on` | list of IDs | no | Each an existing ticket. |
| JSON draft | `skeleton` | map | yes | One line per section of the ticket. |
| JSON draft | `sections` | map | yes | The seven sections of the ticket body, validated whole; at least one sub task row. |
| Ticket front matter | `id` | string | yes | `TASK-NNNN`, the next number, computed by the CLI (ADR-0005). |
| Ticket front matter | `status` | string | no | On `local` only: `Pending`, `In progress`, `To review` or `Done`; written `Pending` at creation (ADR-0008). |
| Ticket front matter | `depends_on` | list of IDs | yes | Ticket IDs; may be empty. |
| Ticket front matter | `azure.pr` | string | no | Not empty; written by `link-pr` and `hand-off --pr`. |
| Ticket front matter | `approved_by` | string | no | On `local` only, when `Done`: `Full Name <email>` from `git config` (FDD-0024). |
| Ticket front matter | `approved_at` | string | no | On `local` only, when `Done`: `YYYY-MM-DD HH:MM (UTC±HH:MM)` (FDD-0024). |
| Sub task row | `id` | string | yes | `ST-NN`, unique in the ticket. |
| Sub task row | `subTask` | string | yes | Not empty. |
| Sub task row | `dependsOn` | list of IDs | yes | Sub tasks of the same ticket, no cycle; an empty list is written `none`. Absent only in an old table (FR-38). |
| Sub task row | `status` | string | no | On `local` only: `todo`, `in progress` or `done`, or, in an old ticket, the ticket it was promoted to. |
| Sub task row | `notes` | string | no | Free text. |

- Example: the table of a ticket whose first sub task is its foundation, on `local`.

```markdown
| ID | Sub task | Depends on | Status | Notes |
|---|---|---|---|---|
| ST-01 | Contracts and stubs of the importer | none | done | |
| ST-02 | Read the file | ST-01 | in progress | |
| ST-03 | Show the progress | ST-01 | todo | |
| ST-04 | Import from the page | ST-02, ST-03 | todo | |
```

## 11. User Interface

| Screen | Element | Behavior |
|---|---|---|
| Claude Code session | Approval question (done) | As FDD-0024 defines; Change it adds a sub task holding the note. |
| Board ticket view | Approver | Shows `approved_by` and `approved_at` of a local ticket (FR-31). |
| Terminal | `subtask list-ready` | The ready sub tasks, one per line, then `waiting:` and one line per other `todo` sub task with what it waits on and its status. |

### Design References

| Reference | Link |
|---|---|
| None | N/A: a CLI with no mockup. |

## 12. Error Handling

| Condition | System response | Message |
|---|---|---|
| Any refusal | Prints the reason on stderr and exits 1. | The reason, as in the rows below. |
| The draft cannot be read | Refuses. | `cannot read the draft <path>: <reason>` |
| The draft is not in the shape of a ticket, a sub task without `dependsOn` included | Refuses, listing each issue. | `the draft is not in the shape of a ticket:` then one line per issue |
| The HLD is not ready for tickets | Refuses `create`, listing each blocker. | `<HLD> is not ready for tickets:` then `- <ID>: <blocker>` |
| `create` cites a document a ticket may not cite | Refuses, as FDD-0023 states. | As FDD-0023 states |
| `amend -f` adds a source out of force | Refuses; the ticket is unchanged. | `<key> cannot add <ID>: it is superseded by <ID>`, or `<key> cannot add <ID>: it is deprecated` |
| `amend -f` keeps a source out of force | Writes the ticket and warns on stderr; exits 0. | `warning: <key> cites <ID>, superseded by <ID>`, or `warning: <key> cites <ID>, which is deprecated` |
| The ticket does not satisfy its type | Refuses the write, listing each issue. | `<key> is not a valid ticket:` then one line per issue |
| The draft has no sub task | Refuses `create` and `amend -f`. | `a ticket needs at least one sub task` |
| A dependency on an unknown sub task | Refuses. | `<ST-NN> depends on <ST-NN>, which is not a sub task of this ticket` |
| A cycle between sub tasks | Refuses. | `sub tasks depend on each other in a cycle: ST-02 → ST-03 → ST-02` |
| The ticket does not exist | Refuses. | `ticket <key> not found` |
| `amend` with neither a draft nor an iteration | Refuses. | `amend needs -f <draft> or --iteration` |
| An unknown ticket status | Refuses `set-status`. | `invalid status "<status>". One of: Pending, In progress, To review, Done` |
| `start` with a dependency not `Done` | Refuses before any branch is cut. | `<key> cannot start: it depends on <key> (<status>), and each must be Done first` |
| `start --worktree` cannot prepare the worktree | Stops before the push and the move; keeps the worktree. | `cannot prepare <key>: <reason>`, with the reason FDD-0021 states |
| `To review` with a sub task still open | Refuses `hand-off` and `set-status`. | `<key> cannot move to To review: <ST-NN> (<status>) — every sub task must be done` |
| `Done` without a valid approval token | Refuses, as FDD-0024 states for a missing, expired or mismatched approval token. | `refused: Done is the human's sign-off on merge — <key> needs the human's "Approve" on the approval question (done). Ask it, then run this command again.` |
| A sub task with no text | Refuses `subtask add`. | `a sub task needs its text` |
| An unknown sub task | Refuses. | `<key> has no sub task <ref>` |
| An unknown sub task status | Refuses `subtask set`. | `"<status>" is not a sub task status: todo, in progress, done` |
| `in progress` with a dependency not settled | Refuses `subtask set`. | `<ST-NN> cannot start: it depends on <ST-NN> (<status>), and each must be done first` |
| `subtask set` on a promoted sub task | Refuses. | `<ST-NN> was promoted to <key>; its status is that ticket's` |
| `subtask promote` | Refuses as an unknown command. | `error: unknown command 'promote'` |
| A ticket write from a sub task worktree | Refuses, as FDD-0021 states. | As FDD-0021 states |
| A Predecessor link cannot be written | Keeps the ticket, names the link and exits 1; the next content edit tries again. | `<key> was written, but <ST-NN> → <ST-NN> could not be linked: <reason>` |
| The project root is not inside a git repository | `start` refuses before any git step, on the dry run as well. | `<root> is not a git repository.` then how kodi finds the project root and the fix: run kodi from inside the repository, or move `.claude/kodi-dev.yaml` into it |

## 13. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Security | A move to `Done` requires a valid approval token written from the human's answer to the approval question, so no habit of an agent reaches it (ADR-0021; FDD-0024). |
| NFR-02 | Safety | A call without `--yes` changes nothing on a remote board, cuts no branch, adds and prepares no worktree and pushes nothing (ADR-0009). |
| NFR-03 | Performance | Listings stop at the `Done` column, the one column that only grows. |
| NFR-04 | Usability | `start` says when the branch is local only, and names the directory when the project root is not inside a git repository. |
| NFR-05 | Usability | Every refusal states what stands in its way, and exits non-zero. |
| NFR-06 | Compatibility | No existing ticket becomes unreadable: no sub task, the old table and a promoted sub task are accepted on read (PRD-0016#NFR-05). |
| NFR-07 | Usability | The release notes announce that `subtask promote` is removed and that `parallel:` has no effect (PRD-0016#NFR-06). |

## 14. Assumptions and Dependencies

### Assumptions

- The project root, the directory holding `.claude/kodi-dev.yaml`, is inside a git repository when a ticket starts.
- The human decides `Done` by answering the approval question in the session; the approval hooks are wired (`kodi init`, `kodi upgrade`).
- Agents create and move tickets only through `kodi tickets` (ADR-0002).

### Dependencies

| Dependency | Owner |
|---|---|
| PRD-0016: tickets and sub tasks | kodi |
| PRD-0010: approval by a mandatory question | kodi |
| FDD-0024: approval question, token and guards | kodi |
| FDD-0023: document lifecycle, for `kodi spec ready` | kodi |
| FDD-0020: task memory | kodi |
| FDD-0003: kodi-dev.yaml configuration | kodi |
| FDD-0006: Azure Boards mirroring and iterations | kodi |
| ADR-0002: the CLI is the only path to the board and PRs | kodi |
| ADR-0021: approval by a mandatory question | kodi |
| ADR-0005: one folder per HLD, global numbering, the CLI owns front matter | kodi |
| ADR-0022: everything derives from an approved HLD | kodi |
| ADR-0008: a ticket is a file; its status lives with the provider | kodi |
| ADR-0009: remote mutations are dry-run unless `--yes` | kodi |
| git | External |
| Azure DevOps Boards | External |

## 15. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for the ticket lifecycle
    Container_Boundary(tickets, "kodi tickets") {
        Component(cmd, "Tickets command", "src/commands/tickets.ts", "Subcommands, the Done check, tree")
        Component(resolve, "Provider resolution", "src/providers/index.ts", "Picks the provider, dry run unless --yes")
        Component(base, "Provider base", "src/providers/base.ts", "Drafts, transitions, sub tasks and their dependencies")
        Component(ready, "Readiness", "src/providers/ready.ts", "Ready and blocked from the open listing")
        Component(parse, "Ticket table", "src/templates/parse.ts", "Reads the new and the old sub task table")
        Component(gitc, "Slice git", "src/git.ts", "Branch, worktree, push at the project root")
    }
    Component_Ext(approval, "Approval check", "src/approval.ts", "Approval token for Done")
    Component_Ext(spec, "Spec readiness", "src/spec/chain.ts", "The check of kodi spec ready")
    Component_Ext(memory, "Task memory", "node:sqlite", "Deleted on Done and on start")
    Component_Ext(files, "Ticket files", "tickets/ in each HLD folder", "Content, and status and approver on local")
    Component_Ext(azure, "Azure DevOps Boards", "az", "Status, and Predecessor links between Tasks")
    Rel(cmd, resolve, "Gets the provider")
    Rel(cmd, gitc, "Starts a slice")
    Rel(cmd, approval, "Checks and consumes on Done")
    Rel(cmd, memory, "Cleans up")
    Rel(resolve, base, "Builds")
    Rel(base, ready, "Computes readiness")
    Rel(base, parse, "Reads the table")
    Rel(base, spec, "Checks the chain")
    Rel(base, files, "Reads and writes")
    Rel(base, azure, "Mirrors status and sub task dependencies")
```

### Other Diagrams

```mermaid
stateDiagram-v2
    [*] --> Pending: create, chain ready, at least one sub task
    Pending --> InProgress: start, every dependency Done
    InProgress --> ToReview: hand-off or set-status, every sub task settled
    ToReview --> ToReview: human answers Change it, note added as a sub task
    ToReview --> Done: human answers Approve, approval token valid
```

## 16. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
