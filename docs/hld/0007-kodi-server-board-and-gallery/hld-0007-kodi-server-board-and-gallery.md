---
id: HLD-0007
slug: kodi-server-board-and-gallery
name: kodi server, board and gallery
artifact: hld
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 21:16 (UTC-03:00)
open_questions: 0
---

# kodi server, board and gallery

## Skeleton

1. **Overview** — One loopback server: read-only board, documents, artifact gallery.
2. **Background and Problem** — As built: server, routes, board, gallery, canvases, registry, service.
3. **Goals and Non-Goals** — See the work and designs; never edit; one server.
4. **Proposed Solution** — Server, registry, background start, service, board, gallery, canvas viewer.
5. **High-Level Architecture** — Server, board, board data, gallery, canvas, commands; all existing.
6. **External Dependencies and Integrations** — Browser, systemd or launchd, Azure DevOps Boards, design folder.
7. **Key Decisions** — One ADR: one read-only server per machine.
8. **Non-Functional Considerations** — Loopback only; read-only; live updates; Boards outage still shows tickets.
9. **Assumptions and Constraints** — Browser available; service on Linux or macOS only.
10. **Risks** — Port taken, old server running, stale artifacts, Boards unreachable.
11. **Derived Artifacts** — One PRD, one FDD, one ADR.
12. **Diagrams** — Context, containers, and the routes of the server.
13. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The kodi server: one read-only server per machine, on `http://127.0.0.1:41000`, serving every registered project's tickets board, documents tree and artifact gallery; and the `kodi server` and `kodi artifacts` commands that open it. |
| For whom | The human who browses the work and the approved designs of every project on the machine. |
| Why | Tickets, documents and designs are files under the HLD and design folders; the server is a fast way to see them, not to edit them: every mutation goes through the CLI (ADR-0002). |

## 2. Background and Problem

- This HLD details the capability "kodi server, board and gallery" of HLD-0001: "A web UI served by the CLI."
- Built: one kodi server serves every project on the machine, on `http://127.0.0.1:41000`; `KODI_SERVER_PORT` changes the port (`src/server.ts`, lines 33-50 and 83).
- Built: its routes are `/`, every project kodi knows; `/<project>/artifacts`, the project's gallery; `/<project>/tickets`, the tickets by status; `/<project>/documents`, the HLDs and what derives from each; `/<project>/artifacts/<artifact>/`, one artifact, a saved canvas as its canvas, else its entry (`src/server.ts`, lines 33-38; `src/board.ts`, lines 128-136).
- Built: `kodi server` opens the server with every project; `--install-service` starts it at boot, `--uninstall-service` removes that service, `--stop` stops it (`src/commands/server.ts`, lines 20-25).
- Built: a project is registered under its folder name the first time `kodi artifacts` or `kodi server` runs in it, in `~/.kodi/projects.json` (`src/server.ts`, lines 40-42 and 105).
- Built: whatever needs the server and finds none starts it in the background, with its logs in `~/.kodi/server.log` (`src/server.ts`, lines 559-579).
- Built: `--install-service` starts it at boot instead: a systemd user unit on Linux, where `loginctl enable-linger $USER` starts it before you log in, or a launchd agent on macOS (`src/server.ts`, lines 781-798 and 856-895).
- Built: a server left running by an older kodi is restarted on the new one the next time a command needs it, through the service when it is installed; the per-project galleries kodi 1.13.0 started are stopped (`src/server.ts`, lines 566-577 and 599-602).
- Built: every command opens its page in the browser, through Windows under WSL, and prints the URL only when no browser could be opened (`src/browser.ts`).
- Built: the board is a read-only board application on the kodi server (`src/board.ts`, lines 8-23).
- Built: `/<project>/tickets` shows one column per status; each card opens the ticket whole, with its sub tasks and where each stands (`board/app/[project]/tickets/page.tsx`).
- Built: `/<project>/documents` shows each HLD as a tree of what derives from it, HLD → PRD → FDD → ADR, with type, status and open questions (`board/app/[project]/documents/page.tsx`; `src/board-data.ts`, lines 135-165).
- Built: both pages update live as the CLI writes, from a change stream over the project's HLD folder (`board/app/[project]/tickets/events/route.ts`).
- Built: on Azure DevOps the statuses come from Boards; when Boards cannot be reached, the tickets are still shown, as their files describe them, with the reason (`src/board-data.ts`, lines 105-126).
- Built: the board is intentionally read-only; mutations always go through the CLI.
- Built: the design folder holds one folder per approved `/kodi-design` artifact, each with its row in the design folder's index file (`src/artifacts.ts`, lines 13-18). Where the design folder lives is `paths.design`, a field of HLD-0002.
- Built: `kodi artifacts` asks whether to open the gallery in the browser or one artifact; `kodi artifacts <slug>` opens one directly; `--gallery` opens the gallery without asking; `--list` prints one line per artifact, which is also what a non-TTY gets (`src/commands/artifacts.ts`, lines 50-110).
- Built: the gallery shows each artifact as a card with a live miniature, its own HTML in a scaled, sandboxed iframe or its image; its status and date from its row in the design folder's index file; and a stale badge when its files changed after that date (`src/artifacts.ts`, lines 75-100, 167-199 and 263-278).
- Built: search and status chips filter the gallery; a folder with no row in the index file shows as Unlisted (`src/artifacts.ts`, lines 18, 187 and 372-377).
- Built: an artifact saved from Claude Design, `canvas/canvas.json` beside its `*.dc.html` artboards, opens the way it was made: the artboards where they were placed, with their names, the notes and the titles (`assets/canvas/viewer.js`).
- Built: a canvas with several pages gets a Page picker; a drag with the left or wheel button pans from anywhere, over the artboards too; the wheel pans; Ctrl or ⌘ with the wheel zooms, and `+`, `−` and `0` to fit (`assets/canvas/viewer.js`).
- Built: an artboard opens full window from its name strip or a double click, and works there when it is interactive; `←` and `→` step through them; Esc or the browser's Back returns to the canvas (`assets/canvas/viewer.js`, lines 264-273).
- Built: artifacts open in the same tab, so Back also returns from a canvas to the gallery.
- Built: kodi renders the artboards with its own runtime, so a design system's mounted components show as labelled outlines; Open original opens the canvas the index row links (`assets/canvas/support.js`, lines 12-23; `src/artifacts.ts`, line 34).
- Built: the server is read-only, listens on `127.0.0.1` only, and serves nothing outside a registered project's design folder and HLD folder (`src/server.ts`, lines 45-47 and 731; `src/board.ts`, lines 15-22; `src/board-data.ts`, line 135).
- The approved visual designs are the visual source of truth for these pages: `docs/artifacts/kodi-artifacts-gallery/` for the gallery and `kodi artifacts`, and `docs/artifacts/kodi-server-redesign/` for every page of the server.

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | Every project on the machine is browsed from one server, on one fixed loopback address. |
| G-02 | The tickets and documents of a project are seen as they stand, updated live as the CLI writes. |
| G-03 | The board never edits: every mutation goes through the CLI. |
| G-04 | Tickets stay visible when Boards cannot be reached, with the reason. |
| G-05 | Every approved design is found in a gallery, with its status, its date and whether it is stale. |
| G-06 | A saved canvas opens as it was made, not as a flat page. |
| G-07 | The server is there when needed, started in the background or at boot, and always on the current kodi. |
| G-08 | Nothing outside a registered project's design and HLD folders is served, and nothing beyond `127.0.0.1`. |

### Non-Goals

- Editing tickets, documents or artifacts from a page is out: the board is read-only, and mutations go through the CLI.
- The `/kodi-design` command is out: it belongs to the Agent harness HLD; this HLD shows only the artifacts it saves.
- Where the status of a ticket lives and how Boards is read are out: they belong to HLD-0004 and FDD-0006.
- The `paths.design` field is out: it belongs to HLD-0002.
- The board's build and packaging are out.
- A service on a platform other than Linux and macOS is out.

## 4. Proposed Solution

| Capability | Description |
|---|---|
| One server | One server per machine on `http://127.0.0.1:41000`, `KODI_SERVER_PORT` to change it; routes `/`, `/<project>/artifacts`, `/<project>/tickets`, `/<project>/documents`, `/<project>/artifacts/<artifact>/`. |
| Project registry | A project registered under its folder name in `~/.kodi/projects.json` the first time `kodi artifacts` or `kodi server` runs in it. |
| Background start | Whatever needs the server and finds none starts it in the background, logging to `~/.kodi/server.log`. |
| Boot service | `--install-service`: a systemd user unit on Linux or a launchd agent on macOS; `--uninstall-service`; `--stop`. |
| Version upgrade | An older server is restarted on the new kodi; the kodi 1.13.0 per-project galleries are stopped. |
| Browser opening | Each command opens its page in the browser, through Windows under WSL; the URL is printed only when no browser opened. |
| Tickets board | `/<project>/tickets`: one column per status; a card opens the ticket whole with its sub tasks. |
| Documents tree | `/<project>/documents`: each HLD as a tree HLD → PRD → FDD → ADR, with type, status and open questions. |
| Live updates | Both board pages update as the CLI writes. |
| Boards outage | On Azure, when Boards cannot be reached, the tickets still show, with the reason. |
| `kodi artifacts` | Pick the gallery or one artifact; a slug opens one; `--gallery`; `--list`, also what a non-TTY gets. |
| Gallery | Cards with a live miniature, status and date from the index row, stale badge, search and status chips, Unlisted. |
| Canvas viewer | Artboards as placed, Page picker, pan and zoom, full-window artboard, arrows, Esc and Back, own runtime, Open original. |

## 5. High-Level Architecture

### Components

| Component | Responsibility | New or existing |
|---|---|---|
| kodi server (`src/server.ts`) | The loopback server, its routes, the project registry, the background start, the version restart, the boot service, the stop of the kodi 1.13.0 galleries | existing |
| Board (`src/board.ts`, `board/app/[project]`) | The read-only tickets and documents pages behind the server, and their live change stream | existing |
| Board data (`src/board-data.ts`) | What each board page shows: tickets with their statuses or the reason Boards failed, and each HLD's tree | existing |
| Gallery (`src/artifacts.ts`) | Reads the design folder and its index file; renders the cards, the stale badge, the chips and Unlisted | existing |
| Canvas viewer (`assets/canvas`) | Opens a saved canvas as a canvas, with kodi's own runtime for the artboards | existing |
| Page shell (`assets/shell`) | The shell every page of the server shares | existing |
| Browser opener (`src/browser.ts`) | Opens a page in the browser, through Windows under WSL | existing |
| `kodi server`, `kodi artifacts` (`src/commands/server.ts`, `src/commands/artifacts.ts`) | The commands that open, install, uninstall and stop the server, and pick or list artifacts | existing |

### Interactions

| From | To | What is exchanged |
|---|---|---|
| `kodi server`, `kodi artifacts` | kodi server | The project to register; a start when none answers or an older one does |
| `kodi server`, `kodi artifacts` | Browser opener | The URL of the page to open |
| Browser | kodi server | Page requests on `127.0.0.1` |
| kodi server | `~/.kodi/projects.json` | The registered projects |
| kodi server | Board | Every `/<project>/tickets` and `/<project>/documents` request |
| Board data | Ticket providers (HLD-0004) | The tickets, and on Azure their statuses from Boards or the reason Boards failed |
| Board data | HLD folder | Ticket files and every HLD's chain |
| Board | HLD folder | Changes, for the live updates |
| Gallery | Design folder | Artifact folders and the rows of the index file |
| kodi server | systemd or launchd | The boot service, installed, restarted or removed |

## 6. External Dependencies and Integrations

| Dependency | Type (system / service / team) | Purpose |
|---|---|---|
| Web browser | system | Shows every page; opened through Windows under WSL |
| systemd user units | system | The boot service on Linux; `loginctl enable-linger` starts it before login |
| launchd agents | system | The boot service on macOS |
| Azure DevOps Boards | service | The ticket statuses on the `azure` provider, read through HLD-0004 |
| Design folder and its index file | system | The approved `/kodi-design` artifacts and their status rows |
| `~/.kodi` | system | `projects.json`, the registry, and `server.log` |

## 7. Key Decisions

| Decision | Options | Needs ADR (yes / no) |
|---|---|---|
| One read-only server per machine serves every project, on `127.0.0.1` only, started in the background when needed or at boot as a service | one server per machine; one server per project | yes |
| The board is read-only; every mutation goes through the CLI | rests on ADR-0002 | no |
| The tickets read on the board are the ticket files, with status where the provider holds it | rests on ADR-0008 | no |

## 8. Non-Functional Considerations

| Category | Consideration |
|---|---|
| Security | The server listens on `127.0.0.1` only and serves nothing outside a registered project's design folder and HLD folder. |
| Security | The server is read-only; no page changes a ticket, a document or an artifact. |
| Usability | Pages update live as the CLI writes; artifacts open in the same tab, so Back returns to the gallery. |
| Reliability | When Boards cannot be reached, the tickets still show, with the reason. |
| Reliability | Whatever needs the server and finds none starts it; an older server is restarted on the new kodi. |
| Usability | A stale badge marks an artifact whose files changed after the date of its index row. |
| Portability | Pages open through Windows under WSL; the URL is printed only when no browser opened. |

## 9. Assumptions and Constraints

### Assumptions

- A browser can be opened from the machine, or the human opens the printed URL.
- Each design folder carries its index file, one row per approved artifact.

### Constraints

| Constraint | Type |
|---|---|
| One server per machine, on port 41000 unless `KODI_SERVER_PORT` says otherwise. | technical |
| The server listens on `127.0.0.1` only. | technical |
| The server and the board are read-only. | technical |
| The boot service exists on Linux, as a systemd user unit, and on macOS, as a launchd agent, only. | technical |
| Nothing outside a registered project's design folder and HLD folder is served. | technical |

## 10. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Another program holds the port and the server cannot start | Low | Medium | `KODI_SERVER_PORT` changes the port. |
| A server from an older kodi keeps serving after an update | Medium | Low | The next command that needs it restarts it on the new kodi, through the service when it is installed. |
| The kodi 1.13.0 per-project galleries keep running | Low | Low | They are stopped whenever the server starts. |
| An artifact changed after its approval is taken as approved | Medium | Medium | The stale badge marks files changed after the date of the index row. |
| Boards cannot be reached and the board looks empty | Medium | Low | The tickets still show, as their files describe them, with the reason. |

## 11. Derived Artifacts

| Artifact (prd / adr / fdd) | Type | Name | ID |
|---|---|---|---|
| prd | module | Read-only board and gallery | PRD-0008 |
| fdd | module | Server routes, project registry, service and canvas viewer | FDD-0009 |
| adr | full | One read-only server per machine | ADR-0012 |

## 12. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for the kodi server, board and gallery
    Person(human, "Human", "Browses tickets, documents and designs")
    System(server, "kodi server", "Read-only, 127.0.0.1:41000")
    System_Ext(boards, "Azure DevOps Boards", "Ticket statuses on azure")
    System_Ext(svc, "systemd or launchd", "Boot service")
    System_Ext(files, "Project folders", "HLD folder and design folder")
    Rel(human, server, "Browses in the browser")
    Rel(server, files, "Reads")
    Rel(server, boards, "Reads statuses")
    Rel(svc, server, "Starts at boot")
```

### C4: Container (Level 2)

```mermaid
C4Container
    title Container diagram for the kodi server, board and gallery
    Person(human, "Human", "Browses")
    System_Boundary(kodi, "kodi server") {
        Container(server, "Server", "src/server.ts", "Routes, registry, service")
        Container(board, "Board", "src/board.ts, board/app", "Tickets and documents pages")
        Container(data, "Board data", "src/board-data.ts", "Tickets, statuses, HLD trees")
        Container(gallery, "Gallery", "src/artifacts.ts", "Cards, stale badge, chips")
        Container(canvas, "Canvas viewer", "assets/canvas", "Canvases as made")
        ContainerDb(registry, "Registry", "~/.kodi/projects.json", "Registered projects")
    }
    System_Ext(boards, "Azure DevOps Boards", "Statuses")
    Rel(human, server, "Requests pages")
    Rel(server, registry, "Reads")
    Rel(server, board, "Forwards tickets and documents")
    Rel(board, data, "Asks what to show")
    Rel(data, boards, "Reads statuses through the provider")
    Rel(server, gallery, "Renders the gallery")
    Rel(server, canvas, "Serves a saved canvas")
```

### Other Diagrams

```mermaid
flowchart LR
    R["/"] --> P["every registered project"]
    A["/project/artifacts"] --> G["the gallery"]
    AA["/project/artifacts/artifact/"] --> C["a canvas as a canvas, else its entry"]
    T["/project/tickets"] --> B["one column per status"]
    D["/project/documents"] --> H["each HLD's tree"]
```

## 13. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
