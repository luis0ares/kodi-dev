---
id: ADR-0019
slug: a-shared-context-window-per-ticket-in-sqlite
name: A shared context window per ticket in SQLite
artifact: adr
type: full
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2027-01-01 12:58 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2027-01-01 13:17 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0011
superseded_by:
---

# A shared context window per ticket in SQLite

## Skeleton

1. **Context and Problem Statement** — Parallel agents of one ticket share nothing today.
2. **Decision Drivers** — Direct exchange, durable, concurrent, local, no new package.
3. **Considered Options** — SQLite per ticket, ticket file, message bus, session relay.
4. **Decision Outcome** — One SQLite file per ticket, in the common git directory.
5. **Pros and Cons of the Options** — One block per option, same order.
6. **More Information** — HLD-0011, PRD-0015, ADR-0008, ADR-0013, ADR-0020.
7. **Diagrams** — Agents, CLI and task memory; life of a memory.
8. **Open Questions** — None.

## 1. Context and Problem Statement

- Owner's words, verbatim: "crie também um novo comando no kodi para permitir uma memória de estados entre os agentes kodi task-memory task-xxxx e aqui os agentes podem se comunicar sem intermédio do orquestrador" (HLD-0011).
- Agents share nothing while they work today; every exchange goes through the session.
- Several engineers and one `judge` will work on one ticket at the same time, each engineer in its own worktree (ADR-0020).
- On `local`, the ticket file is versioned, so a second writer in another worktree would make its copies diverge (ADR-0008).
- All worktrees of a repository share one common git directory, which is never committed; approval tokens are already kept there (ADR-0021).
- kodi already requires Node.js 24 or later, which includes `node:sqlite`.
- A sub-agent that handed back control does not watch anything: only the session can wake it (ADR-0013).
- **Question to answer:** Where do the agents of one ticket keep the decisions, contracts and doubts they share while they build in separate worktrees?

## 2. Decision Drivers

- Agents exchange content without the session relaying it (owner's words).
- The context survives `/clear` and a crash.
- Several processes read and write at once without losing a record.
- Every worktree of the ticket reaches the same memory.
- It never reaches a commit, a push or a pull request.
- No new package.

## 3. Considered Options

| # | Option | Summary |
|---|---|---|
| 1 | One SQLite file per ticket in the common git directory | `kodi task-memory <ticket>` records and reads typed entries in a file every worktree of the ticket reaches; never committed, deleted when the ticket is done. |
| 2 | Records in the ticket file | Agents write their decisions and doubts into the ticket itself. |
| 3 | A message bus | Agents send messages to each other and are notified of them. |
| 4 | Relay by the session | Agents return their doubts and decisions to the session, which passes them on. |

## 4. Decision Outcome

- **Chosen option:** One SQLite file per ticket in the common git directory
- **Justification:** It is the only option that gives agents in separate worktrees one durable place to exchange content directly, takes simultaneous writers, and leaves no trace in the versioned files, with no new package.
- **Decision points:**
  - We will keep one SQLite file per ticket, through `node:sqlite`, in the repository's common git directory.
  - We will reach it only through `kodi task-memory <ticket>`, from any worktree of the ticket.
  - We will give every entry an author, a text and one type: decision, contract, doubt, answer or notice.
  - We will let agents filter entries, for example by unanswered doubts or by what changed since their last read.
  - We will treat it as a shared context window, not a message bus: nobody is notified by it, and the session wakes the agent that has something to read.
  - We will never commit or push it.
  - We will not keep sub task status in it: only the session writes that status, in the ticket.
  - We will delete a ticket's memory when the CLI moves the ticket to `Done`; whenever a ticket is started, we will also delete the memory of tickets that reached `Done` outside the CLI.
  - We will have the session write what must stay into the ticket before the memory is deleted.

### Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
| Engineers and the `judge` exchange doubts, answers and contracts without the session relaying the content. | positive |
| A build resumes after `/clear` or a crash with its shared context intact. | positive |
| No new package is installed. | positive |
| The versioned files carry no trace of the exchange. | positive |
| The memory does not travel with a push or a clone: a ticket is built on one machine. | negative |
| What is not written to the ticket before `Done` is lost. | negative |
| kodi now depends on `node:sqlite` staying stable in the Node versions it supports. | negative |
| The session must still wake an agent that has an answer or a doubt waiting. | neutral |

### Confirmation

- Tests with several processes writing to one ticket's memory at once lose no entry.
- Tests read the same memory from the ticket checkout and from a sub task worktree.
- Tests check that moving a ticket to `Done` deletes its memory, and that starting a ticket deletes the memory of tickets already `Done`.
- `git status` shows nothing after entries are recorded.

## 5. Pros and Cons of the Options

### One SQLite file per ticket in the common git directory

| Argument | Type (good / neutral / bad) |
|---|---|
| Takes several writers at once without losing a record. | good |
| Every worktree of the repository reaches the same file. | good |
| Outside the working tree, so it can never be committed. | good |
| Comes with the Node version kodi already requires. | good |
| Stays on one machine. | neutral |
| Not readable as text: it is read through the CLI. | bad |

### Records in the ticket file

| Argument | Type (good / neutral / bad) |
|---|---|
| Readable by anyone, and travels with the repository. | good |
| Each worktree has its own copy, so several writers make the copies diverge (ADR-0008). | bad |
| Passing doubts would fill a versioned document. | bad |

### A message bus

| Argument | Type (good / neutral / bad) |
|---|---|
| An agent would be told when something concerns it. | good |
| A sub-agent that handed back control cannot receive a message; the session has to wake it anyway. | bad |
| Messages are not durable context to read again after a `/clear`; ADR-0013 already rejected a bus. | bad |

### Relay by the session

| Argument | Type (good / neutral / bad) |
|---|---|
| Nothing to build. | good |
| Every exchange passes through the session, which the owner asked to avoid. | bad |
| The content lives only in the conversation and is lost on `/clear` or a crash. | bad |

## 6. More Information

| Reference | Type (related artifact / evidence / link) | Description |
|---|---|---|
| HLD-0011 | related artifact | The source of this decision. |
| PRD-0015 | related artifact | The parallel build that uses task memory. |
| ADR-0008 | related artifact | A ticket is a file; its status lives with the provider. |
| ADR-0013 | related artifact | Sub-agents are spawned by the session, one level deep; a message bus was rejected. |
| ADR-0020 | related artifact | Sub task worktrees, which share the common git directory. |

- **Revisit when:** a ticket must be built on more than one machine, or `node:sqlite` changes in a way kodi cannot follow.

## 7. Diagrams

### C4: Level Affected by the Decision

```mermaid
C4Container
    title Container diagram for task memory
    System_Boundary(kodi, "kodi") {
        Container(session, "Session", "/kodi-build", "Wakes agents, keeps what must stay")
        Container(eng, "engineer", "Sub-agent, one per sub task", "Records doubts, contracts, decisions, notices")
        Container(judge, "judge", "Sub-agent", "Records answers and decisions")
        Container(cli, "kodi task-memory", "CLI", "Records, reads and filters entries")
        ContainerDb(memory, "Task memory", "SQLite, one file per ticket", "In the common git directory")
        ContainerDb(ticket, "Ticket file", "Markdown", "Sub task status and what must stay")
    }
    Rel(eng, cli, "Records and reads")
    Rel(judge, cli, "Records and reads")
    Rel(session, cli, "Reads")
    Rel(cli, memory, "Reads and writes")
    Rel(session, ticket, "Writes")
```

### Other Diagrams

```mermaid
flowchart LR
    A[Ticket started] --> B[Agents record and read entries]
    B --> C[Session writes what must stay to the ticket]
    C --> D{How did the ticket reach Done?}
    D -- through the CLI --> E[Memory deleted at once]
    D -- outside the CLI --> F[Memory deleted at the next ticket start]
```

## 8. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
