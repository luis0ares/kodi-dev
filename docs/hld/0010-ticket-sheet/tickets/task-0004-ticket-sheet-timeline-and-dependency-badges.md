---
id: TASK-0004
slug: ticket-sheet-timeline-and-dependency-badges
name: Ticket sheet, timeline and dependency badges
artifact: ticket
type: task
status: Done
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-30 17:08 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2026-12-30 18:49 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0014
  - FDD-0017
  - FDD-0018
related_adrs:
  - ADR-0018
  - ADR-0002
  - ADR-0004
  - ADR-0012
depends_on: []
---

# Ticket sheet, timeline and dependency badges

## Skeleton

1. **Description** — Linked, URL-kept ticket sheet; sub task timeline; blocked badges
2. **Scope** — Sheet, links, history, projection, timeline, card badge
3. **Acceptance Criteria** — PRD and both FDDs' requirements, regression, lint, walk
4. **Sub Tasks** — Projection, loader, hook, sheet, page, timeline, card, tests
5. **Technical Notes** — Copy ArtifactSheet, useArtifactHistory and Card patterns
6. **Diagrams** — None
7. **Open Questions** — None

## 1. Description

| Item | Description |
|---|---|
| What | The board's ticket view becomes an 80% side sheet with a main column and a sticky side panel, a headerless front matter table (slug, author, created), every known document ID and every on-board ticket ID a link, a red banner while blocked, Depends on and Needed by, and the open ticket plus the document over it kept in the URL as ?ticket= and &doc=. The sheet draws the sub tasks as a vertical timeline (one rail, one marker per sub task, settled progress, parallel and promoted marked, notes opening in place). Each card shows a segmented progress bar and a dependency badge: red "Blocked by" while a dependency on the board is not Done, neutral "after" otherwise. The CLI board projection carries the name and status of each cited document and the ticket's slug, author and created (ADR-0018). |
| Why | Today's dialog shows everything flat and confusing, the documents a ticket cites cannot be opened from it, Back or a reload loses the open ticket, sub tasks do not show order or progress at a glance, and the plain "after TASK-…" text does not say whether the dependency is done, so blocked work is easy to miss (HLD-0010 §2, owner's story). |

## 2. Scope

### In Scope

- Ticket sheet replacing the <dialog> of TicketModal.tsx: header (Back, Forward, position, trail, Copy link, Close), title block, blocked banner, unblocked note, left-the-board banner, front matter table, main column, sticky side panel
- Side panel groups: Approver (local ticket only), Planning, Depends on, Needed by, Derived from, Related ADRs, Pull request, Work item, Iteration
- Document pills, requirement pills, leading requirement pill on acceptance criteria, ticket chips with status dot; unknown IDs as plain text
- Acceptance criteria numbered with count and "Show all N criteria" over 8
- Document sheet (ArtifactSheet.tsx) opened over the ticket sheet on the tickets page, 70% wide, "Back to <key>" and "Close document"
- One generalised sheet history hook shared by Documents and Tickets: ticket and doc params, one entry per step, replace on unknown ticket, doc without ticket dropped
- Not-on-board warning above the board
- Live updates of the open sheet in place: "was <old status>", "Unblocked — <key> is Done", "<key> is no longer on this board."
- CLI projection (src/board-data.ts) and board loader (board/lib/data.ts) carry cited documents and slug, author, created, on both providers
- Sub tasks section of the main column: header bar and "N of M settled", timeline rows, markers, rail, parallel tag, in progress tint, promoted chip, note preview and expansion
- Card sub task progress: segments replace the <progress>
- Card dependency badge replacing the plain "after TASK-…" text: blocked, cleared and off-board variants
- Card accessible name when blocked
- Live updates of timeline, segments and badge
- Phone layout and dark theme of the sheet, timeline and badges

### Out of Scope

- Any change to a ticket, document or artifact from the board; changing a sub task from the board
- A Blocked status or column; any change to ticket files or CLI status logic
- Ticket links on the Documents page or in the document sheet body
- Scrolling to a requirement inside a document
- Met / not met on acceptance criteria
- Date, owner or assignee on a sub task
- A ticket's Diagrams and Open questions sections
- Any change to the Documents page's visible behaviour or its ?doc= URLs
- Reopening HLD-0007 or its PRD and FDDs

## 3. Acceptance Criteria

| # | Criterion |
|---|---|
| 1 | PRD-0014#FR-01: Opening a card shows the ticket in a side sheet that covers 80% of the page width, with a main column and a side panel. |
| 2 | PRD-0014#FR-02: The main column shows, in this order: What / Why, Sub tasks, Acceptance criteria, Scope (in and out), Technical notes. |
| 3 | PRD-0014#FR-03: The side panel shows, in this order: Approver, Planning, Depends on, Needed by, Derived from, Related ADRs, Pull request, Work item, Iteration. |
| 4 | PRD-0014#FR-04: The side panel stays visible while the main column scrolls; when taller than the sheet, it scrolls on its own. |
| 5 | PRD-0014#FR-05: A section or side panel group with no value is not drawn: no "None", no empty heading. |
| 6 | PRD-0014#FR-06: A ticket's Diagrams and Open questions sections are not drawn. |
| 7 | PRD-0014#FR-07: Under the title, a front matter table shows slug, author and created; always open, with no header. |
| 8 | PRD-0014#FR-08: The front matter table shows no other key (not id, name, artifact, type, status, derived from, related ADRs, depends on, open questions). |
| 9 | PRD-0014#FR-09: A front matter key the ticket does not carry is not drawn, on any provider. |
| 10 | PRD-0014#FR-10: The approver and approval date show at the top of the side panel for a local ticket that has them; an Azure DevOps ticket shows none (keeps FDD-0015#FR-31, PRD-0010#FR-25, PRD-0010#NFR-04). |
| 11 | PRD-0014#FR-11: The pull request is a link only when it is an http(s) URL; otherwise plain text. |
| 12 | PRD-0014#FR-12: Each document in Planning, Derived from and Related ADRs shows its ID, name and status. |
| 13 | PRD-0014#FR-13: A document ID known to the project, in the side panel or anywhere in the ticket's text (What / Why, scope, acceptance criteria, technical notes, sub task notes), opens that document in a document sheet over the ticket. |
| 14 | PRD-0014#FR-14: A requirement reference (a document ID with a requirement ID) opens its document at the top. |
| 15 | PRD-0014#FR-15: Closing the document sheet returns to the ticket sheet as it was. |
| 16 | PRD-0014#FR-16: A ticket ID on the board, in the side panel, a sub task or the ticket's text, shows its status and opens that ticket in the same sheet. |
| 17 | PRD-0014#FR-17: An ID not in the project, or a ticket ID not on the board, stays plain text, never a dead link. |
| 18 | PRD-0014#FR-18: Ticket IDs are links only in the ticket sheet; the Documents page does not link them. |
| 19 | PRD-0014#FR-19: In the ticket's text, bold and code are drawn; no other Markdown. |
| 20 | PRD-0014#FR-20: The open ticket, and the document open over it, are kept in the page URL. |
| 21 | PRD-0014#FR-21: Each open, each step to another ticket or document, and each close is one browser history entry; Back and Forward walk them. |
| 22 | PRD-0014#FR-22: A reload or a pasted URL reopens the same ticket, and the same document over it. |
| 23 | PRD-0014#FR-23: A ticket in the URL that is not on the board opens nothing; it is dropped from the URL without a history entry. |
| 24 | PRD-0014#FR-24: A document that cannot be read shows the existing document error in the document sheet. |
| 25 | PRD-0014#FR-25: Sub tasks show as a vertical timeline, in table order, one marker per sub task showing todo, in progress, done or promoted. |
| 26 | PRD-0014#FR-26: The timeline shows how many sub tasks are settled (done or promoted) out of the total, and fills up to what is settled. |
| 27 | PRD-0014#FR-27: A sub task whose note starts with "parallel:" is marked parallel; the prefix is not shown. |
| 28 | PRD-0014#FR-28: A promoted sub task shows the ticket it was promoted to, as a ticket link. |
| 29 | PRD-0014#FR-29: A sub task with notes shows a one-line preview and opens the whole note in place; one without notes does not open. |
| 30 | PRD-0014#FR-30: The card keeps showing the progress of settled sub tasks, one segment per sub task, with settled of total (keeps PRD-0008#FR-04). |
| 31 | PRD-0014#FR-31: A card whose dependency on the board is not Done shows a red "Blocked by" badge naming it with its status; two or more show the count, with the keys in a tooltip. |
| 32 | PRD-0014#FR-32: A card whose dependencies are all Done shows a neutral "after" badge with a check; a dependency not on the board shows a neutral "after", never red; no dependency, no badge. |
| 33 | PRD-0014#FR-33: While a ticket is blocked, its sheet shows a red banner under the title, each blocking dependency a ticket link. |
| 34 | PRD-0014#FR-34: Needed by lists the tickets on the board that depend on this one. |
| 35 | PRD-0014#FR-35: The open sheet follows live changes in place, without closing or scrolling (keeps PRD-0008#FR-06). |
| 36 | PRD-0014#NFR-01: The board stays read-only: nothing in the sheet or on the card changes a ticket, a document or an artifact (keeps PRD-0008#FR-08, PRD-0008#NFR-01, ADR-0002, ADR-0012). |
| 37 | PRD-0014#NFR-02: "Blocked" is derived for display only; tickets keep four statuses and the board four columns. |
| 38 | PRD-0014#NFR-03: The card stays one click target; its badge is not a separate control. |
| 39 | PRD-0014#NFR-04: Focus moves into a sheet when it opens and back when it closes; Escape and close act on the top sheet only. |
| 40 | PRD-0014#NFR-05: Timeline rows with notes open by click or Enter. |
| 41 | PRD-0014#NFR-06: The ticket sheet's URL follows the same history rules as the document sheet on Documents. |
| 42 | PRD-0014#NFR-07: The board data grows only by the ID, name and status of cited documents and three front matter keys per ticket; no document bodies. |
| 43 | PRD-0014#NFR-08: On a phone the sheet is full screen with the side panel above the content; light and dark themes both drawn as designed. |
| 44 | FDD-0017#FR-01: Clicking a card opens the ticket sheet: fixed to the right edge, 80% of the page width (minimum 320 px), over a scrim, with a header bar and one scroll area. |
| 45 | FDD-0017#FR-02: Inside the scroll area, the title block (key, status pill, title, blocked banner) comes first, then the front matter table, then the main column and the side panel side by side. |
| 46 | FDD-0017#FR-03: The main column draws, in this order: What / Why, Sub tasks (FDD-0018), Acceptance criteria, Scope (In scope beside Out of scope), Technical notes. |
| 47 | FDD-0017#FR-04: The side panel draws, in this order: Approver, Planning, Depends on, Needed by, Derived from, Related ADRs, Pull request, Work item, Iteration. |
| 48 | FDD-0017#FR-05: The side panel sticks to the top of the sheet's scroll area while the main column scrolls; when taller than the visible area it scrolls inside itself. |
| 49 | FDD-0017#FR-06: A section, a side panel group or a front matter row with no value is not drawn: no heading, no "None", no placeholder. |
| 50 | FDD-0017#FR-07: A ticket's Diagrams and Open questions sections are never drawn. |
| 51 | FDD-0017#FR-08: The front matter table shows the rows slug, author, created, in that order, as plain text, always open and without a header. |
| 52 | FDD-0017#FR-09: The front matter table shows no other key. |
| 53 | FDD-0017#FR-10: The Approver group shows the approver and the approval date of a ticket that carries them; the board model carries them only for a local ticket. |
| 54 | FDD-0017#FR-11: The Pull request group shows an anchor opening in a new tab without opener only when the value is an http(s) URL; any other value is plain text. |
| 55 | FDD-0017#FR-12: Planning, Derived from and Related ADRs draw one row per ID: ID pill, name, status dot with the status as its tooltip. |
| 56 | FDD-0017#FR-13: A document ID in the ticket's cited documents, in the side panel or in What, Why, scope, acceptance criteria, technical notes or sub task notes, is a pill that opens the document sheet over the ticket sheet. |
| 57 | FDD-0017#FR-14: A requirement reference (document ID, `#`, requirement ID) is one pill labelled with the whole reference; it opens its document at the top. |
| 58 | FDD-0017#FR-15: An acceptance criterion that starts with a requirement reference and a colon shows that reference as a leading pill (`PRD-NNNN·FR-NN`) before the rest of the criterion. |
| 59 | FDD-0017#FR-16: Acceptance criteria are numbered, with their count beside the heading; over 8, the first 8 show with a "Show all N criteria" button that shows the rest in place. |
| 60 | FDD-0017#FR-17: Closing the document sheet shows the ticket sheet as it was: same ticket, same scroll position, same expanded rows. |
| 61 | FDD-0017#FR-18: A ticket key on the board, in Depends on, Needed by, the blocked banner, a promoted sub task or the ticket's text, is a chip with the ticket's status dot that opens that ticket in the same sheet. |
| 62 | FDD-0017#FR-19: A document ID not in the ticket's cited documents, and a ticket key not on the board, are plain monospace text, never a control. |
| 63 | FDD-0017#FR-20: Ticket keys are links only in the ticket sheet; the document sheet, on either page, and the Documents page do not link them. |
| 64 | FDD-0017#FR-21: In the ticket's text, `**bold**` and `` `code` `` are drawn; every other character is shown as text. |
| 65 | FDD-0017#FR-22: The URL holds `ticket=<key>` while the ticket sheet is open and `doc=<ID>` while a document sheet is open over it; other query parameters are kept. |
| 66 | FDD-0017#FR-23: Opening a card, following a ticket or document link, following a link inside the document sheet, closing the document sheet and closing the ticket sheet each push exactly one browser history entry. |
| 67 | FDD-0017#FR-24: Browser Back and Forward walk the entries one by one; the ticket sheet's Back, Forward and trail jump to the entry of the previous, next or chosen ticket with no document over it; following a link after going back drops the entries ahead. |
| 68 | FDD-0017#FR-25: A page load with `ticket=` (and `doc=`) opens the same ticket sheet (and the same document over it), and records that state in the loaded entry without a new entry. |
| 69 | FDD-0017#FR-26: A `ticket=` value that is not a key on the board opens nothing; the parameter is removed with a replace, no entry is added, and a dismissible warning names the key. |
| 70 | FDD-0017#FR-27: A document that cannot be read shows the existing document error of the document sheet, under that sheet's header. |
| 71 | FDD-0017#FR-28: The sheet header has a "Copy link" button that copies the page URL, ticket and document included, and reads "Link copied" for about 1.6 s, or "Copy failed" for about 1.6 s when the clipboard refuses, then "Copy link" again. |
| 72 | FDD-0017#FR-29: While a ticket is blocked, a red banner under the title reads "Blocked — waiting on" followed by one chip per blocking dependency with its key, status dot and status word. |
| 73 | FDD-0017#FR-30: Needed by lists every ticket on the board whose dependencies name this ticket, one row each: status dot, key, name. |
| 74 | FDD-0017#FR-31: Depends on lists every key in the ticket's dependencies, in their order: on the board, a row with status dot, key, name and status word (green when Done, red otherwise); off the board, the key as plain text. |
| 75 | FDD-0017#FR-32: A live change updates the open ticket sheet and the document over it in place: no close, no scroll jump, no lost expanded row; a status change shows "was <old status>" beside the pill; a banner that clears is replaced by "Unblocked — <key> is Done". |
| 76 | FDD-0017#FR-33: When the open ticket leaves the board on a live update, the sheet stays open with its last known content and a warning banner "<key> is no longer on this board."; `ticket=` stays in the URL until the reader closes the sheet. |
| 77 | FDD-0017#FR-34: A tickets URL with `doc=` and no `ticket=` shows the board alone; `doc` is removed with a replace, without a warning or an entry. |
| 78 | FDD-0017#NFR-01: Nothing in the sheet, the document sheet or the URL handling writes a ticket, a document or an artifact; no new server route (PRD-0014#NFR-01). |
| 79 | FDD-0017#NFR-02: Every string from the model or the URL renders as a text node; only bold, code, pills and chips are drawn (PRD-0014#FR-19). |
| 80 | FDD-0017#NFR-03: Each sheet is a modal dialog labelled by its title; focus and Escape follow BR-19 and BR-20 (PRD-0014#NFR-04). |
| 81 | FDD-0017#NFR-04: Every pill, chip and side panel row is a native button reachable by keyboard; status is never shown by colour alone (dot plus word or tooltip). |
| 82 | FDD-0017#NFR-05: The ticket sheet's history follows the same rules as `?doc=` on Documents; the existing `useArtifactHistory` tests in `board/test/components/ArtifactSheet.test.tsx` keep passing unchanged (PRD-0014#NFR-06). |
| 83 | FDD-0017#NFR-06: The board answer grows only by `cited` and three keys per ticket; no document body is projected (PRD-0014#NFR-07). |
| 84 | FDD-0017#NFR-07: Phone and dark theme as BR-22 and the Dark artboard (PRD-0014#NFR-08). |
| 85 | FDD-0017#NFR-08: A live update never closes or scrolls the open sheet (PRD-0008#FR-06). |
| 86 | FDD-0017#NFR-09: Tests: rewrite the `TicketModal` cases of `board/test/components/Card.test.tsx`, the modal cases of `Board.test.tsx`, `live-update-ux.test.tsx` and `LiveBoard.test.tsx` for the sheet; add hook tests for the `ticket` slot; extend `board/test/data.test.ts` and `tests/board-data.test.ts` for the new fields on both providers. |
| 87 | FDD-0018#FR-01: The Sub tasks section draws the sub tasks as an ordered list in table order, one row each, with a marker on a vertical rail. |
| 88 | FDD-0018#FR-02: Each marker shows the sub task's state: done, in progress, promoted or todo, per BR-03, with the state as its accessible label. |
| 89 | FDD-0018#FR-03: The rail segment below a marker is green when that sub task is settled, neutral otherwise; the last row has no segment below. |
| 90 | FDD-0018#FR-04: The section header shows one bar segment per sub task, in table order, coloured as its marker, and the text "N of M settled". |
| 91 | FDD-0018#FR-05: A sub task whose note starts with "parallel:" shows a dashed "parallel" tag on its row; the prefix and the spaces after it are not shown in the note. |
| 92 | FDD-0018#FR-06: A promoted sub task shows "promoted to" and the target key as a ticket chip with its status dot, opening that ticket in the same sheet; a target off the board is plain text. |
| 93 | FDD-0018#FR-07: An in-progress row is tinted and says "in progress" in words. |
| 94 | FDD-0018#FR-08: A settled row's title is muted. |
| 95 | FDD-0018#FR-09: A row with notes shows a one-line preview under the title, cut with an ellipsis, and a chevron; activating the row opens the whole note in place and turns the chevron; activating again closes it. |
| 96 | FDD-0018#FR-10: A row without notes has no preview, no chevron and is not a control. |
| 97 | FDD-0018#FR-11: A ticket with no sub tasks draws no Sub tasks section. |
| 98 | FDD-0018#FR-12: A card with sub tasks shows a thin segmented bar, one segment per sub task coloured as its marker, and "settled/total", with the tooltip "N of M sub tasks settled". |
| 99 | FDD-0018#FR-13: A card with one blocking dependency shows a red badge "Blocked by <key>" with a lock icon and the dependency's status dot; with two or more, "Blocked by N tickets"; the badge's tooltip is "Waiting on" and the blocking keys. |
| 100 | FDD-0018#FR-14: A card with dependencies and none blocking shows a neutral badge "after" and its keys: with a green check when every dependency is on the board and Done; dashed with no check when any dependency is off the board; a card without dependencies shows no badge. |
| 101 | FDD-0018#NFR-01: Blocked is derived for display only; four statuses, four columns (PRD-0014#NFR-02). |
| 102 | FDD-0018#NFR-02: The card stays one native button; the badge is not a separate control (PRD-0014#NFR-03). |
| 103 | FDD-0018#NFR-03: Timeline rows with notes open by click or Enter and report `aria-expanded` (PRD-0014#NFR-05). |
| 104 | FDD-0018#NFR-04: Each marker has an accessible label naming its state; status never by colour alone. |
| 105 | FDD-0018#NFR-05: Nothing on the timeline or card changes data (PRD-0014#NFR-01). |
| 106 | FDD-0018#NFR-06: Rewrite in `board/test/components/Card.test.tsx` the cases asserting `<progress>`, the plain "after" text and the card's accessible name; keep "counts a sub task as settled when it is done or promoted"; add tests for every badge state and every marker. |
| 107 | Regression (CLI): tests/board-data.test.ts, tests/server.test.ts and tests/board-smoke.test.ts pass (src/server.ts calls boardModel) |
| 108 | Regression (board): board/test/data.test.ts, board/test/components/Card.test.tsx, board/test/components/Board.test.tsx, board/test/components/ArtifactSheet.test.tsx, board/test/components/Documents.test.tsx, board/test/components/LiveBoard.test.tsx, board/test/components/live-update-ux.test.tsx, board/test/components/registers.test.tsx and board/test/components/ui.test.ts pass, plus the new board/test/components/TicketSheet.test.tsx, board/test/components/sheet-history.test.tsx and board/test/components/SubTaskTimeline.test.tsx |
| 109 | Linter passes on the changed paths: pnpm exec eslint over the changed src/ and tests/ files; pnpm exec eslint in board/ over the changed board files |
| 110 | Typecheck passes: pnpm typecheck |
| 111 | Prettier check passes on the changed paths: pnpm exec prettier --check --ignore-unknown |
| 112 | No test infrastructure left behind: no temporary project directories, kodi servers or board processes still running after the tests |
| 113 | By-hand walk of the whole feature on a real stack (kodi board on a project with blocked, done, promoted and off-board dependencies): open a card, follow ticket and document links, close the document, Back and Forward, reload and paste the URL, a live status change, phone width and dark theme |

## 4. Sub Tasks

| ID | Sub task | Status | Notes |
|---|---|---|---|
| ST-01 | Project cited documents and slug, author, created | done | src/board-data.ts (BoardTicket, toBoardTicket): attach { id, name, status } of the HLD, derived_from, related_adrs and document IDs found in the ticket's text, once per ID, only when the HLD folder index knows it (as documentsModel reads it); slug, author, created only when the front matter carries them; no bodies (ADR-0018 §2, FDD-0017 BR-25) |
| ST-02 | Extend the board ticket type and loader | done | board/lib/tickets/types.ts, board/lib/data.ts: cited, slug, author, created; malformed entries dropped, empty value never an error (FDD-0017 §8) |
| ST-03 | Generalise the history hook by param and ID kind | done | parallel: board/app/components/useArtifactHistory.ts; board/app/components/LiveDocuments.tsx moves to it, behaviour unchanged; ticket slot and document slot in history state, other slots and params kept (FDD-0017 BR-14 to BR-18, BR-26, BR-27) |
| ST-04 | Add ticket chips to the inline renderer, sheet only | done | parallel: board/app/components/ArtifactSheet.tsx (Inline): bold, code, document pills, requirement pills, ticket chips enabled only by the ticket sheet; document sheet and Documents page never link ticket keys (FDD-0017 BR-01 to BR-07, FR-20) |
| ST-05 | Build the ticket sheet | done | board/app/components/TicketSheet.tsx (new), board/app/components/ui.ts; delete board/app/components/TicketModal.tsx; header, title block, banners, front matter table, main column (Sub tasks section filled by the timeline in ST-11), sticky side panel, Copy link, phone and dark (FDD-0017 §9) |
| ST-06 | Host both sheets on the tickets page | done | board/app/[project]/tickets/page.tsx (read ticket and doc search params), board/app/components/LiveBoard.tsx, board/app/components/Board.tsx (React-state nav stack goes), board/app/components/Card.tsx (opener focus); not-on-board warning; document sheet over the ticket sheet at 70%; live update in place (FDD-0017 UC-01 to UC-06) |
| ST-07 | Test the projection and loader on both providers | done | tests/board-data.test.ts (local and azure, keys present and absent, unknown cited ID left out, text IDs once), board/test/data.test.ts (malformed cited, slug, author, created dropped) |
| ST-08 | Test the hook for both params | done | board/test/components/sheet-history.test.tsx (new): ticket slot, doc over ticket, replace on unknown ticket, doc without ticket, sheet Back/Forward skipping document entries; board/test/components/ArtifactSheet.test.tsx useArtifactHistory cases unchanged |
| ST-09 | Rewrite the dialog tests for the sheet | done | board/test/components/Card.test.tsx (TicketModal cases), board/test/components/Board.test.tsx, board/test/components/live-update-ux.test.tsx, board/test/components/LiveBoard.test.tsx, board/test/components/fixtures.tsx; add board/test/components/TicketSheet.test.tsx (new): order, absence, front matter rows, approver local only, PR link, pills, chips, banner, Needed by, Depends on, focus and Escape on the top sheet, live states, hostile text |
| ST-10 | Build the sub task timeline | done | board/app/components/SubTaskTimeline.tsx (new), board/app/components/ui.ts (marker and segment by status, replacing SUB_TASK_BADGE use): rail, markers, header bar and "N of M settled", parallel tag, in progress tint, promoted chip through the ticket chip, preview and expanded note through Inline, expanded state per ticket key and sub task ID (FDD-0018 BR-01 to BR-07, BR-16) |
| ST-11 | Draw the timeline in the sheet's Sub tasks section | done | board/app/components/TicketSheet.tsx (new, from ST-05) |
| ST-12 | Replace the card's progress with segments | done | parallel: board/app/components/Card.tsx (settledSubTasks kept; segments coloured as markers; tooltip "N of M sub tasks settled") |
| ST-13 | Add the dependency badge and blocked accessible name | done | board/app/components/Card.tsx, board/app/components/Column.tsx, board/app/components/Board.tsx (dependency lookup in the board model): blocked, cleared and off-board badges inside the card's one button (FDD-0018 BR-08 to BR-15, BR-17) |
| ST-14 | Test every marker, row and note state | done | board/test/components/SubTaskTimeline.test.tsx (new): markers and labels, unknown word, rail, header count, parallel prefix removed, promoted on and off board, preview, click and Enter with aria-expanded, no-notes row not a control, empty list draws nothing, hostile text |
| ST-15 | Rewrite the card tests for segments and badges | done | board/test/components/Card.test.tsx: <progress>, plain "after" and accessible name cases rewritten; settled-count case kept; every badge state; board/test/components/live-update-ux.test.tsx for the badge recomputed live |
| ST-16 | Walk the feature by hand on a real stack | done | kodi board on a real project; leave no test servers or temp directories behind |

## 5. Technical Notes

- Pattern: board/app/components/ArtifactSheet.tsx (80% side sheet, scrim, ID pills, Inline, focus and Escape)
- Pattern: board/app/components/useArtifactHistory.ts (URL state, one entry per step, popstate)
- Pattern: board/app/components/Card.tsx (settledSubTasks, one native button) and board/app/components/ui.ts
- Contract: ADR-0018 §2 and FDD-0017 §8 Data Requirements (cited { id, name, status }, slug, author, created); CLI projection and board loader ship in the same release
- Behaviour: FDD-0017 UC-01 to UC-06, BR-01 to BR-29, §10 Error Handling; FDD-0018 UC-01 to UC-03, BR-01 to BR-17, §10 Error Handling
- Design (source of truth for everything visible): docs/artifacts/ticket-sheet-redesign/canvas/Main.dc.html, Dark.dc.html, Mobile.dc.html, States.dc.html, Anatomy.dc.html, SubTasks.dc.html, Cards.dc.html, canvas.json (incl. "deps" note)
- Blocked is derived from dependsOn and the dependencies' statuses on the board (FDD-0017 BR-12, FDD-0018 BR-08); a key off the board never blocks (FDD-0015#FR-25); the card stays in its own status column
- The timeline's notes and promoted chips reuse the sheet's ticket chips, document pills and Inline renderer; do not fork them
- Read-only, loopback-only, no new server route (ADR-0002, ADR-0012)
- Code names no artifact: ID patterns only (ADR-0004). Artifact IDs never go in code, comments or test names

## 6. Diagrams

## 7. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
| 1 |  |  |  |
