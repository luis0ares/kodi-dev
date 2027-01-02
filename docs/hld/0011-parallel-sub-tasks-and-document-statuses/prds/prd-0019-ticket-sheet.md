---
id: PRD-0019
slug: ticket-sheet
name: Ticket sheet
artifact: prd
type: enhancement
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2027-01-01 12:58 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2027-01-01 13:18 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0011
related_adrs:
  - ADR-0018
superseded_by:
supersedes:
  - PRD-0014
---

# Ticket sheet

## Skeleton

1. **Overview** — The ticket sheet draws sub tasks from their dependencies.
2. **Problem Statement** — Order and parallel work come from a retired hint.
3. **Goals and Non-Goals** — Dependencies and corrections shown; the sheet otherwise kept.
4. **Users and Use Cases** — Humans reading tickets and the documents they cite.
5. **Current State** — Linked side sheet; parallel read from the notes.
6. **Proposed Changes** — Order, parallel, dependencies and corrections; all else kept.
7. **Impact on Existing Users** — Same sheet; old tickets lose the parallel mark.
8. **Requirements** — Thirty-seven FRs, eight NFRs; behaviour detail in two FDDs.
9. **Success Metrics** — Parallel work and corrections visible; sheet behaviour kept.
10. **Dependencies** — PRD-0016, PRD-0018, ADR-0018, board, approved design, providers.
11. **Assumptions and Constraints** — Dependency column, four statuses, read-only, loopback, no artifact IDs.
12. **Risks** — Rewritten tests, old tickets, provider gaps.
13. **Milestones** — Specs approved, then timeline, then corrections.
14. **Diagrams** — Context and sheet navigation states.
15. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The board's ticket view: a two-column side sheet where every document and ticket ID is a link, its state is kept in the URL, sub tasks are a timeline and ticket dependencies are visible on the card and in the sheet. This version draws the order and the parallel work of sub tasks from their dependencies, and shows when a cited document was corrected, replaced or deprecated. |
| For whom | Humans reading a project's tickets on the kodi board |
| Why now | Replaces PRD-0014 (HLD-0011): sub tasks now declare what they depend on, `parallel:` has no effect any more, and documents have new statuses. Everything else in the sheet stays. |

## 2. Problem Statement

- **Problem:** The timeline marks a sub task as parallel from a `parallel:` prefix in its notes, which is no longer used, and cannot show what each sub task waits on; the sheet cannot say that a cited document was corrected.
- **Who is affected:** Every human who reads tickets on the board, on both providers (local and Azure DevOps).
- **Impact of not solving it:** No new ticket would show its parallel work, and a reader could follow a cited document without knowing it was corrected.

### Evidence

| Evidence | Source (data, research, feedback) |
|---|---|
| "que exista uma lista de dependências entre os sub tasks e quando permitir durante o build de um ticket mais de uma sub task seja executado em paralelo" | Owner's story, HLD-0011 |
| "quero também um novo status de amended, um artefato que corrige um existente sem substituí-lo" | Owner's story, HLD-0011 |
| Parallel work is only hinted by a `parallel:` prefix in the notes, which the board also reads | HLD-0011, discovery |
| "quero que os related adrs, prds, fdds sejam clicaveis e redirecione para o documento" | Owner's story, HLD-0010 §2, kept |
| "crie uma componente melhor para listar as sub tasks" | Owner's story, HLD-0010 §2, kept |

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | A ticket opens whole in an 80% side sheet: a main column and a side panel that stays visible while the main column scrolls (HLD-0010 G-01) |
| G-02 | Every document a ticket cites (HLD, PRD, FDD, ADR) is a link that opens that document over the ticket (HLD-0010 G-02) |
| G-03 | Every ticket ID in the sheet is a link that opens that ticket in the same sheet (HLD-0010 G-03) |
| G-04 | The open ticket, and the document over it, live in the URL: Back, Forward, a reload or a pasted URL reopen them (HLD-0010 G-04) |
| G-05 | Sub tasks read as a vertical timeline that shows order, parallel work, state and progress at a glance, from their dependencies (HLD-0010 G-05, HLD-0011) |
| G-06 | A ticket waiting on another is visible: a red badge on its card and a banner in its sheet, both naming the ticket it waits on (HLD-0010 G-06) |
| G-07 | The sheet shows the front matter keys shown nowhere else (slug, author, created), always open, without a header (HLD-0010 G-07) |
| G-08 | What the ticket view does today keeps working: approver, PR link, live updates, read-only (HLD-0010 G-08) |
| G-09 | A reader sees the status of each cited document in the ticket sheet, and its corrections in the document sheet opened from it (HLD-0011 G-08, G-09) |

### Non-Goals

- No change to any ticket, document or artifact from the board; it stays read-only.
- No Blocked status: four statuses, four columns; "blocked" is derived for display only.
- No change to ticket files or to any CLI status logic: PRD-0016 holds them.
- No ticket links on the Documents page; how that page shows statuses and links between documents is in PRD-0018.
- No live view of the build: engineers, worktrees and task memory are not shown.
- No scrolling to a requirement inside a document: a requirement reference opens the document at its top.
- No met / not met on acceptance criteria; no date, owner or assignee on a sub task.
- A ticket's Diagrams and Open questions sections are not drawn.

## 4. Users and Use Cases

| User / Persona | Need | Use case |
|---|---|---|
| Human reading the board | See a ticket whole, in a readable order | Opens a card; reads What / Why, sub tasks, acceptance criteria, scope, technical notes, with the planning context always in view |
| Human reading the board | See what can be built at the same time | Reads the timeline: what each sub task depends on, and which ones are parallel |
| Human reading the board | Read a document the ticket cites | Clicks a PRD, FDD, ADR or HLD on the ticket; reads it over the ticket; closes it and is back on the ticket |
| Human reading the board | Know that a cited document was corrected | Sees `amended` beside it; opens it and finds the documents that correct it, each a link |
| Human reading the board | Follow a chain of tickets | Clicks a dependency, a "needed by" ticket, a promoted sub task of an old ticket or a ticket ID in the text; that ticket opens in the same sheet; Back returns |
| Human reading the board | Keep or share where they are | Reloads, uses Back / Forward, or pastes the URL; the same ticket (and document) reopens |
| Human reading the board | Spot blocked work | Sees a red "Blocked by" badge on a card whose dependency is not Done; opens it and sees the banner naming what it waits on |
| Human reviewing a done local ticket | Know who approved it | Sees the approver and date at the top of the side panel |

## 5. Current State

### How It Works Today

- A card opens the ticket in an 80% side sheet with a main column and a side panel, kept in the URL.
- Document and ticket IDs are links; each cited document shows its ID, name and status.
- Sub tasks are a vertical timeline in table order, with one marker each and the progress of what is settled.
- A sub task is marked parallel when its note starts with "parallel:"; the prefix is not shown.
- A card waiting on another ticket shows a red "Blocked by" badge, and its sheet a banner.
- A replaced document shows as `deprecated`, and nothing says that a document was corrected.

### Limitations

| Limitation | Who is affected | Evidence |
|---|---|---|
| Parallel work depends on a prefix someone wrote in the notes | Every reader | HLD-0011, discovery |
| What a sub task waits on is not shown | Every reader | HLD-0011, discovery |
| A correction of a cited document cannot be seen | Every reader | HLD-0011, discovery |

## 6. Proposed Changes

| Area | Current behavior | Proposed behavior |
|---|---|---|
| Sub task order | Table order | Each sub task after the ones it depends on; table order otherwise |
| Parallel sub tasks | Marked when the note starts with "parallel:" | Marked when another sub task of the ticket can be built at the same time, from the dependencies |
| Sub task dependencies | Not shown | Each sub task names the ones it depends on |
| Notes starting with "parallel:" | Prefix hidden and read as a mark | Plain text with no meaning |
| Tickets in the old shape | N/A | Sub tasks in table order, none marked parallel |
| Cited document status | Four statuses | Also `amended` and `superseded` |
| Document sheet of an amended document | No corrections exist | Lists the documents that correct it, each a link |
| The rest of the sheet and the card | As built from PRD-0014 | Unchanged |

## 7. Impact on Existing Users

| Aspect | Details |
|---|---|
| Backward compatibility | Same sheet, same four columns, same URLs; a ticket in the old shape still opens, but its sub tasks are no longer marked parallel |
| Migration | None for tickets; documents get their new statuses from `kodi upgrade` (PRD-0018) |
| Communication | CHANGELOG entry for the release that ships it |

## 8. Requirements

Behaviour detail (step order, rules, edge cases) is left to two FDDs: "Ticket sheet, links and URL state" (feature) for FR-01 to FR-24 and FR-33 to FR-36; "Sub task timeline and dependency badges" (feature) for FR-25 to FR-32 and FR-37.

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
| FR-12 | Each document in Planning, Derived from and Related ADRs shows its ID, name and status, `amended`, `superseded` and `deprecated` included. | Must |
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
| FR-25 | Sub tasks show as a vertical timeline, each after the sub tasks it depends on and in table order otherwise, one marker per sub task showing todo, in progress, done or promoted. | Must |
| FR-26 | The timeline shows how many sub tasks are settled (done or promoted) out of the total, and fills up to what is settled. | Must |
| FR-27 | A sub task is marked parallel when the ticket has another sub task that neither depends on it nor is one it depends on, directly or through others; a "parallel:" prefix in a note has no meaning, and a ticket in the old shape marks none. | Should |
| FR-28 | A promoted sub task of an old ticket shows the ticket it was promoted to, as a ticket link. | Must |
| FR-29 | A sub task with notes shows a one-line preview and opens the whole note in place; one without notes does not open. | Should |
| FR-30 | The card keeps showing the progress of settled sub tasks, one segment per sub task, with settled of total (keeps PRD-0008#FR-04). | Must |
| FR-31 | A card whose dependency on the board is not Done shows a red "Blocked by" badge naming it with its status; two or more show the count, with the keys in a tooltip. | Must |
| FR-32 | A card whose dependencies are all Done shows a neutral "after" badge with a check; a dependency not on the board shows a neutral "after", never red; no dependency, no badge. | Must |
| FR-33 | While a ticket is blocked, its sheet shows a red banner under the title, each blocking dependency a ticket link. | Must |
| FR-34 | Needed by lists the tickets on the board that depend on this one. | Must |
| FR-35 | The open sheet follows live changes in place, without closing or scrolling (keeps PRD-0008#FR-06). | Must |
| FR-36 | The document sheet opened from a ticket lists, for an `amended` document, the documents that correct it, each a document link; the ticket sheet itself shows only the status (FR-12). | Must |
| FR-37 | Each sub task in the timeline names the sub tasks it depends on; one that depends on nothing names none. | Must |

### Non-Functional Requirements

| ID | Category | Requirement | Priority |
|---|---|---|---|
| NFR-01 | Security | The board stays read-only: nothing in the sheet or on the card changes a ticket, a document or an artifact (keeps PRD-0008#FR-08, PRD-0008#NFR-01, ADR-0002, ADR-0012). | Must |
| NFR-02 | Reliability | "Blocked" is derived for display only; tickets keep four statuses and the board four columns. | Must |
| NFR-03 | Accessibility | The card stays one click target; its badge is not a separate control. | Must |
| NFR-04 | Accessibility | Focus moves into a sheet when it opens and back when it closes; Escape and close act on the top sheet only. | Must |
| NFR-05 | Accessibility | Timeline rows with notes open by click or Enter. | Must |
| NFR-06 | Usability | The ticket sheet's URL follows the same history rules as the document sheet on Documents. | Must |
| NFR-07 | Performance | The ticket data of the board carries only the ID, name and status of each cited document, and three front matter keys per ticket; no document body and no other document field (ADR-0018). | Must |
| NFR-08 | Portability | On a phone the sheet is full screen with the side panel above the content; light and dark themes both drawn as designed. | Must |

## 9. Success Metrics

| Metric | Baseline | Target | How it is measured |
|---|---|---|---|
| Parallel sub tasks marked without a hint in their notes | Never | Always, from the dependencies | Board tests on the timeline |
| Corrections of an amended document listed in its document sheet | Never | Always | Board tests on the document sheet |
| Clicks from an open ticket to a cited document | 1 click | 1 click | Board tests on the ticket sheet |
| Open ticket survives reload, Back and a pasted URL | Reopened, document included | Unchanged | Board tests on the URL state |
| Bound requirements kept (PRD-0008#FR-04, FR-06, FR-08, NFR-01; FDD-0015#FR-31) | Met | Met | Board test suite, final review |

## 10. Dependencies

| Dependency | Type | Owner | Status |
|---|---|---|---|
| Sub task dependencies and the old shape (PRD-0016) | internal | kodi | draft |
| Document statuses, links and corrections (PRD-0018) | internal | kodi | draft |
| Board UI of HLD-0007 (PRD-0008, FDD-0009) | internal | kodi | shipped |
| ADR-0018 (board projection carries cited documents) | internal | kodi | approved |
| Approved design `docs/artifacts/ticket-sheet-redesign/` | design | owner | Approved 2026-12-30 |
| Ticket providers (local, Azure DevOps) of HLD-0004 | internal | kodi | shipped |
| Approver on the board (FDD-0015#FR-31) | internal | kodi | shipped |
| FDD "Sub task timeline and dependency badges" (feature) | internal | kodi | planned |

## 11. Assumptions and Constraints

### Assumptions

- Every document a ticket cites that exists in the project is known with its name and status.
- The document sheet already reads the whole front matter of the document it opens, so it knows the corrections.
- The sub task table says what each sub task depends on, in its "Depends on" column (PRD-0016#FR-31); an old table without it is read as sequential (PRD-0016#FR-34).
- "promoted to TASK-NNNN" in Status appears only in old tickets.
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
| The approved design is the source of truth for everything visible it covers; it does not cover sub task dependencies (FR-37) or corrections (FR-36), which follow its existing style. | technical |

## 12. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Tests asserting the "parallel:" prefix and the table order break | High | Low | Rewrite them in the same tickets as the change they cover |
| A reader of an old ticket misses the parallel mark it used to show | Medium | Low | The CHANGELOG entry says it; the order stays readable |
| A ticket with many dependencies makes the timeline hard to read | Low | Medium | Dependencies are named on the sub task; no graph is drawn |
| A provider's ticket lacks slug, author or created | Low | Low | Draw only the keys present (FR-09); tests cover both providers |
| A cited document is renamed or removed while the sheet is open | Low | Low | Live updates refresh the data; an unknown ID falls back to plain text (FR-17) |
| A dependency off the board is shown as blocking | Low | Medium | Off-board dependencies stay neutral (FR-32) |

## 13. Milestones

| Milestone | Deliverable | Target date |
|---|---|---|
| Specifications approved | This PRD and the FDD "Sub task timeline and dependency badges" | No date set in HLD-0011 |
| Timeline | Order, parallel mark and dependencies of sub tasks | No date set in HLD-0011 |
| Corrections | New statuses of cited documents; corrections in the document sheet | No date set in HLD-0011 |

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
