---
id: HLD-0010
slug: ticket-sheet
name: Ticket sheet
artifact: hld
type: feature
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-30 16:22 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2026-12-30 16:32 (UTC-03:00)
open_questions: 0
---

# Ticket sheet

## Skeleton

1. **Overview** — Ticket opens whole in a linked, URL-kept side sheet.
2. **Background and Problem** — Dialog confusing; IDs dead text; state lost on Back.
3. **Goals and Non-Goals** — Sheet, links, URL, timeline, dependencies; no ticket changes.
4. **Proposed Solution** — Side sheet, sticky panel, links, history, timeline, badges.
5. **High-Level Architecture** — New sheet and timeline; changed card, hook, projection.
6. **External Dependencies and Integrations** — Browser history; Azure Boards statuses; nothing new.
7. **Key Decisions** — One ADR: board projection carries cited documents.
8. **Non-Functional Considerations** — Read-only, history per step, accessible, live in place.
9. **Assumptions and Constraints** — Read-only board, four statuses, no artifact IDs.
10. **Risks** — Tests rewritten, Documents regression, stacked sheets, Azure gaps.
11. **Derived Artifacts** — One PRD, one ADR, two FDDs.
12. **Diagrams** — Context, containers, URL states.
13. **Open Questions** — None left.

## 1. Overview

| Item | Description |
|---|---|
| What | The board's ticket view becomes a two-column side sheet: every document and ticket ID a link, its state kept in the URL, sub tasks on a timeline, dependencies visible on the card and in the sheet |
| For whom | Humans reading a project's tickets on the kodi board |
| Why | Today's dialog shows everything flat and confusing, cited documents cannot be opened, and Back or a reload loses the open ticket |

## 2. Background and Problem

- Owner's story, verbatim: "com o redesign pronto, eu quero ainda mudar como o ticket e mostrado no dialog, atualmente esta muito simples, por mais que exista um progress bar das sub tasks, ao abrir o ticket o dialog mostra tudo muito confuso, eu quero que os related adrs, prds, fdds sejam clicaveis e redirecione para o documento, e quero que guarde o estado do ticket aberto na url tambem, pois ao voltar a pagina o ticket e reaberto no dialog, crie uma componente melhor para listar as sub tasks"
- Owner, during the design, verbatim: "se uma task depende da outra, adicione tambem na interface qual ticket ele depende, adicione algo visual tambem na listagem do boards dizendo que aquele ticket depende de outro, atualmente exibimos apenas "after TASK-XXXX" mas isso e muito simples, adicione uma badge talvez em vermelho, algo mais chamativo"
- Owner, verbatim: "adicione o frontmatter do ticket no sheet tambem"
- Owner, verbatim: "adicione o componente onde aparece planning, depends on, derived from e related adrs fixo durante o scroll do sheet, para estar sempre visivel no sheet"
- Owner, verbatim: "remova do componente front matter no sheet do ticket as seguintes linhas, id, name, artifact, type, status, derived from, related adrs, depends on e open questions"
- Owner, verbatim: "remova o header do front matter, deixe ele sempre aberto"
- Approved design: `docs/artifacts/ticket-sheet-redesign/` (Approved 2026-12-30), source of truth for everything visible.
- The ticket view today is a native `<dialog>` with one column (`board/app/components/TicketModal.tsx`).
- Derived from and Related ADRs are plain text; nothing in the ticket view opens a document.
- Sub tasks are a flat list, each with a status badge.
- The ticket view shows Approved by, and the PR as a link only when it is an http(s) URL.
- Back inside the ticket view walks a React-state stack in `Board.tsx`; nothing reaches the URL, so a reload or the browser's Back loses the open ticket.
- The card shows a `<progress>` of settled sub tasks (done or "promoted to") and a plain "after TASK-…" text; it knows nothing of the dependency's status (`Card.tsx`).
- The Documents page already opens a document in an 80% side sheet with ID pills and inline bold, code and document IDs; ticket IDs are not linked there (`ArtifactSheet.tsx`).
- Its URL state (`?doc=`, one history entry per step, popstate) lives in `useArtifactHistory.ts`, hardcoded to the `doc` param and to document IDs.
- The tickets page reads no search params and loads only the board and the page shell; it hosts no sheet.
- The board's ticket carries only the IDs of the documents it cites, and no slug, author or created; the CLI's board projection (`src/board-data.ts`) has them in the ticket's front matter but does not project them.
- Commit 780d6ac removed the Blocked status: tickets have four statuses and the board four columns.
- The approver on the board is a shipped requirement: FDD-0015#FR-31, PRD-0010#FR-25, PRD-0010#NFR-04.
- The board UI belongs to HLD-0007; this HLD extends it without reopening it.

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | A ticket opens whole in an 80% side sheet: a main column and a side panel that stays visible while the main column scrolls |
| G-02 | Every document a ticket cites (HLD, PRD, FDD, ADR) is a link that opens that document over the ticket |
| G-03 | Every ticket ID in the sheet is a link that opens that ticket in the same sheet |
| G-04 | The open ticket, and the document over it, live in the URL: Back, Forward, a reload or a pasted URL reopen them |
| G-05 | Sub tasks read as a vertical timeline that shows order, state and progress at a glance |
| G-06 | A ticket waiting on another is visible: a red badge on its card and a banner in its sheet, both naming the ticket it waits on |
| G-07 | The sheet shows the front matter keys shown nowhere else (slug, author, created), always open, without a header |
| G-08 | What the ticket view does today keeps working: approver, PR link, live updates, read-only |

### Non-Goals

- No change to any ticket, document or artifact from the board; it stays read-only.
- No Blocked status: tickets keep four statuses and the board four columns; "blocked" is derived for display only.
- No change to ticket files or to any CLI status logic.
- No ticket links on the Documents page; it stays as it is.
- No scrolling to a requirement inside a document: a requirement pill opens the PRD at its top.
- No met / not met on acceptance criteria; no date, owner or assignee on a sub task.
- §6 Diagrams and §7 Open questions of a ticket are not drawn.
- HLD-0007 and its PRD and FDDs are not reopened.

## 4. Proposed Solution

| Capability | Description |
|---|---|
| Ticket sheet | Replaces the dialog with the 80% side sheet of the Documents page: main column (What / Why, Sub tasks, Acceptance criteria, Scope, Technical notes) and side panel |
| Sticky side panel | Approver (local approved ticket only), Planning, Depends on, Needed by, Derived from, Related ADRs, then Pull request, Work item, Iteration; stays fixed while the main column scrolls, scrolls inside itself when taller |
| Front matter table | Slug, author and created, always open, no header, under the title; only the keys the ticket carries are drawn, a missing key (on any provider) is simply not drawn; both providers are covered by tests |
| Linked IDs | Known document IDs become pills that open the document sheet over the ticket; known ticket IDs become chips with a status dot that open that ticket; unknown IDs stay plain text |
| Sheet state in the URL | `?ticket=` and `&doc=`, one history entry per step, closing included; same rules as `?doc=` on Documents, through one shared history hook |
| Sub task timeline | One rail, one marker per sub task, filled up to what is settled; parallel and promoted markers; a row with notes opens in place |
| Dependency signals | Card: red "Blocked by TASK-NNNN" badge with the dependency's status dot, neutral once all are Done or when the dependency is not on the board. Sheet: red banner while blocked; Depends on and Needed by in the side panel |
| Cited documents on the board | The board projection carries the name and status of each document a ticket cites, and the ticket's slug, author and created |
| States | Unknown ticket in the URL: nothing opens, the param is dropped. Unreadable document: the existing document error. Sparse ticket: empty sections not drawn. Live change: the open sheet updates in place |
| Phone | The sheet is full screen; the side panel sits above the content and scrolls with it |

## 5. High-Level Architecture

### Components

| Component | Responsibility | New or existing |
|---|---|---|
| Ticket sheet (`board/app/components`) | Draws one ticket in two columns with its links, banner and front matter; replaces `TicketModal.tsx` | new |
| Sub task timeline (`board/app/components`) | Draws a ticket's sub tasks as a timeline | new |
| Card (`Card.tsx`) | Changed: shows the dependency badge derived from `depends_on` and the dependencies' statuses | existing |
| Sheet history hook (`useArtifactHistory.ts`, generalised) | Changed: keeps one sheet's state in the URL, parameterised by param and ID kind; used by Documents and Tickets | existing |
| Document sheet (`ArtifactSheet.tsx`) | Reused: shows a document; opens over the ticket sheet on the tickets page | existing |
| Inline text renderer (`Inline` in `ArtifactSheet.tsx`) | Changed: draws bold, code and IDs as links; ticket IDs only in the ticket sheet | existing |
| Tickets page and live board (`tickets/page.tsx`, `LiveBoard.tsx`, `Board.tsx`) | Changed: read the URL params, host both sheets, follow live updates; the React-state nav stack goes | existing |
| Documents page (`LiveDocuments.tsx`) | Changed: moves to the generalised hook; behaviour unchanged | existing |
| Board ticket model (`board/lib/tickets/types.ts`, `board/lib/data.ts`) | Changed: carries cited documents' name and status and the ticket's slug, author, created | existing |
| Board data (`src/board-data.ts`) | Changed: projects cited documents and the three front matter keys into the board model | existing |

### Interactions

| From | To | What is exchanged |
|---|---|---|
| Card | Sheet history hook | The ticket ID to open; one history entry |
| Ticket sheet | Sheet history hook | A ticket ID (dependency, needed by, promoted, ID in text) or a document ID to open over it |
| Browser history | Sheet history hook | Back, Forward and reload; the ticket and document to show |
| Tickets page | Ticket sheet, Document sheet | The `ticket` and `doc` params read from the URL |
| Document sheet | kodi server | The document read, through the existing artifact route |
| Tickets page | Board data | The board model, now with cited documents and the three front matter keys |
| Board data | Ticket providers (HLD-0004) | Ticket views and their front matter |
| Board data | HLD folder | Name and status of each cited document |
| Live stream | Live board, Ticket sheet | Changed tickets; the open sheet updates in place |

## 6. External Dependencies and Integrations

| Dependency | Type (system / service / team) | Purpose |
|---|---|---|
| Web browser History API | system | `pushState`, `replaceState` and `popstate` keep the sheet's state in the URL |
| Azure DevOps Boards | service | Ticket statuses on the `azure` provider, read through HLD-0004, as today |
| HLD folder | system | Ticket files, and the names and statuses of the documents they cite |
| Approved design `docs/artifacts/ticket-sheet-redesign/` | team | Source of truth for everything visible |

## 7. Key Decisions

| Decision | Options | Needs ADR (yes / no) |
|---|---|---|
| The board projection carries `{id, name, status}` of each document a ticket cites, and the ticket's slug, author and created | project into the board model (chosen by the owner); look up from the documents model in the browser | yes |
| The ticket view becomes a side sheet with two columns, replacing the `<dialog>` | side sheet (chosen by the owner); richer dialog | no |
| The sheet's state lives in the URL through one history hook shared with Documents | generalise the hook (chosen by the owner); a second hook for tickets | no |
| A document opens over the ticket on the tickets page; closing it returns to the ticket | sheet over the ticket (chosen by the owner); navigate to Documents | no |
| "Blocked" is derived from `depends_on` and the dependencies' statuses, never a status | derived (ruled by the owner); a Blocked status, which commit 780d6ac removed | no |
| Ticket ID links only in the ticket sheet | ticket sheet only (chosen by the owner); everywhere | no |
| The approver stays, as a group at the top of the side panel, for a local approved ticket only | keep in the side panel (ruled by the owner); drop as the design did | no |
| Read-only board | rests on ADR-0002 and PRD-0008#FR-08 | no |

## 8. Non-Functional Considerations

| Category | Consideration |
|---|---|
| Security | The board stays read-only and loopback-only; the sheet adds no route and changes nothing (PRD-0008#NFR-01, ADR-0012). |
| Usability | One history entry per step; closing is an entry; Back reopens; the same rules as `?doc=` on Documents. |
| Usability | No dead link: an ID not in the project or not on the board stays plain text. |
| Accessibility | The card stays one click target; timeline rows with notes open by click or Enter; focus moves into a sheet when it opens and back when it closes. |
| Reliability | A ticket in the URL that the board lacks opens nothing and its param is dropped without a history entry. |
| Reliability | The open sheet follows the live board in place, never closing or scrolling (PRD-0008#FR-06). |
| Performance | The board projection adds only name and status of cited documents, not their bodies. |
| Portability | On a phone the sheet is full screen; light and dark themes. |

## 9. Assumptions and Constraints

### Assumptions

- Every document a ticket cites that exists in the project is in the HLD folder's index, with its name and status.
- The sub task table keeps its shape: "parallel:" at the start of Notes, "promoted to TASK-NNNN" in Status.
- Every provider builds a ticket's front matter from its local ticket file (`src/providers/base.ts`), so slug, author and created are expected on Azure too.
- A dependency that is not on the board cannot be judged, so it never shows red (consistent with FDD-0015#FR-25).

### Constraints

| Constraint | Type |
|---|---|
| The board is read-only; every mutation goes through the CLI (ADR-0002, PRD-0008#FR-08, PRD-0008#NFR-01, FDD-0009#FR-26). | technical |
| The server listens on `127.0.0.1` only (ADR-0012). | technical |
| Code names no artifact: ID patterns only, never a specific ID (ADR-0004). | technical |
| Four ticket statuses, four columns; no Blocked status (commit 780d6ac). | technical |
| The approver shows for a local approved ticket only (FDD-0015#FR-31, PRD-0010#FR-25, PRD-0010#NFR-04). | technical |
| Each card opens the ticket whole, with its sub tasks and where each stands (PRD-0008#FR-04). | technical |
| The approved design is the source of truth for everything visible. | technical |
| HLD-0007 owns the board UI and is not reopened. | technical |

## 10. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Tests asserting the dialog role, the card's accessible name, the plain "after" text and `<progress>` break | High | Low | Rewrite them in the same tickets as the change they cover |
| Generalising the history hook regresses `?doc=` on Documents | Medium | Medium | Documents tests stay green; the hook gets its own tests for both params |
| Two stacked sheets confuse Escape, focus or Back | Medium | Medium | Escape and close act on the top sheet only; focus returns to the ticket sheet |
| A provider's ticket lacks slug, author or created | Low | Low | Draw only the keys present; tests cover both providers |
| A cited document is renamed or removed while the sheet is open | Low | Low | The live stream refreshes the board model; an unknown ID falls back to plain text |
| A dependency off the board is shown as blocking | Low | Medium | Off-board dependencies stay neutral, never red |

## 11. Derived Artifacts

| Artifact (prd / adr / fdd) | Type | Name | ID |
|---|---|---|---|
| prd | enhancement | Ticket sheet | PRD-0014 |
| adr | lightweight | The board projection carries the documents tickets cite | ADR-0018 |
| fdd | feature | Ticket sheet, links and URL state | FDD-0017 |
| fdd | feature | Sub task timeline and dependency badges | FDD-0018 |

## 12. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for the ticket sheet
    Person(human, "Human", "Reads a project's tickets and documents")
    System(board, "kodi board", "Read-only tickets and documents pages behind the kodi server")
    System_Ext(browser, "Web browser", "Shows the pages; keeps the sheet's state in its history")
    System_Ext(azure, "Azure DevOps Boards", "Ticket statuses on the azure provider")
    System_Ext(hld, "HLD folder", "Ticket files and the documents they cite")
    Rel(human, browser, "Opens tickets, documents, Back and Forward")
    Rel(browser, board, "Page requests with ?ticket= and &doc=")
    Rel(board, hld, "Reads")
    Rel(board, azure, "Reads statuses")
```

### C4: Container (Level 2)

```mermaid
C4Container
    title Container diagram for the ticket sheet
    Person(human, "Human", "Reads tickets")
    System_Boundary(board, "kodi board") {
        Container(page, "Tickets page and live board", "Next.js", "Reads ticket and doc params; hosts both sheets")
        Container(card, "Card", "React", "Dependency badge; opens a ticket")
        Container(sheet, "Ticket sheet and sub task timeline", "React", "Two columns, sticky side panel, linked IDs")
        Container(doc, "Document sheet", "React", "Shows a document over the ticket")
        Container(hook, "Sheet history hook", "React", "URL state, shared with Documents")
        Container(data, "Board data", "TypeScript, CLI", "Board model with cited documents and front matter keys")
    }
    System_Ext(hld, "HLD folder", "Ticket files and documents")
    Rel(human, card, "Clicks")
    Rel(card, hook, "Pushes ticket")
    Rel(sheet, hook, "Pushes ticket or doc")
    Rel(hook, page, "Current ticket and doc")
    Rel(page, sheet, "Ticket")
    Rel(page, doc, "Document ID")
    Rel(page, data, "Board model")
    Rel(data, hld, "Reads")
```

### Other Diagrams

```mermaid
stateDiagram-v2
    [*] --> Board
    Board --> Ticket: open card (push ?ticket=)
    Ticket --> Ticket: open dependency or ticket ID (push)
    Ticket --> Document: open document ID (push &doc=)
    Document --> Ticket: close (push) or Back
    Ticket --> Board: close (push) or Back
    Board --> Ticket: Back after close, reload, pasted URL
    Ticket --> Board: ticket not on the board (param dropped, replace)
```

## 13. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
|  |  |  |  |
