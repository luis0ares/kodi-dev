---
id: FDD-0020
slug: task-memory
name: Task memory
artifact: fdd
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2027-01-01 13:18 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2027-01-01 13:43 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0015
related_adrs:
  - ADR-0019
  - ADR-0009
superseded_by:
---

# Task memory

## Skeleton

1. **Overview** — One durable memory per ticket, shared by its agents.
2. **Scope** — Recording, reading, escalating, deleting; not who decides.
3. **References** — PRD-0015, ADR-0019, ADR-0009, neighbouring FDDs.
4. **Actors** — Engineer, judge, session, human through the session.
5. **Functional Requirements** — Record, read, filter, answer, escalate, delete.
6. **Functional Decomposition** — One function per action, plus storage and cleanup.
7. **Process Flows** — Doubt, critical doubt, contract change, return, cleanup.
8. **Interfaces with Other Modules** — Build, ticket lifecycle, git directory, Node's SQLite.
9. **Business Rules** — Append only, who may answer, what never goes in.
10. **Data Requirements** — The entry, the read mark, the options.
11. **User Interface** — Terminal text or JSON; no screen.
12. **Error Handling** — Refusals, a busy memory, an unreadable file.
13. **Non-Functional Requirements** — No lost entry, durable, local, complete output.
14. **Assumptions and Dependencies** — One machine; Node 24 or later.
15. **Diagrams** — Components, and the life of a doubt.
16. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | `kodi task-memory <ticket>`, the command through which the agents of one ticket record and read decisions, contracts, doubts, answers and notices, in one SQLite file per ticket kept in the repository's common git directory. |
| Purpose | Details PRD-0015 FR-29 to FR-35 to the level of commands, fields, rules, refusals and cleanup. |

## 2. Scope

### In Scope

- `kodi task-memory <ticket> add`, `list` and `escalate`.
- The fields of an entry, and the links between a doubt and its answer and between a contract and its change.
- The filters, unanswered doubts and entries new to a reader among them.
- Where the memory lives, when it is created and when it is deleted.
- Several agents writing at once.

### Out of Scope

- Who decides a doubt and what is critical: PRD-0017 holds them.
- When an agent records, waits or is woken: FDD-0019 holds it.
- What the session writes into the ticket before the memory is deleted: FDD-0019 holds it.
- Sub task status: it lives with the ticket and is never kept here (FDD-0022).

## 3. References

| Reference | Description |
|---|---|
| HLD-0011 | The parallel build this module belongs to. |
| PRD-0015 | FR-22 to FR-24, FR-29 to FR-35, NFR-01 to NFR-05. |
| ADR-0019 | A shared context window per ticket in SQLite. |
| ADR-0009 | Remote mutations are a dry run unless `--yes`; a memory entry is not remote. |
| FDD-0019 | The build that uses the memory. |
| FDD-0022 | The start and the move to `Done`, which trigger the cleanup. |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| `engineer` | system | Records doubts, contracts, decisions and notices; reads answers and returns. Signs as `engineer:<ref>`, such as `engineer:ST-02`. |
| `judge` | system | The one that follows the build: answers doubts, records decisions and returns. Signs as `judge`. |
| Session | system | Reads what waits, records the human's rulings and the final review's findings. Signs as `session`. |
| Human | user | Never uses the command; their rulings are recorded by the session. |

## 5. Functional Requirements

| ID | Requirement | Source |
|---|---|---|
| FR-01 | `kodi task-memory <ticket> add --as <author> --type <type> "<text>"` records one entry and prints its number; `-f <file>` gives the text from a file instead. | PRD-0015#FR-29 |
| FR-02 | The type is `decision`, `contract`, `doubt`, `answer` or `notice`. | PRD-0015#FR-29 |
| FR-03 | `--answers <number>` says which doubt an `answer` answers; an `answer` always has it. | PRD-0015#FR-22, PRD-0015#FR-31 |
| FR-04 | `--critical` marks a `doubt` as critical when it is recorded. | PRD-0015#FR-23 |
| FR-05 | `kodi task-memory <ticket> escalate <number> --as <author>` marks a recorded doubt as critical. | PRD-0015#FR-23 |
| FR-06 | `--replaces <number>` says that a `contract` or a `decision` takes the place of an earlier one of the same type. | PRD-0015#FR-32 |
| FR-07 | `--about <ref>` says which piece of work an entry concerns: `ST-NN`, `FIX-NN` or `WHOLE`. | PRD-0015#FR-24 |
| FR-08 | `kodi task-memory <ticket> list` prints every entry in the order it was recorded, from any worktree of the repository. | PRD-0015#FR-30 |
| FR-09 | `list` filters by `--type` and `--author`, both repeatable, `--about`, `--unanswered` and `--critical`; filters given together all apply. | PRD-0015#FR-31 |
| FR-10 | `list --new --as <author>` prints only what was recorded or escalated since that author's last `--new` read. | PRD-0015#FR-31 |
| FR-11 | `list --json` prints the entries as JSON. | PRD-0015#FR-30 |
| FR-12 | The first `add` of a ticket creates its memory; `list` on a ticket with none prints that there are no entries. | PRD-0015#FR-29 |
| FR-13 | When `kodi tickets set-status <key> Done` moves a ticket, its memory is deleted. | PRD-0015#FR-34 |
| FR-14 | When `kodi tickets start` starts a ticket, the memory of every ticket that is `Done` is deleted, and each one is named. | PRD-0015#FR-35 |

## 6. Functional Decomposition

| Function | Description | Related requirements |
|---|---|---|
| Record | Validates and appends an entry. | FR-01, FR-02, FR-03, FR-04, FR-06, FR-07 |
| Escalate | Turns a doubt into a critical one. | FR-05 |
| Read | Prints entries, filtered, as text or JSON. | FR-08, FR-09, FR-10, FR-11 |
| Storage | Finds or creates the file of the ticket in the common git directory. | FR-12 |
| Cleanup | Deletes memories on `Done` and on start. | FR-13, FR-14 |

## 7. Process Flows

### Ask and answer a doubt

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | `engineer` | Runs `kodi task-memory TASK-0012 add --as engineer:ST-02 --type doubt --about ST-02 "<doubt>"`. | Entry `#7`, unanswered. |
| 2 | Session | Runs `kodi task-memory TASK-0012 list --unanswered` when an agent hands back. | Sees that `#7` waits and wakes the `judge`, without passing the text on. |
| 3 | `judge` | Reads `#7` and runs `add --as judge --type answer --answers 7 "<answer>"`. | `#7` is answered. |
| 4 | `engineer` | Once woken, runs `list --new --as engineer:ST-02`. | Reads the answer and goes on. |

### Bring a critical doubt to the human

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | `engineer` or `judge` | Records the doubt with `--critical`, or runs `escalate 7 --as judge`. | `#7` is critical; the `judge` cannot answer it. |
| 2 | Session | Runs `list --unanswered --critical` and asks the human. | The human rules. |
| 3 | Session | Runs `add --as session --type answer --answers 7 "<ruling>"`. | `#7` is answered with the human's words. |

### Change a contract

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | `engineer` | Runs `add --as engineer:ST-02 --type contract --replaces 3 "<new contract>"`. | `#9` is in force; `#3` shows as replaced by `#9`. |
| 2 | Other engineers | Read `list --new --as <author>` or `list --type contract`. | They follow `#9`. |

### Delete the memory

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Session | Runs `kodi tickets set-status <key> Done` on the human's `Approve`. | The ticket moves, then its memory is deleted. |
| 2 | Session | Runs `kodi tickets start <other> --yes` later. | The memory of each ticket that reached `Done` another way is deleted. |

## 8. Interfaces with Other Modules

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| Build orchestration (FDD-0019) | provides | Entries, unanswered doubts, returns and rulings that survive a crash |
| Ticket lifecycle (FDD-0022) | consumes | Whether a ticket exists and is `Done`; the moments of the cleanup |
| Common git directory | consumes | A place every worktree reaches and no commit holds |
| `node:sqlite` | consumes | The file format and simultaneous writes |

## 9. Business Rules

| ID | Rule |
|---|---|
| BR-01 | The memory of a ticket is `kodi/task-memory/<key>.sqlite` in the common git directory, the key in lower case: the same file from the ticket checkout and from every sub task worktree. |
| BR-02 | Entries are numbered from 1 in each ticket, in the order they were recorded; a number is never reused. |
| BR-03 | An entry is never edited or deleted alone: a change is a new entry. The one thing that changes is a doubt becoming critical, which is never undone. |
| BR-04 | A doubt is unanswered while no `answer` names it. A second answer is accepted, and the latest one holds. |
| BR-05 | A critical doubt is answered only by `session`, with the human's ruling. |
| BR-06 | The latest entry of a `--replaces` chain is the one in force; `list` shows the older ones as replaced. |
| BR-07 | Only `list --new` moves the read mark of an author; the first one prints everything. An agent spawned again after a crash reads without `--new`. |
| BR-08 | Sub task status is never recorded here; a return of the `judge` is a `notice`, not a status. |
| BR-09 | Nobody is notified by an entry: the session wakes the agent that has something to read. |
| BR-10 | The `judge` of a final review neither reads nor writes the memory. |
| BR-11 | `add` and `escalate` write at once and take no `--yes`: they change nothing remote and nothing versioned. |
| BR-12 | The cleanup runs only when the start or the move to `Done` really happens, never on a dry run or a refusal. |
| BR-13 | At start, a memory whose ticket cannot be read, or no longer exists, is kept and named: only a ticket known to be `Done` loses its memory. |
| BR-14 | A memory that cannot be deleted never undoes the move or the start; it is named, and the next start tries again. |
| BR-15 | Agents never record a secret. |

## 10. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| Entry | `number` | integer | yes | Given by kodi, from 1. |
| Entry | `type` | enum | yes | `decision`, `contract`, `doubt`, `answer` or `notice`. |
| Entry | `author` | string | yes | `session`, `judge` or `engineer:<ref>`. |
| Entry | `text` | string | yes | Not empty. |
| Entry | `about` | string | no | `ST-NN`, `FIX-NN` or `WHOLE`. |
| Entry | `answers` | integer | no | Required on an `answer`, refused on others; the number of a `doubt`. |
| Entry | `replaces` | integer | no | On a `contract` or a `decision` only; an entry of the same type not yet replaced. |
| Entry | `critical` | boolean | no | On a `doubt` only; no by default. |
| Entry | `recorded_at` | date and time | yes | Given by kodi. |
| Read mark | `author` | string | yes | As the author of an entry. |
| Read mark | `position` | integer | yes | The last change that author read with `--new`. |
| Memory | `version` | integer | yes | The shape of the file; a newer one than kodi knows is refused. |

## 11. User Interface

| Screen | Element | Behavior |
|---|---|---|
| Terminal | `add` | Prints `#<number> recorded`. |
| Terminal | `list` | One block per entry: `#7 doubt  engineer:ST-02  about ST-02  2027-01-01 13:40  critical, unanswered`, then the text. |
| Terminal | `list` with nothing to show | Prints `no entries`. |

### Design References

| Reference | Link |
|---|---|
| None | N/A: a CLI with no mockup. |

## 12. Error Handling

| Condition | System response | Message |
|---|---|---|
| Any refusal | Prints the reason on stderr and exits 1; nothing is recorded. | The reason, as in the rows below. |
| The ticket does not exist | Refuses. | `ticket <key> not found` |
| Not inside a git repository | Refuses. | `<root> is not a git repository: task memory is kept in its git directory` |
| No `--as`, or an unknown author | Refuses. | `--as must be session, judge or engineer:<ref>` |
| An unknown type | Refuses. | `"<type>" is not an entry type: decision, contract, doubt, answer, notice` |
| No text | Refuses. | `an entry needs its text` |
| An `answer` without `--answers` | Refuses. | `an answer needs --answers <number>` |
| `--answers` names no doubt | Refuses. | `#<number> is not a doubt of <key>` |
| `judge` or `engineer` answers a critical doubt | Refuses. | `#<number> is critical: only the human's ruling answers it, recorded by the session` |
| `escalate` on something other than a doubt | Refuses. | `#<number> is not a doubt of <key>` |
| `--replaces` names another type or a replaced entry | Refuses. | `#<number> cannot be replaced: it is a <type>`, or `#<number> was already replaced by #<number>` |
| An option that does not fit the type | Refuses. | `--<option> does not apply to a <type>` |
| The memory stays busy for 5 seconds | Gives up; nothing is recorded. | `the memory of <key> is busy: try again` |
| The file cannot be read | Refuses and leaves it as it is. | `cannot read the memory of <key> at <path>: <reason>` |
| The file was written by a newer kodi | Refuses and leaves it as it is. | `the memory of <key> was written by a newer kodi: run kodi update` |
| The memory cannot be deleted | The move or the start stands. | `the memory of <key> could not be deleted: <reason>` |

## 13. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Concurrency | Several processes record and read at once without losing an entry; each entry is written whole or not at all. |
| NFR-02 | Reliability | Once `add` prints the number, the entry survives a `/clear` and a crash. |
| NFR-03 | Security | The memory stays in the local git directory: `git status` never shows it, and no commit, push or clone carries it. |
| NFR-04 | Portability | No package is added: the memory uses what Node.js 24 or later includes. |
| NFR-05 | Usability | `list --json` prints only JSON on its output, with no warning of the runtime mixed in. |

## 14. Assumptions and Dependencies

### Assumptions

- A ticket is built on one machine, in one clone.
- `--as` is an agent's own word: it guards against mistakes, not against abuse.

### Dependencies

| Dependency | Owner |
|---|---|
| PRD-0015: parallel sub task builds | kodi |
| ADR-0019: a shared context window per ticket | kodi |
| FDD-0022: start and the move to `Done` | kodi |
| Node.js 24 or later, `node:sqlite` | External |
| git | External |

## 15. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for task memory
    Container_Boundary(cli, "kodi CLI") {
        Component(cmd, "Task memory command", "kodi task-memory", "add, list, escalate")
        Component(store, "Memory store", "node:sqlite", "Entries and read marks of one ticket")
        Component(tickets, "Tickets command", "src/commands/tickets.ts", "Start and the move to Done")
    }
    ContainerDb(file, "Task memory", "SQLite, one file per ticket", "In the common git directory")
    Rel(cmd, store, "Records and reads")
    Rel(tickets, store, "Deletes on Done and on start")
    Rel(store, file, "Reads and writes")
```

### Other Diagrams

```mermaid
stateDiagram-v2
    [*] --> Unanswered: doubt recorded
    [*] --> Critical: doubt recorded with --critical
    Unanswered --> Answered: judge answers
    Unanswered --> Critical: escalate
    Critical --> Answered: session records the human's ruling
    Answered --> [*]: memory deleted with the ticket Done
```

## 16. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
