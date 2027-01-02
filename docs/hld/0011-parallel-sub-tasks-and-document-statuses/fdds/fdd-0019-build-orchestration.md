---
id: FDD-0019
slug: build-orchestration
name: Build orchestration
artifact: fdd
type: feature
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2027-01-01 13:18 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2027-01-01 13:43 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0015
  - PRD-0017
related_adrs:
  - ADR-0013
  - ADR-0019
  - ADR-0020
  - ADR-0004
  - ADR-0011
  - ADR-0017
  - ADR-0021
superseded_by:
supersedes:
  - FDD-0012
---

# Build orchestration

## Skeleton

1. **Overview** — One ticket, sub tasks in parallel, judged, in To review.
2. **Scope** — Build steps and agents; not worktree, memory or ticket internals.
3. **References** — HLD-0011, PRD-0015, PRD-0017, cited ADRs and FDDs.
4. **Actors** — Human, session, engineer, build judge, final judge, CLI.
5. **Functional Requirements** — Go-ahead, scheduling, doubts, judging, merging, final review, resuming.
6. **Use Cases** — Build, settle a doubt, third rejection, final review, resume.
7. **Business Rules** — Who writes what; limits on returns and rounds.
8. **Data Requirements** — Hand-backs, verdicts, returns, rulings, deviation lines.
9. **User Interface** — Session questions, rulings and the closing report.
10. **Error Handling** — Failed preparation, conflict, lost agent, rejection, blocked ticket.
11. **Non-Functional Requirements** — Security blocks; resumable; clean final review; no full gate.
12. **Assumptions and Dependencies** — Resumable sub-agents; stack in CLAUDE.md; kodi modules.
13. **Diagrams** — Build components; the build loop.
14. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The steps of `/kodi-build <ticket>`: the session orchestrates one ticket from its questions and go-ahead, through an `engineer` per sub task working in parallel and a `judge` that checks each one, to a final review by a fresh `judge` and a PR in To review. |
| Purpose | Details PRD-0015 FR-01 to FR-09 and FR-17 to FR-28, and the `/kodi-build` capability of PRD-0017, to the level of steps, rules and outcomes: one ticket, one branch, one PR. Replaces FDD-0012. |

## 2. Scope

### In Scope

- The questions, the reading of the ticket's context, and the go-ahead.
- Which sub tasks start, when, and how many at once.
- What an `engineer` receives, does and hands back, the foundation and its stubs included.
- Doubts: who answers, and how the session wakes agents.
- The `judge`: its checks, its verdict, its returns, and the comments it edits.
- The third rejection, the final review, its fixes, and the human's choices.
- Sub task status, deviations, what is written into the ticket, the move to To review, and the PR with its hand-off.
- Resuming a build after a `/clear`, a crash, or Change it on the Done question.
- What the command recommends at the end, and where leftovers go.

### Out of Scope

- The commands that cut, prepare, merge and remove worktrees, and their keys: FDD-0021 holds them.
- The fields, filters and cleanup of task memory: FDD-0020 holds them.
- Ticket statuses, sub task dependencies, readiness, the slice branch, and Done as the human's sign-off: FDD-0022 holds them.
- How a ticket is split and its foundation planned: FDD-0025 holds it.
- How a scoped check runs: FDD-0007 holds it.
- The PR template, work item linking, and the hand-off inside `kodi pr create`: FDD-0008 holds them.

## 3. References

| Reference | Description |
|---|---|
| HLD-0011 | The parallel build this command becomes. |
| PRD-0015 | Parallel sub task builds: the requirements this FDD details. |
| PRD-0017 | The laws, the judge's exception and the list of what is critical. |
| ADR-0004 | Code never references an artifact, stubs included; the `judge` removes the references it finds. |
| ADR-0011 | The full gate is never run in the flow. |
| ADR-0013 | Neutral role-based sub-agents, spawned by the session one level deep. |
| ADR-0017 | Which laws the CLI and hooks enforce, and which are instructed. |
| ADR-0019 | Task memory: a shared context window, not a message bus. |
| ADR-0020 | Sub task worktrees squashed into the ticket branch. |
| ADR-0021 | Only a human approves; Done is the human's. |
| FDD-0007 | The `kodi-gate` block and the scoped checks the criteria name. |
| FDD-0008 | The PR and the hand-off that go together. |
| FDD-0020 | `kodi task-memory`. |
| FDD-0021 | `kodi tickets worktree`, and the `engineers` key. |
| FDD-0022 | Ticket start, ready sub tasks, sub task status, the move to To review, and Done. |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Human | user | Answers the questions, gives the go-ahead, rules on critical doubts, third rejections, blocked reviews and deviations, and later decides Done. |
| Session | system | The orchestrator: asks every question, runs `kodi` and git in the ticket checkout, spawns and wakes agents, merges, and alone writes sub task status. |
| `engineer` | system | Builds one sub task, with its tests, in its own worktree; fixes what comes back and resolves its conflicts. One per piece of work. |
| `judge` (build) | system | One for the whole build: checks each sub task before it enters the ticket branch, and answers doubts that are not critical. |
| `judge` (final) | system | A freshly created one for each final review: sees only the diff and the criteria, and edits nothing. |
| kodi CLI | system | `kodi spec context`, `kodi tickets`, `kodi tickets worktree`, `kodi task-memory`, `kodi gate --scoped`, `kodi pr create`. |

## 5. Functional Requirements

FR-05 of FDD-0012, the second `engineer` in the same checkout, is dropped; its number is not reused.

| ID | Requirement | Source |
|---|---|---|
| FR-01 | The session is the orchestrator. It asks every question: the ticket, a complement, branch or worktree. | PRD-0017#FR-13 |
| FR-02 | The session reads `kodi spec context <key>`: the ticket whole, plus only what it cites of other artifacts, their corrections included. | PRD-0017#FR-13, PRD-0017#FR-02 |
| FR-03 | The questions end on a go-ahead, `Start` or `Change it`; nothing moves before `Start`; then the session runs `kodi tickets start <key> --yes`. | PRD-0017#FR-13 |
| FR-04 | An `engineer` builds one sub task, with its tests, in the worktree of that sub task, and commits there. | PRD-0017#FR-13, PRD-0015#FR-10 |
| FR-06 | The session alone writes sub task status, with `kodi tickets subtask set`, in the ticket checkout. | PRD-0015#FR-28 |
| FR-07 | The final review always runs, by a freshly created `judge`, on the diff of the ticket, the directory to run checks in and the numbered criteria, and nothing else. | PRD-0015#FR-25, PRD-0017#FR-13 |
| FR-08 | The final `judge` runs the regression tests and the other checks the criteria name first, then returns MET or NOT MET per criterion, security findings, the refactoring the ticket's code needs, stubs left, and other defects. | PRD-0015#FR-25 |
| FR-09 | When the final review blocks, an `engineer` fixes the ticket in a new worktree, which enters as one more commit, and another fresh `judge` reviews again; after two such rounds still blocking, the human decides: fix another way, accept as is, or stop, without "accept as is" while a security finding is open. | PRD-0015#FR-26, PRD-0015#FR-27 |
| FR-10 | A security finding blocks a sub task and the ticket like any unmet criterion, and is fixed in this ticket. | PRD-0015#NFR-06 |
| FR-11 | The one thing the build's `judge` edits is a comment that references a kodi artifact, in the files the sub task touches: it removes the reference, keeps what the comment says about the code, and commits it in the sub task's worktree before its verdict. | PRD-0015#NFR-11 |
| FR-12 | Every `DEVIATION:` line, an `engineer`'s or a `judge`'s, goes to the human before the close. | PRD-0017#FR-01 |
| FR-13 | The ticket moves to To review only when every sub task is `done`, or promoted in an old ticket, and every criterion is MET or its deviation accepted by the human. | PRD-0017#FR-13 |
| FR-14 | `kodi pr create` opens the PR and hands the ticket off; on the local board, `kodi tickets hand-off` hands it off. | PRD-0017#FR-13 |
| FR-15 | `/kodi-build` recommends no other command. It lists what was left out of the ticket and suggests gathering those leftovers in one HLD in `draft`. | PRD-0017#FR-04, PRD-0017#FR-19 |
| FR-16 | The session starts every sub task `kodi tickets subtask list-ready <key>` gives, each with an `engineer` of its own, while fewer engineers than `engineers` are at work. | PRD-0015#FR-01, PRD-0015#FR-02, PRD-0015#FR-03 |
| FR-17 | After each merge the session asks again which sub tasks are ready and starts them. | PRD-0015#FR-04 |
| FR-18 | A ticket with no sub task is built as one piece of work, `WHOLE`. | PRD-0015#FR-05 |
| FR-19 | The `engineer` of the foundation may leave a stub only where the ticket's plan names the sub task that fills it; every other `engineer` leaves none. | PRD-0015#FR-06, PRD-0015#FR-07 |
| FR-20 | A sub task that turns out too big goes on as it is; the `engineer` says so in task memory. | PRD-0015#FR-09 |
| FR-21 | One `judge` follows the build and checks each sub task before the merge: the checks its criteria name, the project's patterns, the criteria it serves, and coherence with the other sub tasks and the contracts in task memory. | PRD-0015#FR-17 |
| FR-22 | The foundation is checked and merged before any sub task that depends on it starts. | PRD-0015#FR-18 |
| FR-23 | The `judge` returns a sub task to the same `engineer` at most twice, with what to fix recorded in task memory. | PRD-0015#FR-19 |
| FR-24 | On the third rejection the session asks the human: fix another way, accept as is, or stop; while a security finding is open, only fix another way or stop. | PRD-0015#FR-20, PRD-0015#NFR-06 |
| FR-25 | While one sub task waits for the human, the sub tasks that do not depend on it go on. | PRD-0015#FR-21 |
| FR-26 | An `engineer` with a doubt looks in the project's artifacts first, then records it in task memory; the `judge` answers there the doubts that are not critical. | PRD-0015#FR-22, PRD-0017#FR-20 |
| FR-27 | The session asks the human every critical doubt, and records the ruling in task memory. | PRD-0015#FR-23, PRD-0017#FR-21 |
| FR-28 | The session wakes the `judge` when a doubt waits and the `engineer` when an answer or a return waits; it says what to read, never the content. | PRD-0015#FR-24 |
| FR-29 | An `engineer` that changes a contract other sub tasks use records the new one in task memory before it hands back. | PRD-0015#FR-32 |
| FR-30 | On a conflict at the merge, the sub task's own `engineer` resolves it in its worktree and the `judge` checks again. | PRD-0015#FR-15 |
| FR-31 | The session marks a sub task `done` only after its merge succeeded. | PRD-0015#FR-28 |
| FR-32 | Before the hand-off, the session writes into the ticket what must stay of task memory. | PRD-0015#FR-33 |
| FR-33 | `/kodi-build` on a started ticket resumes it: finished sub tasks are not rebuilt, and leftover worktrees are reused or removed. | PRD-0015#FR-16, PRD-0015#NFR-02 |
| FR-34 | `kodi init` and `kodi upgrade` install the `judge` agent and remove `reviewer`. | PRD-0017#FR-22 |

## 6. Use Cases

### UC-01: Build one ticket

- **Actor:** Human
- **Preconditions:** The ticket is on the board, created by `/kodi-tasks` (FDD-0025).
- **Postconditions:** Every sub task is on the ticket branch as one commit, the ticket is reviewed and in To review with its PR, or handed off on the local board; no sub task worktree or temporary branch is left.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Runs `/kodi-build <ticket>`. | The session asks which ticket, any complement, and branch or worktree. |
| 2 | Answers each question. | The session reads `kodi spec context <key>` and asks for the go-ahead, showing the order of the sub tasks and which run in parallel. |
| 3 | Picks `Start`. | The session runs `kodi tickets start <key> --yes` and spawns the build's `judge` when there is first something for it to do. |
| 4 | — | For each ready sub task with a free slot: the session runs `kodi tickets worktree add`, sets the sub task `in progress`, and spawns its `engineer` with the absolute path of the worktree. |
| 5 | — | Each `engineer` reads task memory, builds, runs its checks with `kodi gate --scoped`, commits and hands back `READY <commit>`. |
| 6 | — | The `judge` checks the sub task in its worktree and hands back `APPROVED <commit>`. |
| 7 | — | The session merges that commit, sets the sub task `done`, and goes back to step 4 while sub tasks are left. |
| 8 | — | With every sub task on the ticket branch, a fresh `judge` does the final review and returns `pass`. |
| 9 | Rules on each `DEVIATION:` line. | The ruling is written into the ticket, with what must stay of task memory. |
| 10 | — | `kodi pr create` opens the PR and hands the ticket off; the ticket is in To review. |
| 11 | Later answers the Done question (FDD-0022). | — |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-01 | alternative | 3 | The human picks `Change it` | The questions start again; nothing on the board or in git moves. |
| AF-02 | exception | 8 | The verdict is `blocking` | UC-04. |
| AF-03 | exception | 8 | Still `blocking` after two rounds | The human decides (UC-04). |
| AF-04 | exception | 6 | A security finding, here or in the final review | It blocks like an unmet criterion and is fixed in this ticket. |
| AF-05 | alternative | 10 | The board is local | `kodi tickets hand-off` hands the ticket off, with no PR. |
| AF-06 | exception | 4 | The worktree cannot be prepared | The sub task is not started; the human sees the reason; independent sub tasks go on. `add` runs again once the human says the cause is fixed. |
| AF-07 | alternative | 5 | The `engineer` has a doubt | UC-02. |
| AF-08 | exception | 6 | The `judge` returns the sub task | It records what to fix and hands back `RETURNED`; the session wakes the same `engineer`; back to step 5. |
| AF-09 | exception | 6 | It would be the third return | UC-03. |
| AF-10 | exception | 7 | The merge conflicts | The session wakes the sub task's `engineer`, which brings `slice/<key>` in, resolves and commits; back to step 6. |
| AF-11 | alternative | 4 | The ticket has no sub task | One `engineer` builds the whole ticket as `WHOLE`; no sub task status is written. |
| AF-12 | exception | 5 | The `engineer` cannot go on for another reason | It hands back `BLOCKED <reason>`; the session shows it to the human; independent sub tasks go on. |
| AF-22 | exception | 3 | The ticket's own worktree cannot be prepared | `start` refuses and the ticket is not moved; the human sees the reason; the session runs `start` again once the human says the cause is fixed. |

### UC-02: Settle a doubt

- **Actor:** `engineer`
- **Preconditions:** The project's artifacts do not answer the doubt.
- **Postconditions:** The doubt has an answer in task memory, and the `engineer` has read it.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Records the doubt, with `--critical` when it is on the critical list. | Task memory gives its number. |
| 2 | Goes on with what does not depend on it, and hands back `WAITING #<number>` when nothing is left. | The session looks at unanswered doubts each time an agent hands back. |
| 3 | — | The session wakes the `judge`: doubts wait. The `judge` answers in task memory. |
| 4 | — | The session wakes the `engineer`: an answer waits. |
| 5 | Reads `list --new` and goes on. | — |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-13 | alternative | 3 | The doubt is critical | The session asks the human and records the ruling as the answer; the `judge` is not asked. |
| AF-14 | alternative | 3 | The `judge` finds the doubt critical, or is not sure | It escalates the doubt; the session asks the human. |
| AF-15 | alternative | 5 | The answer changes what was already built | The `engineer` changes it before it hands back `READY`. |

### UC-03: Decide a third rejection

- **Actor:** Human
- **Preconditions:** The `judge` returned a sub task twice and rejects it again.
- **Postconditions:** The ruling is in task memory, and the sub task goes on, is merged or stays stopped.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | — | The session shows what is still wrong and asks: `Fix another way`, `Accept as is` or `Stop`; with a security finding open, only `Fix another way` or `Stop`. Independent sub tasks go on. |
| 2 | Picks `Fix another way` and says how. | The ruling is recorded; the session wakes the `engineer`; the count of returns starts again. |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-16 | alternative | 2 | No security finding is open and the human picks `Accept as is` | The ruling is written beside the criterion in the ticket; the session merges the commit the `judge` checked. |
| AF-17 | alternative | 2 | The human picks `Stop` | The sub task stays `in progress` with its worktree and work; what depends on it does not start; the ticket does not reach To review. |

### UC-04: Fix what the final review blocks

- **Actor:** Session
- **Preconditions:** Every sub task is on the ticket branch; the final review returned `blocking`.
- **Postconditions:** A fresh final review passes, or the human decided.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Records the findings in task memory as a `notice` about `FIX-NN`. | They survive a crash. |
| 2 | Runs `kodi tickets worktree add <key> FIX-NN --yes` and spawns an `engineer`. | The `engineer` reads the findings, fixes, checks, commits and hands back `READY <commit>`. |
| 3 | Merges that commit. | One more commit on the ticket branch. |
| 4 | Spawns another fresh `judge`. | The whole ticket is reviewed again. |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-18 | exception | 4 | It blocks again after the first round | A second round, from step 1. |
| AF-19 | exception | 4 | It blocks again after the second round | The human picks `Fix another way`, which opens two more rounds, `Accept as is` or `Stop`; with a security finding open, only `Fix another way` or `Stop`. |

### UC-05: Resume a build

- **Actor:** Human
- **Preconditions:** The ticket is `In progress`, or in `To review` with an open sub task after Change it.
- **Postconditions:** The build goes on from where it stopped.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Runs `/kodi-build <ticket>`. | The session reads the ticket, `kodi tickets worktree list <key>` and task memory. |
| 2 | — | It shows what is finished, what was under way and what is left, and asks for the go-ahead. |
| 3 | Picks `Start`. | An `In progress` ticket is started again, which reuses its branch; a `To review` one is not moved: the session only goes to its branch. |
| 4 | — | Each sub task is taken up as the table of BR-28 says, with new agents that read task memory whole. |
| 5 | — | The build goes on at UC-01 step 4. |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-20 | alternative | 4 | A doubt, a return or a ruling was waiting | It is still in task memory, and the session wakes or asks as usual. |
| AF-21 | alternative | 4 | The build stopped during the final review | A fresh `judge` reviews again; the rounds already done still count. |

## 7. Business Rules

BR-02 of FDD-0012, no two engineers on the same file, is dropped; its number is not reused.

| ID | Rule |
|---|---|
| BR-01 | Nothing on the board or in git moves before the human picks `Start`. |
| BR-03 | Only the session writes sub task status, and only in the ticket checkout. |
| BR-04 | The final review always runs, for every ticket, and sees only the diff, the directory to run checks in and the numbered criteria. |
| BR-05 | A round of the final review is one fix and the review after it; two rounds at most before the human decides. |
| BR-06 | A security finding blocks like any unmet criterion, and is never accepted as is, in a sub task or in the final review: while one is open the human is offered only `Fix another way` and `Stop`. |
| BR-07 | The build's `judge` edits nothing but comments that reference a kodi artifact, in the files the sub task touches; the final `judge` edits nothing, and reports one that is left as a finding to fix (ADR-0004; ADR-0017). |
| BR-08 | Every `DEVIATION:` line goes to the human before the close. |
| BR-09 | The ticket moves to To review only when every sub task is settled and every criterion is MET or its deviation accepted (FDD-0022). |
| BR-10 | The PR and the hand-off go together (FDD-0008). |
| BR-11 | The full gate is never run; the checks the criteria name stand in for it (ADR-0011). |
| BR-12 | Done is the human's (ADR-0021; FDD-0022). |
| BR-13 | Only the session spawns agents; no agent spawns another (ADR-0013). |
| BR-14 | An `engineer` holds a slot only while it works. One that handed back frees it; one that is woken takes the next free slot before any new sub task does. |
| BR-15 | An `engineer` works only in its worktree, given as an absolute path, and runs every command there; it never pushes, never writes the ticket and never runs `kodi tickets worktree`. |
| BR-16 | An `engineer` runs its own checks before it hands back, because no hook does it when a sub-agent stops. |
| BR-17 | An `engineer` hands back `READY` only with everything committed. |
| BR-18 | The commit that is merged is the one the `judge` approved or the human accepted; a fix of the final review is merged as its `engineer` handed it back, and the next final review judges it. |
| BR-19 | A stub says in the code what is missing, without naming a sub task or any artifact; the plan is where the sub task that fills it is named. |
| BR-20 | The `judge` rejects a foundation with a stub no sub task fills, and a sub task that leaves unfilled a stub it was to fill. |
| BR-21 | A return is a `notice` of the `judge` about the sub task; returns are counted there since the human's last ruling on it, so the count survives a crash. A check after a conflict counts like any other. |
| BR-22 | A critical doubt is never answered by the `judge`, and a `judge` that is not sure treats it as critical. |
| BR-23 | The session never copies the text of a doubt, an answer or a return into a wake-up: it gives the ticket, the entry number and what to do. |
| BR-24 | A deviation the human accepts is written beside its criterion in the ticket, so the final `judge` reads it as part of the criteria. |
| BR-25 | What must stay goes into the ticket's Technical Notes with `kodi tickets amend`, before the hand-off: the human's rulings, and the decisions and contracts that later work relies on. |
| BR-26 | When an old ticket with no sub task needs such an edit, the draft gives it one sub task for the whole work, set `done`, because a content edit demands one (FDD-0022). |
| BR-27 | The session commits a change to the ticket's content before it cuts the next worktree; changes of status in the ticket file are committed with the hand-off. |
| BR-28 | On resume: a sub task already on the ticket branch is set `done` and its leftovers removed; one `in progress` with a worktree goes on in it; one `in progress` without a worktree starts again; one `todo` starts when it is ready; one `done` is not rebuilt. |
| BR-29 | Work is deleted only when the human says so: the session never passes `--discard` by itself. |
| BR-30 | The `judge`'s decisions of the build are listed in the closing report, so the human can see what was decided without them. |

## 8. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| Go-ahead | Choice | enum | yes | `Start` or `Change it`. |
| Sub task | Status | enum | yes | Written only by the session; the ticket moves on when each is settled (FDD-0022). |
| `engineer` brief | Ticket and piece of work | string | yes | The key, and `ST-NN`, `FIX-NN` or `WHOLE`. |
| `engineer` brief | Worktree | path | yes | Absolute. |
| `engineer` brief | Criteria | list | yes | The numbered criteria the piece of work serves. |
| `engineer` hand-back | Outcome | enum | yes | `READY <commit>`, `WAITING #<number>` or `BLOCKED <reason>`. |
| `judge` verdict | Outcome | enum | yes | `APPROVED <commit>`, or `RETURNED #<number>` naming the entry that says what to fix. |
| Final verdict | Criterion outcome | enum | yes | `MET` or `NOT MET`, one per numbered criterion. |
| Final verdict | Security findings | list | yes | Any open finding blocks. |
| Final verdict | Refactoring | list | yes | Only the refactoring the ticket's code needs. |
| Final verdict | Stubs left | list | yes | Any stub left blocks. |
| Final verdict | Other defects | list | yes | Defects the diff introduces. |
| Final verdict | Verdict | enum | yes | `pass` or `blocking`. |
| Human ruling | Choice | enum | yes | `Fix another way`, `Accept as is` or `Stop`; no `Accept as is` while a security finding is open. |
| Human ruling | Text | string | no | Required with `Fix another way`; kept in the human's words. |
| Deviation | `DEVIATION:` line | string | no | From an `engineer` or a `judge`: the criterion and what was built instead. |

## 9. User Interface

| Screen | Element | Behavior |
|---|---|---|
| Claude Code session | Questions | One at a time, in order: the ticket, a complement, branch or worktree. |
| Claude Code session | Go-ahead | `Start` or `Change it`, with a summary of the ticket, its criteria and sub tasks, their order, how many engineers work at once, the branch or worktree, and the close. |
| Claude Code session | Progress | One line when a sub task starts, is returned, is merged or waits for the human. |
| Claude Code session | Critical doubt | The doubt, what the artifacts say, options and a recommendation. |
| Claude Code session | Third rejection, blocked review | What is still wrong, then `Fix another way`, `Accept as is` or `Stop`; `Accept as is` is not shown while a security finding is open. |
| Claude Code session | Deviation | Each `DEVIATION:` line goes to the human as a question before the close. |
| Claude Code session | Report | The outcome per criterion, every deviation and its ruling, the `judge`'s decisions, what was stopped and where its work is, and the PR. |

### Design References

| Reference | Link |
|---|---|
| None | N/A: the interaction is text in a terminal session, with no mockup. |

## 10. Error Handling

| Condition | System response | Message |
|---|---|---|
| The human picks `Change it` | The questions start again; nothing moves. | The first question again. |
| A sub task worktree cannot be prepared | That sub task stays `todo`; the others go on. | What `kodi tickets worktree add` printed. |
| The ticket's own worktree cannot be prepared | The build does not start; the ticket is not moved. | What `kodi tickets start` printed. |
| A dependency is not settled | The CLI refuses; the session starts only what is ready. | As FDD-0022 states. |
| The `judge` returns a sub task | The session wakes the same `engineer`. | The number of the entry to read. |
| A third rejection | The human chooses. | What is still wrong, and the choices: three, or two while a security finding is open. |
| A conflict at the merge | The ticket branch does not change; the `engineer` resolves and the `judge` checks again. | The files in conflict. |
| An agent cannot be woken | The session spawns a new one of the same role, with the same worktree and task memory. | None to the human. |
| The final review returns `blocking` | A fix in a new worktree, then a fresh review on a new diff. | The findings, in task memory. |
| Still `blocking` after two rounds | The human decides. | The failing output and the session's diagnosis. |
| A security finding | It blocks like an unmet criterion; it is fixed in this ticket. | The finding, with its file and line. |
| A `DEVIATION:` line | It goes to the human before the close. | The criterion, what was built, and the evidence. |
| A sub task open or a criterion NOT MET | The ticket does not move to To review; the build ends with its report. | What is still open, and how to resume. |

## 11. Non-Functional Requirements

NFR-02 of FDD-0012, engineers never share a file, is dropped; its number is not reused.

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Security | A security finding blocks the sub task and the ticket like an unmet criterion. |
| NFR-03 | Integrity | The final `judge` sees only the diff, the directory to run checks in and the numbered criteria: no reasoning behind the code, no task memory, no earlier verdict. |
| NFR-04 | Performance | The full gate is never run; the checks the criteria name run through `kodi gate --scoped`, one at a time per repository (ADR-0011; FDD-0007). |
| NFR-05 | Reliability | After a `/clear` or a crash, everything a resumed build needs is in the ticket, the branches and task memory. |
| NFR-06 | Cost | With `engineers: 1`, sub tasks are built one at a time. |
| NFR-07 | Usability | After the go-ahead, the human is asked only what is critical, rejected three times, blocked, or a deviation. |

## 12. Assumptions and Dependencies

### Assumptions

- The project's thin `CLAUDE.md` names the stack and the gate `engineer` and `judge` work with.
- The ticket's acceptance criteria name the checks that stand in for the full gate (FDD-0025).
- Claude Code can resume a sub-agent that handed back control, with its context intact; when it cannot, a new one goes on from the worktree and task memory.

### Dependencies

| Dependency | Owner |
|---|---|
| PRD-0015: parallel sub task builds | kodi |
| PRD-0017: the commands, laws and flow | kodi |
| ADR-0004, ADR-0011, ADR-0013, ADR-0017, ADR-0019, ADR-0020, ADR-0021 | kodi |
| FDD-0007: the scoped checks | kodi |
| FDD-0008: the PR and the hand-off | kodi |
| FDD-0020: task memory | kodi |
| FDD-0021: sub task worktrees and their configuration | kodi |
| FDD-0022: the ticket lifecycle | kodi |
| Claude Code sessions and sub-agents | External |

## 13. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for the build orchestration
    Container_Boundary(harness, "Agent harness") {
        Component(orch, "Session", "Claude Code session", "Asks, schedules, wakes, merges, writes sub task status, closes")
        Component(skill, "Skill", "kodi-build", "The steps of the command")
        Component(eng, "engineer", "Sub-agent, one per sub task", "Builds in its own worktree, with tests")
        Component(judge, "judge", "Sub-agent, one per build", "Checks sub tasks, answers doubts")
        Component(final, "final judge", "Sub-agent, fresh each time", "Reviews the whole ticket")
    }
    Component_Ext(cli, "kodi CLI", "kodi tickets, worktree, pr", "Context, readiness, status, worktrees, PR and hand-off")
    Component_Ext(memory, "Task memory", "kodi task-memory", "Doubts, answers, contracts, returns, rulings")
    Rel(orch, skill, "Follows")
    Rel(orch, eng, "Spawns and wakes, up to the limit")
    Rel(orch, judge, "Spawns once and wakes")
    Rel(orch, final, "Spawns, always")
    Rel(orch, cli, "Calls")
    Rel(eng, memory, "Records and reads")
    Rel(judge, memory, "Records and reads")
    Rel(orch, memory, "Sees what waits, records rulings")
```

### Other Diagrams

```mermaid
flowchart TD
    A["/kodi-build ticket"] --> B["Questions, kodi spec context"]
    B --> C["Go-ahead"]
    C -->|Change it| B
    C -->|Start| D["kodi tickets start"]
    D --> E["Ready sub tasks with a free slot: worktree, in progress, engineer"]
    E --> F["engineer hands back"]
    F -->|WAITING| G["judge answers, or the human when critical"]
    G --> F
    F -->|READY| H["judge checks"]
    H -->|RETURNED, at most twice| F
    H -->|third rejection| I["Human: fix another way, stop, or accept as is when no security finding is open"]
    I -->|fix another way| F
    H -->|APPROVED| J["Merge, one squash commit"]
    I -->|accept as is| J
    J -->|conflict| F
    J --> K["Sub task done"]
    K -->|sub tasks left| E
    K -->|none left| L["Fresh judge: final review"]
    L -->|blocking, two rounds at most| M["Fix in a new worktree, one more commit"]
    M --> L
    L -->|still blocking| N["Human decides"]
    L -->|pass| O["Deviations to the human, what must stay into the ticket"]
    O --> P["kodi pr create, or kodi tickets hand-off: To review"]
```

## 14. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
