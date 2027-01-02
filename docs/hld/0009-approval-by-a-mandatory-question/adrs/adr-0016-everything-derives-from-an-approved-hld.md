---
id: ADR-0016
slug: everything-derives-from-an-approved-hld
name: Everything derives from an approved HLD
artifact: adr
type: lightweight
status: superseded
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 23:38 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0009
superseded_by: ADR-0022
supersedes:
  - ADR-0006
---

# Everything derives from an approved HLD

## Skeleton

1. **Context** — Creation gate and ready check enforce HLD first.
2. **Decision** — Nothing derives from an HLD before its human approval.
3. **Consequences** — No document or ticket precedes an approved HLD.
4. **Diagrams** — The order in which documents and tickets may exist.
5. **Open Questions** — None.

## 1. Context

- This ADR replaces ADR-0006 with the same decision; only the way the human approves and reopens an HLD changed (HLD-0009, ADR-0015).
- Everything starts from an HLD, however small the work. The HLD describes a feature or a module at a high level.
- Nothing derives from an HLD until a human approves it. It cannot be approved with an open question: leaving `draft` needs a clean lint and no open question (`src/spec/lifecycle.ts`, line 284).
- PRDs, FDDs and ADRs come next; tickets come last, only when the HLD and everything derived from it is approved with no open question.
- The creation gate of `kodi spec new`: an HLD needs nothing; a PRD or an ADR needs the HLD at its root `approved`; an FDD also needs each PRD it derives from `approved` (`src/spec/lifecycle.ts`, line 110; `src/spec/chain.ts`, line 45).
- `kodi spec ready <HLD>` walks `derived_from` from the HLD and exits non-zero unless everything is `approved` with no open question; a `deprecated` artifact in the chain fails it (`src/spec/lifecycle.ts`, line 429; `src/spec/chain.ts`, line 25).
- `kodi tickets create` runs the check of `kodi spec ready` and refuses when the HLD is not ready (`src/providers/base.ts`, line 438).
- Reopening an approved HLD leaves what derives from it as it is, and blocks new derived documents and tickets until it is approved again (`src/spec/lifecycle.ts`).
- Approving an HLD, and reopening it, are the human's: the human answers the mandatory approval question and the session runs the command; the CLI refuses the step without a valid approval token (ADR-0015).

## 2. Decision

- We will start every piece of work from an HLD, however small.
- We will refuse to create a PRD or an ADR until the HLD at its root is `approved`.
- We will refuse to create an FDD until the HLD at its root and each PRD it derives from are `approved`.
- We will refuse to create a ticket until the HLD and everything derived from it is `approved` with no open question, and nothing in the chain is `deprecated`.
- We will block new derived documents and tickets while an approved HLD is reopened, and leave what already derives from it as it is.

## 3. Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
| No PRD, ADR or FDD exists for an HLD that is not approved. | positive |
| No ticket exists before the whole chain is approved with no open question. | positive |
| Even small work needs an HLD and a human approval before anything derives from it. | neutral |
| While an HLD is reopened, what already derives from it stays as it is until the HLD is approved again. | neutral |
| A `deprecated` artifact left in a chain blocks tickets for that HLD. | neutral |

## 4. Diagrams

### C4: Level Affected by the Decision

- N/A: the decision orders artifacts; it changes no container.

### Other Diagrams

```mermaid
flowchart LR
    H[HLD draft] -->|human answers Approve, no open question| HA[HLD approved]
    HA --> P[PRD]
    HA --> A[ADR]
    P -->|PRD approved| F[FDD]
    HA -. whole chain approved, no open question .-> T[Tickets]
    HA -->|human answers Reopen| H
```

## 5. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
