---
id: TASK-0006
slug: mandatory-sub-tasks-with-their-own-dependencies
name: Mandatory sub tasks with their own dependencies
artifact: ticket
type: task
status: Done
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2027-01-01 13:55 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2027-01-01 20:29 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0016
  - PRD-0015
  - PRD-0017
  - PRD-0019
  - FDD-0022
  - FDD-0025
  - FDD-0026
related_adrs:
  - ADR-0008
  - ADR-0009
  - ADR-0005
  - ADR-0022
  - ADR-0011
  - ADR-0002
  - ADR-0012
  - ADR-0018
  - ADR-0004
depends_on:
  - TASK-0005
---

# Mandatory sub tasks with their own dependencies

## Skeleton

1. **Description** — Every ticket has sub tasks, with explicit dependencies
2. **Scope** — Table, readiness, Azure links, promotion removed, planning, board timeline
3. **Acceptance Criteria** — Ticket, planning and sheet requirements, then scoped checks
4. **Sub Tasks** — Table, validation, commands, Azure, board, skills, tests
5. **Technical Notes** — Extend the ticket layout, file provider and timeline
6. **Diagrams** — None
7. **Open Questions** — None

## 1. Description

| Item | Description |
|---|---|
| What | The sub task table gains a "Depends on" column. kodi refuses a new or edited ticket with no sub task, an unknown dependency and a cycle, tells which sub tasks are ready with `kodi tickets subtask list-ready`, and refuses to start one whose dependencies are not settled. `kodi tickets subtask promote` is removed and `parallel:` loses its effect, while old tickets stay readable. Azure DevOps mirrors the dependencies as Predecessor links between child Tasks. `/kodi-tasks` plans the foundation, the dependencies and the stubs, and the board's timeline draws order and parallel work from them. |
| Why | Parallel sub tasks need dependencies the CLI can read and trust; today they are only hinted by a prefix in the notes, and a ticket with no sub task is accepted (HLD-0011 §2, the owner's first story). |

## 2. Scope

### In Scope

- The Depends on column in the sub task table, and the old table read as sequential
- A ticket with no sub task refused on create and on amend -f; an existing one still usable
- Validation of dependencies and cycles, readiness, subtask list-ready, subtask add --depends-on, and the refusal of in progress
- Removal of subtask promote; an old promoted sub task still read and settled
- Predecessor links between the child Tasks of a ticket on azure
- tasks-writer and /kodi-tasks: mandatory sub tasks, dependencies, foundation, stubs, overlap, and the check of the drafts
- The board's timeline, card segments and parallel tag, from the dependencies
- The smallest edit of kodi-build and the kodi-cli references that removes promote and parallel:
- The lines of the next CHANGELOG entry about tickets, the two breaks included

### Out of Scope

- Building sub tasks in parallel, the judge, task memory and sub task worktrees (last ticket)
- Preparing the ticket's own worktree on start --worktree (last ticket)
- Splitting or promoting a sub task during a build
- New statuses for tickets or sub tasks
- Rewriting the sub task table of existing tickets
- Changing anything from the board
- Running kodi upgrade, in this repository or any other: the human runs it, and agents are denied it

## 3. Acceptance Criteria

| # | Criterion |
|---|---|
| 1 | PRD-0016#FR-01: A ticket is the smallest verifiable piece of work: ID `TASK-NNNN`, type `task`, statuses `Pending`, `In progress`, `To review` and `Done`. |
| 2 | PRD-0016#FR-02: A ticket is always a file in the tickets folder of its HLD, whatever the provider (ADR-0005, ADR-0008). |
| 3 | PRD-0016#FR-03: `kodi tickets create -f <draft.json> --hld <HLD>` is the only way to create a ticket; it runs the check of `kodi spec ready` first and refuses when the HLD is not ready (ADR-0022). |
| 4 | PRD-0016#FR-04: The JSON draft has the ticket's shape: name, the PRDs and FDDs it derives from, the ADRs that bind it, its dependencies, a one-line skeleton and the sections; which documents it may cite is in PRD-0018#FR-32. |
| 5 | PRD-0016#FR-05: A draft is always validated whole; a ticket has no draft status. |
| 6 | PRD-0016#FR-06: The ticket body holds Description, Scope, Acceptance Criteria, Sub Tasks, Technical Notes, Diagrams and Open Questions. |
| 7 | PRD-0016#FR-07: `kodi tickets amend` replaces a ticket's content from a draft. |
| 8 | PRD-0016#FR-08: `kodi tickets deps` reads a ticket's dependencies on other tickets, and declares new ones with `--add`. |
| 9 | PRD-0016#FR-09: Work is split into sub tasks inside one ticket, numbered `ST-NN`; `subtask add` adds one, with what it depends on. Their order comes from their dependencies, not from their numbers. |
| 10 | PRD-0016#FR-10: `subtask set` moves a sub task to `todo`, `in progress` or `done`; it refuses `in progress` while a sub task it depends on is not `done` (or promoted, in an old ticket), and names the missing one. |
| 11 | PRD-0016#FR-12: `Pending → In progress` needs every ticket in `depends_on` `Done`; `kodi tickets start` refuses before any branch is cut. |
| 12 | PRD-0016#FR-13: `In progress → To review` needs every sub task `done`, or promoted in an old ticket; `kodi tickets hand-off` and `kodi tickets set-status` both check it. |
| 13 | PRD-0016#FR-14: `To review → Done` needs the human: a valid approval token minted from the human's Approve on the mandatory approval question; the session runs the command; on a local ticket the approver and date are recorded, on an Azure DevOps ticket they are not (PRD-0010; ADR-0021). |
| 14 | PRD-0016#FR-15: `kodi tickets hand-off` moves a ticket to `To review` and is the close on `local`; on `azure` the close is `kodi pr create`, in the "Pull requests" HLD. |
| 15 | PRD-0016#FR-16: `kodi tickets start` moves a ticket to `In progress` and, on `azure`, assigns it to you. |
| 16 | PRD-0016#FR-17: `start` always cuts or reuses a `slice/<key>` branch, the key in lower case (`slice/task-0012`); one ticket, one branch, which is the only one published. The temporary branches of its sub tasks are local and belong to PRD-0015. |
| 17 | PRD-0016#FR-18: The slice branch is based on the current branch or, when `sourceBranch` is set, on that fixed ref every time (FDD-0003). |
| 18 | PRD-0016#FR-19: With `--worktree`, `start` creates the branch as a separate worktree under `worktreesDir`, in a folder named `slice-<key>`, instead of switching the current checkout (FDD-0003). |
| 19 | PRD-0016#FR-20: The slice branch is local only unless `--push`, which publishes it with `git push -u origin <branch>`, or `--remote <name>` for another remote; without it, `start` says the branch must be pushed before a pull request opens. |
| 20 | PRD-0016#FR-21: Every git command kodi runs is anchored at the project root, the directory holding the kodi configuration, so `start` works from any subdirectory. |
| 21 | PRD-0016#FR-22: When the project root is not inside a git repository, `start` says so and names the directory, on the dry run as well as the real one. |
| 22 | PRD-0016#FR-23: `kodi tickets list` shows open tickets; `--all` adds the `Done` column. |
| 23 | PRD-0016#FR-24: `kodi tickets list-ready` gives dependency-aware readiness and the blocked set of tickets. |
| 24 | PRD-0016#FR-25: `kodi tickets tree` shows not-done tickets down to their base and drops `Done` nodes. |
| 25 | PRD-0016#FR-26: `kodi tickets get`, alias `show`, reads any ticket, `Done` or not, and never filters. |
| 26 | PRD-0016#FR-27: A ticket dependency that has left the listing is treated as satisfied. |
| 27 | PRD-0016#FR-28: Every mutating ticket command takes `--yes`; without it, remote mutations and the git steps of `start` are a dry run (ADR-0009). |
| 28 | PRD-0016#FR-29: A ticket with no sub task is refused when it is created and when its content is edited. |
| 29 | PRD-0016#FR-30: An existing ticket with no sub task can still be read, started and moved through its statuses. |
| 30 | PRD-0016#FR-31: The sub task table has a "Depends on" column that lists the sub tasks of the same ticket each one depends on; a sub task that depends on nothing says so. |
| 31 | PRD-0016#FR-32: kodi refuses a sub task dependency that names a sub task not in the ticket, and any cycle between sub tasks, one that depends on itself included. |
| 32 | PRD-0016#FR-33: kodi tells which sub tasks of a ticket are ready: not started, with every sub task they depend on `done` (or promoted, in an old ticket). |
| 33 | PRD-0016#FR-34: A sub task table in the old shape, without "Depends on", is still read: its sub tasks count as sequential, in table order. |
| 34 | PRD-0016#FR-35: A `parallel:` prefix in the notes of a sub task has no effect. |
| 35 | PRD-0016#FR-36: `kodi tickets subtask promote` no longer exists; an old ticket with a promoted sub task stays readable, and that sub task counts as settled. |
| 36 | PRD-0016#FR-37: On `azure`, each sub task dependency is a Predecessor link between the two child Tasks, kept equal to the table: added, changed and removed with it. |
| 37 | PRD-0016#NFR-01: Listings stop at the `Done` column, the one column that only grows. |
| 38 | PRD-0016#NFR-02: A move to `Done` requires a valid approval token minted from the human's answer to the mandatory approval question, so no habit of an agent reaches it (PRD-0010; ADR-0021). |
| 39 | PRD-0016#NFR-03: A mistaken call without `--yes` changes nothing remote and cuts no branch (ADR-0009). |
| 40 | PRD-0016#NFR-04: `start` says when the branch is local only, and names the directory when the project root is not inside a git repository. |
| 41 | PRD-0016#NFR-05: No existing ticket becomes unreadable: no sub task, the old table and a promoted sub task are all accepted on read. |
| 42 | PRD-0016#NFR-06: The release notes announce that `subtask promote` is removed and that `parallel:` has no effect. |
| 43 | PRD-0015#FR-06: When other sub tasks need common contracts, `/kodi-tasks` plans `ST-01` as the foundation: stubs, contracts and common files such as indexes and routes; the sub tasks that need it depend on it; a ticket with a single sub task has none. |
| 44 | PRD-0015#FR-07: A stub is allowed only in the foundation, and only when another sub task of the same ticket fills it; the plan names that sub task. |
| 45 | PRD-0015#FR-08: Sub tasks that touch the same region of the code get a dependency between them when the ticket is planned. |
| 46 | PRD-0017#FR-12: `/kodi-tasks <HLD-ID>` spawns `tasks-writer` and outputs as few tickets as the work allows, each with at least one sub task and the dependencies between them; it alone decides what is a sub task and what is a ticket of its own; it creates them on the board only after the human approves the ticket table. |
| 47 | PRD-0019#FR-01: Opening a card shows the ticket in a side sheet that covers 80% of the page width, with a main column and a side panel. |
| 48 | PRD-0019#FR-02: The main column shows, in this order: What / Why, Sub tasks, Acceptance criteria, Scope (in and out), Technical notes. |
| 49 | PRD-0019#FR-03: The side panel shows, in this order: Approver, Planning, Depends on, Needed by, Derived from, Related ADRs, Pull request, Work item, Iteration. |
| 50 | PRD-0019#FR-04: The side panel stays visible while the main column scrolls; when taller than the sheet, it scrolls on its own. |
| 51 | PRD-0019#FR-05: A section or side panel group with no value is not drawn: no "None", no empty heading. |
| 52 | PRD-0019#FR-06: A ticket's Diagrams and Open questions sections are not drawn. |
| 53 | PRD-0019#FR-07: Under the title, a front matter table shows slug, author and created; always open, with no header. |
| 54 | PRD-0019#FR-08: The front matter table shows no other key (not id, name, artifact, type, status, derived from, related ADRs, depends on, open questions). |
| 55 | PRD-0019#FR-09: A front matter key the ticket does not carry is not drawn, on any provider. |
| 56 | PRD-0019#FR-10: The approver and approval date show at the top of the side panel for a local ticket that has them; an Azure DevOps ticket shows none (keeps FDD-0015#FR-31, PRD-0010#FR-25, PRD-0010#NFR-04). |
| 57 | PRD-0019#FR-11: The pull request is a link only when it is an http(s) URL; otherwise plain text. |
| 58 | PRD-0019#FR-13: A document ID known to the project, in the side panel or anywhere in the ticket's text (What / Why, scope, acceptance criteria, technical notes, sub task notes), opens that document in a document sheet over the ticket. |
| 59 | PRD-0019#FR-14: A requirement reference (a document ID with a requirement ID) opens its document at the top. |
| 60 | PRD-0019#FR-15: Closing the document sheet returns to the ticket sheet as it was. |
| 61 | PRD-0019#FR-16: A ticket ID on the board, in the side panel, a sub task or the ticket's text, shows its status and opens that ticket in the same sheet. |
| 62 | PRD-0019#FR-17: An ID not in the project, or a ticket ID not on the board, stays plain text, never a dead link. |
| 63 | PRD-0019#FR-18: Ticket IDs are links only in the ticket sheet; the Documents page does not link them. |
| 64 | PRD-0019#FR-19: In the ticket's text, bold and code are drawn; no other Markdown. |
| 65 | PRD-0019#FR-20: The open ticket, and the document open over it, are kept in the page URL. |
| 66 | PRD-0019#FR-21: Each open, each step to another ticket or document, and each close is one browser history entry; Back and Forward walk them. |
| 67 | PRD-0019#FR-22: A reload or a pasted URL reopens the same ticket, and the same document over it. |
| 68 | PRD-0019#FR-23: A ticket in the URL that is not on the board opens nothing; it is dropped from the URL without a history entry. |
| 69 | PRD-0019#FR-24: A document that cannot be read shows the existing document error in the document sheet. |
| 70 | PRD-0019#FR-25: Sub tasks show as a vertical timeline, each after the sub tasks it depends on and in table order otherwise, one marker per sub task showing todo, in progress, done or promoted. |
| 71 | PRD-0019#FR-26: The timeline shows how many sub tasks are settled (done or promoted) out of the total, and fills up to what is settled. |
| 72 | PRD-0019#FR-27: A sub task is marked parallel when the ticket has another sub task that neither depends on it nor is one it depends on, directly or through others; a "parallel:" prefix in a note has no meaning, and a ticket in the old shape marks none. |
| 73 | PRD-0019#FR-28: A promoted sub task of an old ticket shows the ticket it was promoted to, as a ticket link. |
| 74 | PRD-0019#FR-29: A sub task with notes shows a one-line preview and opens the whole note in place; one without notes does not open. |
| 75 | PRD-0019#FR-30: The card keeps showing the progress of settled sub tasks, one segment per sub task, with settled of total (keeps PRD-0008#FR-04). |
| 76 | PRD-0019#FR-31: A card whose dependency on the board is not Done shows a red "Blocked by" badge naming it with its status; two or more show the count, with the keys in a tooltip. |
| 77 | PRD-0019#FR-32: A card whose dependencies are all Done shows a neutral "after" badge with a check; a dependency not on the board shows a neutral "after", never red; no dependency, no badge. |
| 78 | PRD-0019#FR-33: While a ticket is blocked, its sheet shows a red banner under the title, each blocking dependency a ticket link. |
| 79 | PRD-0019#FR-34: Needed by lists the tickets on the board that depend on this one. |
| 80 | PRD-0019#FR-35: The open sheet follows live changes in place, without closing or scrolling (keeps PRD-0008#FR-06). |
| 81 | PRD-0019#FR-37: Each sub task in the timeline names the sub tasks it depends on; one that depends on nothing names none. |
| 82 | PRD-0019#NFR-01: The board stays read-only: nothing in the sheet or on the card changes a ticket, a document or an artifact (keeps PRD-0008#FR-08, PRD-0008#NFR-01, ADR-0002, ADR-0012). |
| 83 | PRD-0019#NFR-02: "Blocked" is derived for display only; tickets keep four statuses and the board four columns. |
| 84 | PRD-0019#NFR-03: The card stays one click target; its badge is not a separate control. |
| 85 | PRD-0019#NFR-04: Focus moves into a sheet when it opens and back when it closes; Escape and close act on the top sheet only. |
| 86 | PRD-0019#NFR-05: Timeline rows with notes open by click or Enter. |
| 87 | PRD-0019#NFR-06: The ticket sheet's URL follows the same history rules as the document sheet on Documents. |
| 88 | PRD-0019#NFR-07: The ticket data of the board carries only the ID, name and status of each cited document, and three front matter keys per ticket; no document body and no other document field (ADR-0018). |
| 89 | PRD-0019#NFR-08: On a phone the sheet is full screen with the side panel above the content; light and dark themes both drawn as designed. |
| 90 | FDD-0022#FR-01: `kodi tickets create -f <draft.json> --hld <HLD>` is the only way to create a ticket; it runs the check of `kodi spec ready` first and refuses when the HLD is not ready (ADR-0022). |
| 91 | FDD-0022#FR-02: The JSON draft has the ticket's shape: `name`, the PRDs and FDDs it derives from, the ADRs that bind it, its dependencies, a one-line skeleton per section and the sections. |
| 92 | FDD-0022#FR-03: A ticket is always validated whole, at creation and at every write; a ticket has no draft status. What an old ticket is excused from is in FR-33, FR-38 and FR-40. |
| 93 | FDD-0022#FR-04: The ticket body holds Description, Scope, Acceptance Criteria, Sub Tasks, Technical Notes, Diagrams and Open Questions, in that order. |
| 94 | FDD-0022#FR-05: `kodi tickets amend <key> -f <draft.json>` replaces a ticket's content from a draft, keeping the status of each sub task that keeps its ID. |
| 95 | FDD-0022#FR-06: `kodi tickets deps <key>` prints a ticket's dependencies on other tickets; `--add <key>`, repeatable, declares new ones. |
| 96 | FDD-0022#FR-07: `kodi tickets subtask add <key> <text>` appends a sub task with the next `ST-NN` ID and the status `todo`; `--depends-on <ST-NN>`, repeatable, says what it depends on, and without it the sub task depends on nothing. |
| 97 | FDD-0022#FR-08: `kodi tickets subtask set <key> <ST-NN> <status>` moves a sub task to `todo`, `in progress` or `done`; it refuses `in progress` while a sub task it depends on is not settled, and names each one missing. |
| 98 | FDD-0022#FR-10: `Pending → In progress` needs every ticket in `depends_on` `Done`; `kodi tickets start` refuses before any branch is cut. |
| 99 | FDD-0022#FR-11: `In progress → To review` needs every sub task `done`, or promoted in an old ticket; `kodi tickets hand-off` and `kodi tickets set-status` both check it. |
| 100 | FDD-0022#FR-12: `To review → Done` needs a valid approval token for the ticket's ID and the action `done`; `kodi tickets set-status` runs the approval check of FDD-0024 (ADR-0021). |
| 101 | FDD-0022#FR-13: `kodi tickets hand-off <key>` moves a ticket to `To review` and is the close on `local`; on `azure` the close is `kodi pr create`, in the "Pull requests" HLD. |
| 102 | FDD-0022#FR-14: `kodi tickets start <key>` moves a ticket to `In progress` and, on `azure`, assigns it to the caller. |
| 103 | FDD-0022#FR-15: `start` always cuts, or reuses when it exists, the branch `slice/<key>`, the key in lower case (`slice/task-0012`); one ticket, one branch, the only one published. |
| 104 | FDD-0022#FR-16: A new slice branch is based on the current branch or, when `sourceBranch` is set, on that fixed ref every time (FDD-0003). |
| 105 | FDD-0022#FR-18: The slice branch is local only unless `--push`, which publishes it with `git push -u origin <branch>`, or `--remote <name>` for another remote; without `--push`, `start` says the branch must be pushed before `kodi pr create`. |
| 106 | FDD-0022#FR-19: Every git command kodi runs is anchored at the project root, the directory holding `.claude/kodi-dev.yaml`, searched upward from the current directory, so `start` works from any subdirectory. |
| 107 | FDD-0022#FR-20: When the project root is not inside a git repository, `start` says so and names the directory, on the dry run as well as the real one. |
| 108 | FDD-0022#FR-21: `kodi tickets list` shows open tickets and says that `Done` tickets were not fetched; `--all` adds the `Done` column. |
| 109 | FDD-0022#FR-22: `kodi tickets list-ready` prints the `Pending` tickets with no unmet dependency, then the blocked set with what blocks each. |
| 110 | FDD-0022#FR-23: `kodi tickets tree` shows every not-done ticket down to its base, and drops `Done` nodes. |
| 111 | FDD-0022#FR-24: `kodi tickets get <key>`, alias `show`, reads any ticket, `Done` or not, and never filters. |
| 112 | FDD-0022#FR-25: A ticket dependency that has left the listing is treated as satisfied, by `list-ready` and by `tree`. |
| 113 | FDD-0022#FR-26: Every mutating ticket command takes `--yes`; without it, remote board mutations and the git steps of `start` are a dry run; on `local`, the ticket file is written without `--yes` (ADR-0009). |
| 114 | FDD-0022#FR-27: `kodi tickets link-pr <key> <pr>` and `kodi tickets hand-off <key> --pr <ref>` record the pull request on the ticket as `azure.pr` in its front matter. |
| 115 | FDD-0022#FR-28: On `local`, a move to `Done` writes `approved_by` and `approved_at` into the ticket's front matter (FDD-0024); on `azure` neither is written. |
| 116 | FDD-0022#FR-29: Change it on the Done question keeps the ticket in `To review`; the session adds a sub task holding the human's note with `kodi tickets subtask add <key> "<note>" --yes`; kodi-build resumes from that sub task; no transition is added. |
| 117 | FDD-0022#FR-30: `kodi tickets set-status` has no option and reads no environment variable that stands in for the approval token. |
| 118 | FDD-0022#FR-31: The board ticket view shows `approved_by` and `approved_at` of a local ticket that has them; an Azure DevOps ticket shows none. |
| 119 | FDD-0022#FR-32: `create` and `amend -f` refuse a draft with no sub task. |
| 120 | FDD-0022#FR-33: An existing ticket with no sub task can still be read, started, handed off and moved through its statuses. |
| 121 | FDD-0022#FR-34: The sub task table has a "Depends on" column holding the IDs of the sub tasks each one depends on, separated by commas, or `none`. |
| 122 | FDD-0022#FR-35: `create`, `amend -f` and `subtask add` refuse a dependency on a sub task that is not in the ticket; `create` and `amend -f` refuse any cycle, a sub task that depends on itself included. |
| 123 | FDD-0022#FR-36: `kodi tickets subtask list-ready <key>` prints the sub tasks that are ready, then the ones that wait and what each waits on; `--json` prints the same as JSON. |
| 124 | FDD-0022#FR-37: A `parallel:` prefix in the notes is kept as text and has no effect. |
| 125 | FDD-0022#FR-38: A sub task table without "Depends on" is still read: each sub task counts as depending on the one in the row before it. |
| 126 | FDD-0022#FR-39: `kodi tickets subtask promote` does not exist. |
| 127 | FDD-0022#FR-40: A promoted sub task of an old ticket is still read and counts as settled. |
| 128 | FDD-0022#FR-41: On `azure`, `create`, `amend -f` and `subtask add` make the Predecessor links between the child Tasks of the ticket equal to the table: missing ones are added and the others removed. |
| 129 | FDD-0022#NFR-01: A move to `Done` requires a valid approval token written from the human's answer to the approval question, so no habit of an agent reaches it (ADR-0021; FDD-0024). |
| 130 | FDD-0022#NFR-03: Listings stop at the `Done` column, the one column that only grows. |
| 131 | FDD-0022#NFR-04: `start` says when the branch is local only, and names the directory when the project root is not inside a git repository. |
| 132 | FDD-0022#NFR-05: Every refusal states what stands in its way, and exits non-zero. |
| 133 | FDD-0022#NFR-06: No existing ticket becomes unreadable: no sub task, the old table and a promoted sub task are accepted on read (PRD-0016#NFR-05). |
| 134 | FDD-0022#NFR-07: The release notes announce that `subtask promote` is removed and that `parallel:` has no effect (PRD-0016#NFR-06). |
| 135 | FDD-0025#FR-17: `tasks-writer` derives by rule, sub tasks first and tickets last: a step of the work is a sub task, and a separate ticket exists only when a sub task is not enough. |
| 136 | FDD-0025#FR-18: Every `FR-NN`, `NFR-NN` and `US-NN` of the PRDs and FDDs in force of the chain lands in a ticket, cited as `PRD-NNNN#FR-NN`. |
| 137 | FDD-0025#FR-19: Acceptance criteria are the requirement text verbatim, plus the checks that replace the full gate, scoped to what the ticket changes: the regression tests, the linter, the leak checks and any other gate the project defines. |
| 138 | FDD-0025#FR-20: `tasks-writer` writes one JSON draft per ticket and never runs `kodi`. |
| 139 | FDD-0025#FR-21: The main-loop shows the ticket table, the requirement-to-ticket matrix with its Uncovered and Orphan lists, and Owner's words not served. |
| 140 | FDD-0025#FR-22: Only after the human approves the table does the main-loop run `kodi tickets create -f <draft>.json --hld <HLD-ID>`, in dependency order; with Azure DevOps, each sub task becomes a child work item. |
| 141 | FDD-0025#FR-23: There is no full-gate verdict and no closing ticket for it (ADR-0011). |
| 142 | FDD-0025#FR-30: `tasks-writer` gives every ticket at least one sub task, and every sub task the list of the sub tasks it depends on, empty when it depends on none. |
| 143 | FDD-0025#FR-31: `/kodi-tasks` alone decides what is a sub task and what is a ticket of its own; work too big for one ticket becomes several tickets with dependencies between them, here and not during the build. |
| 144 | FDD-0025#FR-32: When two or more sub tasks need the same contract or common file, `ST-01` is the foundation: stubs, contracts and common files such as indexes and routes; each sub task that needs it depends on it. |
| 145 | FDD-0025#FR-33: The notes of a foundation name, for each stub it leaves, the sub task of the same ticket that fills it, and the notes of that sub task say so too; no other sub task plans a stub. |
| 146 | FDD-0025#FR-34: Two sub tasks that touch the same region of the code get a dependency between them, unless what they share is in the foundation. |
| 147 | FDD-0025#FR-35: A draft cites only documents a new ticket may cite: never a `superseded` or a `deprecated` one (FDD-0023#BR-38); when it cites an `amended` one, its criteria follow the corrections. |
| 148 | FDD-0025#FR-36: The main-loop checks the drafts before the human sees them, returns a defect to `tasks-writer` once with the exact gap, and shows the corrected result (BR-25). |
| 149 | FDD-0025#NFR-03: No ticket asks for the full gate; its scoped checks stand in for it (ADR-0011). |
| 150 | FDD-0025#NFR-04: Every requirement in force lands in a ticket, cited as `PRD-NNNN#FR-NN`, and the matrix shows any Uncovered requirement or Orphan ticket. |
| 151 | FDD-0025#NFR-05: A dependency between sub tasks is written only when BR-23 asks for it, so the build can run the others at the same time. |
| 152 | FDD-0026#FR-01: The Sub tasks section draws the sub tasks as an ordered list, one row each, with a marker on a vertical rail; each row comes after the sub tasks it depends on, and in table order otherwise (BR-18). |
| 153 | FDD-0026#FR-02: Each marker shows the sub task's state: done, in progress, promoted or todo, per BR-03, with the state as its accessible label. |
| 154 | FDD-0026#FR-03: The rail segment below a marker is green when that sub task is settled, neutral otherwise; the last row has no segment below. |
| 155 | FDD-0026#FR-04: The section header shows one bar segment per sub task, in the order of the rows, coloured as its marker, and the text "N of M settled". |
| 156 | FDD-0026#FR-05: A sub task that can be built at the same time as another one of the ticket shows a dashed "parallel" tag on its row, from the dependencies (BR-19); a "parallel:" prefix in a note is shown as it is written and marks nothing. |
| 157 | FDD-0026#FR-06: A promoted sub task of an old ticket shows "promoted to" and the target key as a ticket chip with its status dot, opening that ticket in the same sheet; a target off the board is plain text. |
| 158 | FDD-0026#FR-07: An in-progress row is tinted and says "in progress" in words. |
| 159 | FDD-0026#FR-08: A settled row's title is muted. |
| 160 | FDD-0026#FR-09: A row with notes shows a one-line preview under the title, cut with an ellipsis, and a chevron; activating the row opens the whole note in place and turns the chevron; activating again closes it. |
| 161 | FDD-0026#FR-10: A row without notes has no preview, no chevron and is not a control. |
| 162 | FDD-0026#FR-11: A ticket with no sub tasks draws no Sub tasks section. |
| 163 | FDD-0026#FR-12: A card with sub tasks shows a thin segmented bar, one segment per sub task coloured as its marker, and "settled/total", with the tooltip "N of M sub tasks settled". |
| 164 | FDD-0026#FR-13: A card with one blocking dependency shows a red badge "Blocked by <key>" with a lock icon and the dependency's status dot; with two or more, "Blocked by N tickets"; the badge's tooltip is "Waiting on" and the blocking keys. |
| 165 | FDD-0026#FR-14: A card with dependencies and none blocking shows a neutral badge "after" and its keys: with a green check when every dependency is on the board and Done; dashed with no check when any dependency is off the board; a card without dependencies shows no badge. |
| 166 | FDD-0026#FR-15: A row names the sub tasks it depends on as "after ST-01, ST-02"; a row that depends on nothing names none. |
| 167 | FDD-0026#NFR-01: Blocked is derived for display only; four statuses, four columns (PRD-0019#NFR-02). |
| 168 | FDD-0026#NFR-02: The card stays one native button; the badge is not a separate control (PRD-0019#NFR-03). |
| 169 | FDD-0026#NFR-03: Timeline rows with notes open by click or Enter and report `aria-expanded` (PRD-0019#NFR-05). |
| 170 | FDD-0026#NFR-04: Each marker has an accessible label naming its state; status never by colour alone. |
| 171 | FDD-0026#NFR-05: Nothing on the timeline or card changes data (PRD-0019#NFR-01). |
| 172 | FDD-0026#NFR-06: Rewrite the board tests asserting the "parallel:" prefix and the table order; keep "counts a sub task as settled when it is done or promoted" and the tests of every badge state and every marker; add tests for the order, the parallel mark, the named dependencies and the old table. |
| 173 | Regression (CLI): pnpm vitest run tests/local-tickets.test.ts tests/azure-tickets.test.ts tests/tickets-commands.test.ts tests/tickets-tree.test.ts tests/ready.test.ts tests/templates-roundtrip.test.ts tests/spec-lint.test.ts tests/spec-commands.test.ts tests/spec-lifecycle.test.ts tests/pr.test.ts tests/git.test.ts tests/board-data.test.ts tests/board-smoke.test.ts tests/server.test.ts tests/shell.test.ts tests/config.test.ts tests/init.test.ts tests/assets-cli-surface.test.ts tests/assets-approval-question.test.ts passes |
| 174 | Regression (board): pnpm -C board test passes for board/test/data.test.ts, board/test/components/SubTaskTimeline.test.tsx, board/test/components/Card.test.tsx, board/test/components/TicketSheet.test.tsx, board/test/components/Board.test.tsx, board/test/components/LiveBoard.test.tsx, board/test/components/live-update-ux.test.tsx, board/test/components/ArtifactSheet.test.tsx, board/test/components/sheet-history.test.tsx, board/test/components/Documents.test.tsx and board/test/components/ui.test.ts |
| 175 | Linter passes on the changed paths: pnpm exec eslint over the changed src/ and tests/ files; pnpm exec eslint in board/ over the changed board files |
| 176 | Typecheck passes: pnpm typecheck |
| 177 | Prettier check passes on the changed paths: pnpm exec prettier --check --ignore-unknown |
| 178 | No test infrastructure left behind by the new tests: no temporary project directory |

## 4. Sub Tasks

| ID | Sub task | Status | Notes |
|---|---|---|---|
| ST-01 | Add Depends on to the sub task table and read the old shape | done | src/templates/ticket.ts, src/templates/layout.ts (codecs), src/templates/parse.ts (parseRows reports a column count mismatch today), assets/templates/tickets/task.md: dependsOn per row, none when empty; an old table depends on the row before; a status-only write keeps the old table (FDD-0022#BR-23, FR-38) |
| ST-02 | Validate dependencies and compute which sub tasks are ready | done | src/providers/sub-tasks.ts (new), src/providers/base.ts (subTaskRows, normalizeSubTasks), src/providers/types.ts, src/spec/lint.ts (lintTicket): unknown ID, cycle, self dependency; settled and ready (FDD-0022#BR-19 to BR-21) |
| ST-03 | Refuse a ticket with no sub task on create and content edit | done | src/providers/base.ts (create, createIn, amend): old tickets with none still start, hand off and change status (FDD-0022#BR-22) |
| ST-04 | Add list-ready and --depends-on, and hold back a waiting sub task | done | src/commands/tickets.ts (subtask list-ready with --json, subtask add --depends-on, subtask set), src/providers/base.ts (addSubTask, setSubTask), src/providers/local.ts |
| ST-05 | Remove the promotion command and keep old promoted sub tasks readable | done | src/commands/tickets.ts, src/providers/base.ts (promoteSubTask, move), src/providers/local.ts, src/providers/azure.ts, src/providers/types.ts, src/commands/pr.ts: no writer left, readers stay |
| ST-06 | Mirror sub task dependencies as Predecessor links on Azure | done | src/providers/azure.ts (publish, beside syncDependencies and relationArgs): between child Tasks of the same ticket only; an old table gets none; dry run without --yes (FDD-0022#BR-26, BR-27) |
| ST-07 | Send each sub task's dependencies to the board | done | src/board-data.ts (BoardTicket, toBoardTicket), board/lib/tickets/types.ts, board/lib/data.ts: dependsOn per sub task, filled from the row before in an old table; malformed entries dropped |
| ST-08 | Draw order, parallel and dependencies in the timeline | done | board/app/components/SubTaskTimeline.tsx (readNote, PARALLEL), board/app/components/ui.ts, board/app/components/TicketSheet.tsx, board/app/components/Card.tsx (segments in the order of the rows): BR-18 to BR-21 and Error Handling of FDD-0026; the parallel: prefix is plain text |
| ST-09 | Teach tasks-writer and kodi-tasks sub task dependencies | done | assets/agents/planning/tasks-writer.md, assets/skills/kodi-tasks/SKILL.md: at least one sub task, dependsOn in the draft, foundation, stubs, overlap, sources in force with their corrections, the draft defects and one return; no parallel: (FDD-0025#BR-19 to BR-26) |
| ST-10 | Remove promote and parallel: from the other skills, and write the CHANGELOG | done | assets/skills/kodi-build/SKILL.md (parallel work comes from subtask list-ready), assets/skills/kodi-cli/SKILL.md and references/tickets.md and references/pull-requests.md, src/bootstrap.ts, CHANGELOG.md (Unreleased entry: promote removed, parallel: without effect, sub tasks mandatory) |
| ST-11 | Test the table, the validation, readiness and the commands | done | tests/templates-roundtrip.test.ts, tests/spec-lint.test.ts, tests/local-tickets.test.ts, tests/tickets-commands.test.ts, tests/helpers/ticket-draft.ts, tests/helpers/sample.ts: old table, no sub task, promoted sub task, each refusal |
| ST-12 | Test the Predecessor links of child Tasks | done | tests/azure-tickets.test.ts: added, removed, other links left alone, old table, dry run |
| ST-13 | Test the board's order, parallel tag and named dependencies | done | tests/board-data.test.ts, board/test/data.test.ts, board/test/components/SubTaskTimeline.test.tsx, board/test/components/Card.test.tsx, board/test/components/TicketSheet.test.tsx, board/test/components/fixtures.tsx: rewrite the prefix and table order cases, keep the settled and badge cases |

## 5. Technical Notes

- Carried over from the replaced documents, already built, so behaviour to preserve and proven by the existing regression tests, not new work. PRD-0016: FR-01 to FR-03, FR-05 to FR-08, FR-12, FR-14 to FR-16, FR-18 to FR-28, NFR-01 to NFR-04. FDD-0022: FR-01, FR-02, FR-04 to FR-06, FR-10, FR-12 to FR-14, FR-16, FR-18 to FR-31, NFR-01, NFR-03 to NFR-05
- Carried over, same rule. PRD-0019: every requirement listed here but FR-25, FR-27, FR-28 and FR-37. FDD-0026: every requirement but FR-01, FR-04 to FR-06, FR-15 and NFR-06. FDD-0025: FR-17, FR-19 to FR-21, FR-23, NFR-03, NFR-04
- Contract: FDD-0022 process flows, BR-01 to BR-30, Data Requirements (the example table), User Interface and Error Handling
- Design for the timeline: FDD-0026 sections 7 to 10 and docs/artifacts/ticket-sheet-redesign/canvas/SubTasks.dc.html; the dependency text and the parallel rule come from the FDD, which is newer than the canvas
- Pattern: syncDependencies in src/providers/azure.ts for links between issues, src/providers/ready.ts for readiness between tickets
- A skill may show only commands and flags the CLI has (tests/assets-cli-surface.test.ts), so promote leaves the CLI and the skills in this ticket
- This ticket and the last one keep today's table: an old table reads as sequential once this ships, so the last ticket can still be built
- The sources are in assets/; .claude/ holds installed copies and is not edited. The human runs kodi upgrade after the merge
- Artifact IDs never go in code, comments, test names, shipped skills or the CHANGELOG (ADR-0004)

## 6. Diagrams

## 7. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
| 1 |  |  |  |
