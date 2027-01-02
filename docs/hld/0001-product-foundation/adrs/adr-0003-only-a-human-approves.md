---
id: ADR-0003
slug: only-a-human-approves
name: Only a human approves
artifact: adr
type: lightweight
status: superseded
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 19:22 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0001
superseded_by: ADR-0015
---

# Only a human approves

## Skeleton

1. **Context** — Agents move drafts to review; humans approve, behind two keys.
2. **Decision** — Only a human approves documents, ticket tables and Done.
3. **Consequences** — No single agent habit reaches a human-only step.
4. **Diagrams** — Who may move a document or ticket to which status.
5. **Open Questions** — None.

## 1. Context

- An agent moves a document from `draft` to `review`. Only a human sets `approved`, or moves a ticket to `Done`.
- A human-only step needs both `--human` and `KODI_HUMAN=1`, "so no single habit of an agent reaches" it (`src/human.ts`, `assertHuman`).
- The human-only steps are approving a document, reopening an HLD, and moving a ticket to `Done` (`src/human.ts`, lines 1-5).
- The human sets `KODI_HUMAN` in their own shell. The `SessionStart` hook never injects it, so an agent's session does not carry it (`src/human.ts`, lines 1-5).
- `kodi spec set-status … approved` refuses without `--human` and `KODI_HUMAN=1`. `kodi tickets set-status … Done` refuses the same way.
- An agent may name the replacement of an `approved` PRD, FDD or ADR with `kodi spec supersede`, which needs neither key. The old one records it in `superseded_by`, stays `approved`, and becomes `deprecated` only when the replacement is approved.
- The human also approves the ticket table. The session gives the human the command and never runs it.

## 2. Decision

- We will let only a human approve an HLD, a PRD, an FDD, an ADR, or a ticket table, and only a human move a ticket to `Done`.
- We will refuse approving a document, reopening an HLD, and moving a ticket to `Done` unless both `--human` and `KODI_HUMAN=1` are present.
- We will have the session give the human the command, and never run it.
- We will make a document `deprecated` only when the human approves its named replacement.

## 3. Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
| No single habit of an agent reaches a human-only step: it would need both the flag and the variable. | positive |
| The human sets `KODI_HUMAN=1` in their own shell for each human-only step. | neutral |
| An agent may still name a replacement for an approved document; that step needs neither key. | neutral |

## 4. Diagrams

### Other Diagrams

```mermaid
flowchart LR
    D[draft] -->|agent| R[review]
    R -->|agent| D
    R -->|human: --human and KODI_HUMAN=1| A[approved]
    A -->|human approves the named replacement| X[deprecated]
    TR[To review] -->|human: --human and KODI_HUMAN=1| DONE[Done]
```

## 5. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
