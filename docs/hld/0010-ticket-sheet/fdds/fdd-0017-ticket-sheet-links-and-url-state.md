---
id: FDD-0017
slug: ticket-sheet-links-and-url-state
name: Ticket sheet, links and URL state
artifact: fdd
type: feature
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-30 16:39 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2026-12-30 16:57 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0014
related_adrs:
  - ADR-0018
superseded_by:
---

# Ticket sheet, links and URL state

## Skeleton

1. **Overview** — Ticket side sheet, linked IDs, ticket and doc in URL.
2. **Scope** — Sheet, side panel, front matter, links, history, projection; no timeline.
3. **References** — PRD-0014, ADR-0018, HLD-0010, approved design, bound requirements.
4. **Actors** — Human reader, browser history, board data, live stream.
5. **Functional Requirements** — Thirty-four FRs traced to PRD-0014.
6. **Use Cases** — Open, follow, read document, walk history, reload, live.
7. **Business Rules** — Link, absence, history, blocked, approver, focus rules.
8. **Data Requirements** — Board ticket gains cited documents, slug, author, created.
9. **User Interface** — Sheet header, title block, main column, side panel, phone.
10. **Error Handling** — Unknown ticket, unreadable document, old server, sparse.
11. **Non-Functional Requirements** — Read-only, text only, accessibility, Documents unchanged.
12. **Assumptions and Dependencies** — Index knows cited documents; server and board ship together.
13. **Diagrams** — Components and URL states.
14. **Open Questions** — None left.

## 1. Overview

| Item | Description |
|---|---|
| What | The ticket view on the tickets page becomes an 80% side sheet: a main column and a sticky side panel, a headerless front matter table, every known document ID and every on-board ticket ID a link, a red banner while blocked, and the open ticket plus the document over it kept in the URL as `?ticket=` and `&doc=` |
| Purpose | Behaviour detail for PRD-0014 FR-01 to FR-24 and FR-33 to FR-35: the order of steps, the rules for links, absence and history, and the edge cases, so the sheet can be built and tested without guessing |

## 2. Scope

### In Scope

- The ticket sheet that replaces the `<dialog>` of `TicketModal.tsx`: header, title block, blocked banner, front matter table, main column, side panel.
- Linked IDs in the side panel and in the ticket's text: document pills, ticket chips, requirement references.
- The document sheet (`ArtifactSheet.tsx`) opened over the ticket sheet on the tickets page.
- The sheet's state in the URL: one generalised history hook shared with Documents.
- Needed by, Depends on, the blocked banner and its live change.
- The tickets page reading `ticket` and `doc` from the URL and hosting both sheets.
- The board model carrying cited documents and slug, author, created (ADR-0018), in the CLI projection and in the board loader.
- Live updates of the open sheet in place.
- Phone layout and both themes of the sheet.

### Out of Scope

- The sub task timeline, the card's progress segments and the card's dependency badge: FDD-0018.
- Any change to a ticket, a document or an artifact from the board (PRD-0014 Non-Goals).
- A Blocked status or column (PRD-0014#NFR-02).
- Ticket links on the Documents page, or in the document sheet's body anywhere.
- Scrolling to a requirement inside a document.
- Met / not met on acceptance criteria.
- A ticket's Diagrams and Open questions sections.
- Any change to the Documents page's visible behaviour or its `?doc=` URLs.

## 3. References

| Reference | Description |
|---|---|
| PRD-0014 | Ticket sheet: FR-01 to FR-24, FR-33 to FR-35, NFR-01, NFR-03 to NFR-08 detailed here |
| ADR-0018 | The board projection carries `{ id, name, status }` of cited documents and the ticket's slug, author, created |
| HLD-0010 | Ticket sheet: components, interactions, owner rulings in §7 |
| PRD-0008#FR-04 | Each card opens the ticket whole, with its sub tasks and where each stands |
| PRD-0008#FR-06 | Both pages update live as the CLI writes |
| PRD-0008#FR-08, PRD-0008#NFR-01 | The board is read-only |
| FDD-0015#FR-31, PRD-0010#FR-25, PRD-0010#NFR-04 | Approver shown for a local ticket that has it; none on Azure DevOps |
| ADR-0002, ADR-0012 | Mutations through the CLI only; server on loopback only |
| ADR-0004 | Code names no artifact: ID patterns only |
| FDD-0018 | Sub task timeline and dependency badges; the timeline sits in this sheet's main column |
| `docs/artifacts/ticket-sheet-redesign/` (Approved 2026-12-30) | Source of truth for everything visible |
| `board/app/components/TicketModal.tsx`, `Board.tsx`, `ArtifactSheet.tsx`, `useArtifactHistory.ts`, `LiveBoard.tsx`, `LiveDocuments.tsx`, `ui.ts` | Current behaviour this FDD changes or keeps |
| `board/lib/tickets/types.ts`, `board/lib/data.ts`, `src/board-data.ts` | Board ticket type, board loader, CLI projection |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Reader | user | A human reading a project's tickets on the kodi board |
| Browser history | system | Holds one entry per sheet step; Back, Forward, reload and pasted URLs |
| Board data (CLI projection) | system | `src/board-data.ts`: builds the board model, now with cited documents and three front matter keys |
| Board loader | system | `board/lib/data.ts`: rebuilds the server answer field by field |
| Live stream | system | Sends change ticks; the board model is fetched again (`useLiveModel`) |
| kodi server artifact route | system | Answers one document whole for the document sheet (existing `getArtifact`) |

## 5. Functional Requirements

| ID | Requirement | Source |
|---|---|---|
| FR-01 | Clicking a card opens the ticket sheet: fixed to the right edge, 80% of the page width (minimum 320 px), over a scrim, with a header bar and one scroll area. | PRD-0014#FR-01 |
| FR-02 | Inside the scroll area, the title block (key, status pill, title, blocked banner) comes first, then the front matter table, then the main column and the side panel side by side. | PRD-0014#FR-01, PRD-0014#FR-07 |
| FR-03 | The main column draws, in this order: What / Why, Sub tasks (FDD-0018), Acceptance criteria, Scope (In scope beside Out of scope), Technical notes. | PRD-0014#FR-02 |
| FR-04 | The side panel draws, in this order: Approver, Planning, Depends on, Needed by, Derived from, Related ADRs, Pull request, Work item, Iteration. | PRD-0014#FR-03 |
| FR-05 | The side panel sticks to the top of the sheet's scroll area while the main column scrolls; when taller than the visible area it scrolls inside itself. | PRD-0014#FR-04 |
| FR-06 | A section, a side panel group or a front matter row with no value is not drawn: no heading, no "None", no placeholder. | PRD-0014#FR-05, PRD-0014#FR-09 |
| FR-07 | A ticket's Diagrams and Open questions sections are never drawn. | PRD-0014#FR-06 |
| FR-08 | The front matter table shows the rows slug, author, created, in that order, as plain text, always open and without a header. | PRD-0014#FR-07 |
| FR-09 | The front matter table shows no other key. | PRD-0014#FR-08 |
| FR-10 | The Approver group shows the approver and the approval date of a ticket that carries them; the board model carries them only for a local ticket. | PRD-0014#FR-10 |
| FR-11 | The Pull request group shows an anchor opening in a new tab without opener only when the value is an http(s) URL; any other value is plain text. | PRD-0014#FR-11 |
| FR-12 | Planning, Derived from and Related ADRs draw one row per ID: ID pill, name, status dot with the status as its tooltip. | PRD-0014#FR-12 |
| FR-13 | A document ID in the ticket's cited documents, in the side panel or in What, Why, scope, acceptance criteria, technical notes or sub task notes, is a pill that opens the document sheet over the ticket sheet. | PRD-0014#FR-13 |
| FR-14 | A requirement reference (document ID, `#`, requirement ID) is one pill labelled with the whole reference; it opens its document at the top. | PRD-0014#FR-14 |
| FR-15 | An acceptance criterion that starts with a requirement reference and a colon shows that reference as a leading pill (`PRD-NNNN·FR-NN`) before the rest of the criterion. | PRD-0014#FR-14, design (Main, Anatomy #6) |
| FR-16 | Acceptance criteria are numbered, with their count beside the heading; over 8, the first 8 show with a "Show all N criteria" button that shows the rest in place. | PRD-0014#FR-02, design (Anatomy #6, Dark) |
| FR-17 | Closing the document sheet shows the ticket sheet as it was: same ticket, same scroll position, same expanded rows. | PRD-0014#FR-15 |
| FR-18 | A ticket key on the board, in Depends on, Needed by, the blocked banner, a promoted sub task or the ticket's text, is a chip with the ticket's status dot that opens that ticket in the same sheet. | PRD-0014#FR-16 |
| FR-19 | A document ID not in the ticket's cited documents, and a ticket key not on the board, are plain monospace text, never a control. | PRD-0014#FR-17 |
| FR-20 | Ticket keys are links only in the ticket sheet; the document sheet, on either page, and the Documents page do not link them. | PRD-0014#FR-18 |
| FR-21 | In the ticket's text, `**bold**` and `` `code` `` are drawn; every other character is shown as text. | PRD-0014#FR-19 |
| FR-22 | The URL holds `ticket=<key>` while the ticket sheet is open and `doc=<ID>` while a document sheet is open over it; other query parameters are kept. | PRD-0014#FR-20 |
| FR-23 | Opening a card, following a ticket or document link, following a link inside the document sheet, closing the document sheet and closing the ticket sheet each push exactly one browser history entry. | PRD-0014#FR-21 |
| FR-24 | Browser Back and Forward walk the entries one by one; the ticket sheet's Back, Forward and trail jump to the entry of the previous, next or chosen ticket with no document over it; following a link after going back drops the entries ahead. | PRD-0014#FR-21, PRD-0014#NFR-06 |
| FR-25 | A page load with `ticket=` (and `doc=`) opens the same ticket sheet (and the same document over it), and records that state in the loaded entry without a new entry. | PRD-0014#FR-22 |
| FR-26 | A `ticket=` value that is not a key on the board opens nothing; the parameter is removed with a replace, no entry is added, and a dismissible warning names the key. | PRD-0014#FR-23, design (States 1) |
| FR-27 | A document that cannot be read shows the existing document error of the document sheet, under that sheet's header. | PRD-0014#FR-24 |
| FR-28 | The sheet header has a "Copy link" button that copies the page URL, ticket and document included, and reads "Link copied" for about 1.6 s, or "Copy failed" for about 1.6 s when the clipboard refuses, then "Copy link" again. | PRD-0014#FR-22, design (Main, Mobile) |
| FR-29 | While a ticket is blocked, a red banner under the title reads "Blocked — waiting on" followed by one chip per blocking dependency with its key, status dot and status word. | PRD-0014#FR-33 |
| FR-30 | Needed by lists every ticket on the board whose dependencies name this ticket, one row each: status dot, key, name. | PRD-0014#FR-34 |
| FR-31 | Depends on lists every key in the ticket's dependencies, in their order: on the board, a row with status dot, key, name and status word (green when Done, red otherwise); off the board, the key as plain text. | PRD-0014#FR-03, PRD-0014#FR-16, PRD-0014#FR-17 |
| FR-32 | A live change updates the open ticket sheet and the document over it in place: no close, no scroll jump, no lost expanded row; a status change shows "was <old status>" beside the pill; a banner that clears is replaced by "Unblocked — <key> is Done". | PRD-0014#FR-35, design (States 4) |
| FR-33 | When the open ticket leaves the board on a live update, the sheet stays open with its last known content and a warning banner "<key> is no longer on this board."; `ticket=` stays in the URL until the reader closes the sheet. | PRD-0014#FR-35, PRD-0014#FR-23 |
| FR-34 | A tickets URL with `doc=` and no `ticket=` shows the board alone; `doc` is removed with a replace, without a warning or an entry. | PRD-0014#FR-20, PRD-0014#FR-23 |

## 6. Use Cases

### UC-01: Open a ticket from the board

- **Actor:** Reader
- **Preconditions:** Tickets page loaded; no sheet open; the ticket is on the board.
- **Postconditions:** Ticket sheet open; URL holds `ticket=<key>`; one new history entry; focus inside the sheet.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Clicks a card (or presses Enter or Space on it) | Pushes one entry with `ticket=<key>`; the trail holds only this ticket |
| 2 | — | Draws the scrim and the sheet; the page under it stops scrolling |
| 3 | — | Draws the title block, the blocked banner when blocked (BR-12), the front matter rows the ticket carries, the main column and the side panel per FR-03 and FR-04, skipping what has no value |
| 4 | — | Moves focus to the sheet's Close button and remembers the card as the opener |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-01 | alternative | 3 | Ticket has no slug, author and created (older server, or keys absent) | Front matter table not drawn |
| AF-02 | alternative | 3 | No cited documents in the model (older server) | Every document ID drawn as plain text; Planning, Derived from and Related ADRs rows show the ID only |
| AF-03 | alternative | 3 | Azure DevOps ticket | No Approver group (model carries none) |
| AF-04 | alternative | 3 | Viewport is phone width | Sheet full screen; side panel above the main column, scrolling with it (BR-22) |

### UC-02: Follow a ticket link inside the sheet

- **Actor:** Reader
- **Preconditions:** Ticket sheet open on ticket A; no document sheet open.
- **Postconditions:** Sheet shows ticket B; URL holds `ticket=B`; one new entry; trail A › B.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Clicks a ticket chip (Depends on, Needed by, banner, promoted sub task or text) | Drops trail entries ahead of the current one, appends B, pushes one entry with `ticket=B` |
| 2 | — | Redraws the sheet for B; scroll area returns to its top; position reads "2 / 2"; trail shows A › B with B current |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-05 | alternative | 1 | B is the ticket already shown | Nothing happens; no entry |
| AF-06 | alternative | 1 | Key not on the board | Not a control (FR-19); nothing to click |

### UC-03: Read a cited document over the ticket

- **Actor:** Reader
- **Preconditions:** Ticket sheet open on ticket A.
- **Postconditions:** Document sheet open over the ticket sheet; URL holds `ticket=A&doc=<ID>`; closing returns to A as it was.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Clicks a document pill (side panel row, text pill, requirement pill) | Pushes one entry with `doc=<ID>` beside `ticket=A`; the ID is the part before `#` |
| 2 | — | Draws a second scrim and the document sheet over the ticket sheet; shows the loading skeleton, then the document as the Documents sheet draws it, from its top |
| 3 | — | Moves focus into the document sheet; remembers the pill as its opener |
| 4 | Clicks a document ID inside the document | Pushes one entry with the new `doc=`; the document sheet shows it |
| 5 | Clicks "Back to A", the close button, the scrim, or presses Escape | Pushes one entry without `doc=`; the document sheet goes; the ticket sheet is as it was (FR-17); focus returns to the opener pill |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-07 | exception | 2 | Document cannot be read | Existing document error inside the document sheet (FR-27); closing still returns to A |
| AF-08 | alternative | 5 | Reader uses browser Back instead | The previous entry is restored: the previous document, or no document when it was the first; no new entry |
| AF-09 | alternative | 2 | Live change while open | Document read again (existing `version` rule); scroll kept |

### UC-04: Walk the history

- **Actor:** Reader
- **Preconditions:** At least two sheet entries exist in this tab.
- **Postconditions:** Page shows the state recorded in the entry reached; no entry added.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Presses browser Back or Forward | Reads the sheet state stored in the entry reached |
| 2 | — | Shows exactly that state: no sheet, ticket sheet only, or ticket sheet with document; trail and position follow |
| 3 | Uses the sheet's Back, Forward or a trail step | Jumps through browser history to the entry of the previous, next or chosen ticket with no document over it, skipping document entries (BR-26); no entry added |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-10 | alternative | 1 | Entry reached was recorded by closing the ticket sheet | No sheet shown; Back from there reopens the ticket |
| AF-11 | alternative | 1 | Entry holds a key no longer on the board | Handled as FR-26 |

### UC-05: Reload or paste a URL

- **Actor:** Reader
- **Preconditions:** URL has `ticket=<key>`, optionally `doc=<ID>`.
- **Postconditions:** Same sheets reopened; no entry added.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Reloads, or pastes the URL into a new tab | Server renders the tickets page with the board model and the two parameters |
| 2 | — | Ticket key on the board: ticket sheet opens on it; the loaded entry records the state with a replace |
| 3 | — | `doc=` present and a document ID: document sheet opens over it |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-12 | exception | 2 | Key not on the board, or not a ticket key | FR-26: nothing opens, `ticket` and `doc` removed with a replace, warning shown |
| AF-13 | exception | 3 | `doc=` value does not match the document ID pattern | Ignored: no document sheet; ticket sheet shown |
| AF-14 | exception | 3 | `doc=` valid pattern, document unknown or unreadable | Document sheet shows the existing error (FR-27) |
| AF-15 | exception | 2 | `doc=` present without `ticket=` | `doc` removed with a replace; board shown alone; no warning, no entry (BR-27) |

### UC-06: The open ticket changes live

- **Actor:** Live stream
- **Preconditions:** Ticket sheet open; a change tick arrives; board model fetched again.
- **Postconditions:** Sheet shows the new data; nothing closed, scrolled or collapsed.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Sends a change tick | Board fetches the model again (existing `useLiveModel`) |
| 2 | — | Sheet looks up the open key in the new model and redraws in place; scroll position and expanded rows kept |
| 3 | — | Status changed: pill shows the new status and "was <old status>"; the board's polite region announces "<key> moved to <status>." (existing) |
| 4 | — | Banner was shown and no dependency is still blocking: banner replaced by "Unblocked — <key> is Done" (FR-32) |
| 5 | — | Names and statuses of cited documents, Depends on, Needed by and chips' dots follow the new model |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-16 | exception | 2 | Open key is no longer on the board | Sheet stays open with its last known content and a warning banner "<key> is no longer on this board."; `ticket=` kept in the URL until the reader closes the sheet; links follow the normal known / unknown rules against the new model (BR-28) |
| AF-17 | alternative | 5 | A cited ID left the index | Its pill becomes plain text (FR-19) |

## 7. Business Rules

| ID | Rule |
|---|---|
| BR-01 | A document ID is the text HLD, PRD, FDD or ADR, a dash and four digits, optionally followed by `#` and a requirement ID of letters, digits and dashes; recognised by pattern only (ADR-0004). |
| BR-02 | A ticket key is the text TASK, a dash and four digits, recognised by pattern only (ADR-0004). |
| BR-03 | A document ID is known when the ticket's cited documents hold its part before `#`; only a known ID is a pill. |
| BR-04 | A ticket key is a chip only when a ticket with that key is in the current board model, in any column. |
| BR-05 | A pill or chip opens its target; nothing on the sheet changes data (PRD-0014#NFR-01). |
| BR-06 | A requirement reference opens the document at its top; the requirement ID only labels the pill. |
| BR-07 | Inline text draws bold, inline code, pills and chips; every other character is a text node, never markup. |
| BR-08 | What and Why each draw only when they hold text other than whitespace; the What / Why section draws when either does. |
| BR-09 | In scope and Out of scope each draw only when they hold items; the Scope section draws when either does. |
| BR-10 | Front matter rows draw slug, author, created in that order, each only when the model carries it; with none, no table. |
| BR-11 | Approver group draws when the model carries `approvedBy` or `approvedAt`; the model carries them only for a local ticket (FDD-0015#FR-31). |
| BR-12 | A ticket is blocked when at least one key in its dependencies names a ticket on the board whose status is not Done; a key off the board never blocks. Blocked is derived for display only, never a status or column. |
| BR-13 | Needed by holds the tickets on the board whose dependencies name this key, in board order: column order, then card order within the column. |
| BR-14 | The URL holds at most one `ticket` and one `doc`; `doc` is shown only over a ticket sheet. |
| BR-15 | Each step of the sheet is one history entry: open from a card, follow a ticket, open a document, follow a link inside the document, close the document, close the ticket. |
| BR-16 | Opening from a card starts a new trail holding only that ticket; following a link after going back drops the entries ahead. |
| BR-17 | Removing a `ticket` the board lacks uses a replace, never a push, so Back does not lead to it again; `doc` is removed with it. |
| BR-18 | The history hook keeps each sheet's state in its own slot of the history entry's state and keeps every other slot and query parameter; on Documents it keeps the param `doc`, document IDs and its current behaviour unchanged. |
| BR-19 | Escape, the close button and the scrim act on the top sheet only: the document sheet when open, otherwise the ticket sheet. |
| BR-20 | Focus moves to a sheet's close control when it opens and returns to the element that opened it when it closes; with the document sheet closed, focus is back in the ticket sheet. |
| BR-21 | While any sheet is open the page under it does not scroll. |
| BR-22 | At phone width the ticket sheet is full screen; the side panel sits above the main column and scrolls with it (not sticky). |
| BR-23 | "Show all N criteria" shows every criterion in place; it adds no history entry and resets when another ticket is shown. |
| BR-24 | "was <old status>" and "Unblocked — <key> is Done" show for the current view only and go when another ticket is shown or the sheet closes. |
| BR-25 | The CLI projection lists a cited document once per ID, from the ticket's HLD, `derived_from`, `related_adrs` and the IDs its text names, only when the HLD folder's index knows it (ADR-0018). |
| BR-26 | The sheet's Back, Forward and trail steps move to the entry of the previous, next or chosen ticket with no document over it, skipping document entries, by going the counted number of entries through browser history; they add no entry. The browser's own Back and Forward still walk entry by entry. |
| BR-27 | `doc` is meaningful only beside `ticket`; on its own it is removed with a replace, with no warning and no entry. |
| BR-28 | An open ticket that leaves the board keeps its sheet open with its last known content and the "no longer on this board" banner; links in it follow BR-03 and BR-04 against the current model; `ticket=` stays until the reader closes the sheet; a later reload or pasted URL follows FR-26. |
| BR-29 | Copy link shows "Link copied" or, when the clipboard refuses, "Copy failed", each for about 1.6 s in the button's label, then "Copy link". |

## 8. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| Board ticket | `cited` | list of cited document | no | Empty list when absent; loader keeps an entry only when `id` matches BR-01 without `#` and `name`, `status` are text; malformed entries dropped, never an error (ADR-0018) |
| Cited document | `id` | string | yes | Document ID pattern (BR-01), no `#` part; unique within the list |
| Cited document | `name` | string | yes | Text; drawn as a text node |
| Cited document | `status` | string | yes | Text; one of draft, review, approved, deprecated drawn with its dot, any other word with the neutral dot |
| Board ticket | `slug` | string | no | Text; absent or not text means not drawn |
| Board ticket | `author` | string | no | Text; absent or not text means not drawn |
| Board ticket | `created` | string | no | Text; drawn verbatim |
| Board ticket | `approvedBy`, `approvedAt` | string | no | Existing; local ticket only |
| Board ticket | `dependsOn`, `hld`, `derivedFrom`, `relatedAdrs`, `pr`, `workItem`, `iteration` | existing types | no | Unchanged; list fields are empty lists when absent |
| URL | `ticket` | query parameter | no | Ticket key pattern (BR-02) and on the board, else removed (FR-26) |
| URL | `doc` | query parameter | no | Document ID pattern without `#`, else ignored; removed when `ticket` is absent (BR-27) |
| History entry state | ticket slot | trail of keys and position | no | Only keys matching BR-02 kept; position clamped to the trail |
| History entry state | document slot | trail of IDs and position | no | Only IDs matching BR-01 kept; position clamped; same shape as today's `kodiSheet` |

## 9. User Interface

| Screen | Element | Behavior |
|---|---|---|
| Ticket sheet | Scrim | Covers the page; click closes the top sheet (BR-19) |
| Ticket sheet | Header: Back, Forward | Icon buttons; jump to the previous or next ticket (BR-26); disabled at the first and last trail step |
| Ticket sheet | Header: position | "n / m" of the trail |
| Ticket sheet | Header: trail | Nav "Ticket trail"; one monospace key per step, "›" between, current one filled; click jumps to that ticket (BR-26) |
| Ticket sheet | Header: Copy link | Copies the URL; label "Copy link", then "Link copied" or "Copy failed" for about 1.6 s (BR-29) |
| Ticket sheet | Left-the-board banner | Warning banner under the title: "<key> is no longer on this board."; live only (BR-28) |
| Ticket sheet | Header: Close | Icon button "Close", tooltip "Close (Esc)"; receives focus on open |
| Ticket sheet | Title block | Key in monospace; status pill with its dot; title as the sheet's accessible name |
| Ticket sheet | Blocked banner | Red, role note, lock icon, "Blocked — waiting on", one chip per blocking dependency with dot, key and status word |
| Ticket sheet | Unblocked note | Green, check icon, "Unblocked — <key> is Done"; live only (BR-24) |
| Ticket sheet | Front matter table | Bordered two-column table, key in monospace, value as text; no header, never folded |
| Ticket sheet | What / Why | Two rows, labels "What" and "Why" in small caps; text with inline rendering; Why muted |
| Ticket sheet | Sub tasks | Drawn per FDD-0018 |
| Ticket sheet | Acceptance criteria | Heading with count; numbered bordered list; leading requirement pill; over 8, "Show all N criteria" button |
| Ticket sheet | In scope / Out of scope | Two columns side by side, wrapping; In scope items with a green check, Out of scope muted with a dash |
| Ticket sheet | Technical notes | Bulleted list with inline rendering |
| Ticket sheet | Side panel | Bordered card "Ticket details", sticky (FR-05); groups with small-caps labels |
| Ticket sheet | Approver group | Top of the side panel: approver and date; local ticket only |
| Ticket sheet | Planning, Derived from, Related ADRs rows | Whole row is one button when known: pill, name cut with ellipsis, status dot with tooltip; unknown ID plain text |
| Ticket sheet | Depends on rows | Whole row one button when on board: dot, key, name, status word (green Done, red otherwise); off board plain key |
| Ticket sheet | Needed by rows | Whole row one button: dot, key, name |
| Ticket sheet | Pull request, Work item, Iteration | Pull request link or text; Work item number; Iteration text |
| Ticket sheet | Document pill | Indigo pill, monospace, tooltip "Open <ID>" |
| Ticket sheet | Ticket chip | Chip with the ticket's status dot and key |
| Document sheet over ticket | Panel | 70% of the page width (minimum 300 px) over a second scrim, as the design draws it |
| Document sheet over ticket | Header | "Back to <key>" button and a "Close document" icon button (tooltip "Close (Esc)"); both close the document sheet |
| Document sheet over ticket | Body | The Documents sheet's body unchanged: id, status, kind and type, title, front matter, sections; document IDs link and replace the document; ticket keys not linked |
| Tickets page | Not-on-board warning | Warning alert above the board: "<key> is not on this board. It may have been removed, or the link is from another project." with a Dismiss button |
| Phone | Ticket sheet | Full screen; header Back, Copy link, Close; side panel above the content, labels as the Mobile artboard |
| Dark theme | Every element | Same layout on the dark tokens, as the Dark artboard |

### Design References

| Reference | Link |
|---|---|
| Clickable prototype, light | `docs/artifacts/ticket-sheet-redesign/canvas/Main.dc.html` |
| Dark theme, blocked ticket, "Show all" | `docs/artifacts/ticket-sheet-redesign/canvas/Dark.dc.html` |
| Phone | `docs/artifacts/ticket-sheet-redesign/canvas/Mobile.dc.html` |
| States: unknown ticket, sparse, unreadable document, live | `docs/artifacts/ticket-sheet-redesign/canvas/States.dc.html` |
| Anatomy: where each part comes from | `docs/artifacts/ticket-sheet-redesign/canvas/Anatomy.dc.html` |
| Notes: URL and history, links, order and absence, dependencies | `docs/artifacts/ticket-sheet-redesign/canvas/canvas.json` |

## 10. Error Handling

| Condition | System response | Message |
|---|---|---|
| `ticket=` names a key not on the board, or is not a ticket key | No sheet; `ticket` and `doc` removed with a replace; warning shown until dismissed | "<key> is not on this board. It may have been removed, or the link is from another project." |
| `doc=` is not a document ID | Ignored; ticket sheet shown alone | None |
| `doc=` without `ticket=` | `doc` removed with a replace; board shown alone | None |
| Open ticket leaves the board on a live update | Sheet stays open with last known content; `ticket=` kept until closed | "<key> is no longer on this board." |
| Clipboard refuses Copy link | Nothing copied; label changes for about 1.6 s | "Copy failed" |
| Document cannot be read (missing file, bad front matter, unknown ID) | Existing error of the document sheet | Existing document error text (e.g. "The document could not be read: its file is missing or its front matter does not parse.") |
| Board answer from an older kodi server, without the new fields | IDs drawn as plain text; no front matter table | None |
| Malformed `cited`, `slug`, `author` or `created` in the answer | Loader drops the field; empty value, never an error | None |
| Board model has an error (statuses unreadable) | Existing load error above the board; sheet still opens on tickets read from files | Existing message |
| Hostile text in any field | Drawn as literal text | None |

## 11. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Security | Nothing in the sheet, the document sheet or the URL handling writes a ticket, a document or an artifact; no new server route (PRD-0014#NFR-01). |
| NFR-02 | Security | Every string from the model or the URL renders as a text node; only bold, code, pills and chips are drawn (PRD-0014#FR-19). |
| NFR-03 | Accessibility | Each sheet is a modal dialog labelled by its title; focus and Escape follow BR-19 and BR-20 (PRD-0014#NFR-04). |
| NFR-04 | Accessibility | Every pill, chip and side panel row is a native button reachable by keyboard; status is never shown by colour alone (dot plus word or tooltip). |
| NFR-05 | Usability | The ticket sheet's history follows the same rules as `?doc=` on Documents; the existing `useArtifactHistory` tests in `board/test/components/ArtifactSheet.test.tsx` keep passing unchanged (PRD-0014#NFR-06). |
| NFR-06 | Performance | The board answer grows only by `cited` and three keys per ticket; no document body is projected (PRD-0014#NFR-07). |
| NFR-07 | Portability | Phone and dark theme as BR-22 and the Dark artboard (PRD-0014#NFR-08). |
| NFR-08 | Reliability | A live update never closes or scrolls the open sheet (PRD-0008#FR-06). |
| NFR-09 | Maintainability | Tests: rewrite the `TicketModal` cases of `board/test/components/Card.test.tsx`, the modal cases of `Board.test.tsx`, `live-update-ux.test.tsx` and `LiveBoard.test.tsx` for the sheet; add hook tests for the `ticket` slot; extend `board/test/data.test.ts` and `tests/board-data.test.ts` for the new fields on both providers. |

## 12. Assumptions and Dependencies

### Assumptions

- Every document a ticket cites that exists in the project is in the HLD folder's index with name and status (HLD-0010 §9).
- Both providers build a ticket's front matter from its local file, so slug, author and created are expected on Azure DevOps too.
- The board's ticket keys match the ticket key pattern of BR-02.
- The browser History API (`pushState`, `replaceState`, `popstate`) is available, as on Documents today.

### Dependencies

| Dependency | Owner |
|---|---|
| ADR-0018 projection in `src/board-data.ts` and loader in `board/lib/data.ts`, same release | kodi |
| FDD-0018 sub task timeline, drawn in the main column | kodi |
| Existing document sheet and artifact route (`ArtifactSheet.tsx`, `getArtifact`) | kodi |
| Live stream and `useLiveModel` (HLD-0007) | kodi |
| Approved design `docs/artifacts/ticket-sheet-redesign/` | owner |

## 13. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for the tickets page
    Container_Boundary(page, "Tickets page") {
        Component(live, "LiveBoard", "React", "Reads ticket and doc params; keeps the model live; hosts both sheets")
        Component(board, "Board and Card", "React", "Columns; a card opens a ticket")
        Component(sheet, "Ticket sheet", "React", "Title block, banner, front matter, main column, side panel")
        Component(inline, "Inline renderer", "React", "Bold, code, document pills, ticket chips")
        Component(docsheet, "Document sheet", "React", "One document over the ticket")
        Component(hook, "Sheet history hook", "React", "One sheet's trail in the URL and history state; shared with Documents")
        Component(loader, "Board loader", "TypeScript", "Rebuilds the board model with cited, slug, author, created")
    }
    System_Ext(server, "kodi server", "Board answer; artifact route")
    Rel(board, hook, "Open ticket")
    Rel(sheet, hook, "Follow ticket or open document")
    Rel(sheet, inline, "Ticket text")
    Rel(docsheet, hook, "Follow or close document")
    Rel(hook, live, "Current ticket and document")
    Rel(live, sheet, "Ticket")
    Rel(live, docsheet, "Document ID")
    Rel(live, loader, "Board model")
    Rel(loader, server, "Board answer")
    Rel(docsheet, server, "Reads document")
```

### Other Diagrams

```mermaid
stateDiagram-v2
    [*] --> Board
    Board --> Ticket: open card (push ticket)
    Ticket --> Ticket: follow ticket link (push ticket)
    Ticket --> Document: open document pill (push doc)
    Document --> Document: link in document (push doc)
    Document --> Ticket: Back to key, close, Esc, scrim (push) or browser Back
    Ticket --> Board: close, Esc, scrim (push) or browser Back
    Board --> Ticket: browser Back after close, reload, pasted URL
    Board --> Board: ticket not on the board (replace, warning); doc without ticket (replace)
    Ticket --> Ticket: ticket leaves the board live (stays open, banner)
```

## 14. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
|  |  |  |  |
