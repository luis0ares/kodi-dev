---
id: ADR-0022
slug: everything-derives-from-an-approved-hld
name: Everything derives from an approved HLD
artifact: adr
type: lightweight
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2027-01-01 12:58 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2027-01-01 13:17 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0011
superseded_by:
supersedes:
  - ADR-0016
---

# Everything derives from an approved HLD

## Skeleton

1. **Context** — Replaced documents block tickets from finished HLDs today.
2. **Decision** — HLD first; superseded and deprecated documents never block tickets.
3. **Consequences** — Chain in force before tickets; replaced documents out of it.
4. **Diagrams** — The order in which documents and tickets may exist.
5. **Open Questions** — None.

## 1. Context

- This ADR replaces ADR-0016. The order of creation stays; what changes is that a superseded or deprecated document no longer stops new tickets, and that an amended document counts as in force (HLD-0011, ADR-0021).
- Everything starts from an HLD, however small the work. The HLD describes a feature or a module at a high level.
- Nothing derives from an HLD until a human approves it. It cannot be approved with an open question: leaving `draft` needs a clean lint and no open question.
- PRDs, FDDs and ADRs come next; tickets come last.
- The creation gate of `kodi spec new`: an HLD needs nothing; a PRD or an ADR needs the HLD at its root `approved`; an FDD also needs each PRD it derives from `approved`.
- `kodi spec ready <HLD>` walks everything derived from the HLD and today fails unless all of it is `approved` with no open question; `kodi tickets create` runs the same check.
- That check fails today for HLD-0001, HLD-0003, HLD-0004 and HLD-0008 only because they hold replaced documents.
- ADR-0021 gives a PRD, FDD or ADR three more outcomes: `superseded` (replaced), `amended` (corrected, still in force) and `deprecated` (no longer true, not replaced).
- Reopening an approved HLD leaves what derives from it as it is, and blocks new derived documents and tickets until it is approved again.
- Approving an HLD, and reopening it, are the human's, by answering the mandatory approval question (ADR-0021).

## 2. Decision

- We will start every piece of work from an HLD, however small.
- We will treat a PRD, FDD or ADR as in force when it is `approved` or `amended`, and accept both wherever `approved` was demanded of it.
- We will refuse to create a PRD or an ADR until the HLD at its root is `approved`.
- We will refuse to create an FDD until the HLD at its root is `approved` and each PRD it derives from is in force.
- We will refuse to create a ticket until the HLD is `approved` and everything derived from it is in force, with no open question, leaving out of the check a `deprecated` document and a `superseded` one whose replacement is in force.
- We will follow a chain of replacements to its end when we check a `superseded` document, and let neither a superseded nor a deprecated document at any step of it stop a ticket.
- We will refuse a new ticket that cites a `superseded` or a `deprecated` document as its source.
- We will block new derived documents and tickets while an approved HLD is reopened, and leave what already derives from it as it is.

## 3. Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
| No PRD, ADR or FDD exists for an HLD that is not approved. | positive |
| No ticket exists before everything in force or in progress under the HLD is settled with no open question. | positive |
| An HLD with replaced or deprecated documents can receive new tickets. | positive |
| No new ticket is built on a document that left force. | positive |
| Even small work needs an HLD and a human approval before anything derives from it. | neutral |
| While an HLD is reopened, what already derives from it stays as it is until the HLD is approved again. | neutral |
| A replacement or a correction still in `draft` or `review` under the HLD blocks its tickets, as any unfinished document does. | neutral |

## 4. Diagrams

### C4: Level Affected by the Decision

- N/A: the decision orders artifacts; it changes no container.

### Other Diagrams

```mermaid
flowchart LR
    H[HLD draft] -->|human answers Approve, no open question| HA[HLD approved]
    HA --> P[PRD]
    HA --> A[ADR]
    P -->|PRD approved or amended| F[FDD]
    HA -. whole chain in force, no open question, superseded and deprecated left out .-> T[Tickets]
    HA -->|human answers Reopen| H
```

## 5. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
