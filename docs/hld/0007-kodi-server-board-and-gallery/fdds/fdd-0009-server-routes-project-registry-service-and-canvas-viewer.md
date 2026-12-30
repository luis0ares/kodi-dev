---
id: FDD-0009
slug: server-routes-project-registry-service-and-canvas-viewer
name: Server routes, project registry, service and canvas viewer
artifact: fdd
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 21:35 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0008
related_adrs:
  - ADR-0002
  - ADR-0008
  - ADR-0012
superseded_by:
---

# Server routes, project registry, service and canvas viewer

## Skeleton

1. **Overview** — One loopback server: routes, registry, service, gallery, canvas viewer.
2. **Scope** — Server mechanics and canvas viewer; board page content out.
3. **References** — HLD-0007, HLD-0004, FDD-0003, FDD-0006, ADR-0002, ADR-0008, ADR-0012.
4. **Actors** — Human, kodi commands, browser, boot service, Boards, design folder.
5. **Functional Requirements** — Port, routes, registry, start, service, restart, browser, gallery, canvas.
6. **Functional Decomposition** — One function per server concern, traced to requirements.
7. **Process Flows** — Open the server, open artifacts, install service, browse canvas.
8. **Interfaces with Other Modules** — Consumes registry, folders, providers, configuration; provides read-only pages.
9. **Business Rules** — Loopback, read-only, containment, registry, restart, stale and Unlisted.
10. **Data Requirements** — Registry, port, log, index row, canvas file.
11. **User Interface** — Projects, gallery, canvas viewer, full-window artboard, Boards outage notice.
12. **Error Handling** — Unknown project or artifact, port taken, unsupported service platform.
13. **Non-Functional Requirements** — Loopback only, read-only, contained, sandboxed miniatures, outage-tolerant.
14. **Assumptions and Dependencies** — Browser available; index file present; service on Linux or macOS.
15. **Diagrams** — Components, and how a command reaches the server.
16. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The mechanics of the kodi server: one loopback server and its routes, the project registry, the background start, the boot service, the restart of an older server, the opening of the browser, `kodi artifacts`, the gallery cards, and the canvas viewer with its controls. |
| Purpose | Details the server, gallery and canvas topics of PRD-0008 to the level of routes, rules, flows, fields, screens and refusals. |

## 2. Scope

### In Scope

- The address `http://127.0.0.1:41000`, and `KODI_SERVER_PORT`.
- The routes `/`, `/<project>/artifacts`, `/<project>/tickets`, `/<project>/documents` and `/<project>/artifacts/<artifact>/`.
- The project registry in `~/.kodi/projects.json`.
- The background start, and its log in `~/.kodi/server.log`.
- `kodi server --install-service`, `--uninstall-service` and `--stop`.
- The restart of a server left running by an older kodi, and the stop of the kodi 1.13.0 per-project galleries.
- How each command opens its page in the browser.
- `kodi artifacts`: the pick, a slug, `--gallery` and `--list`.
- The gallery cards: live miniature, status, date, stale badge, search, status chips, Unlisted.
- The canvas viewer: the layout, the Page picker, pan and zoom, the full-window artboard, kodi's own runtime, Open original.
- The tickets page when Boards cannot be reached.

### Out of Scope

- What the tickets and documents pages show, and their live updates: PRD-0008 holds them as capabilities.
- Where the status of a ticket lives, and how Boards is read: ADR-0008 and FDD-0006 hold them.
- The `paths.design` field: FDD-0003 holds it.
- The `/kodi-design` command that saves the artifacts: the Agent harness HLD holds it.
- The decision of one read-only server per machine: ADR-0012 holds it.
- Editing a ticket, a document or an artifact from a page: the server is read-only, and mutations go through the CLI (ADR-0002).

## 3. References

| Reference | Description |
|---|---|
| HLD-0007 | The kodi server, board and gallery module this design belongs to. |
| HLD-0004 | The ticket providers the tickets page reads through. |
| FDD-0003 | The `kodi-dev.yaml` field `paths.design`, where the design folder lives. |
| FDD-0006 | How Boards is read on the `azure` provider. |
| ADR-0002 | The CLI is the only path to the board and PRs: the server stays read-only. |
| ADR-0008 | A ticket is a file; its status lives with the provider. |
| ADR-0012 | One read-only server per machine. |
| `docs/artifacts/kodi-server-redesign/` | The approved design of every page of the server. |
| `docs/artifacts/kodi-artifacts-gallery/` | The approved design of the gallery and `kodi artifacts`. |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Human | user | Browses every project's pages and canvases; installs, removes or stops the boot service. |
| `kodi server`, `kodi artifacts` | system | Register the project, make sure a current server runs, and open the page. |
| Browser | system | Shows the pages; opened through Windows under WSL. |
| systemd or launchd | system | Runs the server from boot when the service is installed. |
| Board provider | system | Gives the tickets and, on `azure`, their statuses from Boards, or the reason Boards failed. |
| Design folder | system | Holds one folder per approved artifact, and the design folder's index file. |

## 5. Functional Requirements

| ID | Requirement | Source |
|---|---|---|
| FR-01 | One kodi server serves every project on the machine, on `http://127.0.0.1:41000`; `KODI_SERVER_PORT` changes the port (`src/server.ts`, lines 50, 81-85 and 731; ADR-0012). | PRD-0008#FR-01 |
| FR-02 | `/` lists every project kodi knows, each with links to its artifacts, tickets and documents (`src/server.ts`, lines 347-352; `src/artifacts.ts`, lines 434-454). | PRD-0008#FR-01 |
| FR-03 | `/<project>/artifacts` is the project's gallery (`src/server.ts`, lines 403-413). | PRD-0008#FR-11 |
| FR-04 | `/<project>/tickets` shows the project's tickets by status, and `/<project>/documents` its HLDs and what derives from each (`src/board.ts`, lines 128-139; `src/server.ts`, lines 308-319). | PRD-0008#FR-04 |
| FR-05 | `/<project>/artifacts/<artifact>/` opens one artifact: a saved canvas as its canvas, else its entry (`src/server.ts`, lines 436-478). | PRD-0008#FR-14 |
| FR-06 | A project is registered, under its folder name, the first time `kodi artifacts` or `kodi server` runs in it, in `~/.kodi/projects.json` (`src/server.ts`, lines 104-148; `src/commands/artifacts.ts`, line 78; `src/commands/server.ts`, line 43). | PRD-0008#FR-01 |
| FR-07 | Whatever needs the server and finds none starts it in the background, with its logs in `~/.kodi/server.log` (`src/server.ts`, lines 533-545 and 566-587). | PRD-0008#FR-02 |
| FR-08 | `kodi server --install-service` starts the server at boot instead: a systemd user unit on Linux, where `loginctl enable-linger $USER` starts it before login, or a launchd agent on macOS (`src/server.ts`, lines 781-829 and 860-903). | PRD-0008#FR-03 |
| FR-09 | `kodi server --uninstall-service` removes that service, and `kodi server --stop` stops the running server (`src/server.ts`, lines 717-723 and 905-922; `src/commands/server.ts`, lines 32-42). | PRD-0008#FR-03 |
| FR-10 | A server left running by an older kodi is restarted on the new one the next time a command needs it, through the service when it is installed (`src/server.ts`, lines 566-579). | PRD-0008#FR-01 |
| FR-11 | The per-project galleries kodi 1.13.0 started are stopped (`src/server.ts`, lines 576-577 and 689-714). | PRD-0008#FR-01 |
| FR-12 | Every command opens its page in the browser, through Windows under WSL, and prints the URL only when no browser could be opened (`src/browser.ts`, lines 20-33 and 64-70; `src/commands/artifacts.ts`, lines 27-29). | PRD-0008#FR-02 |
| FR-13 | `kodi artifacts` asks whether to open the gallery or one artifact; a slug opens one directly; `--gallery` opens the gallery without asking; `--list`, or a non-TTY, prints one line per artifact (`src/commands/artifacts.ts`, lines 76-111). | PRD-0008#FR-10 |
| FR-14 | The gallery shows each artifact as a card with a live miniature: its own HTML in a scaled, sandboxed iframe, or its image (`src/artifacts.ts`, lines 258-279). | PRD-0008#FR-11 |
| FR-15 | Each card shows its status and date from its row in the design folder's index file, and a stale badge when its files changed after that date (`src/artifacts.ts`, lines 76-101, 170-196 and 275-277). | PRD-0008#FR-12 |
| FR-16 | Search and status chips filter the gallery; a folder with no row in the index file shows as Unlisted (`src/artifacts.ts`, lines 187, 371-377 and 415-423). | PRD-0008#FR-13 |
| FR-17 | An artifact saved from Claude Design, `canvas/canvas.json` beside its `*.dc.html` artboards as `/kodi-design` saves it, is a canvas (`src/artifacts.ts`, lines 147-153). | PRD-0008#FR-14 |
| FR-18 | A canvas opens the way it was made: the artboards where they were placed, with their names, and the notes and titles (`assets/canvas/viewer.js`, lines 65-132). | PRD-0008#FR-14 |
| FR-19 | A canvas with several pages gets a Page picker (`assets/canvas/viewer.js`, lines 309-340; `src/artifacts.ts`, line 539). | PRD-0008#FR-14 |
| FR-20 | The artboards are previews: a drag with the left or the wheel button pans from anywhere, over the artboards too; the wheel pans; Ctrl or ⌘ with the wheel zooms; `+` and `−` zoom, and `0` fits (`assets/canvas/viewer.js`, lines 199-306). | PRD-0008#FR-14 |
| FR-21 | An artboard opens full window from its name strip or a double click, and works there when it is interactive; `←` and `→` step through them; Esc or the browser's Back returns to the canvas (`assets/canvas/viewer.js`, lines 106-130, 268-274 and 353-418). | PRD-0008#FR-14 |
| FR-22 | Artifacts open in the same tab, so Back also returns from a canvas to the gallery (`src/artifacts.ts`, line 304). | PRD-0008#FR-14 |
| FR-23 | kodi renders the artboards with its own runtime, so a design system's mounted components show as labelled outlines (`assets/canvas/support.js`, lines 1-25; `src/server.ts`, lines 431-432). | PRD-0008#FR-15 |
| FR-24 | Open original opens the canvas the index row links (`src/artifacts.ts`, lines 191 and 529-531). | PRD-0008#FR-15 |
| FR-25 | On Azure DevOps, when Boards cannot be reached, the tickets page still shows the tickets, as their files describe them, with the reason (`src/board-data.ts`, lines 104-127; `board/app/components/Nav.tsx`, lines 3-11). | PRD-0008#FR-07 |
| FR-26 | The server is read-only, listens on `127.0.0.1` only, and serves nothing outside a registered project's design folder and HLD folder (`src/server.ts`, lines 156-171, 320-323 and 731; `src/board-data.ts`, line 135). | PRD-0008#FR-08 |

## 6. Functional Decomposition

| Function | Description | Related requirements |
|---|---|---|
| Server and routes | Binds the loopback address and routes each path to the projects page, the gallery, the board or one artifact. | FR-01, FR-02, FR-03, FR-04, FR-05, FR-26 |
| Project registry | Registers a project under its folder name; read on every request. | FR-06 |
| Server lifecycle | Starts the server in the background, restarts an older one, stops the kodi 1.13.0 galleries. | FR-07, FR-10, FR-11 |
| Boot service | Installs, removes and stops the server's service on Linux and macOS. | FR-08, FR-09 |
| Browser opener | Opens a page in the browser, through Windows under WSL; prints the URL when none opened. | FR-12 |
| `kodi artifacts` | Picks the gallery or one artifact, opens a slug, lists the artifacts as text. | FR-13 |
| Gallery | Reads the design folder and its index file; renders the cards, the stale badge, the search, the chips and Unlisted. | FR-14, FR-15, FR-16 |
| Canvas viewer | Lays out a saved canvas, its pages, pan and zoom, the full-window artboard and Open original. | FR-17, FR-18, FR-19, FR-20, FR-21, FR-22, FR-24 |
| Canvas runtime | Renders the artboards with kodi's own runtime. | FR-23 |
| Boards outage | Falls back to the ticket files and carries the reason to the tickets page. | FR-25 |

## 7. Process Flows

### Open the server

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Human | Runs `kodi server` in a project. | The CLI registers the project under its folder name, the first time. |
| 2 | CLI | Asks the port whether a kodi server answers. | A server answers, or none does. |
| 3 | CLI | None answers: stops the kodi 1.13.0 galleries and starts the server in the background, logging to `~/.kodi/server.log`. | The server runs, and outlives the command. |
| 4 | CLI | One answers from an older kodi: restarts it through the service when it is installed, else stops it and starts the current one; stops the kodi 1.13.0 galleries. | The server runs the current kodi. |
| 5 | CLI | Opens `http://127.0.0.1:41000/` in the browser, through Windows under WSL. | The projects page; the URL is printed only when no browser opened. |

### Open the gallery or one artifact

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Human | Runs `kodi artifacts`. | The project is registered, and its design folder is read. |
| 2 | CLI | With `--gallery`, or a slug, skips the question. | Opens the gallery, or that artifact. |
| 3 | CLI | With `--list`, or without a terminal, prints one line per artifact. | The folder name, the status, the date, and `stale` when stale. |
| 4 | CLI | Otherwise, asks: the gallery in the browser, or one artifact. | The choice. |
| 5 | CLI | Makes sure a current server runs, as in "Open the server", and opens the page. | `/<project>/artifacts`, or `/<project>/artifacts/<artifact>/`. |

### Install the boot service

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Human | Runs `kodi server --install-service` on Linux. | The CLI stops a running server and the kodi 1.13.0 galleries, writes the systemd user unit, enables and starts it. |
| 2 | Human | Runs `kodi server --install-service` on macOS. | The CLI stops a running server, writes the launchd agent and loads it. |
| 3 | CLI | Waits for the server to answer. | Prints where the server runs and when it starts; on Linux, `loginctl enable-linger $USER` to start it before login. |
| 4 | Human | Runs `kodi server --uninstall-service`, or `kodi server --stop`. | The service is removed, or the running server stops. |

### Browse a canvas

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Human | Opens a canvas card in the gallery. | The canvas opens in the same tab, fitted to the window. |
| 2 | Human | Drags, turns the wheel, holds Ctrl or ⌘ with the wheel, or presses `+`, `−` or `0`. | The canvas pans, zooms or fits. |
| 3 | Human | Picks a page, when the canvas has several. | That page, fitted. |
| 4 | Human | Double-clicks an artboard, or uses its name strip. | The artboard opens full window, and works there when it is interactive. |
| 5 | Human | Presses `←` or `→`. | The previous or the next artboard of the page. |
| 6 | Human | Presses Esc, or the browser's Back. | The canvas; Back again returns to the gallery. |

### Tickets page with Boards unreachable

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Human | Opens `/<project>/tickets` on an `azure` project. | The board asks the server for the project's tickets. |
| 2 | Server | Reads the tickets through the provider. | Boards cannot be reached. |
| 3 | Server | Falls back to the ticket files. | The tickets, as their files describe them, with the reason. |
| 4 | Board | Shows the reason above the page. | The columns still show the tickets. |

## 8. Interfaces with Other Modules

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| Board pages (PRD-0008) | provides | The routes `/<project>/tickets` and `/<project>/documents`, for registered projects only |
| Ticket providers (HLD-0004, FDD-0006) | consumes | The tickets, and on `azure` their statuses from Boards, or the reason Boards failed |
| HLD folder | consumes | Ticket files and every HLD's chain |
| Design folder and its index file | consumes | Artifact folders, canvases, and each artifact's row |
| Project configuration (FDD-0003) | consumes | `paths.design` |
| `/kodi-design` (Agent harness HLD) | consumes | The artifacts it saves, canvases among them |
| `~/.kodi` | consumes | `projects.json`, the registry, and `server.log` |
| systemd or launchd | consumes | The boot service |
| Browser | provides | Every page, read-only |

## 9. Business Rules

| ID | Rule |
|---|---|
| BR-01 | The server binds `127.0.0.1` only, on port 41000, or on `KODI_SERVER_PORT` when it is an integer from 1 to 65535 (`src/server.ts`, lines 81-85 and 731). |
| BR-02 | No route writes: outside the board pages the server answers `GET` and `HEAD` only, and the board is read-only (`src/server.ts`, lines 320-323; ADR-0002). |
| BR-03 | A file is served only when it resolves inside the registered project's design folder; a path leading out, through `..`, an encoded separator or a symlink, is not served (`src/server.ts`, lines 152-171 and 427). |
| BR-04 | A project is registered under its folder name, and keeps the name it was given; the registry is read on every request, so a new project shows up without a restart (`src/server.ts`, lines 138-148 and 345; ADR-0012). |
| BR-05 | A project the registry does not know gets a 404, on every route (`src/server.ts`, lines 316, 370 and 397). |
| BR-06 | Whatever needs the server and finds none answering starts it in the background; it outlives the command that started it (`src/server.ts`, lines 533-545 and 566-579). |
| BR-07 | A server from an older kodi is restarted on the current one: through the service when it is installed, else stopped and started again (`src/server.ts`, lines 570-579). |
| BR-08 | Whenever the current kodi starts or restarts the server, the kodi 1.13.0 per-project galleries are stopped; `--install-service` stops them too on Linux (`src/server.ts`, lines 576-577 and 869-870). |
| BR-09 | A page opens in the browser; its URL is printed only when no browser could be opened (`src/commands/artifacts.ts`, lines 27-29; `src/browser.ts`, lines 64-70). |
| BR-10 | An artifact is a canvas when its folder holds a `canvas.json` beside `*.dc.html` artboards; a canvas opens as a canvas, and any other artifact opens its entry (`src/artifacts.ts`, lines 147-153; `src/server.ts`, lines 436-478). |
| BR-11 | An artifact's status and date come only from its row in the design folder's index file: `Approved` or `Draft`, and the date in that row's status cell (`src/artifacts.ts`, lines 84-101). |
| BR-12 | An artifact is stale when its newest file's day is after the date of its row (`src/artifacts.ts`, line 195). |
| BR-13 | A folder with no row is Unlisted, and its date is its newest file's day; listed artifacts come first, newest first, then the Unlisted ones by name (`src/artifacts.ts`, lines 186-202). |
| BR-14 | An artboard runs on kodi's own runtime when the canvas folder holds no runtime of its own; a design system's mounted components show as labelled outlines (`src/server.ts`, lines 431-432; `assets/canvas/support.js`, lines 11-13). |
| BR-15 | On Azure DevOps, when Boards cannot be reached, the tickets page shows the tickets as their files describe them, and the reason above the page (`src/board-data.ts`, lines 109-127; `board/app/components/Nav.tsx`, lines 3-11). |
| BR-16 | A gallery card opens its artifact in the same tab (`src/artifacts.ts`, line 304). |

## 10. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| Project registry, `~/.kodi/projects.json` | `projects` | map of project name to absolute root | yes | Written by `kodi artifacts` and `kodi server`; an unreadable file counts as no project (`src/server.ts`, lines 104-115 and 138-148). |
| Server | `KODI_SERVER_PORT` | integer | no | From 1 to 65535; anything else gives 41000 (`src/server.ts`, lines 81-85). |
| Server log, `~/.kodi/server.log` | output | text | no | Appended by each background start (`src/server.ts`, lines 533-545). |
| Index row | directory | string | yes | The artifact folder's name; the row's key (`src/artifacts.ts`, lines 67-73 and 86-87). |
| Index row | status | string | yes | Holds `Approved` or `Draft`, and a `YYYY-MM-DD` date; a row with neither status is ignored (`src/artifacts.ts`, lines 88-100). |
| Index row | artifact | string | no | A URL here is the original Open original opens (`src/artifacts.ts`, lines 139 and 191). |
| Canvas, `canvas.json` | boards | map of artboard file to placement | yes | Each with `x`, `y`, `w` and `h`, and an optional title, page and interactive flag (`assets/canvas/viewer.js`, lines 16 and 95-109). |
| Canvas, `canvas.json` | notes | map | no | Titles, sticky notes and shapes, each placed at `x` and `y` (`assets/canvas/viewer.js`, lines 23 and 65-93). |
| Canvas, `canvas.json` | pages | list | no | More than one shows the Page picker (`assets/canvas/viewer.js`, lines 24 and 322-335). |
| Canvas, `canvas.json` | order | list | no | The order `←` and `→` step through (`assets/canvas/viewer.js`, lines 17-22). |
| Artboard | `*.dc.html` | HTML file | yes | At least one beside `canvas.json` (`src/artifacts.ts`, lines 148-152). |

## 11. User Interface

| Screen | Element | Behavior |
|---|---|---|
| Projects, `/` | Project rows | Each registered project with its root, and links to its Artifacts, Tickets and Documents with their counts; "No projects yet" when there is none (`src/artifacts.ts`, lines 434-454). |
| Gallery, `/<project>/artifacts` | Cards | One per artifact: live miniature, folder name, status, date, and a stale badge when stale; a click opens the artifact in the same tab (`src/artifacts.ts`, lines 258-311). |
| Gallery | Search | Filters the cards as the human types (`src/artifacts.ts`, lines 371-376 and 422). |
| Gallery | Status chips | All, Approved, Draft and Unlisted, each with its count; one is pressed at a time (`src/artifacts.ts`, lines 415-420). |
| Gallery | Empty state | "No artifacts yet", with `/kodi-design <user story>` (`src/artifacts.ts`, lines 409-413). |
| Canvas viewer, `/<project>/artifacts/<artifact>/` | Canvas | The artboards where they were placed, each with its name strip; the notes and titles (`assets/canvas/viewer.js`, lines 65-132). |
| Canvas viewer | Page picker | Shown only when the canvas has several pages; a pick shows that page, fitted (`assets/canvas/viewer.js`, lines 309-340). |
| Canvas viewer | Pan | A drag with the left or the wheel button pans from anywhere, over the artboards too; the wheel pans (`assets/canvas/viewer.js`, lines 199-267). |
| Canvas viewer | Zoom | Ctrl or ⌘ with the wheel zooms around the pointer; `+` and `−` zoom, and `0` fits; the toolbar's −, + and Fit do the same (`assets/canvas/viewer.js`, lines 248-306; `src/artifacts.ts`, lines 540-541). |
| Canvas viewer | Artboard previews | Previews that never take the pointer; an interactive artboard carries an Interactive tag (`assets/canvas/viewer.js`, lines 106-109; `src/artifacts.ts`, line 477). |
| Canvas viewer | Open original | Opens the canvas the index row links, in a new tab; absent when the row links none (`src/artifacts.ts`, lines 529-531). |
| Full-window artboard | Opening | From the name strip or a double click (`assets/canvas/viewer.js`, lines 110-130). |
| Full-window artboard | Use | The artboard works there when it is interactive (`assets/canvas/viewer.js`, lines 366-370). |
| Full-window artboard | Stepping | `←` and `→`, or the bar's arrows, step through the page's artboards (`assets/canvas/viewer.js`, lines 268-274 and 414-427). |
| Full-window artboard | Return | Esc, the browser's Back or the bar's `← Canvas` returns to the canvas (`assets/canvas/viewer.js`, lines 393-401 and 421). |
| Tickets page, `/<project>/tickets` | Boards outage notice | On Azure DevOps, when Boards cannot be reached, the reason shows above the page and the tickets still show (`board/app/components/Nav.tsx`, lines 3-11; `board/app/components/LiveBoard.tsx`, line 30). |

### Design References

| Reference | Link |
|---|---|
| kodi server redesign: every page of the server, the approved visual source of truth | `docs/artifacts/kodi-server-redesign/` |
| kodi artifacts gallery: the gallery and `kodi artifacts`, the approved visual source of truth | `docs/artifacts/kodi-artifacts-gallery/` |

## 12. Error Handling

| Condition | System response | Message |
|---|---|---|
| Any refusal of `kodi server` or `kodi artifacts` | Prints the reason on stderr and exits 1 (`src/index.ts`, lines 34-39). | The reason, as in the rows below. |
| A project the registry does not know | Answers 404 (`src/server.ts`, lines 316, 370 and 397). | `no project "<project>" on this kodi server` |
| An artifact the project does not hold | Answers 404 (`src/server.ts`, line 417). | `no artifact "<artifact>" in <project>` |
| A canvas file that cannot be read | Answers 404 (`src/server.ts`, lines 439-445). | `<artifact>/<canvas file> is not a readable canvas` |
| A path that names nothing | Answers 404 (`src/server.ts`, lines 282-284). | `not found` |
| The server does not answer after a start | Refuses (`src/server.ts`, lines 581-587). | `the kodi server did not start on port <port>. See <log> (another program on that port? set KODI_SERVER_PORT).` |
| `--install-service` on a platform other than Linux and macOS | Refuses (`src/server.ts`, lines 890-895). | `--install-service supports Linux (systemd) and macOS (launchd), not <platform>. Without it, kodi starts the server in the background when it needs one.` |
| `--uninstall-service` on a platform other than Linux and macOS | Refuses (`src/server.ts`, line 921). | `--uninstall-service supports Linux and macOS, not <platform>.` |
| `--uninstall-service` with no service installed | Says so (`src/server.ts`, lines 908 and 916). | `The kodi server service is not installed.` |
| `--stop` with no server running | Says so (`src/commands/server.ts`, lines 36-41). | `No kodi server is running.` |
| `kodi artifacts <slug>` with an unknown slug | Refuses (`src/commands/artifacts.ts`, lines 87-96). | `no artifact "<slug>" in <design folder>/:` then the known slugs, or `(it has none yet)` |
| `kodi artifacts` in a design folder with no artifact | Says so (`src/commands/artifacts.ts`, lines 99-103). | `No artifacts in <design folder>/ yet. Run /kodi-design <story> to make one.` |
| A kodi 1.13.0 gallery whose process cannot be found | Leaves it running, and says so (`src/server.ts`, lines 700-705). | `kodi: an old kodi gallery for <folder> still runs on port <port>; press Ctrl+C in its terminal.` |
| Boards cannot be reached | Shows the tickets from their files, with the reason (`src/board-data.ts`, lines 114-119). | The provider's error, above the page |

## 13. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Security | The server listens on `127.0.0.1` only (`src/server.ts`, line 731; ADR-0012). |
| NFR-02 | Security | The server is read-only: no page changes a ticket, a document or an artifact (`src/server.ts`, lines 320-323; ADR-0002). |
| NFR-03 | Security | Nothing outside a registered project's design folder and HLD folder is served (`src/server.ts`, lines 152-171; `src/board-data.ts`, line 135). |
| NFR-04 | Security | A miniature runs in a sandboxed iframe, with no access to the gallery around it (`src/artifacts.ts`, lines 263-267). |
| NFR-05 | Reliability | When Boards cannot be reached, the tickets still show, with the reason (`src/board-data.ts`, lines 109-127). |
| NFR-06 | Reliability | Whatever needs the server and finds none starts it, and an older server is restarted on the current kodi (`src/server.ts`, lines 566-579). |
| NFR-07 | Usability | Artifacts open in the same tab, so Back returns from a canvas to the gallery, and from a full-window artboard to the canvas (`src/artifacts.ts`, line 304; `assets/canvas/viewer.js`, lines 381 and 393-401). |
| NFR-08 | Portability | Pages open through Windows under WSL; the URL is printed only when no browser opened (`src/browser.ts`, lines 20-33 and 64-70). |

## 14. Assumptions and Dependencies

### Assumptions

- A browser can be opened from the machine, or the human opens the printed URL.
- Each design folder carries its index file, one row per approved artifact.
- The boot service runs on Linux, as a systemd user unit, or on macOS, as a launchd agent.
- Tickets and documents change only through the CLI (ADR-0002).

### Dependencies

| Dependency | Owner |
|---|---|
| PRD-0008: read-only board and gallery | kodi |
| HLD-0004: tickets and board providers | kodi |
| FDD-0003: kodi-dev.yaml configuration, for `paths.design` | kodi |
| FDD-0006: Azure Boards mirroring and iterations | kodi |
| ADR-0002: the CLI is the only path to the board and PRs | kodi |
| ADR-0008: a ticket is a file; its status lives with the provider | kodi |
| ADR-0012: one read-only server per machine | kodi |
| Agent harness HLD: `/kodi-design` saves the artifacts | kodi |
| Web browser | External |
| systemd user units | External |
| launchd agents | External |
| Azure DevOps Boards | External |

## 15. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for the kodi server
    Container_Boundary(server, "kodi server") {
        Component(http, "Server and routes", "src/server.ts", "Loopback, routes, containment")
        Component(reg, "Project registry", "src/server.ts", "~/.kodi/projects.json")
        Component(life, "Lifecycle and service", "src/server.ts", "Background start, restart, systemd, launchd")
        Component(gallery, "Gallery", "src/artifacts.ts", "Cards, stale badge, chips, Unlisted")
        Component(viewer, "Canvas viewer", "assets/canvas", "Layout, pages, pan, zoom, full window")
        Component(data, "Board data", "src/board-data.ts", "Tickets, or the reason Boards failed")
    }
    Component_Ext(cmds, "kodi server, kodi artifacts", "src/commands", "Register, ensure, open")
    Component_Ext(open, "Browser opener", "src/browser.ts", "Opens the page, WSL included")
    System_Ext(boards, "Azure DevOps Boards", "Ticket statuses")
    Rel(cmds, reg, "Registers the project")
    Rel(cmds, life, "Ensures a current server")
    Rel(cmds, open, "Opens the page")
    Rel(http, reg, "Reads on every request")
    Rel(http, gallery, "Renders the gallery")
    Rel(http, viewer, "Serves a canvas")
    Rel(http, data, "Asks for the tickets")
    Rel(data, boards, "Reads statuses through the provider")
```

### Other Diagrams

```mermaid
flowchart TD
    A[A command needs the server] --> B{A server answers on the port?}
    B -- no --> S[Stop the kodi 1.13.0 galleries; start it in the background]
    B -- yes --> C{From an older kodi?}
    C -- no --> U[Use it]
    C -- yes --> D{Service installed?}
    D -- yes --> R1[Restart it through the service]
    D -- no --> R2[Stop it; start the current kodi]
    R1 --> L[Stop the kodi 1.13.0 galleries]
    R2 --> L
    S --> O[Open the page in the browser, or print the URL]
    U --> O
    L --> O
```

## 16. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
