---
id: ADR-0012
slug: one-read-only-server-per-machine
name: One read-only server per machine
artifact: adr
type: full
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 21:26 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0007
superseded_by:
---

# One read-only server per machine

## Skeleton

1. **Context and Problem Statement** — Every project's board and gallery, served read-only on one machine.
2. **Decision Drivers** — One fixed port; new projects without restart; updates reach it.
3. **Considered Options** — One server per machine; one gallery per project.
4. **Decision Outcome** — One read-only server per machine, on 127.0.0.1:41000.
5. **Pros and Cons of the Options** — One address for all; per-project ports now stopped.
6. **More Information** — HLD-0007, PRD-0008, ADR-0002; `src/server.ts` as evidence.
7. **Diagrams** — The server's containers, and how a command reaches it.
8. **Open Questions** — None.

## 1. Context and Problem Statement

- Tickets and documents are files under each project's HLD folder, and approved designs are folders under its design folder (HLD-0007).
- One kodi server serves every project on the machine, on `http://127.0.0.1:41000`; `KODI_SERVER_PORT` changes the port (`src/server.ts`, lines 33-50 and 81-85).
- kodi 1.13.0 served each project's gallery on its own port, in the range 41000 to 41999 (`src/server.ts`, lines 599-602).
- A server left running by an older kodi is restarted on the new one the next time a command needs it, and the per-project galleries kodi 1.13.0 started are stopped (`src/server.ts`, lines 559-577).
- The server is read-only, listens on `127.0.0.1` only, and serves nothing outside a registered project's design folder and HLD folder (`src/server.ts`, lines 45-47; `src/board-data.ts`, line 135).
- The board is intentionally read-only; mutations always go through the CLI (ADR-0002).
- **Question to answer:** How are the board and the gallery of every project on a machine served?

## 2. Decision Drivers

- The port is fixed, so every kodi on the machine finds the same server (`src/server.ts`, line 81).
- The server reads the registered projects on every request, so a new project shows up without a restart (`src/server.ts`, lines 40-42).
- The server outlives the command that started it on purpose: one server for every project (`src/server.ts`, lines 559-562).
- An update reaches the server too: an older server is restarted on the current kodi (`src/server.ts`, lines 562-564).
- The board is a fast way to see the work, not to edit it; mutations go through the CLI (ADR-0002).

## 3. Considered Options

| # | Option | Summary |
|---|---|---|
| 1 | One read-only server per machine | One server on `127.0.0.1`, port 41000 unless `KODI_SERVER_PORT` says otherwise, serves every registered project's tickets, documents and gallery. |
| 2 | One gallery per project | Each project's gallery served on its own port in the range 41000 to 41999, as kodi 1.13.0 did. |

## 4. Decision Outcome

- **Chosen option:** One read-only server per machine
- **Justification:** One fixed port lets every kodi on the machine find the same server; a new project shows up without a restart; the server outlives the command that started it and is restarted when kodi is updated; and it stays read-only and on `127.0.0.1`, so mutations go through the CLI.

### Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
| Every project on the machine is browsed from one address. | positive |
| A newly registered project shows up without a restart. | positive |
| An update of kodi reaches the server: an older server is restarted on the current kodi. | positive |
| When another program holds the port, the server cannot start until `KODI_SERVER_PORT` changes it. | negative |
| The per-project galleries kodi 1.13.0 started are stopped whenever the current kodi starts or restarts the server. | neutral |
| No page changes a ticket, a document or an artifact; every mutation goes through the CLI. | neutral |

### Confirmation

- `DEFAULT_SERVER_PORT` is 41000, and `serverPort` takes `KODI_SERVER_PORT` when it is a valid port (`src/server.ts`, lines 50 and 81-85).
- `ensureServer` restarts a server from an older kodi, and stops the kodi 1.13.0 galleries whenever it starts or restarts the server (`src/server.ts`, lines 566-577).
- The kodi 1.13.0 port range is `LEGACY_PORTS`, 41000 to 41999 (`src/server.ts`, lines 601-602).
- The server binds `127.0.0.1` and serves only files inside a registered project's folders (`src/server.ts`, lines 45-47 and 731).

## 5. Pros and Cons of the Options

### One read-only server per machine

| Argument | Type (good / neutral / bad) |
|---|---|
| Every kodi on the machine finds the same server at one fixed port. | good |
| A new project shows up without a restart. | good |
| The server outlives the command that started it, so it serves every project. | good |
| An update reaches the server through a restart on the current kodi. | good |
| One port for the machine: when another program holds it, `KODI_SERVER_PORT` has to change it. | bad |

### One gallery per project

| Argument | Type (good / neutral / bad) |
|---|---|
| Each project sits on its own port in a range, so no single fixed port finds every project. | bad |
| kodi 1.13.0 ran it; the current kodi stops these galleries whenever it starts the server. | neutral |

## 6. More Information

| Reference | Type (related artifact / evidence / link) | Description |
|---|---|---|
| HLD-0007 | related artifact | kodi server, board and gallery, where this decision is listed |
| PRD-0008 | related artifact | The read-only board and gallery this server serves |
| ADR-0002 | related artifact | The CLI is the only path to the board and PRs; the board stays read-only |
| `src/server.ts` | evidence | The fixed port, the start and restart of the server, the stop of the kodi 1.13.0 galleries, the loopback binding |

- **Revisit when:** a page must change a ticket, a document or an artifact, or the server must be reached from beyond `127.0.0.1`.

## 7. Diagrams

### C4: Level Affected by the Decision

```mermaid
C4Container
    title Container diagram for one read-only server per machine
    Person(human, "Human", "Browses every project")
    System_Boundary(machine, "One machine") {
        Container(cmd, "kodi server, kodi artifacts", "kodi CLI", "Start the server when none answers")
        Container(server, "kodi server", "127.0.0.1:41000", "Read-only; every registered project")
        ContainerDb(folders, "Project folders", "HLD folder and design folder", "Tickets, documents, designs")
    }
    Rel(human, server, "Browses")
    Rel(cmd, server, "Starts, or restarts when older")
    Rel(server, folders, "Reads")
```

### Other Diagrams

```mermaid
flowchart TD
    A[A command needs the server] --> B{A server answers on the port?}
    B -- no --> S[Stop the kodi 1.13.0 galleries; start the server in the background]
    B -- yes --> C{From an older kodi?}
    C -- no --> U[Use it]
    C -- yes --> R[Restart it on the current kodi; stop the kodi 1.13.0 galleries]
```

## 8. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
