---
id: ADR-0000                                # ADR-NNNN, sequential, never reused
slug: short-kebab-case-name                 # lowercase, hyphen-separated
name: Human-Readable Name of the Artifact
artifact: adr                               # hld | prd | fdd | adr | ticket
type: full                                  # full | lightweight
status: draft                               # draft | review | approved | amended | superseded | deprecated
author: John Doe <john.doe@user.com>        # Full Name <email>
created: 2026-12-27 14:30 (UTC-03:00)       # YYYY-MM-DD HH:MM (UTC±HH:MM), 24-hour clock
open_questions: 0                           # rows filled in the Open Questions section; kept in sync by the CLI
derived_from:                               # list of artifact IDs this one originates from
  - HLD-0000
  - HLD-0001
superseded_by:                              # ADR-NNNN that replaces this one; written by the CLI. This ADR becomes superseded when that one is approved. Empty until a replacement is named
supersedes:                                 # list of ADR IDs this one replaces. The CLI writes this field and the ones below only when they hold something
  - ADR-0000
amended_by:                                 # list of ADR IDs that correct this one, which becomes amended when one of them is approved; read them together with it
  - ADR-0000
amends: ADR-0000                            # the one ADR this one corrects
deprecated_reason: Why it stopped being true # one line; only on a deprecated ADR
---

<!--
HOW TO FILL THIS TEMPLATE (Skeleton-of-Thought)

1. Prerequisite: this document can only be created from an HLD whose status is
   "approved". If the originating HLD is missing or still "draft", stop.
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

1. **Context and Problem Statement** — 
2. **Decision Drivers** — 
3. **Considered Options** — 
4. **Decision Outcome** — 
5. **Pros and Cons of the Options** — 
6. **More Information** — 
7. **Diagrams** — 
8. **Open Questions** — 

## 1. Context and Problem Statement

<!-- The situation that makes this decision necessary (one fact per bullet), ending with the question to be answered. -->

- 
- **Question to answer:** 

## 2. Decision Drivers

<!-- The forces and concerns that weigh on the decision (quality attributes, constraints, deadlines). -->

- 

## 3. Considered Options

<!-- Only the list of options here. Their analysis goes in "Pros and Cons of the Options". -->

| # | Option | Summary |
|---|---|---|
| 1 |  |  |

## 4. Decision Outcome

<!-- The chosen option and the justification, tied back to the decision drivers. -->

- **Chosen option:** 
- **Justification:** 

### Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
|  |  |

### Confirmation

<!-- How compliance with this decision will be verified (review, test, automated check). -->

- 

## 5. Pros and Cons of the Options

<!-- One block per considered option, in the same order as the list. -->

### {option 1}

| Argument | Type (good / neutral / bad) |
|---|---|
|  |  |

## 6. More Information

<!-- Related ADRs (including any ADR this one replaces or is replaced by), evidence and links, and when this decision should be revisited. -->

| Reference | Type (related artifact / evidence / link) | Description |
|---|---|---|
|  |  |  |

- **Revisit when:** 

## 7. Diagrams

<!-- Optional. Keep only the diagrams that help; delete the unused blocks, or write "N/A" if there are none. All diagrams are written in Mermaid. The C4 level for this artifact is: the one the decision affects. -->

### C4: Level Affected by the Decision

<!-- Use the C4 level the decision changes: C4Context (Level 1), C4Container (Level 2) or C4Component (Level 3). Rename this heading to match. -->

```mermaid
C4Container
    title Container diagram for {system}
    Person(user, "User", "Description")
    System_Boundary(system, "System") {
        Container(app, "Application", "Technology", "Description")
        ContainerDb(db, "Database", "Technology", "Description")
    }
    System_Ext(external, "External System", "Description")
    Rel(user, app, "Uses")
    Rel(app, db, "Reads and writes")
    Rel(app, external, "Calls")
```

### Other Diagrams

<!-- Any other Mermaid diagram: flowchart, sequenceDiagram, stateDiagram-v2, erDiagram. One block per diagram, each under its own heading. -->

```mermaid
flowchart LR
    A[Start] --> B[End]
```

## 8. Open Questions

<!-- Unresolved points. Anything unknown elsewhere in this document belongs here. -->

| # | Question | Owner | Due |
|---|---|---|---|
| 1 |  |  |  |
