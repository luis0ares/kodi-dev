---
id: ADR-0004
slug: code-never-references-an-artifact
name: Code never references an artifact
artifact: adr
type: lightweight
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 19:22 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0001
superseded_by:
---

# Code never references an artifact

## Skeleton

1. **Context** — Artifact references in code; enforced by reviewer judgement only.
2. **Decision** — No artifact reference in code; comments describe the code.
3. **Consequences** — The reviewer removes references; no hook catches them.
4. **Diagrams** — N/A: no container changes.
5. **Open Questions** — None.

## 1. Context

- kodi produces artifacts (HLD, PRD, FDD, ADR) and tickets alongside the code it builds.
- The rule holds across every command: code never references an artifact, no HLD, PRD, FDD, ADR or ticket, no ID, no document path, in comments, names or messages.
- Comments say what the function or class does, briefly.
- No hook and no CLI check enforces this rule. It stays judgement: the `reviewer` removes what it finds.
- The `reviewer` checks each ticket's diff and removes a comment that references an artifact (`assets/agents/build/reviewer.md`, section 6).

## 2. Decision

- We will write no reference to an artifact in code: no HLD, PRD, FDD, ADR or ticket, no ID, no document path, in comments, names or messages.
- We will keep each comment to what the function or class does, briefly.
- We will have the `reviewer` remove every artifact reference it finds in a ticket's diff.

## 3. Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
| Comments describe the code itself, briefly. | neutral |
| No hook or CLI check catches a reference; the rule rests on the `reviewer`'s judgement. | neutral |

## 4. Diagrams

- N/A: the decision changes no container or component; it binds the content of code and comments.

## 5. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
