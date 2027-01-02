---
id: FDD-0026
slug: sub-task-timeline-and-dependency-badges
name: Sub task timeline and dependency badges
artifact: fdd
type: feature
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2027-01-01 13:18 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2027-01-01 13:43 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0019
related_adrs: []
superseded_by:
supersedes:
  - FDD-0018
---

# Sub task timeline and dependency badges

## Skeleton

1. **Overview** — Timeline drawn from sub task dependencies; dependency badge on card.
2. **Scope** — Timeline, card progress segments, card badge, accessible name.
3. **References** — PRD-0019, FDD-0017, FDD-0022, PRD-0008, approved design.
4. **Actors** — Reader, live stream.
5. **Functional Requirements** — Fifteen FRs from PRD-0019 FR-25 to FR-32, FR-37.
6. **Use Cases** — Read timeline, open a note, scan cards.
7. **Business Rules** — Order, parallel, settled, markers, blocked, badge states.
8. **Data Requirements** — Sub tasks with dependencies, ticket dependencies, statuses.
9. **User Interface** — Rail, markers, rows, dependencies, progress, badge variants.
10. **Error Handling** — Unknown words and IDs, cycles, empty notes.
11. **Non-Functional Requirements** — Derived only, one click target, keyboard rows.
12. **Assumptions and Dependencies** — Sub task table shapes; board model live.
13. **Diagrams** — Components, parallel decision and badge decision.
14. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | A ticket's sub tasks drawn as a vertical timeline in the ticket sheet (one rail, one marker per sub task, each after the ones it depends on and naming them, parallel ones marked from the dependencies, progress of what is settled, notes opening in place), and on each card a segmented progress bar and a dependency badge: red "Blocked by" while a dependency on the board is not Done, neutral "after" otherwise |
| Purpose | Behaviour detail for PRD-0019 FR-25 to FR-32 and FR-37 with NFR-02, NFR-03 and NFR-05: how the order, each mark, marker, segment and badge is chosen. Replaces FDD-0018 |

## 2. Scope

### In Scope

- The Sub tasks section of the ticket sheet's main column: header progress, timeline rows, notes.
- The order of the rows, the parallel tag and the dependencies each row names.
- The card's sub task progress, in segments.
- The card's dependency badge.
- The card's accessible name when blocked.
- Live updates of the timeline, segments and badge.

### Out of Scope

- The ticket sheet, its blocked banner, Depends on and Needed by, and the inline renderer used inside notes: FDD-0017.
- The sub task table, its two shapes and the validation of its dependencies: FDD-0022.
- The statuses and corrections of cited documents (PRD-0019#FR-12, PRD-0019#FR-36).
- Any Blocked status or column; any change to ticket files or CLI status logic.
- A graph of the dependencies; a live view of engineers and worktrees.
- Date, owner or assignee on a sub task; met / not met on a criterion.
- Changing a sub task from the board.

## 3. References

| Reference | Description |
|---|---|
| PRD-0019 | FR-25 to FR-32, FR-37, NFR-02, NFR-03, NFR-05 |
| FDD-0017 | Ticket sheet hosting the timeline; ticket chips, document pills and inline rendering inside notes; banner (PRD-0019#FR-33) |
| FDD-0022 | FR-34 and FR-38: the "Depends on" column and the old table; FR-25: a dependency that left the listing is treated as satisfied, consistent with off-board never red |
| PRD-0008#FR-04 | Each card opens the ticket whole, with its sub tasks and where each stands |
| PRD-0008#FR-06 | Live updates |
| ADR-0002, ADR-0004 | Read-only board; ID patterns only |
| `docs/artifacts/ticket-sheet-redesign/` (Approved 2026-12-30) | SubTasks and Cards artboards, canvas.json "deps" note; it does not cover sub task dependencies, which follow its style |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Reader | user | Scans cards on the board; reads a ticket's sub tasks in the sheet |
| Live stream | system | Change ticks; the board model is fetched again and cards and the timeline redraw |

## 5. Functional Requirements

| ID | Requirement | Source |
|---|---|---|
| FR-01 | The Sub tasks section draws the sub tasks as an ordered list, one row each, with a marker on a vertical rail; each row comes after the sub tasks it depends on, and in table order otherwise (BR-18). | PRD-0019#FR-25 |
| FR-02 | Each marker shows the sub task's state: done, in progress, promoted or todo, per BR-03, with the state as its accessible label. | PRD-0019#FR-25 |
| FR-03 | The rail segment below a marker is green when that sub task is settled, neutral otherwise; the last row has no segment below. | PRD-0019#FR-26 |
| FR-04 | The section header shows one bar segment per sub task, in the order of the rows, coloured as its marker, and the text "N of M settled". | PRD-0019#FR-26 |
| FR-05 | A sub task that can be built at the same time as another one of the ticket shows a dashed "parallel" tag on its row, from the dependencies (BR-19); a "parallel:" prefix in a note is shown as it is written and marks nothing. | PRD-0019#FR-27 |
| FR-06 | A promoted sub task of an old ticket shows "promoted to" and the target key as a ticket chip with its status dot, opening that ticket in the same sheet; a target off the board is plain text. | PRD-0019#FR-28, PRD-0019#FR-17 |
| FR-07 | An in-progress row is tinted and says "in progress" in words. | PRD-0019#FR-25, design (SubTasks) |
| FR-08 | A settled row's title is muted. | design (SubTasks) |
| FR-09 | A row with notes shows a one-line preview under the title, cut with an ellipsis, and a chevron; activating the row opens the whole note in place and turns the chevron; activating again closes it. | PRD-0019#FR-29 |
| FR-10 | A row without notes has no preview, no chevron and is not a control. | PRD-0019#FR-29 |
| FR-11 | A ticket with no sub tasks draws no Sub tasks section. | PRD-0019#FR-05 |
| FR-12 | A card with sub tasks shows a thin segmented bar, one segment per sub task coloured as its marker, and "settled/total", with the tooltip "N of M sub tasks settled". | PRD-0019#FR-30, PRD-0008#FR-04 |
| FR-13 | A card with one blocking dependency shows a red badge "Blocked by <key>" with a lock icon and the dependency's status dot; with two or more, "Blocked by N tickets"; the badge's tooltip is "Waiting on" and the blocking keys. | PRD-0019#FR-31 |
| FR-14 | A card with dependencies and none blocking shows a neutral badge "after" and its keys: with a green check when every dependency is on the board and Done; dashed with no check when any dependency is off the board; a card without dependencies shows no badge. | PRD-0019#FR-32 |
| FR-15 | A row names the sub tasks it depends on as "after ST-01, ST-02"; a row that depends on nothing names none. | PRD-0019#FR-37 |

## 6. Use Cases

### UC-01: Read a ticket's sub tasks

- **Actor:** Reader
- **Preconditions:** Ticket sheet open (FDD-0017 UC-01); ticket has sub tasks.
- **Postconditions:** Reader sees order, parallel work, state and progress; nothing changed.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Scrolls to Sub tasks | Header shows the segmented bar and "N of M settled" |
| 2 | — | Each row shows marker, ID, title, "after" and the sub tasks it depends on, "parallel" tag when marked, "in progress" when in progress, "promoted to" chip when promoted, preview and chevron when it has notes |
| 3 | — | Rail below each settled row is green, otherwise neutral |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-01 | alternative | 1 | No sub tasks | Section not drawn |
| AF-02 | alternative | 2 | Status is a word other than todo, in progress, done or promoted to | Todo marker; the word kept in the marker's accessible label |
| AF-03 | alternative | 2 | Promoted target on the board, reader clicks the chip | That ticket opens in the same sheet (FDD-0017 UC-02) |
| AF-04 | alternative | 2 | Promoted target off the board | "promoted to <key>" as plain text |
| AF-10 | alternative | 2 | The ticket's table is in the old shape | Rows in table order, each after the row before it; none marked parallel (BR-20) |

### UC-02: Open a sub task's note

- **Actor:** Reader
- **Preconditions:** Row has notes.
- **Postconditions:** Whole note shown in place; no history entry; no URL change.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Clicks the row, or focuses it and presses Enter | Row reports expanded; chevron turns; preview replaced by the whole note in a tinted block |
| 2 | — | Note drawn with inline rendering: bold, code, document pills, ticket chips (FDD-0017) |
| 3 | Activates the row again | Note closes; preview returns |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-05 | alternative | 1 | Row has no notes | Not a control; nothing happens |
| AF-06 | alternative | 2 | Reader clicks a pill or chip in the note | Opens it per FDD-0017; row stays expanded |
| AF-07 | alternative | 3 | Live update while expanded | Row stays expanded when the same sub task ID still has notes |

### UC-03: Scan the board for blocked work

- **Actor:** Reader
- **Preconditions:** Tickets page loaded.
- **Postconditions:** Blocked cards visible by badge; columns unchanged.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Looks at the columns | Each card with dependencies shows its badge per BR-08 to BR-11 |
| 2 | Hovers a red badge | Tooltip "Waiting on" and the blocking keys |
| 3 | Clicks anywhere on the card, badge included | Ticket sheet opens (FDD-0017 UC-01) |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-08 | alternative | 1 | A dependency moves to Done live | Badge recomputed; red becomes neutral with check when nothing else blocks |
| AF-09 | alternative | 1 | Dependencies partly Done on the board and partly off it, none blocking | Neutral dashed "after <keys>", no check, never red (BR-11) |

## 7. Business Rules

| ID | Rule |
|---|---|
| BR-01 | A sub task is settled when its status is `done` or starts with `promoted to `. |
| BR-02 | Settled count and total are the same on the card and in the sheet. |
| BR-03 | Marker by status: `done`, filled green with a check; `in progress`, blue ring with a dot; `promoted to <key>`, indigo ring with an arrow; `todo` and any other word, grey ring. |
| BR-04 | Segment colour by status: done green, in progress blue, promoted indigo, anything else neutral. |
| BR-05 | A note that starts with `parallel:` is a note like any other: the prefix is drawn and has no meaning. |
| BR-06 | The promoted target is the text after `promoted to `; a chip only when it is a key on the board (FDD-0017 BR-04). |
| BR-07 | The preview is the note on one line with backticks removed; the full note uses inline rendering. A note of whitespace only counts as no note. |
| BR-08 | A dependency blocks when its key is a ticket on the board whose status is not Done. A key off the board never blocks. Duplicate keys count once. |
| BR-09 | One blocking dependency: red badge "Blocked by <key>" with that ticket's status dot. Two or more: red badge "Blocked by N tickets", no dot. |
| BR-10 | No blocking dependency and every dependency on the board (hence Done): neutral badge "after <keys>" with a green check. |
| BR-11 | No blocking dependency and at least one dependency off the board (alone, or beside dependencies Done on the board): neutral dashed badge "after <keys>", no check, never red. |
| BR-12 | No dependencies: no badge. |
| BR-13 | Blocked is derived for display only; the card stays in the column of its own status; no status is added (PRD-0019#NFR-02). |
| BR-14 | The badge is part of the card's one button, never its own control (PRD-0019#NFR-03). |
| BR-15 | A blocked card's accessible name is "<key> <name>, blocked by <blocking keys, comma separated>"; otherwise "<key> <name>". |
| BR-16 | Expanded rows are view state only, kept per ticket key and sub task ID while the page lives; never in the URL or history. |
| BR-17 | Red is never the only signal: the lock icon and the words "Blocked by" carry it. |
| BR-18 | The order: the next row is always the first sub task, in table order, whose dependencies are all already drawn. The card's segments follow the same order. |
| BR-19 | A sub task is parallel when the ticket has another sub task that it does not depend on and that does not depend on it, directly or through others. The status of either one does not matter. |
| BR-20 | In a table without "Depends on", each sub task depends on the one in the row before it (FDD-0022#FR-38), so no row is parallel. |
| BR-21 | A row names only what its sub task depends on directly, in the order of the table's cell; the IDs are plain text, not links. |

## 8. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| Board ticket | `subTasks` | list of sub task | yes | May be empty; existing loader rule; table order kept |
| Sub task | `id` | string | yes | Text; row key with the ticket key |
| Sub task | `subTask` | string | yes | Text; drawn as a text node |
| Sub task | `dependsOn` | list of string | yes | IDs of sub tasks of the same ticket; empty when it depends on nothing; filled from the row before in an old table |
| Sub task | `status` | string | yes | `todo`, `in progress`, `done`, `promoted to <key>`, or any word (drawn as todo) |
| Sub task | `notes` | string | no | Text; absent or whitespace only means no note |
| Board ticket | `dependsOn` | list of string | yes | May be empty; existing; each key looked up in the board model |
| Board ticket | `status` | ticket status | yes | One of the four statuses; Done ends blocking |

## 9. User Interface

| Screen | Element | Behavior |
|---|---|---|
| Ticket sheet | Sub tasks header | Heading "Sub tasks", segmented bar (decorative, hidden from assistive tech), "N of M settled" |
| Ticket sheet | Timeline row | Marker on the rail; ID in monospace; title; tags; chevron when it has notes |
| Ticket sheet | Row control | Native button with `aria-expanded`, opens by click or Enter; absent for a row without notes |
| Ticket sheet | Dependencies | "after ST-01, ST-02", muted, IDs in monospace, on the row |
| Ticket sheet | Parallel tag | Small dashed pill "parallel" |
| Ticket sheet | In progress | Row tinted blue; "in progress" in blue words |
| Ticket sheet | Promoted chip | "promoted to" plus chip with status dot and key, beside the row control |
| Ticket sheet | Preview | One line, ellipsis, muted, under the title |
| Ticket sheet | Expanded note | Tinted block under the row, inline rendering |
| Board | Card progress | Thin segmented bar, "settled/total", tooltip "N of M sub tasks settled" |
| Board | Blocked badge | Red pill, lock icon, "Blocked by <key>" with status dot, or "Blocked by N tickets"; tooltip "Waiting on <keys>" |
| Board | Cleared badge | Neutral pill, solid border, "after <keys>" and a green check |
| Board | Off-board badge | Neutral pill, dashed border, "after <keys>", no check; also when some keys are Done on the board |
| Board, dark | Badges | Same badges on the dark panel colour |
| Phone | Timeline | Same rows, full width, as the Mobile artboard |

### Design References

| Reference | Link |
|---|---|
| Sub task timeline, every state | `docs/artifacts/ticket-sheet-redesign/canvas/SubTasks.dc.html` |
| Card dependency badge, every state | `docs/artifacts/ticket-sheet-redesign/canvas/Cards.dc.html` |
| Timeline and cards in context | `docs/artifacts/ticket-sheet-redesign/canvas/Main.dc.html` |
| Dark | `docs/artifacts/ticket-sheet-redesign/canvas/Dark.dc.html` |
| Phone | `docs/artifacts/ticket-sheet-redesign/canvas/Mobile.dc.html` |
| Dependencies note | `docs/artifacts/ticket-sheet-redesign/canvas/canvas.json` ("deps") |

## 10. Error Handling

| Condition | System response | Message |
|---|---|---|
| Sub task status is an unknown word | Todo marker and neutral segment; word kept in the accessible label | None |
| `promoted to` with a target off the board | Plain text, no chip; still settled | None |
| `promoted to` with nothing after it | Promoted marker, settled; no chip, no target text | None |
| Note is whitespace only | Treated as no note (FR-10) | None |
| A sub task depends on an ID not in the table, in a file edited by hand | The ID is named; order and parallel mark ignore it | None |
| Sub tasks in a cycle, in a file edited by hand | They and what depends on them are drawn last, in table order | None |
| Dependency key off the board | Never blocks; neutral dashed badge (BR-11) | None |
| Board model has a read error | Badges computed from the tickets shown | Existing load error |
| Hostile text in a title or note | Drawn as literal text | None |

## 11. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Reliability | Blocked is derived for display only; four statuses, four columns (PRD-0019#NFR-02). |
| NFR-02 | Accessibility | The card stays one native button; the badge is not a separate control (PRD-0019#NFR-03). |
| NFR-03 | Accessibility | Timeline rows with notes open by click or Enter and report `aria-expanded` (PRD-0019#NFR-05). |
| NFR-04 | Accessibility | Each marker has an accessible label naming its state; status never by colour alone. |
| NFR-05 | Security | Nothing on the timeline or card changes data (PRD-0019#NFR-01). |
| NFR-06 | Maintainability | Rewrite the board tests asserting the "parallel:" prefix and the table order; keep "counts a sub task as settled when it is done or promoted" and the tests of every badge state and every marker; add tests for the order, the parallel mark, the named dependencies and the old table. |

## 12. Assumptions and Dependencies

### Assumptions

- The sub task table says what each sub task depends on, or is in the old shape and read as sequential (FDD-0022); "promoted to TASK-NNNN" in Status appears only in old tickets.
- The board model holds every ticket on the board with its live status, so a dependency's status is known without a new request.
- A dependency not on the board cannot be judged, so it never shows red (FDD-0022#FR-25).

### Dependencies

| Dependency | Owner |
|---|---|
| PRD-0019: ticket sheet | kodi |
| FDD-0017 ticket sheet, inline renderer and ticket chips | kodi |
| FDD-0022 sub task dependencies and the old table | kodi |
| Board model and live stream (HLD-0007) | kodi |
| Approved design `docs/artifacts/ticket-sheet-redesign/` | owner |

## 13. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for timeline and badges
    Container_Boundary(page, "Tickets page") {
        Component(card, "Card", "React", "Segmented progress, dependency badge, one button")
        Component(timeline, "Sub task timeline", "React", "Rail, markers, rows, dependencies, notes")
        Component(order, "Sub task order", "TypeScript", "Row order and parallel mark from the dependencies")
        Component(sheet, "Ticket sheet", "React", "Hosts the timeline")
        Component(inline, "Inline renderer", "React", "Notes: bold, code, pills, chips")
        Component(model, "Board model", "TypeScript", "Tickets with status, dependsOn, subTasks")
    }
    Rel(card, model, "Looks up dependency statuses")
    Rel(card, order, "Order of the segments")
    Rel(sheet, timeline, "Sub tasks of the open ticket")
    Rel(timeline, order, "Order and parallel mark")
    Rel(timeline, inline, "Note text")
    Rel(timeline, model, "Looks up promoted targets")
```

### Other Diagrams

```mermaid
flowchart TD
    S[Sub task] --> Q{Another sub task with no dependency path to or from it?}
    Q -->|yes| P[Parallel tag]
    Q -->|no| X[No tag]
```

```mermaid
flowchart TD
    A[Card dependencies] --> B{Any?}
    B -->|no| N[No badge]
    B -->|yes| C{Any on board and not Done?}
    C -->|one| R1[Red: Blocked by key + dot]
    C -->|two or more| R2[Red: Blocked by N tickets]
    C -->|none| D{All on board?}
    D -->|yes| G[Neutral: after keys + check]
    D -->|no, any off board| O[Neutral dashed: after keys, no check]
```

## 14. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
