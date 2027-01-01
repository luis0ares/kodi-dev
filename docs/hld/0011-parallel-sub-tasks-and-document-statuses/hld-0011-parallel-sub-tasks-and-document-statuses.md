---
id: HLD-0011
slug: parallel-sub-tasks-and-document-statuses
name: Parallel sub tasks and document statuses
artifact: hld
type: feature
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2027-01-01 12:51 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2027-01-01 12:57 (UTC-03:00)
open_questions: 0
---

# Parallel sub tasks and document statuses

## Skeleton

1. **Overview** — Parallel, judged sub tasks; document statuses that say what happened.
2. **Background and Problem** — Owner's two stories; sequential sub tasks, one overloaded status.
3. **Goals and Non-Goals** — Parallel judged sub tasks; superseded, amended and deprecated told apart.
4. **Proposed Solution** — Sub task and build capabilities; then document status capabilities.
5. **High-Level Architecture** — Session, engineers, judge; document lifecycle, lint, upgrade, board.
6. **External Dependencies and Integrations** — Git, Node's SQLite, Claude Code, Azure DevOps.
7. **Key Decisions** — Rulings made on both subjects; five need an ADR.
8. **Non-Functional Considerations** — Concurrency, durability, integrity, compatibility, cost.
9. **Assumptions and Constraints** — One-level spawning, one branch, full replacement today.
10. **Risks** — Conflicts, judge error, token cost, missed corrections, unmigrated documents.
11. **Derived Artifacts** — Five PRDs, four ADRs, eight FDDs; most are replacements.
12. **Diagrams** — Context, containers, the build loop, document statuses.
13. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | (1) Parallel sub tasks: every ticket is split into sub tasks with declared dependencies, and `/kodi-build` runs the ready ones in parallel, each in its own worktree, checked by a `judge` before it joins the ticket branch. (2) Document statuses: a replaced PRD, FDD or ADR becomes `superseded`, a corrected one `amended`, and one that stopped being true with no replacement `deprecated`, with links in the front matter and a migration in `kodi upgrade`. |
| For whom | Developers who plan and build with kodi, and the agents that plan and build for them. |
| Why | (1) Parallel sub tasks: they should run in parallel, not one after the other, without losing quality or adding conflicts. (2) Document statuses: a status should tell whether a document was replaced, corrected or simply stopped being true, and a small correction should not need a whole replacement. |

## 2. Background and Problem

- Owner's first story, parallel sub tasks, verbatim: "Eu quero mudar como os tickets são criados, hoje a instrução é de criar substasks quando necessário, eu quero que agora os subtasks sejam obrigatórios, e que exista uma lista de dependências entre os sub tasks e quando permitir durante o build de um ticket mais de uma sub task seja executado em paralelo, o kodi build iniciará um build-orchestrator e cada sub tarefas executará em um engineer dentro do orquestrador, e um outro sub agente de judge executará para garantir que todas as tarefas estão seguindo os padrões definidos, para garantir compatibilidade e reduzir conflitos, durante a criação de um ticket faça uma primeira sub tarefa de stubs e fundações daquilo que as outras sub tarefas irão precisar, cada sub tarefa executa em seu próprio worktree e esse worktree é removido assim que ele retorna para a worktree ou branch do ticket principal, Durante a execução da sub tarefa o agente não deverá fazer nenhuma pergunta não crítica e que não possa ser respondida pelos artefatos do projeto, o judge existirá justamente para garantir a qualidade, crie também um novo comando no kodi para permitir uma memória de estados entre os agentes kodi task-memory task-xxxx e aqui os agentes podem se comunicar sem intermédio do orquestrador, a meta aqui é fazer com que os sub tasks possam serem executados em paralelo e não sequencialmente, mas quando uma sub task se torna grande de mais a criação de outras tasks e árvore de dependência ainda é necessário"
- Owner's second story, document statuses, verbatim: "I quero adicionar mais uma mudança nos status dos artefatos, hoje quando um artefato é substituído por outro, o antigo fica como status deprecated, quero que mude isso para superseded e o deprecated fica valendo apenas quando aquele artefato deixa de ser verdade e não foi substituído por ninguém, quero também um novo status de amended, um artefato que corrige um existente sem substituí-lo, novos atributos no front matter também são necessários e migrados durante o upgrade"
- The `/kodi-tasks` instruction already asks for at least one sub task per ticket (`assets/skills/kodi-tasks/SKILL.md`, step 3), but the CLI accepts a ticket with none (`src/templates/ticket.ts`).
- Sub tasks have no dependencies of their own; parallel work is only hinted by a `parallel:` prefix in the notes, which the board also reads.
- The ticket parser reports an error when the sub task table has a different number of columns, so a new column would break existing tickets unless the old shape is also read (`src/templates/parse.ts`).
- Today the session spawns one `engineer`, and a second only for an independent sub task that touches different files; both share one checkout (FDD-0012).
- `reviewer` runs once, at the end of the ticket, so a defect in an early sub task is found after the others were built on it (FDD-0012).
- Agents share nothing while they work; every exchange goes through the session.
- kodi cuts one branch or worktree per ticket and has no merge, no removal, and no preparation of a new worktree (`src/git.ts`); `.env` is linked by hand.
- `engineer` may leave no placeholder in the code (`assets/agents/build/engineer.md`), which forbids a stubs-first sub task.
- A sub task can be promoted to a ticket during the build with `kodi tickets subtask promote` (FDD-0015#FR-09).
- Document statuses: a PRD, FDD or ADR is `draft`, `review`, `approved` or `deprecated`; a replaced one becomes `deprecated` and names its replacement in `superseded_by`, its only such link (`src/spec/lifecycle.ts`).
- Document statuses: a document cannot be deprecated without a replacement; the CLI refuses it, lint reports it as an error, and ADR-0015 forbids it.
- Document statuses: a correction, however small, needs a whole replacement, and the context agents read gives no hint that a document was corrected (`src/spec/context.ts`).
- Document statuses: `kodi spec ready` demands that everything derived from an HLD be `approved`, so it fails today for HLD-0001, HLD-0003, HLD-0004 and HLD-0008 only because they hold replaced documents.
- Document statuses: this repository has nine deprecated documents, all replaced by approved ones.
- Document statuses: `kodi upgrade` opens no document today (`src/commands/upgrade.ts`).

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | Sub tasks of one ticket that do not depend on each other are built at the same time. |
| G-02 | Every new or edited ticket has at least one sub task, and the dependencies between its sub tasks are explicit and valid. |
| G-03 | Sub tasks built apart fit together, because their common contracts exist before they start. |
| G-04 | No sub task reaches the ticket branch without the `judge`'s approval. |
| G-05 | Engineers work without stopping the human for non-critical questions. |
| G-06 | Agents of one ticket share decisions, contracts and doubts directly, and that context survives `/clear` and a crash. |
| G-07 | Existing tickets stay readable. |
| G-08 | The status of a PRD, FDD or ADR tells whether it was replaced, corrected or stopped being true. |
| G-09 | An approved document can be corrected without being replaced, and whoever reads it learns of the correction. |
| G-10 | Replaced and deprecated documents no longer stop new tickets from their HLD. |
| G-11 | Existing documents move to the new statuses and links with one `kodi upgrade`. |

### Non-Goals

- A `build-orchestrator` agent, or any agent that spawns another: the session is the orchestrator.
- A message bus: task memory is a shared context window, and nobody is notified by it.
- Running tests or other checks in parallel: they stay in one queue per repository.
- Splitting or promoting a sub task during the build: one that grows too big stays as it is and goes on.
- Building several tickets in one `/kodi-build`.
- A project-wide or long-term memory: task memory belongs to one ticket and ends with it.
- One branch or PR per sub task on the remote: the PR still leaves from the ticket branch.
- New statuses for HLDs or tickets: an HLD keeps `draft` and `approved`, and tickets keep their own.
- Changing the text of any document during the migration, or touching `docs/kodi-v1`.
- An agent deprecating, superseding or amending a document without the human's answer.

## 4. Proposed Solution

- Parallel sub tasks: the rows from "Mandatory sub tasks" to "Promotion removed".
- Document statuses: the rows from "Superseded" on.

| Capability | Description |
|---|---|
| Mandatory sub tasks | The CLI refuses a ticket with no sub task when it is created or its content is edited. An existing one can still start and change status, and the build treats it as a single sub task. |
| Sub task dependencies | The sub task table gains a "Depends on" column. kodi validates the IDs, refuses cycles and computes which sub tasks are ready. `parallel:` is no longer used. |
| Foundation first | When other sub tasks need common contracts, `ST-01` is the foundation: stubs, contracts and common files such as indexes and routes. The sub tasks that need it depend on it. A ticket with a single sub task has none. |
| Filled stubs | A foundation stub is allowed only when another sub task of the same ticket fills it. |
| Splitting at planning | `/kodi-tasks` alone decides what is a sub task and what is a ticket of its own in a dependency tree. Sub tasks that touch the same region get a dependency between them. |
| Parallel build | The `/kodi-build` session spawns one `engineer` per ready sub task, three at a time by default; the others wait for a slot. |
| Sub task worktrees | Each sub task runs in its own worktree, cut from the ticket branch and prepared as the project configures. Once approved it enters the ticket branch as one squash commit, and its worktree and temporary branch are removed. |
| Conflict resolution | On a conflict, the sub task's own `engineer` brings the ticket branch into its worktree and resolves it, and the `judge` checks again. |
| Judge | One `judge` follows the build: it checks each sub task before the merge, demands coherence across sub tasks and decides non-critical doubts. It replaces `reviewer`. |
| Final review | A freshly created `judge` reviews the whole ticket, seeing only the diff and the criteria. When it blocks, an `engineer` fixes the ticket in a new worktree, which enters as one more commit, and another fresh `judge` reviews again. After two failed rounds the human decides. |
| Returns and escalation | The `judge` returns a sub task to the same `engineer` at most twice. On the third rejection the human chooses: fix another way, accept as is, or stop. Independent sub tasks go on. |
| Critical questions | Always brought to the human: contradicting an ADR, changing scope or an acceptance criterion, a security or data-loss risk, an irreversible action. |
| Task memory | `kodi task-memory <ticket>` records and reads entries with an author, a text and a type: decision, contract, doubt, answer or notice. Agents filter them, for example by unanswered doubts or by what changed since the last read. |
| Task memory cleanup | A ticket's memory is deleted when the CLI moves it to Done. Whenever a ticket is started, kodi also removes the memory of tickets that reached Done outside the CLI. |
| Azure DevOps mirroring | Each sub task dependency is a Predecessor link between the child Tasks, kept equal to the table. |
| Sub tasks on the board | The ticket sheet shows order and parallel work from the dependencies, not from `parallel:`. |
| Promotion removed | `kodi tickets subtask promote` leaves the CLI; old tickets with a promoted sub task stay readable. |
| Superseded | A PRD, FDD or ADR becomes `superseded` when its replacement is approved. |
| Amended | A document becomes `amended` when a document that corrects it is approved; the correcting one is `approved`. Both stay in force, and one document can have several corrections. A document corrects only one of its own kind: PRD a PRD, FDD an FDD, ADR an ADR. Wherever `approved` is demanded today, `amended` is accepted too, and an amended ADR stays protected from edits. |
| Deprecated | A document that stopped being true, with no replacement, becomes `deprecated`. An agent may propose it; only the human's answer to the approval question does it. The reason is kept in the front matter and the status is final. |
| Replacing or deprecating an amended document | Its corrections go with it: `superseded`, pointing to the same replacement, or `deprecated`, with the same reason. The approval question lists them before the human confirms. |
| When a correction stops applying | A superseded correction gives its place in `amended_by` to its replacement, and the corrected document stays `amended`. A deprecated correction leaves the list; with no correction left, the corrected document returns to `approved`. |
| Links on both sides | The old document names `superseded_by` or `amended_by`, the new one `supersedes` or `amends`, and a deprecated one its `deprecated_reason`. The CLI writes both sides together and lint checks that they match. |
| Corrections in view | The context agents read and the board show the statuses, and name the corrections of an amended document. |
| Readiness | `kodi spec ready` ignores a deprecated document, and a superseded one whose replacement is in force. No new ticket may cite either as its source. |
| Migration on upgrade | `kodi upgrade` migrates every document at once, approved ones included, in the front matter only, and lists each changed file. A `deprecated` document with a replacement becomes `superseded`; one without stays, and is reported so the human gives the reason. An unreadable document is skipped and reported. |

## 5. High-Level Architecture

### Components

| Component | Responsibility | New or existing |
|---|---|---|
| `/kodi-build` session | Orchestrates: starts the ticket, spawns engineers and the judge, wakes them, merges approved sub tasks, and alone writes sub task status. | existing |
| `engineer` | Builds one sub task in its own worktree, records doubts and contracts, fixes what the judge returns, resolves its conflicts. | existing |
| `judge` | Checks each sub task, answers doubts, and as a fresh instance does the final review. Replaces `reviewer`. | new |
| `tasks-writer` and `/kodi-tasks` | Split the work, design the foundation, and declare sub task dependencies; cite no superseded or deprecated document. | existing |
| Ticket model | Holds the sub task table with its dependencies; validates it, reads the old shape, computes readiness. | existing |
| Sub task worktrees | Cut, prepare, merge and remove the worktree and temporary branch of a sub task, beside the slice branch. | new |
| Task memory | Keeps the typed records of one ticket for all its worktrees. | new |
| Scoped gate | Checks a sub task against the ticket branch, not the main branch, so merged sub tasks are not checked again. | existing |
| Project configuration | `kodi-dev.yaml`: the number of engineers, and the commands and linked files of a new worktree. | existing |
| Azure provider | Mirrors sub task dependencies as Predecessor links. | existing |
| Board ticket sheet | Shows sub tasks by their dependencies. | existing |
| `kodi init` and `kodi upgrade` | Install `judge` and retire `reviewer`; `kodi upgrade` also runs the document migration. | existing |
| Document lifecycle | Supersedes, amends and deprecates documents, writes the links on both sides, and computes readiness. | existing |
| Document lint | Checks statuses and that the links of both sides match; still reads documents not migrated yet. | existing |
| Document migration | Rewrites the front matter of existing documents and reports what changed or was skipped. | new |
| Spec context | Tells an agent which corrections apply to a document it reads. | existing |
| Approval question | Gains the deprecation of a document, with its reason, and lists the corrections that a replacement or a deprecation takes with it. | existing |
| ADR edit guard | Protects an amended ADR as it protects an approved one. | existing |
| Board documents | Show the new statuses and the links between documents. | existing |

### Interactions

| From | To | What is exchanged |
|---|---|---|
| Human | Session | The go-ahead, and rulings on critical questions, deviations, a third rejection and a final review that failed twice |
| Session | `engineer` | One ready sub task and its worktree; a wake-up when an answer or a return waits |
| Session | `judge` | A finished sub task to check; a wake-up when a doubt waits |
| `engineer` | Task memory | Doubts, contracts, decisions and notices; reads answers |
| `judge` | Task memory | Answers and decisions; reads doubts and contracts |
| `judge` | Session | Approved, or returned with what to fix |
| Session | Sub task worktrees | Create, merge as one commit, remove |
| Session | Ticket model | Sub task status; which sub tasks are ready |
| Session | Task memory | Reads what must stay, and writes it to the ticket before the memory is deleted |
| Ticket model | Azure provider | Sub task dependencies to mirror |
| Ticket model | Board ticket sheet | Sub tasks with their dependencies |
| Human | Document lifecycle | The answer to the approval question that approves a replacement or a correction, or deprecates with a reason |
| Document lifecycle | PRD, FDD and ADR files | Status and links, written on both sides together |
| Document lifecycle | Ticket model | Whether an HLD is ready, and which documents a new ticket may cite |
| Document migration | PRD, FDD and ADR files | The new statuses and links, front matter only |
| Document migration | Human | The report: changed, skipped, and deprecated without a reason |
| Spec context | Agents | A document together with the corrections that apply to it |

## 6. External Dependencies and Integrations

| Dependency | Type (system / service / team) | Purpose |
|---|---|---|
| Git | system | Worktrees, temporary branches and squash merges; the common git directory holds task memory |
| Node.js 24 or later, `node:sqlite` | system | Stores task memory with no new package; kodi already requires this version |
| Claude Code sub-agents | system | Run several engineers and the judge at once, and resume one that handed back control |
| Azure DevOps Boards | service | Shows sub task dependencies as Predecessor links between Tasks |

## 7. Key Decisions

| Decision | Options | Needs ADR (yes / no) |
|---|---|---|
| Agents of a ticket share a durable context window, one SQLite file per ticket in the common git directory, never committed, deleted when the CLI moves the ticket to Done or, if it got there another way, at the next ticket start; it is not a message bus | SQLite file per ticket (chosen); records in the ticket file; a message bus; relay by the session | yes |
| Each sub task has its own worktree and a temporary local branch, and enters the one ticket branch as a single squash commit | One commit per sub task (chosen); keep every commit; a shared checkout; a branch and PR per sub task | yes |
| The session is the orchestrator; ADR-0013 already decides the one-level rule, which stands | Session orchestrates (chosen); a `build-orchestrator` agent that spawns agents | no |
| `judge` replaces `reviewer`: one for the build, a fresh one for the final review | One judge plus a fresh final one (chosen); a new judge per evaluation; judge and reviewer together | no |
| The judge decides non-critical doubts; critical ones go to the human; the replacement of PRD-0013 states the law | Judge decides (chosen); always ask the human | no |
| A blocking final review is fixed by an engineer in a new worktree, two rounds at most before the human decides | Engineer, up to two rounds (chosen); straight to the human | no |
| A ticket with no sub task is refused only on create and on content edit | Only on create and edit (chosen); at every write | no |
| The session only wakes agents; question and answer stay in task memory | Session wakes (chosen); session relays content | no |
| Sub task dependencies live in a new column; the old shape is still read, as sequential | New column, reads the old (chosen); keep `parallel:` in the notes | no |
| Overlapping sub tasks are avoided at planning; the author resolves a conflict | Avoid, and the author resolves (chosen); forbid any shared file; the session resolves | no |
| Checks stay one at a time per repository, as FDD-0007#FR-10 already decides | Keep the queue (chosen); parallel checks | no |
| Work is split into tickets only in `/kodi-tasks`; promotion is removed | Remove (chosen); keep the command | no |
| Document statuses: only the human deprecates a document with no replacement, and with a reason; replaces the rule of ADR-0015 | Human with a reason (chosen); only with a replacement, as today | yes |
| Document statuses: the corrected document becomes `amended` and both stay in force; decided in the same ADR, the replacement of ADR-0015 | The corrected one (chosen); the correcting one | yes |
| Document statuses: superseded and deprecated documents do not stop new tickets; replaces the rule of ADR-0016 | Do not stop (chosen); everything must be approved, as today | yes |
| Document statuses: links are kept on both documents, written by the CLI | Both sides (chosen); only the old document, as today | no |
| Document statuses: `kodi upgrade` migrates all documents by itself, with a report | Automatic with a report (chosen); leave it to the human | no |
| Document statuses: the corrections of a replaced or deprecated document go with it | Leave together (chosen); stay in force | no |
| Document statuses: when a correction is superseded its replacement takes its place; when it is deprecated it leaves the list | The link follows (chosen); the corrected document keeps the old link | no |
| Document statuses: a document corrects only one of its own kind | Same kind only (chosen); any kind | no |
| Document statuses: only PRD, FDD and ADR gain the new statuses | PRD, FDD and ADR (chosen); HLD too | no |

## 8. Non-Functional Considerations

| Category | Consideration |
|---|---|
| Performance | Code is written in parallel but checks queue, so the gain shrinks as engineers are added; three is the default. |
| Concurrency | Several agents read and write one ticket's memory at once without losing a record. |
| Reliability | After `/clear` or a crash, the build resumes from the ticket, the branches and task memory. |
| Integrity | Only the session, in the ticket checkout, writes sub task status; task memory never repeats it. |
| Integrity | The final review sees no reasoning behind the code, only the diff and the criteria. |
| Security | A security finding blocks as today; a security or data-loss risk always reaches the human. |
| Security | Task memory stays in the local git directory and is never committed or pushed. |
| Cost | Each engineer consumes tokens at the same time as the others; the limit is set per project. |
| Compatibility | Tickets in the old shape, and those with a promoted sub task, stay readable. Removing `promote` breaks existing use and must be announced. |
| Portability | Worktree preparation is the project's own command, so no stack is assumed; without configuration kodi only links `.env`. |
| Compatibility | Document statuses: a document without the new fields stays readable until it is migrated. |
| Reliability | Document statuses: running the migration again changes nothing more. |
| Integrity | Document statuses: both sides of a link are written together, and lint reports a mismatch. |
| Auditability | Document statuses: every migrated file is listed, and a deprecated document keeps its reason. |
| Security | Document statuses: no agent changes a document's force without the human's answer to the approval question. |

## 9. Assumptions and Constraints

### Assumptions

- Claude Code can resume a sub-agent that handed back control, with its context intact, so the same engineer and judge go on.
- `node:sqlite` is stable enough in the Node versions kodi supports, and handles several processes writing to one file.
- Most tickets have sub tasks independent enough for parallel work to pay for the extra worktrees.
- A ticket is built on one machine: task memory does not travel with a push or a clone.

### Constraints

| Constraint | Type |
|---|---|
| Every sub-agent is spawned by the session, one level deep (ADR-0013) | technical |
| One ticket, one branch, one PR (PRD-0012#FR-17, FDD-0015#BR-08) | technical |
| One test process per repository (FDD-0007#FR-10) | technical |
| Code never references a kodi artifact, stubs included (ADR-0004) | technical |
| The CLI is the only path to the board and PRs (ADR-0002) | technical |
| Remote changes and the git steps of a ticket are a dry run unless `--yes` (ADR-0009) | technical |
| On `local`, sub task status lives in the versioned ticket file, so a second writer in another worktree would make copies diverge (ADR-0008) | technical |
| Git cannot hold a branch nested under `slice/<key>`, so the temporary branch needs a name of its own | technical |
| kodi finds the project root upward from the current directory, so a worktree cut from inside another would nest | technical |
| Only the session's Stop hook is wired, so engineers get no automatic check | technical |
| The artifacts of this HLD are created with today's CLI, so they change approved ones by full replacement; `amended` is not available for them | technical |
| The kodi binary updates itself but `kodi upgrade` is run by hand, so a new kodi meets documents not migrated yet | technical |
| `docs/kodi-v1` is never touched | technical |

## 10. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| The foundation has a wrong contract and every sub task builds on it | Medium | High | The judge checks the foundation before any dependent starts; contract changes are recorded in task memory |
| Two parallel sub tasks conflict at merge | Medium | Medium | Dependency between overlapping sub tasks; common files in the foundation; the author resolves and the judge checks again |
| The judge decides a doubt that was critical | Medium | High | A fixed list of what is critical; decisions stay in task memory; a fresh judge does the final review |
| A stub is never filled | Low | High | Each stub names the sub task that fills it at planning; the final review blocks what is left |
| Checks queue and cancel the gain | Medium | Medium | Scoped checks against the ticket branch; a configurable limit |
| Token cost grows with parallel engineers | High | Medium | Three at a time by default, lower per project |
| A crash leaves worktrees or temporary branches behind | Medium | Low | The build detects and reuses or removes them when it resumes |
| Worktree preparation is slow or fails in a large project | Medium | Medium | The project chooses the commands and links; a failure stops that sub task with its reason |
| Users depend on `promote` or on `parallel:` | Low | Medium | Old tickets stay readable; the release notes state the break |
| An agent follows an amended document and misses its correction | Medium | High | The context names the corrections beside the document |
| Replacing or deprecating an amended document takes away a correction that still holds | Low | Medium | The approval question lists the corrections before the human confirms |
| A check that demands `approved` is missed and refuses an amended document | Medium | Medium | Every such check is listed in the document lifecycle FDD and accepts both |
| The migration changes approved documents in a way nobody expected | Low | High | Front matter only, every file listed, and the change is visible in git before it is committed |
| Documents stay unmigrated after the binary updates | High | Low | They stay readable, and the next `kodi upgrade` migrates them |
| `amended` is confused with `kodi tickets amend`, an unrelated command that edits a ticket | Medium | Low | The documentation tells them apart |

## 11. Derived Artifacts

| Artifact (prd / adr / fdd) | Type | Name | ID |
|---|---|---|---|
| prd | feature | Parallel sub task builds | PRD-0015 |
| adr | full | A shared context window per ticket in SQLite | ADR-0019 |
| adr | full | Sub task worktrees squashed into the ticket branch | ADR-0020 |
| fdd | module | Document lifecycle | FDD-0023 |
| fdd | module | Approval question, token and guards | FDD-0024 |
| fdd | feature | Build orchestration | FDD-0019 |
| fdd | module | Task memory | FDD-0020 |
| fdd | module | Sub task worktrees and their configuration | FDD-0021 |
| fdd | module | Ticket lifecycle, slice branches and listings | FDD-0022 |
| fdd | feature | Planning chain: plan, clarify, tasks | FDD-0025 |
| fdd | feature | Sub task timeline and dependency badges | FDD-0026 |
| adr | full | Approval by a mandatory question | ADR-0021 |
| adr | lightweight | Everything derives from an approved HLD | ADR-0022 |
| prd | module | Tickets and sub tasks | PRD-0016 |
| prd | module | Commands, laws and flow | PRD-0017 |
| prd | module | Documents: kinds, types and statuses | PRD-0018 |
| prd | enhancement | Ticket sheet | PRD-0019 |

## 12. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for parallel sub tasks and document statuses
    Person(human, "Developer", "Runs the commands, rules on critical questions, approves documents")
    System(kodi, "kodi", "Keeps the documents, plans tickets and builds their sub tasks in parallel")
    System_Ext(claude, "Claude Code", "Runs the session and its sub-agents")
    System_Ext(git, "Git repository", "Ticket branch and sub task worktrees")
    System_Ext(azure, "Azure DevOps Boards", "Tasks and Predecessor links")
    Rel(human, kodi, "Plans and builds a ticket")
    Rel(kodi, claude, "Gives skills and agents to")
    Rel(kodi, git, "Cuts, merges and removes worktrees")
    Rel(kodi, azure, "Mirrors sub tasks and dependencies")
```

### C4: Container (Level 2)

```mermaid
C4Container
    title Container diagram for parallel sub tasks and document statuses
    Person(human, "Developer", "Gives the go-ahead, rules on critical questions")
    System_Boundary(kodi, "kodi") {
        Container(session, "Session", "/kodi-build", "Orchestrates, merges, writes sub task status")
        Container(eng, "engineer", "Sub-agent, up to three", "Builds one sub task in its worktree")
        Container(judge, "judge", "Sub-agent", "Checks sub tasks, decides doubts, final review")
        Container(cli, "kodi CLI", "Node.js", "Tickets, worktrees, gate, task memory, document lifecycle and migration")
        Container(board, "Board", "Web app", "Shows sub tasks, document statuses and links")
        ContainerDb(docs, "PRD, FDD and ADR files", "Markdown", "Status and links in the front matter")
        ContainerDb(memory, "Task memory", "SQLite, one file per ticket", "Decisions, contracts, doubts, answers, notices")
        ContainerDb(tickets, "Ticket files", "Markdown", "Sub tasks and their dependencies")
    }
    System_Ext(git, "Git repository", "Ticket branch and worktrees")
    System_Ext(azure, "Azure DevOps Boards", "Predecessor links")
    Rel(human, session, "Answers")
    Rel(session, eng, "Spawns and wakes")
    Rel(session, judge, "Spawns and wakes")
    Rel(session, cli, "Calls")
    Rel(eng, cli, "Records and reads memory")
    Rel(judge, cli, "Records and reads memory")
    Rel(cli, memory, "Reads and writes")
    Rel(cli, tickets, "Reads and writes")
    Rel(cli, docs, "Supersedes, amends, deprecates, migrates")
    Rel(board, docs, "Reads")
    Rel(board, tickets, "Reads")
    Rel(cli, git, "Cuts, merges, removes")
    Rel(cli, azure, "Mirrors")
```

### Other Diagrams

```mermaid
flowchart TD
    A["Ticket started"] --> B["Ready sub tasks, up to three at a time"]
    B --> C["Worktree cut and prepared"]
    C --> D["engineer builds the sub task"]
    D -->|doubt| E["Recorded in task memory, judge answers"]
    E --> D
    D -->|critical question| H["Human rules"]
    H --> D
    D --> F["judge checks the sub task"]
    F -->|returned, at most twice| D
    F -->|third rejection| H
    F -->|approved| G["One squash commit on the ticket branch"]
    G -->|conflict| D
    G --> I["Worktree and temporary branch removed"]
    I -->|sub tasks left| B
    I -->|none left| J["Fresh judge: final review"]
    J -->|blocking, at most two rounds| L["engineer fixes in a new worktree, one more commit"]
    L --> J
    J -->|still blocking| M["Human decides"]
    J -->|pass| K["PR or hand-off: To review"]
```

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> review
    review --> draft: human answers Change it
    review --> approved: human approves
    approved --> amended: a correction is approved
    amended --> amended: another correction is approved, or a correction is superseded by its replacement
    amended --> approved: its last correction is deprecated
    approved --> superseded: its replacement is approved
    amended --> superseded: its replacement is approved, its corrections go too
    approved --> deprecated: human deprecates, with a reason
    amended --> deprecated: human deprecates, with a reason, its corrections go too
    superseded --> [*]
    deprecated --> [*]
```

## 13. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
