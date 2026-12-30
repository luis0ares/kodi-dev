---
id: ADR-0018
slug: the-board-projection-carries-the-documents-tickets-cite
name: The board projection carries the documents tickets cite
artifact: adr
type: lightweight
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-30 16:32 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2026-12-30 16:39 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0010
superseded_by:
---

# The board projection carries the documents tickets cite

## Skeleton

1. **Context** — Ticket view needs cited documents' names; board lacks them.
2. **Decision** — CLI projects cited documents and three keys into tickets.
3. **Consequences** — One round trip; board model contract grows; server first.
4. **Diagrams** — Board data reads index; tickets page gets enriched model.
5. **Open Questions** — None left.

## 1. Context

- HLD-0010 asks every document a ticket cites to show its ID, name and status, and to open over the ticket (PRD-0014#FR-12, FR-13).
- The board's ticket carries only the IDs in `derived_from` and `related_adrs`, and its HLD's ID; no name, no status (`src/board-data.ts`, `toBoardTicket`).
- The CLI's board projection already loads the HLD folder's index for the documents model (`documentsModel` in `src/board-data.ts`); the index holds each document's name and status.
- The ticket's front matter, which `toBoardTicket` reads, holds `slug`, `author` and `created`; they are not projected (PRD-0014#FR-07).
- The board rebuilds every server answer field by field and drops what its types do not name (`board/lib/data.ts`).
- The tickets page loads only the board model and the page shell; it does not load the documents model.
- The board does not import from the CLI; it keeps its own copy of the types (`board/lib/tickets/types.ts`).
- The board is read-only and served on loopback only (ADR-0002, ADR-0012); code names no artifact (ADR-0004).
- The owner chose to project into the board model over looking up names in the browser from the documents model (HLD-0010 §7).

## 2. Decision

- We will have the CLI's board projection attach, to each board ticket, `{ id, name, status }` of its HLD and of every ID in its `derived_from` and `related_adrs` that the HLD folder's index knows.
- We will scan the ticket's text (What / Why, scope, acceptance criteria, technical notes, sub task notes) for document IDs and add each one the index knows to the same `{ id, name, status }` list, once per ID.
- We will leave a cited ID the index does not know out of that list, so the board draws it as plain text.
- We will project the ticket's `slug`, `author` and `created` from its front matter, each only when the ticket carries it, on every provider.
- We will project no document body and no other document field.
- We will extend the board's own ticket type and its field-by-field loader with these fields, keeping the loader's rule that a missing or malformed field yields an empty value, never an error.
- We will recognise document IDs by pattern only, naming no artifact in code (ADR-0004).

## 3. Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
| The tickets page gets everything the sheet draws in one board request; no second request for the documents model | positive |
| Names and statuses of cited documents refresh with the live board, so a renamed or approved document updates in the open sheet | positive |
| The server answer for a board ticket grows by a few small fields per cited document | neutral |
| The board model contract between the CLI and the board changes; both sides move in the same release | negative |
| A board served by an older kodi server gets no cited documents or front matter keys; the sheet then draws IDs as plain text and omits the table, as for an unknown ID | neutral |
| The board projection now reads the HLD folder's index for every board request, as the documents model already does | neutral |
| The projection scans each ticket's text for document IDs on every board request; a small cost per ticket | negative |
| Every document ID in a ticket's text links without a second request, and an unknown one never becomes a dead link | positive |
| The board stays read-only; nothing new can write | positive |

## 4. Diagrams

### C4: Level Affected by the Decision

```mermaid
C4Container
    title Container diagram for the board projection of cited documents
    Person(human, "Human", "Reads tickets")
    System_Boundary(kodi, "kodi") {
        Container(data, "Board data", "TypeScript, CLI", "Projects tickets with cited documents and slug, author, created")
        Container(loader, "Board loader", "TypeScript, Next.js", "Rebuilds the board model field by field")
        Container(page, "Tickets page and ticket sheet", "Next.js, React", "Draws cited documents as links")
    }
    System_Ext(providers, "Ticket providers", "Ticket views and front matter, local and Azure DevOps")
    System_Ext(index, "HLD folder index", "Name and status of each document")
    Rel(human, page, "Opens a ticket")
    Rel(page, loader, "Board model")
    Rel(loader, data, "Board answer")
    Rel(data, providers, "Reads ticket views")
    Rel(data, index, "Reads name and status of cited IDs")
```

### Other Diagrams

```mermaid
flowchart LR
    T[Ticket view] --> F{front matter}
    F -->|hld, derived_from, related_adrs| L[Look up each ID in index]
    T -->|IDs found in text| L
    L -->|known| C["cited: id, name, status"]
    L -->|unknown| X[left out: drawn as plain text]
    F -->|slug, author, created present| K[projected]
    F -->|key absent| N[not projected]
```

## 5. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
|  |  |  |  |
