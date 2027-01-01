---
id: PRD-0015
slug: parallel-sub-task-builds
name: Parallel sub task builds
artifact: prd
type: feature
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2027-01-01 12:58 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2027-01-01 13:18 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0011
related_adrs:
  - ADR-0019
  - ADR-0020
  - ADR-0013
  - ADR-0011
  - ADR-0004
  - ADR-0008
  - ADR-0009
superseded_by:
---

# Parallel sub task builds

## Skeleton

1. **Overview** — Ready sub tasks built in parallel, each judged before merging.
2. **Problem Statement** — Sub tasks run one by one; defects are found late.
3. **Goals and Non-Goals** — Parallel, judged, uninterrupted, resumable; no spawning agent, no bus.
4. **Users and Use Cases** — The human who builds; session, engineers and judge.
5. **User Stories and Acceptance Criteria** — Six stories, from parallel build to resuming.
6. **User Experience** — One command, few interruptions; no visual design.
7. **Requirements** — Scheduling, foundation, worktrees, judge, returns, final review, task memory.
8. **Success Metrics** — Engineers at once, unjudged sub tasks, leftovers.
9. **Dependencies** — PRD-0016, PRD-0017, ADR-0019, ADR-0020, Claude Code, git.
10. **Assumptions and Constraints** — One machine, one branch, one level, one test queue.
11. **Risks** — Wrong foundation, conflicts, misjudged doubt, cost, leftovers.
12. **Milestones** — Specifications, then memory and worktrees, then the parallel build.
13. **Diagrams** — System context and the build loop.
14. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | `/kodi-build` builds the sub tasks of one ticket in parallel: each ready sub task gets an `engineer` and a worktree of its own, a `judge` checks it before it joins the ticket branch, and the agents share decisions, contracts and doubts in a memory of the ticket. |
| For whom | Developers who build tickets with kodi, and the agents that build for them. |
| Why now | The owner asked for it: "a meta aqui é fazer com que os sub tasks possam serem executados em paralelo e não sequencialmente" (HLD-0011). |

## 2. Problem Statement

- **Problem:** The sub tasks of a ticket are built almost always one after the other, in one shared checkout, and are reviewed only once, at the end of the ticket.
- **Who is affected:** Developers who wait for a ticket, and who are stopped for questions the project's documents already answer.
- **Impact of not solving it:** A ticket takes as long as all its sub tasks added together, and a defect in an early sub task is found only after the others were built on it.

### Evidence

| Evidence | Source (data, research, feedback) |
|---|---|
| "cada sub tarefas executará em um engineer dentro do orquestrador, e um outro sub agente de judge executará para garantir que todas as tarefas estão seguindo os padrões definidos" | Owner's story, HLD-0011 |
| "durante a criação de um ticket faça uma primeira sub tarefa de stubs e fundações daquilo que as outras sub tarefas irão precisar" | Owner's story, HLD-0011 |
| "Durante a execução da sub tarefa o agente não deverá fazer nenhuma pergunta não crítica e que não possa ser respondida pelos artefatos do projeto" | Owner's story, HLD-0011 |
| One `engineer` at a time, and a second only for an independent sub task that touches different files, in the same checkout | HLD-0011, discovery |
| The review runs once, at the end of the ticket | HLD-0011, discovery |
| Agents share nothing while they work | HLD-0011, discovery |

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | Sub tasks of one ticket that do not depend on each other are built at the same time (HLD-0011 G-01). |
| G-02 | Sub tasks built apart fit together, because their common contracts exist before they start (HLD-0011 G-03). |
| G-03 | No sub task reaches the ticket branch without the `judge`'s approval or the human's explicit acceptance (HLD-0011 G-04). |
| G-04 | Engineers work without stopping the human for non-critical questions (HLD-0011 G-05). |
| G-05 | Agents of one ticket share decisions, contracts and doubts directly, and that context survives `/clear` and a crash (HLD-0011 G-06). |

### Non-Goals

- A `build-orchestrator` agent, or any agent that spawns another: the session is the orchestrator.
- A message bus: task memory notifies nobody.
- Running tests or other checks in parallel.
- Splitting or promoting a sub task during the build: one that grows too big stays as it is and goes on.
- Building several tickets in one `/kodi-build`.
- A project-wide or long-term memory.
- A branch or a pull request per sub task on the remote.
- The sub task table, its dependencies and their validation: PRD-0016 holds them.
- The law on who decides a doubt, and the list of what is critical: PRD-0017 holds them.

## 4. Users and Use Cases

| User / Persona | Need | Use case |
|---|---|---|
| Developer | A ticket built faster, without losing quality | Runs `/kodi-build <ticket>`, gives the go-ahead, and is asked again only for what is critical or blocked. |
| Developer | Continue after an interruption | Runs `/kodi-build` on the same ticket after a `/clear` or a crash; the build goes on from where it stopped. |
| Maintainer of a project | Fit the build to the project | Sets how many engineers work at once, and what a new worktree needs. |
| Session | Keep the ticket moving | Starts ready sub tasks, wakes agents, merges approved work and writes sub task status. |
| `engineer` | Build one sub task apart from the others | Works in its own worktree, reads the shared contracts, records doubts, fixes what comes back. |
| `judge` | Keep the sub tasks coherent | Checks each sub task, answers doubts, and as a fresh instance reviews the whole ticket. |

## 5. User Stories and Acceptance Criteria

| ID | As a (user) | I want (capability) | So that (benefit) |
|---|---|---|---|
| US-01 | Developer | independent sub tasks built at the same time | the ticket is ready sooner |
| US-02 | Developer | every sub task checked before it joins the ticket branch | a defect is not built upon |
| US-03 | Developer | to be asked only what is critical | I can leave the build running |
| US-04 | Developer | a limit on how often work is sent back | a build never turns in circles without me |
| US-05 | Developer | an interrupted build to resume | a `/clear` or a crash loses no work |
| US-06 | Maintainer of a project | to configure engineers and worktrees | the build fits my project and my token budget |

### US-01 Acceptance Criteria

| # | Given (context) | When (action) | Then (expected result) |
|---|---|---|---|
| 1 | A ticket with four sub tasks that depend on nothing, and the default limit | The build starts | Three are built at once, and the fourth starts when a slot is free |
| 2 | A ticket whose ST-02 and ST-03 depend on ST-01 | The build starts | Only ST-01 is built; ST-02 and ST-03 start once ST-01 is on the ticket branch |
| 3 | Two sub tasks built at once that change the same lines | The second one is merged | Its own `engineer` resolves the conflict in its worktree, and the `judge` checks it again before it enters |

### US-02 Acceptance Criteria

| # | Given (context) | When (action) | Then (expected result) |
|---|---|---|---|
| 1 | A finished sub task | The `judge` approves it | It enters the ticket branch as one commit, and its worktree and temporary branch are gone |
| 2 | A finished sub task that breaks a contract another one relies on | The `judge` checks it | It goes back to the same `engineer` with what to fix, and the ticket branch does not change |
| 3 | All sub tasks are on the ticket branch | The final review runs | A freshly created `judge` decides from the diff and the criteria only |

### US-03 Acceptance Criteria

| # | Given (context) | When (action) | Then (expected result) |
|---|---|---|---|
| 1 | An `engineer` with a doubt that is not critical | It records the doubt | The `judge` answers it in task memory and the human is not asked |
| 2 | An `engineer` with a doubt that would change an acceptance criterion | It records the doubt | The human is asked, and the sub task waits for the ruling |

### US-04 Acceptance Criteria

| # | Given (context) | When (action) | Then (expected result) |
|---|---|---|---|
| 1 | A sub task already returned twice | The `judge` rejects it a third time | The human chooses to fix it another way, accept it as is, or stop; independent sub tasks go on |
| 2 | A final review that blocked twice, each followed by a fix | The next final review still blocks | The human decides |

### US-05 Acceptance Criteria

| # | Given (context) | When (action) | Then (expected result) |
|---|---|---|---|
| 1 | A build interrupted with two sub tasks in progress | `/kodi-build` runs again on the ticket | Finished sub tasks are not rebuilt, task memory is intact, and leftover worktrees and temporary branches are reused or removed |

### US-06 Acceptance Criteria

| # | Given (context) | When (action) | Then (expected result) |
|---|---|---|---|
| 1 | A project that limits engineers to one | The build runs | Sub tasks are built one at a time |
| 2 | A project that lists commands and files for a new worktree | A sub task starts | Its worktree is prepared with them before the `engineer` starts |
| 3 | A project with no such configuration | A sub task starts | Only `.env` is linked into its worktree |

## 6. User Experience

### Main Flow

| Step | User action | System response |
|---|---|---|
| 1 | Runs `/kodi-build <ticket>` | Asks every question it has and waits for the go-ahead |
| 2 | Gives the go-ahead | Starts the ticket and the ready sub tasks, up to the limit |
| 3 | Waits | Builds, judges and merges sub tasks; starts others as their dependencies enter the ticket branch |
| 4 | Answers a critical question, when there is one | Passes the ruling on; the other sub tasks did not stop |
| 5 | Chooses after a third rejection, when there is one | Fixes another way, accepts as is, or stops that sub task |
| 6 | Waits | A fresh `judge` reviews the whole ticket; a blocking finding is fixed and reviewed again |
| 7 | Receives the ticket in `To review` | Opens the pull request or hands the ticket off |

### Design References

| Reference | Link |
|---|---|
| N/A: the build has no screen of its own; the board's ticket sheet is in PRD-0019 | N/A |

## 7. Requirements

Behaviour detail is left to three FDDs planned from this PRD: "Build orchestration" for FR-01 to FR-09 and FR-17 to FR-28; "Sub task worktrees and their configuration" for FR-10 to FR-16; "Task memory" for FR-29 to FR-35.

### Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | `/kodi-build` starts every ready sub task of the ticket, each with an `engineer` of its own, as long as a slot is free; which sub tasks are ready comes from PRD-0016#FR-33. | Must |
| FR-02 | At most three engineers work at once by default; a ready sub task beyond the limit waits for a slot. | Must |
| FR-03 | The project can set another limit of engineers in its configuration. | Must |
| FR-04 | A dependent sub task starts only after every sub task it depends on is on the ticket branch, and so `done` (FR-28); the CLI refuses to start it earlier (PRD-0016#FR-10). | Must |
| FR-05 | A ticket with no sub task, created before they were mandatory, is built as a single sub task. | Must |
| FR-06 | When other sub tasks need common contracts, `/kodi-tasks` plans `ST-01` as the foundation: stubs, contracts and common files such as indexes and routes; the sub tasks that need it depend on it; a ticket with a single sub task has none. | Must |
| FR-07 | A stub is allowed only in the foundation, and only when another sub task of the same ticket fills it; the plan names that sub task. | Must |
| FR-08 | Sub tasks that touch the same region of the code get a dependency between them when the ticket is planned. | Must |
| FR-09 | A sub task that turns out too big is neither split nor promoted during the build: it goes on as it is. | Must |
| FR-10 | Each sub task is built in a worktree of its own, cut from the ticket branch (ADR-0020). | Must |
| FR-11 | The project can set, in `kodi-dev.yaml`, the commands to run and the files to link in a new worktree; without them, only `.env` is linked. | Must |
| FR-12 | When a worktree cannot be prepared, that sub task stops and its reason is shown; independent sub tasks go on. | Must |
| FR-13 | An approved sub task enters the ticket branch as one squash commit. | Must |
| FR-14 | After the merge, the worktree and the temporary branch of the sub task are removed. | Must |
| FR-15 | On a conflict, the sub task's own `engineer` brings the ticket branch into its worktree and resolves it, and the `judge` checks the sub task again before it enters. | Must |
| FR-16 | When a build resumes, worktrees and temporary branches left behind are detected and reused or removed. | Must |
| FR-17 | One `judge` follows the whole build and checks each sub task before it enters the ticket branch: the project's patterns, the acceptance criteria and coherence with the other sub tasks. | Must |
| FR-18 | The `judge` checks the foundation before any sub task that depends on it starts. | Must |
| FR-19 | The `judge` returns a sub task to the same `engineer`, with what to fix, at most twice. | Must |
| FR-20 | On the third rejection the human chooses: fix another way, accept as is, or stop. | Must |
| FR-21 | While one sub task waits for the human, the sub tasks that do not depend on it go on. | Must |
| FR-22 | An `engineer` with a doubt looks for the answer in the project's artifacts first, then records the doubt in task memory; the `judge` answers the ones that are not critical there. | Must |
| FR-23 | A critical doubt is brought to the human by the session, as PRD-0017#FR-20 and PRD-0017#FR-21 state. | Must |
| FR-24 | The session wakes the `judge` when a doubt waits, and the `engineer` when an answer or a return waits; it does not relay the content. | Must |
| FR-25 | Once every sub task is on the ticket branch, a freshly created `judge` reviews the whole ticket, seeing only the diff and the criteria. | Must |
| FR-26 | When the final review blocks, an `engineer` fixes the ticket in a new worktree, which enters as one more commit, and another fresh `judge` reviews again. | Must |
| FR-27 | After two failed rounds of the final review, the human decides. | Must |
| FR-28 | Only the session, in the ticket checkout, writes sub task status, and it marks a sub task `done` only once it is on the ticket branch. | Must |
| FR-29 | `kodi task-memory <ticket>` records an entry with its author, a text and one type: decision, contract, doubt, answer or notice. | Must |
| FR-30 | `kodi task-memory <ticket>` reads the entries of a ticket from any of its worktrees. | Must |
| FR-31 | Entries can be filtered, at least by unanswered doubts and by what changed since the last read. | Must |
| FR-32 | A change to a contract that other sub tasks use is recorded in task memory. | Must |
| FR-33 | The session writes into the ticket what must stay, before its memory is deleted. | Must |
| FR-34 | A ticket's memory is deleted when the CLI moves the ticket to `Done`. | Must |
| FR-35 | Whenever a ticket is started, the memory of tickets that reached `Done` outside the CLI is deleted. | Must |

### Non-Functional Requirements

| ID | Category | Requirement | Priority |
|---|---|---|---|
| NFR-01 | Concurrency | Several agents read and write one ticket's memory at once without losing an entry. | Must |
| NFR-02 | Reliability | After a `/clear` or a crash, the build resumes from the ticket, the branches and task memory, without rebuilding a finished sub task. | Must |
| NFR-03 | Integrity | Task memory never repeats sub task status. | Must |
| NFR-04 | Integrity | The final review receives no reasoning behind the code. | Must |
| NFR-05 | Security | Task memory stays on the machine and is never committed or pushed. | Must |
| NFR-06 | Security | A security finding blocks a sub task and the ticket. | Must |
| NFR-07 | Performance | Checks stay one at a time per repository, and a sub task is checked against the ticket branch, so what was already merged is not checked again. | Must |
| NFR-08 | Cost | The number of engineers can be lowered to one. | Must |
| NFR-09 | Portability | Preparing a worktree assumes no stack: it runs only what the project configured. | Must |
| NFR-10 | Safety | The git steps of a sub task are a dry run unless `--yes` (ADR-0009). | Must |
| NFR-11 | Maintainability | Code never names a kodi artifact, stubs included (ADR-0004). | Must |

## 8. Success Metrics

| Metric | Baseline | Target | How it is measured |
|---|---|---|---|
| Engineers at work on independent sub tasks | 1, rarely 2 | Up to 3 by default | A ticket with at least three independent sub tasks |
| Sub tasks that enter the ticket branch without the `judge`'s approval or the human's acceptance | All: review runs only at the end | 0 | Build record of each ticket |
| Non-critical questions asked to the human after the go-ahead | Not measured | 0 | Build record of each ticket |
| Worktrees and temporary branches left after a finished build | N/A: none exist | 0 | Listing of worktrees and branches after the build |
| Stubs left in a ticket in `To review` | N/A: stubs are forbidden | 0 | Final review |

## 9. Dependencies

| Dependency | Type | Owner | Status |
|---|---|---|---|
| PRD-0016: the ticket model, sub task dependencies and readiness | artifact | kodi | Draft |
| PRD-0017: who decides a doubt, and what is critical | artifact | kodi | Draft |
| ADR-0019: a shared context window per ticket | artifact | kodi | Draft |
| ADR-0020: sub task worktrees squashed into the ticket branch | artifact | kodi | Draft |
| ADR-0013: sub-agents spawned by the session, one level deep | artifact | kodi | Exists |
| Claude Code sub-agents, several at once and resumable | system | External | In use |
| git | system | External | In use |

## 10. Assumptions and Constraints

### Assumptions

- Claude Code can resume a sub-agent that handed back control, with its context intact.
- Most tickets have sub tasks independent enough for parallel work to pay for the extra worktrees.
- A ticket is built on one machine: task memory does not travel with a push or a clone.

### Constraints

| Constraint | Type |
|---|---|
| Every sub-agent is spawned by the session, one level deep (ADR-0013). | technical |
| One ticket, one branch, one pull request (PRD-0016#FR-17). | technical |
| One test process per repository. | technical |
| On `local`, sub task status lives in the versioned ticket file, so only one checkout may write it (ADR-0008). | technical |
| Engineers get no automatic check when they stop: only the session does. | technical |

## 11. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| The foundation has a wrong contract and every sub task builds on it | Medium | High | The `judge` checks it before any dependent starts; contract changes are recorded in task memory. |
| Two parallel sub tasks conflict at the merge | Medium | Medium | Overlapping sub tasks depend on each other; common files are in the foundation; the author resolves and the `judge` checks again. |
| The `judge` decides a doubt that was critical | Medium | High | A fixed list of what is critical; decisions stay in task memory; a fresh `judge` does the final review. |
| A stub is never filled | Low | High | Each stub names the sub task that fills it; the final review blocks what is left. |
| Checks queue and cancel the gain | Medium | Medium | Checks scoped to the ticket branch; a configurable limit. |
| Token cost grows with parallel engineers | High | Medium | Three at a time by default, lower per project. |
| A crash leaves worktrees or temporary branches behind | Medium | Low | The build detects and reuses or removes them when it resumes. |
| Preparing a worktree is slow or fails in a large project | Medium | Medium | The project chooses the commands and links; a failure stops only that sub task, with its reason. |

## 12. Milestones

| Milestone | Deliverable | Target date |
|---|---|---|
| Specifications approved | This PRD, ADR-0019, ADR-0020 and the three FDDs | No date set in HLD-0011 |
| Ground ready | Task memory; sub task worktrees and their configuration | No date set in HLD-0011 |
| Parallel build | Scheduling, `judge`, returns and final review | No date set in HLD-0011 |

## 13. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for parallel sub task builds
    Person(human, "Developer", "Gives the go-ahead, rules on critical questions")
    System(build, "Parallel build", "Builds, judges and merges the sub tasks of one ticket")
    System_Ext(claude, "Claude Code", "Runs the session and its sub-agents")
    System_Ext(git, "Git repository", "Ticket branch and sub task worktrees")
    System_Ext(tickets, "Tickets and sub tasks", "Dependencies, readiness and status")
    Rel(human, build, "Runs, answers")
    Rel(build, claude, "Runs engineers and the judge on")
    Rel(build, git, "Cuts, merges and removes worktrees")
    Rel(build, tickets, "Reads ready sub tasks, writes status")
```

### Other Diagrams

```mermaid
flowchart TD
    A["Ticket started"] --> B["Ready sub tasks, up to the limit"]
    B --> C["Worktree cut and prepared"]
    C --> D["engineer builds the sub task"]
    D -->|doubt| E["Recorded in task memory, judge answers"]
    E --> D
    D -->|critical question| H["Human rules"]
    H --> D
    D --> F["judge checks the sub task"]
    F -->|returned, at most twice| D
    F -->|third rejection| H
    F -->|approved| G["One commit on the ticket branch"]
    G -->|conflict| D
    G --> I["Worktree and temporary branch removed"]
    I -->|sub tasks left| B
    I -->|none left| J["Fresh judge: final review"]
    J -->|blocking, at most two rounds| L["engineer fixes in a new worktree, one more commit"]
    L --> J
    J -->|still blocking| M["Human decides"]
    J -->|pass| K["PR or hand-off: To review"]
```

## 14. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
