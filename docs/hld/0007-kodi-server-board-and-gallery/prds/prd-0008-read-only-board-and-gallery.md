---
id: PRD-0008
slug: read-only-board-and-gallery
name: Read-only board and gallery
artifact: prd
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 21:26 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0007
related_adrs:
  - ADR-0002
  - ADR-0008
  - ADR-0012
superseded_by:
---

# Read-only board and gallery

## Skeleton

1. **Overview** — Read-only board, documents, gallery, canvases; `kodi server`, `kodi artifacts`.
2. **Problem Statement** — Work and designs are files; seeing them needs a page.
3. **Goals and Non-Goals** — See work and designs live; never edit; routes out.
4. **Users and Use Cases** — Human browses tickets, documents, designs, canvases of every project.
5. **Module Capabilities** — Tickets, documents, live updates, outage, commands, gallery, canvases.
6. **Module Boundaries and Interfaces** — Owns pages and commands; consumes HLD folder, design folder, Boards.
7. **Requirements** — Pages, commands, gallery and canvases as present-tense facts.
8. **Success Metrics** — N/A: no metric is recorded.
9. **Dependencies** — Browser, Azure DevOps Boards, design folder; ADR-0002, ADR-0008, ADR-0012.
10. **Assumptions and Constraints** — Browser available; index file rows; read-only, loopback only.
11. **Risks** — Stale artifact taken as approved; Boards unreachable; port taken.
12. **Milestones** — N/A: the module is built.
13. **Diagrams** — System context and what each page shows.
14. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The read-only pages of the kodi server: each project's tickets board, documents tree and artifact gallery, and saved canvases opened as canvases; and the `kodi server` and `kodi artifacts` commands that open them. |
| For whom | The human who browses the work and the approved designs of every project on the machine. |
| Why now | The module is built (kodi-dev 2.0.0); this PRD states what it offers, for whom and why. |

## 2. Problem Statement

- **Problem:** Tickets and documents are files under the HLD folders, and approved designs are folders under the design folder; seeing the work and the designs as they stand takes a fast, read-only view, not an editor.
- **Who is affected:** The human who follows the work and the designs of every project on the machine.
- **Impact of not solving it:** The work is read file by file, a design changed after its approval passes for approved, and an unreachable Boards hides the tickets.

### Evidence

| Evidence | Source (data, research, feedback) |
|---|---|
| The board is intentionally read-only: a fast way to see the work, not to edit it; mutations always go through the CLI | `src/board.ts`, lines 8-23; ADR-0002 |
| When Boards cannot be reached, the tickets are still shown, with the reason | `src/board-data.ts`, lines 105-126 |
| A stale badge marks an artifact whose files changed after the date of its row in the design folder's index file | `src/artifacts.ts`, lines 263-278 |

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | The tickets and documents of a project are seen as they stand, updated live as the CLI writes. |
| G-02 | The board never edits: every mutation goes through the CLI. |
| G-03 | Tickets stay visible when Boards cannot be reached, with the reason. |
| G-04 | Every approved design is found in a gallery, with its status, its date and whether it is stale. |
| G-05 | A saved canvas opens as it was made, not as a flat page. |
| G-06 | Every project on the machine is browsed from one server (ADR-0012). |

### Non-Goals

- Editing tickets, documents or artifacts from a page is out: the board is read-only, and mutations go through the CLI (ADR-0002).
- The `/kodi-design` command is out: it belongs to the Agent harness HLD; this PRD shows only the artifacts it saves.
- Where the status of a ticket lives and how Boards is read are out: they belong to HLD-0004, ADR-0008 and FDD-0006.
- The `paths.design` field is out: it belongs to HLD-0002.
- The decision of one read-only server per machine is out: ADR-0012 holds it.
- The server's routes, the project registry, the background start, the boot service, the restart of an older server, the opening of the browser and the canvas viewer's controls in detail are out: the FDD "Server routes, project registry, service and canvas viewer" of HLD-0007 holds them.

## 4. Users and Use Cases

| User / Persona | Need | Use case |
|---|---|---|
| Human | See where each ticket stands | Opens a project's tickets page: one column per status; a card opens the ticket whole with its sub tasks. |
| Human | See the documents and what derives from each | Opens a project's documents page: each HLD as a tree HLD → PRD → FDD → ADR, with type, status and open questions. |
| Human | Keep watching while agents work | Leaves a page open; it updates live as the CLI writes. |
| Human | Find an approved design | Runs `kodi artifacts`, or `kodi artifacts --gallery`, then searches and filters the gallery by status. |
| Human | Open one design directly | Runs `kodi artifacts <slug>`. |
| Human or script | List the designs as text | Runs `kodi artifacts --list`, which a non-TTY also gets. |
| Human | Look at a saved canvas | Opens it from the gallery; it opens as a canvas, as it was made. |
| Human | Have the server up at boot, or stop it | Runs `kodi server --install-service`, `--uninstall-service` or `--stop`. |

## 5. Module Capabilities

| Capability | Description | Priority |
|---|---|---|
| Tickets page | One column per status; each card opens the ticket whole, with its sub tasks and where each stands. | Must |
| Documents page | Each HLD as a tree of what derives from it, HLD → PRD → FDD → ADR, with type, status and open questions. | Must |
| Live updates | Both pages update live as the CLI writes. | Must |
| Boards outage | On Azure DevOps, when Boards cannot be reached, the tickets are still shown, with the reason. | Must |
| Read-only | No page changes a ticket, a document or an artifact; mutations go through the CLI. | Must |
| `kodi server` | Opens the server with every project; `--install-service`, `--uninstall-service`, `--stop`. | Must |
| `kodi artifacts` | Pick the gallery or one artifact; a slug opens one; `--gallery`; `--list`, also what a non-TTY gets. | Must |
| Gallery | Cards with a live miniature, status and date from the design folder's index file, a stale badge, search, status chips, Unlisted. | Must |
| Canvases | A saved canvas opens as a canvas, the way it was made. | Must |

## 6. Module Boundaries and Interfaces

### Responsibilities

- Owns what the tickets, documents and gallery pages show, and the canvas as it opens.
- Owns the `kodi server` and `kodi artifacts` commands.
- Keeps every page read-only.
- Does not own the ticket statuses or how Boards is read: HLD-0004 and FDD-0006 do.
- Does not own the artifacts: `/kodi-design` saves them.

### Interfaces

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| HLD folder | consumes | Ticket files, every HLD's chain, and its changes for the live updates |
| Ticket providers (HLD-0004) | consumes | The tickets, and on Azure DevOps their statuses from Boards or the reason Boards failed |
| Design folder and its index file | consumes | One folder per approved artifact, and its row: status, date and the canvas it links |
| Human, in the browser | provides | The tickets, documents, gallery and canvas pages, read-only |
| Human or script, in a terminal | provides | `kodi artifacts --list`: one line per artifact |

## 7. Requirements

### Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | One kodi server serves every project on the machine, each with its tickets, its documents and its artifacts (`src/server.ts`, lines 33-50; ADR-0012). | Must |
| FR-02 | `kodi server` opens the server with every project (`src/commands/server.ts`, lines 20-25). | Must |
| FR-03 | `kodi server --install-service` starts the server at boot, `--uninstall-service` removes that service, and `--stop` stops it (`src/commands/server.ts`, lines 20-25). | Must |
| FR-04 | The tickets page shows one column per status; each card opens the ticket whole, with its sub tasks and where each stands (`board/app/[project]/tickets/page.tsx`). | Must |
| FR-05 | The documents page shows each HLD as a tree of what derives from it, HLD → PRD → FDD → ADR, with type, status and open questions (`board/app/[project]/documents/page.tsx`; `src/board-data.ts`, lines 135-165). | Must |
| FR-06 | Both pages update live as the CLI writes (`board/app/[project]/tickets/events/route.ts`). | Must |
| FR-07 | On Azure DevOps the statuses come from Boards; when Boards cannot be reached, the tickets are still shown, as their files describe them, with the reason (`src/board-data.ts`, lines 105-126). | Must |
| FR-08 | The board is intentionally read-only; mutations always go through the CLI (`src/board.ts`, lines 8-23; ADR-0002). | Must |
| FR-09 | The design folder holds one folder per approved `/kodi-design` artifact, each with its row in the design folder's index file; where the design folder lives is `paths.design` (`src/artifacts.ts`, lines 13-18; HLD-0002). | Must |
| FR-10 | `kodi artifacts` asks whether to open the gallery in the browser or one artifact; `kodi artifacts <slug>` opens one directly; `--gallery` opens the gallery without asking; `--list` prints one line per artifact, which is also what a non-TTY gets (`src/commands/artifacts.ts`, lines 50-110). | Must |
| FR-11 | The gallery shows each artifact as a card with a live miniature: its own HTML in a scaled, sandboxed iframe, or its image (`src/artifacts.ts`, lines 75-100 and 167-199). | Must |
| FR-12 | Each card shows its status and date from its row in the design folder's index file, and a stale badge when its files changed after that date (`src/artifacts.ts`, lines 167-199 and 263-278). | Must |
| FR-13 | Search and status chips filter the gallery; a folder with no row in the index file shows as Unlisted (`src/artifacts.ts`, lines 18, 187 and 372-377). | Must |
| FR-14 | An artifact saved from Claude Design, a canvas beside its artboards, opens the way it was made: the artboards where they were placed, with their names, the notes and the titles; a canvas with several pages gets a Page picker (`assets/canvas/viewer.js`). | Must |
| FR-15 | kodi renders the artboards with its own runtime, so a design system's mounted components show as labelled outlines; Open original opens the canvas the index row links (`assets/canvas/support.js`, lines 12-23; `src/artifacts.ts`, line 34). | Must |

### Non-Functional Requirements

| ID | Category | Requirement | Priority |
|---|---|---|---|
| NFR-01 | Security | The server is read-only: no page changes a ticket, a document or an artifact (`src/server.ts`, lines 45-47; `src/board.ts`, lines 15-22; ADR-0012). | Must |
| NFR-02 | Security | The server listens on `127.0.0.1` only, and serves nothing outside a registered project's design folder and HLD folder (`src/server.ts`, lines 45-47 and 731; `src/board-data.ts`, line 135; ADR-0012). | Must |
| NFR-03 | Reliability | When Boards cannot be reached, the tickets still show, with the reason (`src/board-data.ts`, lines 105-126). | Must |
| NFR-04 | Usability | Pages update live as the CLI writes, so nothing needs a reload to stay current (`board/app/[project]/tickets/events/route.ts`). | Must |
| NFR-05 | Usability | A stale badge marks an artifact whose files changed after the date of its index row (`src/artifacts.ts`, lines 263-278). | Must |

## 8. Success Metrics

- N/A: no success metric is recorded; this PRD records the module as built.

## 9. Dependencies

| Dependency | Type | Owner | Status |
|---|---|---|---|
| Web browser | system | External | In use |
| Azure DevOps Boards | service | External | In use |
| Design folder and its index file | system | Project | In use |
| HLD-0002: the `paths.design` field | artifact | kodi | Exists |
| HLD-0004: tickets and board providers | artifact | kodi | Exists |
| FDD-0006: how Boards is read | artifact | kodi | Exists |
| ADR-0002: the CLI is the only path to the board and PRs | artifact | kodi | Exists |
| ADR-0008: a ticket is a file; its status lives with the provider | artifact | kodi | Exists |
| ADR-0012: one read-only server per machine | artifact | kodi | Exists |

## 10. Assumptions and Constraints

### Assumptions

- A browser can be opened from the machine, or the human opens the printed URL.
- Each design folder carries its index file, one row per approved artifact.

### Constraints

| Constraint | Type |
|---|---|
| The server and the board are read-only. | technical |
| The server listens on `127.0.0.1` only. | technical |
| Nothing outside a registered project's design folder and HLD folder is served. | technical |
| An artifact's status and date come only from its row in the design folder's index file. | technical |

## 11. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| An artifact changed after its approval is taken as approved | Medium | Medium | The stale badge marks files changed after the date of the index row. |
| Boards cannot be reached and the board looks empty | Medium | Low | The tickets still show, as their files describe them, with the reason. |
| An artifact folder has no row in the index file and goes unnoticed | Low | Low | It shows as Unlisted. |
| Another program holds the port and the server cannot start | Low | Medium | `KODI_SERVER_PORT` changes the port (ADR-0012). |

## 12. Milestones

- N/A: the module is built; no milestone is recorded.

## 13. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for the read-only board and gallery
    Person(human, "Human", "Browses tickets, documents and designs")
    System(board, "Read-only board and gallery", "kodi server, kodi artifacts")
    System_Ext(boards, "Azure DevOps Boards", "Ticket statuses on azure")
    System_Ext(files, "Project folders", "HLD folder and design folder")
    Rel(human, board, "Browses, read-only")
    Rel(board, files, "Reads")
    Rel(board, boards, "Reads statuses through the provider")
```

### Other Diagrams

```mermaid
flowchart LR
    S[kodi server] --> P[every project]
    P --> T[Tickets: one column per status]
    P --> D[Documents: each HLD's tree]
    P --> G[Artifacts: the gallery]
    K[kodi artifacts] --> G
    G --> C[a saved canvas, as a canvas]
```

## 14. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
