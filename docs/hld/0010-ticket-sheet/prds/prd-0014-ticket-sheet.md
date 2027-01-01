---
id: PRD-0014
slug: ticket-sheet
name: Ticket sheet
artifact: prd
type: enhancement
status: deprecated
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-30 16:32 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2026-12-30 16:39 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0010
related_adrs:
  - ADR-0018
superseded_by: PRD-0019
---

# Ticket sheet

## Skeleton

1. **Overview** — Ticket opens whole in a linked, URL-kept side sheet.
2. **Problem Statement** — Flat dialog, dead IDs, open ticket lost on Back.
3. **Goals and Non-Goals** — Sheet, links, URL, timeline, dependencies; board stays read-only.
4. **Users and Use Cases** — Humans reading tickets and the documents they cite.
5. **Current State** — One-column dialog, plain IDs, React-only navigation stack.
6. **Proposed Changes** — Side sheet, sticky panel, links, URL, timeline, badges.
7. **Impact on Existing Users** — Same data, new view; Documents page unchanged.
8. **Requirements** — Thirty-five FRs, eight NFRs; behaviour detail in two FDDs.
9. **Success Metrics** — Cited documents one click; reload keeps ticket; tests green.
10. **Dependencies** — HLD-0007 board, ADR-0018 projection, approved design, providers.
11. **Assumptions and Constraints** — Four statuses, read-only, loopback, no artifact IDs.
12. **Risks** — Rewritten tests, Documents regression, stacked sheets, provider gaps.
13. **Milestones** — Specs approved, then sheet, then timeline and badges.
14. **Diagrams** — Context and sheet navigation states.
15. **Open Questions** — None at requirement level.

## 1. Overview

| Item | Description |
|---|---|
| What | The board's ticket view becomes a two-column side sheet: every document and ticket ID a link, its state kept in the URL, sub tasks on a timeline, dependencies visible on the card and in the sheet |
| For whom | Humans reading a project's tickets on the kodi board |
| Why now | The board redesign is done; the owner asked for the ticket view next: "com o redesign pronto, eu quero ainda mudar como o ticket e mostrado no dialog" (HLD-0010 §2) |

## 2. Problem Statement

- **Problem:** Opening a ticket shows everything flat and confusing; the documents it cites cannot be opened from it; Back or a reload loses the open ticket; a ticket waiting on another shows only a plain "after TASK-…".
- **Who is affected:** Every human who reads tickets on the board, on both providers (local and Azure DevOps).
- **Impact of not solving it:** To read a cited PRD or ADR the reader leaves the ticket, finds the document on Documents by hand, and loses the ticket on the way back; blocked work is easy to miss on the board.

### Evidence

| Evidence | Source (data, research, feedback) |
|---|---|
| "ao abrir o ticket o dialog mostra tudo muito confuso, eu quero que os related adrs, prds, fdds sejam clicaveis e redirecione para o documento" | Owner's story, HLD-0010 §2 |
| "quero que guarde o estado do ticket aberto na url tambem, pois ao voltar a pagina o ticket e reaberto no dialog" | Owner's story, HLD-0010 §2 |
| "crie uma componente melhor para listar as sub tasks" | Owner's story, HLD-0010 §2 |
| "atualmente exibimos apenas "after TASK-XXXX" mas isso e muito simples, adicione uma badge talvez em vermelho" | Owner, during the design, HLD-0010 §2 |
| Derived from and Related ADRs are plain text; nothing in the ticket view opens a document | HLD-0010 §2, discovery |
| Nothing of the open ticket reaches the URL | HLD-0010 §2, discovery |

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | A ticket opens whole in an 80% side sheet: a main column and a side panel that stays visible while the main column scrolls (HLD-0010 G-01) |
| G-02 | Every document a ticket cites (HLD, PRD, FDD, ADR) is a link that opens that document over the ticket (HLD-0010 G-02) |
| G-03 | Every ticket ID in the sheet is a link that opens that ticket in the same sheet (HLD-0010 G-03) |
| G-04 | The open ticket, and the document over it, live in the URL: Back, Forward, a reload or a pasted URL reopen them (HLD-0010 G-04) |
| G-05 | Sub tasks read as a vertical timeline that shows order, state and progress at a glance (HLD-0010 G-05) |
| G-06 | A ticket waiting on another is visible: a red badge on its card and a banner in its sheet, both naming the ticket it waits on (HLD-0010 G-06) |
| G-07 | The sheet shows the front matter keys shown nowhere else (slug, author, created), always open, without a header (HLD-0010 G-07) |
| G-08 | What the ticket view does today keeps working: approver, PR link, live updates, read-only (HLD-0010 G-08) |

### Non-Goals

- No change to any ticket, document or artifact from the board; it stays read-only.
- No Blocked status: four statuses, four columns; "blocked" is derived for display only.
- No change to ticket files or to any CLI status logic.
- No ticket links on the Documents page; it stays as it is.
- No scrolling to a requirement inside a document: a requirement reference opens the document at its top.
- No met / not met on acceptance criteria; no date, owner or assignee on a sub task.
- A ticket's Diagrams and Open questions sections are not drawn.
- HLD-0007 and its PRD and FDDs are not reopened.

## 4. Users and Use Cases

| User / Persona | Need | Use case |
|---|---|---|
| Human reading the board | See a ticket whole, in a readable order | Opens a card; reads What / Why, sub tasks, acceptance criteria, scope, technical notes, with the planning context always in view |
| Human reading the board | Read a document the ticket cites | Clicks a PRD, FDD, ADR or HLD on the ticket; reads it over the ticket; closes it and is back on the ticket |
| Human reading the board | Follow a chain of tickets | Clicks a dependency, a "needed by" ticket, a promoted sub task or a ticket ID in the text; that ticket opens in the same sheet; Back returns |
| Human reading the board | Keep or share where they are | Reloads, uses Back / Forward, or pastes the URL; the same ticket (and document) reopens |
| Human reading the board | Spot blocked work | Sees a red "Blocked by" badge on a card whose dependency is not Done; opens it and sees the banner naming what it waits on |
| Human reviewing a done local ticket | Know who approved it | Sees the approver and date at the top of the side panel |

## 5. Current State

### How It Works Today

- A card opens the ticket in a one-column dialog.
- Derived from and Related ADRs show as plain text IDs.
- Sub tasks are a flat list, each with a status badge.
- The view shows Approved by for a local ticket, and the PR as a link only when it is an http(s) URL.
- Back inside the view walks an in-page stack; nothing reaches the URL.
- The card shows a progress of settled sub tasks (done or promoted) and a plain "after TASK-…" text, with no dependency status.
- The Documents page already opens a document in an 80% side sheet, kept in the URL, with linked document IDs.
- The board's ticket carries only the IDs of the documents it cites, not their names or statuses, and no slug, author or created.

### Limitations

| Limitation | Who is affected | Evidence |
|---|---|---|
| Dialog shows everything flat; no visible structure or context | Every reader | Owner's story, HLD-0010 §2 |
| Cited documents cannot be opened from the ticket | Every reader | Owner's story; HLD-0010 §2 discovery |
| Reload or browser Back loses the open ticket | Every reader | Owner's story; HLD-0010 §2 discovery |
| Sub tasks do not show order or progress at a glance | Every reader | Owner's story, HLD-0010 §2 |
| "after TASK-…" does not say whether the dependency is done | Every reader scanning the board | Owner, during the design, HLD-0010 §2 |
| A cited document's name and status are unknown to the ticket view | Every reader | HLD-0010 §2 discovery |

## 6. Proposed Changes

| Area | Current behavior | Proposed behavior |
|---|---|---|
| Ticket view | One-column dialog | 80% side sheet: main column and a side panel that stays visible while the main column scrolls |
| Side panel | Approver and PR in the flat list | Approver (local approved ticket only), Planning, Depends on, Needed by, Derived from, Related ADRs, Pull request, Work item, Iteration |
| Front matter | Not shown | Slug, author, created under the title, always open, no header; a key the ticket lacks is not drawn |
| Document IDs | Plain text | Known IDs are links that open the document over the ticket; unknown IDs stay plain text |
| Ticket IDs | Plain text | IDs on the board are links with a status dot that open that ticket in the same sheet |
| URL | Nothing kept | Open ticket and the document over it kept in the URL; one history entry per step, closing included |
| Sub tasks | Flat list | Vertical timeline: one marker per sub task, progress of what is settled, parallel and promoted marked, notes open in place |
| Card dependency | Plain "after TASK-…" | Red "Blocked by" badge while a dependency on the board is not Done; neutral "after" once all are Done or when off the board |
| Sheet dependency | Plain text | Red banner while blocked; Depends on and Needed by in the side panel |
| Phone | Dialog | Full-screen sheet; side panel above the content |

## 7. Impact on Existing Users

| Aspect | Details |
|---|---|
| Backward compatibility | Same tickets, same data, same four columns; approver, PR link, live updates and read-only kept; Documents page and its `?doc=` URLs unchanged |
| Migration | None: no ticket or document file changes; a newer kodi server projects the extra fields (ADR-0018) |
| Communication | CHANGELOG entry for the release that ships the sheet |

## 8. Requirements

Behaviour detail (step order, rules, edge cases) is left to two FDDs planned from this PRD: "Ticket sheet, links and URL state" (feature) for FR-01 to FR-24 and FR-33 to FR-35; "Sub task timeline and dependency badges" (feature) for FR-25 to FR-32.

### Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | Opening a card shows the ticket in a side sheet that covers 80% of the page width, with a main column and a side panel. | Must |
| FR-02 | The main column shows, in this order: What / Why, Sub tasks, Acceptance criteria, Scope (in and out), Technical notes. | Must |
| FR-03 | The side panel shows, in this order: Approver, Planning, Depends on, Needed by, Derived from, Related ADRs, Pull request, Work item, Iteration. | Must |
| FR-04 | The side panel stays visible while the main column scrolls; when taller than the sheet, it scrolls on its own. | Must |
| FR-05 | A section or side panel group with no value is not drawn: no "None", no empty heading. | Must |
| FR-06 | A ticket's Diagrams and Open questions sections are not drawn. | Must |
| FR-07 | Under the title, a front matter table shows slug, author and created; always open, with no header. | Must |
| FR-08 | The front matter table shows no other key (not id, name, artifact, type, status, derived from, related ADRs, depends on, open questions). | Must |
| FR-09 | A front matter key the ticket does not carry is not drawn, on any provider. | Must |
| FR-10 | The approver and approval date show at the top of the side panel for a local ticket that has them; an Azure DevOps ticket shows none (keeps FDD-0015#FR-31, PRD-0010#FR-25, PRD-0010#NFR-04). | Must |
| FR-11 | The pull request is a link only when it is an http(s) URL; otherwise plain text. | Must |
| FR-12 | Each document in Planning, Derived from and Related ADRs shows its ID, name and status. | Must |
| FR-13 | A document ID known to the project, in the side panel or anywhere in the ticket's text (What / Why, scope, acceptance criteria, technical notes, sub task notes), opens that document in a document sheet over the ticket. | Must |
| FR-14 | A requirement reference (a document ID with a requirement ID) opens its document at the top. | Should |
| FR-15 | Closing the document sheet returns to the ticket sheet as it was. | Must |
| FR-16 | A ticket ID on the board, in the side panel, a sub task or the ticket's text, shows its status and opens that ticket in the same sheet. | Must |
| FR-17 | An ID not in the project, or a ticket ID not on the board, stays plain text, never a dead link. | Must |
| FR-18 | Ticket IDs are links only in the ticket sheet; the Documents page does not link them. | Must |
| FR-19 | In the ticket's text, bold and code are drawn; no other Markdown. | Should |
| FR-20 | The open ticket, and the document open over it, are kept in the page URL. | Must |
| FR-21 | Each open, each step to another ticket or document, and each close is one browser history entry; Back and Forward walk them. | Must |
| FR-22 | A reload or a pasted URL reopens the same ticket, and the same document over it. | Must |
| FR-23 | A ticket in the URL that is not on the board opens nothing; it is dropped from the URL without a history entry. | Must |
| FR-24 | A document that cannot be read shows the existing document error in the document sheet. | Must |
| FR-25 | Sub tasks show as a vertical timeline, in table order, one marker per sub task showing todo, in progress, done or promoted. | Must |
| FR-26 | The timeline shows how many sub tasks are settled (done or promoted) out of the total, and fills up to what is settled. | Must |
| FR-27 | A sub task whose note starts with "parallel:" is marked parallel; the prefix is not shown. | Should |
| FR-28 | A promoted sub task shows the ticket it was promoted to, as a ticket link. | Must |
| FR-29 | A sub task with notes shows a one-line preview and opens the whole note in place; one without notes does not open. | Should |
| FR-30 | The card keeps showing the progress of settled sub tasks, one segment per sub task, with settled of total (keeps PRD-0008#FR-04). | Must |
| FR-31 | A card whose dependency on the board is not Done shows a red "Blocked by" badge naming it with its status; two or more show the count, with the keys in a tooltip. | Must |
| FR-32 | A card whose dependencies are all Done shows a neutral "after" badge with a check; a dependency not on the board shows a neutral "after", never red; no dependency, no badge. | Must |
| FR-33 | While a ticket is blocked, its sheet shows a red banner under the title, each blocking dependency a ticket link. | Must |
| FR-34 | Needed by lists the tickets on the board that depend on this one. | Must |
| FR-35 | The open sheet follows live changes in place, without closing or scrolling (keeps PRD-0008#FR-06). | Must |

### Non-Functional Requirements

| ID | Category | Requirement | Priority |
|---|---|---|---|
| NFR-01 | Security | The board stays read-only: nothing in the sheet or on the card changes a ticket, a document or an artifact (keeps PRD-0008#FR-08, PRD-0008#NFR-01, ADR-0002, ADR-0012). | Must |
| NFR-02 | Reliability | "Blocked" is derived for display only; tickets keep four statuses and the board four columns. | Must |
| NFR-03 | Accessibility | The card stays one click target; its badge is not a separate control. | Must |
| NFR-04 | Accessibility | Focus moves into a sheet when it opens and back when it closes; Escape and close act on the top sheet only. | Must |
| NFR-05 | Accessibility | Timeline rows with notes open by click or Enter. | Must |
| NFR-06 | Usability | The ticket sheet's URL follows the same history rules as the document sheet on Documents. | Must |
| NFR-07 | Performance | The board data grows only by the ID, name and status of cited documents and three front matter keys per ticket; no document bodies. | Must |
| NFR-08 | Portability | On a phone the sheet is full screen with the side panel above the content; light and dark themes both drawn as designed. | Must |

## 9. Success Metrics

| Metric | Baseline | Target | How it is measured |
|---|---|---|---|
| Clicks from an open ticket to a cited document | Not possible from the ticket | 1 click | Board tests on the ticket sheet |
| Open ticket survives reload, Back and a pasted URL | Lost | Reopened, document included | Board tests on the URL state |
| Card shows whether its dependency is done | Never | Always, for dependencies on the board | Board tests on the card |
| Documents page `?doc=` tests | Green | Green, unchanged | Board test suite |
| Bound requirements kept (PRD-0008#FR-04, FR-06, FR-08, NFR-01; FDD-0015#FR-31) | Met | Met | Board test suite, reviewer check |

## 10. Dependencies

| Dependency | Type | Owner | Status |
|---|---|---|---|
| Board UI of HLD-0007 (PRD-0008, FDD-0009) | internal | kodi | shipped |
| ADR-0018 (board projection carries cited documents) | internal | kodi | draft |
| Approved design `docs/artifacts/ticket-sheet-redesign/` | design | owner | Approved 2026-12-30 |
| Ticket providers (local, Azure DevOps) of HLD-0004 | internal | kodi | shipped |
| Approver on the board (FDD-0015#FR-31) | internal | kodi | shipped |
| FDD "Ticket sheet, links and URL state" (feature) | internal | kodi | planned |
| FDD "Sub task timeline and dependency badges" (feature) | internal | kodi | planned |

## 11. Assumptions and Constraints

### Assumptions

- Every document a ticket cites that exists in the project is known with its name and status.
- The sub task table keeps its shape: "parallel:" at the start of Notes, "promoted to TASK-NNNN" in Status.
- Both providers build a ticket's front matter from its local file, so slug, author and created are expected on Azure DevOps too.
- A dependency not on the board cannot be judged, so it never shows red (consistent with FDD-0015#FR-25).

### Constraints

| Constraint | Type |
|---|---|
| The board is read-only; every mutation goes through the CLI (ADR-0002, PRD-0008#FR-08, PRD-0008#NFR-01). | technical |
| The server listens on loopback only (ADR-0012). | technical |
| Code names no artifact: ID patterns only (ADR-0004). | technical |
| Four ticket statuses, four columns; no Blocked status. | technical |
| The approver shows for a local approved ticket only (FDD-0015#FR-31, PRD-0010#FR-25, PRD-0010#NFR-04). | technical |
| Each card opens the ticket whole, with its sub tasks and where each stands (PRD-0008#FR-04). | technical |
| The approved design is the source of truth for everything visible. | technical |
| HLD-0007 is not reopened. | technical |

## 12. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Tests asserting the dialog, the card's accessible name, the plain "after" text and the progress bar break | High | Low | Rewrite them in the same tickets as the change they cover |
| The shared URL behaviour regresses `?doc=` on Documents | Medium | Medium | Documents tests stay green; the shared behaviour gets its own tests for both pages |
| Two stacked sheets confuse Escape, focus or Back | Medium | Medium | Escape and close act on the top sheet only; focus returns to the ticket sheet (NFR-04) |
| A provider's ticket lacks slug, author or created | Low | Low | Draw only the keys present (FR-09); tests cover both providers |
| A cited document is renamed or removed while the sheet is open | Low | Low | Live updates refresh the data; an unknown ID falls back to plain text (FR-17) |
| A dependency off the board is shown as blocking | Low | Medium | Off-board dependencies stay neutral (FR-32) |

## 13. Milestones

| Milestone | Deliverable | Target date |
|---|---|---|
| Specifications approved | PRD-0014, ADR-0018 and the two FDDs approved | No date set in HLD-0010 |
| Ticket sheet | Side sheet, side panel, front matter, links, URL state, cited documents projected | No date set in HLD-0010 |
| Timeline and badges | Sub task timeline, card badge, sheet banner, Needed by | No date set in HLD-0010 |

## 14. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for the ticket sheet
    Person(human, "Human", "Reads a project's tickets and the documents they cite")
    System(board, "kodi board", "Read-only tickets and documents pages")
    System_Ext(browser, "Web browser", "Keeps the open ticket and document in its history")
    System_Ext(azure, "Azure DevOps Boards", "Ticket statuses on the azure provider")
    System_Ext(hld, "HLD folder", "Ticket files and the documents they cite")
    Rel(human, browser, "Opens tickets and documents; Back and Forward")
    Rel(browser, board, "Page requests carrying the open ticket and document")
    Rel(board, hld, "Reads")
    Rel(board, azure, "Reads statuses")
```

### Other Diagrams

```mermaid
stateDiagram-v2
    [*] --> Board
    Board --> Ticket: open card
    Ticket --> Ticket: open a ticket link
    Ticket --> Document: open a document link
    Document --> Ticket: close or Back
    Ticket --> Board: close or Back
    Board --> Ticket: Back after close, reload, pasted URL
    Ticket --> Board: ticket not on the board (dropped, no entry)
```

## 15. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
|  |  |  |  |
