---
id: TASK-0000                               # TASK-NNNN, sequential, never reused
slug: short-kebab-case-name                 # lowercase, hyphen-separated
name: Human-Readable Name of the Artifact
artifact: ticket                            # hld | prd | fdd | adr | ticket
type: task                                  # task
status: Pending                             # Pending | In progress | To review | Done. Local provider only: with Azure DevOps this field is omitted and Boards holds the status
author: John Doe <john.doe@user.com>        # Full Name <email>
created: 2026-12-27 14:30 (UTC-03:00)       # YYYY-MM-DD HH:MM (UTC±HH:MM), 24-hour clock
open_questions: 0                           # rows filled in the Open Questions section; kept in sync by the CLI
derived_from:                               # list of artifact IDs this one originates from
  - FDD-0000
  - FDD-0001
related_adrs:                               # list of ADR IDs that affect this artifact
  - ADR-0000
  - ADR-0001
depends_on:                                 # list of ticket IDs that must be done first; [] when none
  - TASK-0000
  - TASK-0001
azure:                                      # what only Azure DevOps knows; written by the CLI. With the local provider the block exists only once a pull request is recorded
  work_item: 1196                           # the issue on Boards that mirrors this ticket. Azure DevOps boards only
  pr: 42                                    # the pull request that hands the ticket off; absent until there is one
---

<!--
HOW TO FILL THIS TEMPLATE (Skeleton-of-Thought)

1. Prefer sub tasks over new tickets. Split work inside this ticket; create a
   separate ticket (linked with depends_on) only when a sub task is big enough
   to stand on its own.
2. Metadata: fill every field in the YAML block above. Do not add or remove fields.
3. Skeleton: in the "Skeleton" section, write ONE short line (10 words or fewer)
   per section stating its main point. Do not expand anything yet.
4. Expand: fill each numbered section, guided by its skeleton line.
   Sections are independent and can be expanded in any order.
5. Write in bullet points and tables, not paragraphs: one idea per bullet,
   one item per table row. Add rows and bullets as needed; keep the columns.
6. Keep every section and its number. If a section does not apply, write
   "N/A" and the reason in one bullet.
7. Do not invent facts. Mark anything unknown as "TBD" and, when the template
   has an "Open Questions" section, list it there.
8. Every comment in this file is context for template authors only. The CLI
   strips all of them when it creates an artifact from this template.
-->

# {name}

## Skeleton

<!-- One short line per section. Write this first, expand later. -->

1. **Description** — 
2. **Scope** — 
3. **Acceptance Criteria** — 
4. **Sub Tasks** — 
5. **Technical Notes** — 
6. **Diagrams** — 
7. **Open Questions** — 

## 1. Description

<!-- One short line per row: what must be done and why. -->

| Item | Description |
|---|---|
| What |  |
| Why |  |

## 2. Scope

<!-- What this ticket covers and what it does not. -->

### In Scope

- 

### Out of Scope

- 

## 3. Acceptance Criteria

<!-- Verifiable conditions for the whole ticket to be considered done. -->

| # | Criterion |
|---|---|
| 1 |  |

## 4. Sub Tasks

<!-- The steps of work inside this ticket, in execution order. Status: todo | in progress | done | promoted to TASK-NNNN (local provider only: with Azure DevOps the Status column gives way to a Work item column that names the child work item on Boards, which holds the sub task's status). Add sub tasks here instead of opening new tickets. Promote a sub task to its own ticket only when it is big enough to stand on its own (it needs its own acceptance criteria and sub tasks); the ticket that needs the other one finished first lists it in depends_on. -->

| ID | Sub task | Status | Notes |
|---|---|---|---|
| ST-01 |  |  |  |

## 5. Technical Notes

<!-- Implementation hints: files, components, APIs or constraints worth knowing before starting. -->

- 

## 6. Diagrams

<!-- Optional. Keep only the diagrams that help; delete the unused blocks, or write "N/A" if there are none. All diagrams are written in Mermaid. The C4 level for this artifact is: Code. -->

### C4: Code (Level 4)

<!-- How one component is implemented: classes, interfaces and their relationships. -->

```mermaid
classDiagram
    class ClassA {
        +attribute: Type
        +method() ReturnType
    }
    class ClassB
    ClassA --> ClassB : uses
```

### Other Diagrams

<!-- Any other Mermaid diagram: flowchart, sequenceDiagram, stateDiagram-v2, erDiagram. One block per diagram, each under its own heading. -->

```mermaid
flowchart LR
    A[Start] --> B[End]
```

## 7. Open Questions

<!-- Unresolved points. Anything unknown elsewhere in this document belongs here. -->

| # | Question | Owner | Due |
|---|---|---|---|
| 1 |  |  |  |
