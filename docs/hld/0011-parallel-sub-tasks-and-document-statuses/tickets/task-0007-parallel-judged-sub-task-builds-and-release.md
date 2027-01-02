---
id: TASK-0007
slug: parallel-judged-sub-task-builds-and-release
name: Parallel, judged sub task builds and release
artifact: ticket
type: task
status: Done
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2027-01-01 13:55 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2027-01-02 03:17 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0015
  - PRD-0017
  - FDD-0019
  - FDD-0020
  - FDD-0021
  - FDD-0022
related_adrs:
  - ADR-0019
  - ADR-0020
  - ADR-0013
  - ADR-0009
  - ADR-0008
  - ADR-0011
  - ADR-0017
  - ADR-0021
  - ADR-0002
  - ADR-0004
depends_on:
  - TASK-0006
---

# Parallel, judged sub task builds and release

## Skeleton

1. **Description** — Ready sub tasks are built together and judged first
2. **Scope** — Worktrees, task memory, judge, build session, configuration, release
3. **Acceptance Criteria** — Build, memory and worktree requirements, checks, by-hand walk
4. **Sub Tasks** — Configuration, memory, worktrees, judge, build, tests, release
5. **Technical Notes** — Extend git, gate, init and the approval store pattern
6. **Diagrams** — None
7. **Open Questions** — None

## 1. Description

| Item | Description |
|---|---|
| What | `/kodi-build` starts every ready sub task at once, three engineers at a time by default, each in its own worktree cut from the ticket branch and prepared as the project configures. One `judge`, which replaces `reviewer`, checks each sub task before it enters the ticket branch as one squash commit, answers the doubts that are not critical in `kodi task-memory`, and a fresh `judge` does the final review. An interrupted build resumes. `kodi tickets worktree` cuts, merges, removes and lists the worktrees. The ticket closes the HLD: release version, CHANGELOG and a by-hand walk. |
| Why | Sub tasks are built one after the other, a defect in an early one is found only at the end, and agents share nothing while they work (HLD-0011 §2, the owner's first story). |

## 2. Scope

### In Scope

- engineers, worktreeLinks and worktreeCommands in kodi-dev.yaml, kept by init and upgrade
- kodi task-memory: add, escalate, list, and the cleanup on Done and on start
- kodi tickets worktree: add, merge, remove, list, and the preparation of a worktree, the ticket's own included
- The refusal of ticket writes from a sub task worktree, and the scoped gate measured against the ticket branch there
- The judge agent, the retirement of reviewer, the engineer agent and the kodi-build skill
- The session laws, the kodi-cli references and the README, where they name the build
- The version number and the finished CHANGELOG entry of the release
- A by-hand walk of the three tickets on a real project

### Out of Scope

- A build-orchestrator agent, or any agent that spawns another: the session is the orchestrator
- A message bus: task memory notifies nobody
- Running tests or other checks in parallel
- Splitting or promoting a sub task during the build
- Building several tickets in one /kodi-build
- A project-wide or long-term memory
- A branch or a pull request per sub task on the remote
- Publishing to npm, and running kodi init or kodi upgrade on an existing project: the human does both

## 3. Acceptance Criteria

| # | Criterion |
|---|---|
| 1 | PRD-0015#US-01, criterion 1: Given: A ticket with four sub tasks that depend on nothing, and the default limit. When: The build starts. Then: Three are built at once, and the fourth starts when a slot is free |
| 2 | PRD-0015#US-01, criterion 2: Given: A ticket whose ST-02 and ST-03 depend on ST-01. When: The build starts. Then: Only ST-01 is built; ST-02 and ST-03 start once ST-01 is on the ticket branch |
| 3 | PRD-0015#US-01, criterion 3: Given: Two sub tasks built at once that change the same lines. When: The second one is merged. Then: Its own `engineer` resolves the conflict in its worktree, and the `judge` checks it again before it enters |
| 4 | PRD-0015#US-02, criterion 1: Given: A finished sub task. When: The `judge` approves it. Then: It enters the ticket branch as one commit, and its worktree and temporary branch are gone |
| 5 | PRD-0015#US-02, criterion 2: Given: A finished sub task that breaks a contract another one relies on. When: The `judge` checks it. Then: It goes back to the same `engineer` with what to fix, and the ticket branch does not change |
| 6 | PRD-0015#US-02, criterion 3: Given: All sub tasks are on the ticket branch. When: The final review runs. Then: A freshly created `judge` decides from the diff and the criteria only |
| 7 | PRD-0015#US-03, criterion 1: Given: An `engineer` with a doubt that is not critical. When: It records the doubt. Then: The `judge` answers it in task memory and the human is not asked |
| 8 | PRD-0015#US-03, criterion 2: Given: An `engineer` with a doubt that would change an acceptance criterion. When: It records the doubt. Then: The human is asked, and the sub task waits for the ruling |
| 9 | PRD-0015#US-04, criterion 1: Given: A sub task already returned twice. When: The `judge` rejects it a third time. Then: The human chooses to fix it another way, accept it as is, or stop; independent sub tasks go on |
| 10 | PRD-0015#US-04, criterion 2: Given: A final review that blocked twice, each followed by a fix. When: The next final review still blocks. Then: The human decides |
| 11 | PRD-0015#US-05, criterion 1: Given: A build interrupted with two sub tasks in progress. When: `/kodi-build` runs again on the ticket. Then: Finished sub tasks are not rebuilt, task memory is intact, and leftover worktrees and temporary branches are reused or removed |
| 12 | PRD-0015#US-06, criterion 1: Given: A project that limits engineers to one. When: The build runs. Then: Sub tasks are built one at a time |
| 13 | PRD-0015#US-06, criterion 2: Given: A project that lists commands and files for a new worktree. When: A sub task starts. Then: Its worktree is prepared with them before the `engineer` starts |
| 14 | PRD-0015#US-06, criterion 3: Given: A project with no such configuration. When: A sub task starts. Then: Only `.env` is linked into its worktree |
| 15 | PRD-0015#FR-01: `/kodi-build` starts every ready sub task of the ticket, each with an `engineer` of its own, as long as a slot is free; which sub tasks are ready comes from PRD-0016#FR-33. |
| 16 | PRD-0015#FR-02: At most three engineers work at once by default; a ready sub task beyond the limit waits for a slot. |
| 17 | PRD-0015#FR-03: The project can set another limit of engineers in its configuration. |
| 18 | PRD-0015#FR-04: A dependent sub task starts only after every sub task it depends on is on the ticket branch, and so `done` (FR-28); the CLI refuses to start it earlier (PRD-0016#FR-10). |
| 19 | PRD-0015#FR-05: A ticket with no sub task, created before they were mandatory, is built as a single sub task. |
| 20 | PRD-0015#FR-09: A sub task that turns out too big is neither split nor promoted during the build: it goes on as it is. |
| 21 | PRD-0015#FR-10: Each sub task is built in a worktree of its own, cut from the ticket branch (ADR-0020). |
| 22 | PRD-0015#FR-11: The project can set, in `kodi-dev.yaml`, the commands to run and the files to link in a new worktree; without them, only `.env` is linked. |
| 23 | PRD-0015#FR-12: When a worktree cannot be prepared, that sub task stops and its reason is shown; independent sub tasks go on. |
| 24 | PRD-0015#FR-13: An approved sub task enters the ticket branch as one squash commit. |
| 25 | PRD-0015#FR-14: After the merge, the worktree and the temporary branch of the sub task are removed. |
| 26 | PRD-0015#FR-15: On a conflict, the sub task's own `engineer` brings the ticket branch into its worktree and resolves it, and the `judge` checks the sub task again before it enters. |
| 27 | PRD-0015#FR-16: When a build resumes, worktrees and temporary branches left behind are detected and reused or removed. |
| 28 | PRD-0015#FR-17: One `judge` follows the whole build and checks each sub task before it enters the ticket branch: the project's patterns, the acceptance criteria and coherence with the other sub tasks. |
| 29 | PRD-0015#FR-18: The `judge` checks the foundation before any sub task that depends on it starts. |
| 30 | PRD-0015#FR-19: The `judge` returns a sub task to the same `engineer`, with what to fix, at most twice. |
| 31 | PRD-0015#FR-20: On the third rejection the human chooses: fix another way, accept as is, or stop. |
| 32 | PRD-0015#FR-21: While one sub task waits for the human, the sub tasks that do not depend on it go on. |
| 33 | PRD-0015#FR-22: An `engineer` with a doubt looks for the answer in the project's artifacts first, then records the doubt in task memory; the `judge` answers the ones that are not critical there. |
| 34 | PRD-0015#FR-23: A critical doubt is brought to the human by the session, as PRD-0017#FR-20 and PRD-0017#FR-21 state. |
| 35 | PRD-0015#FR-24: The session wakes the `judge` when a doubt waits, and the `engineer` when an answer or a return waits; it does not relay the content. |
| 36 | PRD-0015#FR-25: Once every sub task is on the ticket branch, a freshly created `judge` reviews the whole ticket, seeing only the diff and the criteria. |
| 37 | PRD-0015#FR-26: When the final review blocks, an `engineer` fixes the ticket in a new worktree, which enters as one more commit, and another fresh `judge` reviews again. |
| 38 | PRD-0015#FR-27: After two failed rounds of the final review, the human decides. |
| 39 | PRD-0015#FR-28: Only the session, in the ticket checkout, writes sub task status, and it marks a sub task `done` only once it is on the ticket branch. (Accepted by the human: a sub task that changed no file has nothing to merge; once the judge approved it and nothing is uncommitted, its worktree is removed and it is marked done, with a notice in the report) |
| 40 | PRD-0015#FR-29: `kodi task-memory <ticket>` records an entry with its author, a text and one type: decision, contract, doubt, answer or notice. |
| 41 | PRD-0015#FR-30: `kodi task-memory <ticket>` reads the entries of a ticket from any of its worktrees. |
| 42 | PRD-0015#FR-31: Entries can be filtered, at least by unanswered doubts and by what changed since the last read. |
| 43 | PRD-0015#FR-32: A change to a contract that other sub tasks use is recorded in task memory. |
| 44 | PRD-0015#FR-33: The session writes into the ticket what must stay, before its memory is deleted. |
| 45 | PRD-0015#FR-34: A ticket's memory is deleted when the CLI moves the ticket to `Done`. |
| 46 | PRD-0015#FR-35: Whenever a ticket is started, the memory of tickets that reached `Done` outside the CLI is deleted. |
| 47 | PRD-0015#NFR-01: Several agents read and write one ticket's memory at once without losing an entry. |
| 48 | PRD-0015#NFR-02: After a `/clear` or a crash, the build resumes from the ticket, the branches and task memory, without rebuilding a finished sub task. |
| 49 | PRD-0015#NFR-03: Task memory never repeats sub task status. |
| 50 | PRD-0015#NFR-04: The final review receives no reasoning behind the code. |
| 51 | PRD-0015#NFR-05: Task memory stays on the machine and is never committed or pushed. |
| 52 | PRD-0015#NFR-06: A security finding blocks a sub task and the ticket. |
| 53 | PRD-0015#NFR-07: Checks stay one at a time per repository, and a sub task is checked against the ticket branch, so what was already merged is not checked again. |
| 54 | PRD-0015#NFR-08: The number of engineers can be lowered to one. |
| 55 | PRD-0015#NFR-09: Preparing a worktree assumes no stack: it runs only what the project configured. |
| 56 | PRD-0015#NFR-10: The git steps of a sub task are a dry run unless `--yes` (ADR-0009). |
| 57 | PRD-0015#NFR-11: Code never names a kodi artifact, stubs included (ADR-0004). |
| 58 | PRD-0017#FR-01: Ask, never assume: every genuine decision goes to the human: a conflict between the request and what the project has, scope, a deviation from a criterion, an artifact's type. The only exception is FR-20. |
| 59 | PRD-0017#FR-05: The main-loop alone talks to the human and grills on the main thread; sub-agents investigate, write, build or judge and never interview. |
| 60 | PRD-0017#FR-13: `/kodi-build <ticket>` asks every question, ends on a go-ahead, spawns an `engineer` per sub task and a `judge`, and outputs the ticket built and judged, with a PR in To review; the final review by a fresh `judge` always runs (PRD-0015). |
| 61 | PRD-0017#FR-17: A piece of work moves through seven steps, each moving on only when its condition holds: (1) `/kodi-plan`, `plan-investigator` maps what the project has for the story, until every conflict with the request is settled; (2) `/kodi-plan`, at most twenty questions, the CLI creates the HLD and `plan-writer` fills it, until the HLD is filled; (3) `/kodi-clarify <HLD>` closes the open questions, twenty at most per run, until none is left; (4) the human approves the HLD; (5) `/kodi-plan <HLD>`, the CLI creates the PRDs and ADRs, and FDDs where a PRD topic needs more detail, and `plan-writer` fills them, until every one is approved; (6) `/kodi-tasks <HLD>`, `tasks-writer` derives as few tickets as the work allows, each with sub tasks and their dependencies, until the human approves the table; (7) `/kodi-build <ticket>`, the session orchestrates, engineers build the sub tasks, in parallel where they can, and the `judge` always checks, until every sub task and criterion is met. |
| 62 | PRD-0017#FR-20: During a build, the `judge` decides a doubt that is not critical and that the project's artifacts do not answer; the human is not asked. |
| 63 | PRD-0017#FR-21: A doubt is critical, and always goes to the human, when it would contradict an ADR, change scope or an acceptance criterion, bring a security or data-loss risk, or take an irreversible action. |
| 64 | PRD-0017#FR-22: The build team is `engineer` and `judge`: `judge` replaces `reviewer`; after `kodi init` or `kodi upgrade`, a project has `judge` and no longer has `reviewer`. |
| 65 | PRD-0017#NFR-02: Every arrow of the flow is a file on disk or a ticket on the board, so a command can be re-run after a `/clear` or `/compact`: nothing lives only in a conversation. What the agents of one build share is kept in task memory (ADR-0019). |
| 66 | PRD-0017#NFR-03: Every agent knows its role, not the project's stack; the stack lives in the thin `CLAUDE.md`, and extra skills are installed apart from kodi (ADR-0013; HLD-0001). |
| 67 | PRD-0017#NFR-04: No agent pins a model: every sub-agent inherits the session's model (ADR-0013). |
| 68 | PRD-0017#NFR-05: No sub-agent spawns another: the session spawns every agent, one level deep (ADR-0013). |
| 69 | FDD-0019#FR-01: The session is the orchestrator. It asks every question: the ticket, a complement, branch or worktree. |
| 70 | FDD-0019#FR-02: The session reads `kodi spec context <key>`: the ticket whole, plus only what it cites of other artifacts, their corrections included. |
| 71 | FDD-0019#FR-03: The questions end on a go-ahead, `Start` or `Change it`; nothing moves before `Start`; then the session runs `kodi tickets start <key> --yes`. |
| 72 | FDD-0019#FR-04: An `engineer` builds one sub task, with its tests, in the worktree of that sub task, and commits there. |
| 73 | FDD-0019#FR-06: The session alone writes sub task status, with `kodi tickets subtask set`, in the ticket checkout. |
| 74 | FDD-0019#FR-07: The final review always runs, by a freshly created `judge`, on the diff of the ticket, the directory to run checks in and the numbered criteria, and nothing else. |
| 75 | FDD-0019#FR-08: The final `judge` runs the regression tests and the other checks the criteria name first, then returns MET or NOT MET per criterion, security findings, the refactoring the ticket's code needs, stubs left, and other defects. |
| 76 | FDD-0019#FR-09: When the final review blocks, an `engineer` fixes the ticket in a new worktree, which enters as one more commit, and another fresh `judge` reviews again; after two such rounds still blocking, the human decides: fix another way, accept as is, or stop, without "accept as is" while a security finding is open. |
| 77 | FDD-0019#FR-10: A security finding blocks a sub task and the ticket like any unmet criterion, and is fixed in this ticket. |
| 78 | FDD-0019#FR-11: The one thing the build's `judge` edits is a comment that references a kodi artifact, in the files the sub task touches: it removes the reference, keeps what the comment says about the code, and commits it in the sub task's worktree before its verdict. |
| 79 | FDD-0019#FR-12: Every `DEVIATION:` line, an `engineer`'s or a `judge`'s, goes to the human before the close. |
| 80 | FDD-0019#FR-13: The ticket moves to To review only when every sub task is `done`, or promoted in an old ticket, and every criterion is MET or its deviation accepted by the human. |
| 81 | FDD-0019#FR-14: `kodi pr create` opens the PR and hands the ticket off; on the local board, `kodi tickets hand-off` hands it off. |
| 82 | FDD-0019#FR-15: `/kodi-build` recommends no other command. It lists what was left out of the ticket and suggests gathering those leftovers in one HLD in `draft`. |
| 83 | FDD-0019#FR-16: The session starts every sub task `kodi tickets subtask list-ready <key>` gives, each with an `engineer` of its own, while fewer engineers than `engineers` are at work. |
| 84 | FDD-0019#FR-17: After each merge the session asks again which sub tasks are ready and starts them. |
| 85 | FDD-0019#FR-18: A ticket with no sub task is built as one piece of work, `WHOLE`. |
| 86 | FDD-0019#FR-19: The `engineer` of the foundation may leave a stub only where the ticket's plan names the sub task that fills it; every other `engineer` leaves none. |
| 87 | FDD-0019#FR-20: A sub task that turns out too big goes on as it is; the `engineer` says so in task memory. |
| 88 | FDD-0019#FR-21: One `judge` follows the build and checks each sub task before the merge: the checks its criteria name, the project's patterns, the criteria it serves, and coherence with the other sub tasks and the contracts in task memory. |
| 89 | FDD-0019#FR-22: The foundation is checked and merged before any sub task that depends on it starts. |
| 90 | FDD-0019#FR-23: The `judge` returns a sub task to the same `engineer` at most twice, with what to fix recorded in task memory. |
| 91 | FDD-0019#FR-24: On the third rejection the session asks the human: fix another way, accept as is, or stop; while a security finding is open, only fix another way or stop. |
| 92 | FDD-0019#FR-25: While one sub task waits for the human, the sub tasks that do not depend on it go on. |
| 93 | FDD-0019#FR-26: An `engineer` with a doubt looks in the project's artifacts first, then records it in task memory; the `judge` answers there the doubts that are not critical. |
| 94 | FDD-0019#FR-27: The session asks the human every critical doubt, and records the ruling in task memory. |
| 95 | FDD-0019#FR-28: The session wakes the `judge` when a doubt waits and the `engineer` when an answer or a return waits; it says what to read, never the content. |
| 96 | FDD-0019#FR-29: An `engineer` that changes a contract other sub tasks use records the new one in task memory before it hands back. |
| 97 | FDD-0019#FR-30: On a conflict at the merge, the sub task's own `engineer` resolves it in its worktree and the `judge` checks again. |
| 98 | FDD-0019#FR-31: The session marks a sub task `done` only after its merge succeeded. (Accepted by the human: a sub task that changed no file has nothing to merge; once the judge approved it and nothing is uncommitted, its worktree is removed and it is marked done, with a notice in the report) |
| 99 | FDD-0019#FR-32: Before the hand-off, the session writes into the ticket what must stay of task memory. |
| 100 | FDD-0019#FR-33: `/kodi-build` on a started ticket resumes it: finished sub tasks are not rebuilt, and leftover worktrees are reused or removed. |
| 101 | FDD-0019#FR-34: `kodi init` and `kodi upgrade` install the `judge` agent and remove `reviewer`. |
| 102 | FDD-0019#NFR-01: A security finding blocks the sub task and the ticket like an unmet criterion. |
| 103 | FDD-0019#NFR-03: The final `judge` sees only the diff, the directory to run checks in and the numbered criteria: no reasoning behind the code, no task memory, no earlier verdict. |
| 104 | FDD-0019#NFR-04: The full gate is never run; the checks the criteria name run through `kodi gate --scoped`, one at a time per repository (ADR-0011; FDD-0007). |
| 105 | FDD-0019#NFR-05: After a `/clear` or a crash, everything a resumed build needs is in the ticket, the branches and task memory. |
| 106 | FDD-0019#NFR-06: With `engineers: 1`, sub tasks are built one at a time. |
| 107 | FDD-0019#NFR-07: After the go-ahead, the human is asked only what is critical, rejected three times, blocked, or a deviation. |
| 108 | FDD-0020#FR-01: `kodi task-memory <ticket> add --as <author> --type <type> "<text>"` records one entry and prints its number; `-f <file>` gives the text from a file instead. |
| 109 | FDD-0020#FR-02: The type is `decision`, `contract`, `doubt`, `answer` or `notice`. |
| 110 | FDD-0020#FR-03: `--answers <number>` says which doubt an `answer` answers; an `answer` always has it. |
| 111 | FDD-0020#FR-04: `--critical` marks a `doubt` as critical when it is recorded. |
| 112 | FDD-0020#FR-05: `kodi task-memory <ticket> escalate <number> --as <author>` marks a recorded doubt as critical. |
| 113 | FDD-0020#FR-06: `--replaces <number>` says that a `contract` or a `decision` takes the place of an earlier one of the same type. |
| 114 | FDD-0020#FR-07: `--about <ref>` says which piece of work an entry concerns: `ST-NN`, `FIX-NN` or `WHOLE`. |
| 115 | FDD-0020#FR-08: `kodi task-memory <ticket> list` prints every entry in the order it was recorded, from any worktree of the repository. |
| 116 | FDD-0020#FR-09: `list` filters by `--type` and `--author`, both repeatable, `--about`, `--unanswered` and `--critical`; filters given together all apply. |
| 117 | FDD-0020#FR-10: `list --new --as <author>` prints only what was recorded or escalated since that author's last `--new` read. |
| 118 | FDD-0020#FR-11: `list --json` prints the entries as JSON. |
| 119 | FDD-0020#FR-12: The first `add` of a ticket creates its memory; `list` on a ticket with none prints that there are no entries. |
| 120 | FDD-0020#FR-13: When `kodi tickets set-status <key> Done` moves a ticket, its memory is deleted. |
| 121 | FDD-0020#FR-14: When `kodi tickets start` starts a ticket, the memory of every ticket that is `Done` is deleted, and each one is named. |
| 122 | FDD-0020#NFR-01: Several processes record and read at once without losing an entry; each entry is written whole or not at all. |
| 123 | FDD-0020#NFR-02: Once `add` prints the number, the entry survives a `/clear` and a crash. |
| 124 | FDD-0020#NFR-03: The memory stays in the local git directory: `git status` never shows it, and no commit, push or clone carries it. |
| 125 | FDD-0020#NFR-04: No package is added: the memory uses what Node.js 24 or later includes. |
| 126 | FDD-0020#NFR-05: `list --json` prints only JSON on its output, with no warning of the runtime mixed in. |
| 127 | FDD-0021#FR-01: `kodi tickets worktree add <key> <ref> --yes` cuts a temporary branch from the tip of `slice/<key>` and a worktree on it, prepares the worktree, and prints its absolute path and branch. |
| 128 | FDD-0021#FR-02: `<ref>` names the piece of work: `ST-NN` for a sub task, `FIX-NN` for a final review fix, `WHOLE` for an old ticket with no sub task. |
| 129 | FDD-0021#FR-03: `add` refuses a sub task whose dependencies are not settled. |
| 130 | FDD-0021#FR-04: Preparation links each path of `worktreeLinks` from the main checkout, then runs each command of `worktreeCommands` in order; with neither key set, only `.env` is linked. |
| 131 | FDD-0021#FR-05: When a link or a command fails, `add` stops there, prints which one and its output, and exits 1; the worktree stays, marked as not prepared. |
| 132 | FDD-0021#FR-06: `add` on a piece of work that already has a worktree or a temporary branch reuses it: it restores a missing folder and prepares again only when preparation never finished. |
| 133 | FDD-0021#FR-07: `kodi tickets worktree merge <key> <ref> --commit <sha> --yes` puts the work on the ticket branch as one squash commit; `<sha>` is the commit the `judge` approved or the human accepted, and must be the tip of the temporary branch. |
| 134 | FDD-0021#FR-08: After the commit, `merge` removes the worktree and the temporary branch. |
| 135 | FDD-0021#FR-09: On a conflict, `merge` changes nothing in the ticket checkout, lists the files in conflict and exits 1. |
| 136 | FDD-0021#FR-10: `merge` repeated on work already on the ticket branch makes no second commit: it only removes what is left. |
| 137 | FDD-0021#FR-11: `kodi tickets worktree remove <key> <ref> --yes` removes a worktree and its temporary branch; it refuses while they hold work that is not on the ticket branch, unless `--discard`. |
| 138 | FDD-0021#FR-12: `kodi tickets worktree list <key>` shows each piece of work that has a worktree, a temporary branch or a commit on the ticket branch, with its state; `--json` prints the same as JSON. |
| 139 | FDD-0021#FR-13: `engineers` in `kodi-dev.yaml` sets how many engineers work at once, 3 when it is absent. |
| 140 | FDD-0021#FR-14: In a sub task worktree, `kodi gate --scoped` measures what changed against `slice/<key>`; everywhere else it measures as FDD-0007 states. |
| 141 | FDD-0021#FR-15: In a sub task worktree, every `kodi tickets` command that writes is refused. |
| 142 | FDD-0021#FR-16: Without `--yes`, `add`, `merge` and `remove` print what they would do and change nothing. |
| 143 | FDD-0021#FR-17: The three keys are set by hand and never prompted; a re-run of `kodi init` and `kodi upgrade` keep them. |
| 144 | FDD-0021#FR-18: `kodi tickets start --worktree` prepares the ticket's own worktree with the same links and commands, before the ticket moves (FDD-0022). |
| 145 | FDD-0021#NFR-01: Without `--yes`, no branch, worktree or commit is created or removed (ADR-0009). |
| 146 | FDD-0021#NFR-02: Every command can be run again after a crash at any step, with the same end result. |
| 147 | FDD-0021#NFR-03: No command loses work that is not on the ticket branch unless `--discard` is given. |
| 148 | FDD-0021#NFR-04: kodi runs no install or build command of its own in a new worktree: only what the project configured. |
| 149 | FDD-0021#NFR-05: The scoped check of a sub task never includes what was already merged; checks stay in the one queue of the repository. |
| 150 | FDD-0021#NFR-06: A linked file such as `.env` never reaches a commit of the ticket branch. |
| 151 | FDD-0022#FR-17: With `--worktree`, `start` creates the branch as a separate worktree in `<worktreesDir>/slice-<key>`, `.claude/worktrees/slice-<key>` by default, instead of switching the current checkout, and prepares it with the links and commands of `kodi-dev.yaml`, as a sub task worktree (FDD-0021#FR-18). |
| 152 | FDD-0022#NFR-02: A call without `--yes` changes nothing on a remote board, cuts no branch, adds and prepares no worktree and pushes nothing (ADR-0009). |
| 153 | Regression (CLI): pnpm vitest run tests/git.test.ts tests/gate.test.ts tests/hooks.test.ts tests/config.test.ts tests/init.test.ts tests/upgrade.test.ts tests/exec.test.ts tests/pr.test.ts tests/approval.test.ts tests/local-tickets.test.ts tests/azure-tickets.test.ts tests/tickets-commands.test.ts tests/tickets-tree.test.ts tests/spec-commands.test.ts tests/update-check.test.ts tests/shell.test.ts tests/assets-cli-surface.test.ts tests/assets-approval-question.test.ts passes, with the new tests/task-memory.test.ts and tests/sub-task-worktrees.test.ts |
| 154 | Linter passes on the changed paths: pnpm exec eslint over the changed src/ and tests/ files |
| 155 | Typecheck passes: pnpm typecheck |
| 156 | Prettier check passes on the changed paths: pnpm exec prettier --check --ignore-unknown |
| 157 | The CHANGELOG has one entry for the release with what the three tickets changed, and package.json carries the version the human named at the go-ahead |
| 158 | No test infrastructure left behind: no temporary project, worktree, temporary branch or task memory file, and no kodi server or board process still running |
| 159 | By-hand walk of the whole feature on a real project, with the CLI built from this branch: a replacement, a correction and a deprecation approved by the human; documents migrated by the human's kodi upgrade; a ticket with a foundation and independent sub tasks planned, built in parallel, interrupted, resumed and handed off; and both seen on the board (Accepted by the human: the walk was done with the human, except that nobody opened the board on that data; the statuses, links and sub tasks were checked in the files instead) |

## 4. Sub Tasks

| ID | Sub task | Status | Notes |
|---|---|---|---|
| ST-01 | Add engineers, worktreeLinks and worktreeCommands to the configuration | done | src/config.ts (BoardConfig, loadBoardConfig), src/commands/init.ts (runInit carries over only worktreesDir and sourceBranch today): validated, never prompted, kept on a re-run (FDD-0021#BR-07, FR-13, FR-17) |
| ST-02 | Store and read the memory of a ticket | done | parallel: src/task-memory.ts (new), src/commands/task-memory.ts (new), src/index.ts: node:sqlite file in the common git directory, found as approvalStoreDir in src/approval.ts does; add, escalate, list with its filters, no runtime warning in --json (FDD-0020#BR-01 to BR-11) |
| ST-03 | Cut, prepare and list sub task worktrees | done | src/sub-task-worktrees.ts (new), src/git.ts (worktreePathFor, branchExists), src/commands/tickets.ts (worktree add, worktree list): names, main checkout root, prepared mark, reuse, dry run (FDD-0021#BR-01 to BR-09, BR-19) |
| ST-04 | Merge and remove sub task worktrees | done | src/sub-task-worktrees.ts (new, from ST-03), src/commands/tickets.ts (worktree merge, worktree remove): merge tried apart, squash commit with its trailer, ticket file and linked paths kept out, rollback on a failed commit, no lost work (FDD-0021#BR-10 to BR-18) |
| ST-05 | Prepare the ticket's own worktree on start | done | src/commands/tickets.ts (start), src/git.ts (startSliceGit): prepared before the ticket moves; a failure leaves the status as it was (FDD-0021#BR-20, FDD-0022#BR-29) |
| ST-06 | Refuse ticket writes from a sub task worktree and measure the gate there | done | src/commands/tickets.ts, src/gate.ts (diffBase, withGateLock unchanged): base slice/<key> in a sub task worktree only (FDD-0021#FR-14, FR-15) |
| ST-07 | Delete task memory on Done and on start | done | src/commands/tickets.ts (set-status, start), src/task-memory.ts (new, from ST-02): never on a dry run or a refusal; only a ticket known to be Done; a failure is named and undoes nothing (FDD-0020#BR-12 to BR-14) |
| ST-08 | Replace the reviewer agent with the judge | done | assets/agents/build/judge.md (new), assets/agents/build/reviewer.md (deleted), src/commands/init.ts (RETIRED_ASSETS gains .claude/agents/reviewer.md; the agents installed): the build judge and the final judge, critical doubts, returns, artifact comments removed (FDD-0019#BR-04 to BR-07, BR-20 to BR-22) |
| ST-09 | Rewrite the engineer for one sub task in its own worktree | done | assets/agents/build/engineer.md: absolute path, own checks, commit before READY, doubts and contracts in task memory, stubs only in the foundation, conflict resolution (FDD-0019#BR-14 to BR-19) |
| ST-10 | Rewrite kodi-build as the parallel, judged build | done | assets/skills/kodi-build/SKILL.md: questions and go-ahead kept; slots, wake-ups, returns, critical doubts, merge, final review, resume, what stays in the ticket, closing report (FDD-0019 UC-01 to UC-05, BR-01 to BR-30) |
| ST-11 | Update the CLI skill, the session laws and the README | done | assets/skills/kodi-cli/SKILL.md and references/tickets.md, references/gate.md; src/bootstrap.ts (law 1 and its one exception, the kodi-build line); README.md (Build step, agents, the three keys). No artifact ID in any of them |
| ST-12 | Test task memory and its cleanup | done | tests/task-memory.test.ts (new), tests/tickets-commands.test.ts: several processes writing at once, a worktree reading the same file, each refusal, --new per author, JSON clean of warnings |
| ST-13 | Test worktrees, the merge, the guards and the gate base | done | tests/sub-task-worktrees.test.ts (new), tests/git.test.ts, tests/gate.test.ts, tests/config.test.ts, tests/helpers/git-repo.ts: conflict, rerun after each interrupted step, linked .env kept out, work not lost, a project root inside a repository |
| ST-14 | Test that init and upgrade install the judge and keep the keys | done | tests/init.test.ts (names reviewer today), tests/upgrade.test.ts, tests/assets-cli-surface.test.ts, tests/assets-approval-question.test.ts |
| ST-15 | Finish the CHANGELOG entry and set the version | done | CHANGELOG.md (the Unreleased entry of the earlier tickets gets its number and the lines of this one), package.json. The human names the version at the go-ahead; removing promote is a break. Published entries are never changed |
| ST-16 | Walk the three tickets by hand on a real project | done | pnpm build, then a project outside this repository. The human runs kodi init or kodi upgrade there: agents are denied both. Remove the project, its worktrees and any running server afterwards |

## 5. Technical Notes

- Carried over from the replaced documents, already built, so behaviour to preserve and proven by the existing regression tests, not new work. PRD-0017: NFR-03, NFR-04, NFR-05. FDD-0019: FR-01, FR-03, FR-06, FR-10, FR-12, FR-14, FR-15, NFR-01, NFR-03, NFR-04; the rewritten kodi-build skill must still state each of them
- Contract: FDD-0021 process flows, BR-01 to BR-21, Data Requirements and Error Handling; FDD-0020 process flows, BR-01 to BR-15; FDD-0019 UC-01 to UC-05
- Pattern: approvalStoreDir in src/approval.ts for a store in the common git directory, startSliceGit in src/git.ts for git steps with a dry run, RETIRED_ASSETS in src/commands/init.ts for a removed agent
- A skill may show only commands and flags the CLI has (tests/assets-cli-surface.test.ts), so the commands come before the skills that show them
- This ticket is itself built with the installed kodi, which still has reviewer and no sub task worktrees
- The sources are in assets/; .claude/ holds installed copies and is not edited. After the merge, the human runs kodi upgrade in this repository: it installs the judge, removes reviewer and migrates the documents, if that was not already done after the first ticket
- Task memory and worktree tests create their own repositories and remove them
- Artifact IDs never go in code, comments, test names, shipped skills or the CHANGELOG (ADR-0004)

## 6. Diagrams

## 7. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
| 1 |  |  |  |
