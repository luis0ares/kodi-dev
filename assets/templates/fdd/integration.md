---
id: FDD-0000                                # FDD-NNNN, sequential, never reused
slug: short-kebab-case-name                 # lowercase, hyphen-separated
name: Human-Readable Name of the Artifact
artifact: fdd                               # hld | prd | fdd | adr | ticket
type: integration                           # feature | module | integration | general
status: draft                               # draft | review | approved | amended | superseded | deprecated
author: John Doe <john.doe@user.com>        # Full Name <email>
created: 2026-12-27 14:30 (UTC-03:00)       # YYYY-MM-DD HH:MM (UTC±HH:MM), 24-hour clock
open_questions: 0                           # rows filled in the Open Questions section; kept in sync by the CLI
derived_from:                               # list of PRD IDs this one originates from
  - PRD-0000
  - PRD-0001
related_adrs:                               # list of ADR IDs that affect this artifact
  - ADR-0000
  - ADR-0001
superseded_by:                              # FDD-NNNN that replaces this one; written by the CLI. This FDD becomes superseded when that one is approved. Empty until a replacement is named
supersedes:                                 # list of FDD IDs this one replaces. The CLI writes this field and the ones below only when they hold something
  - FDD-0000
amended_by:                                 # list of FDD IDs that correct this one, which becomes amended when one of them is approved; read them together with it
  - FDD-0000
amends: FDD-0000                            # the one FDD this one corrects
deprecated_reason: Why it stopped being true # one line; only on a deprecated FDD
---

<!--
HOW TO FILL THIS TEMPLATE (Skeleton-of-Thought)

1. Prerequisite: this document can only be created from a PRD in force, whose
   status is "approved" or "amended". If the originating PRD is missing or not in
   force, stop.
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

1. **Overview** — 
2. **Scope** — 
3. **References** — 
4. **Actors** — 
5. **Functional Requirements** — 
6. **Integration Flows** — 
7. **Interface Specification** — 
8. **Data Mapping** — 
9. **Business Rules** — 
10. **Data Requirements** — 
11. **Error Handling** — 
12. **Non-Functional Requirements** — 
13. **Assumptions and Dependencies** — 
14. **Diagrams** — 
15. **Open Questions** — 

## 1. Overview

<!-- One short line per row: what is being designed and its purpose. -->

| Item | Description |
|---|---|
| What |  |
| Purpose |  |

## 2. Scope

<!-- What this design covers and what it does not. -->

### In Scope

- 

### Out of Scope

- 

## 3. References

<!-- External documents and other artifacts worth reading. Artifacts already listed in the metadata (derived_from, related_adrs) need not be repeated. -->

| Reference | Description |
|---|---|
|  |  |

## 4. Actors

<!-- Users, roles and external systems that interact with the functionality. -->

| Actor | Type (user / system) | Description |
|---|---|---|
|  |  |  |

## 5. Functional Requirements

<!-- What the system must do. Atomic, testable, with stable IDs. Trace to the source PRD requirement when one exists. -->

| ID | Requirement | Source |
|---|---|---|
| FR-01 |  |  |

## 6. Integration Flows

<!-- Each flow between the systems: what triggers it, its direction, and how often it runs. Then one step table per flow. -->

| Flow | Trigger | Source | Target | Frequency |
|---|---|---|---|---|
|  |  |  |  |  |

### {flow name}

| Step | System | Action |
|---|---|---|
| 1 |  |  |

## 7. Interface Specification

<!-- The operations or messages exchanged: endpoint or channel, format, and authentication. -->

| Operation | Endpoint / Channel | Method / Protocol | Format | Authentication |
|---|---|---|---|---|
|  |  |  |  |  |

## 8. Data Mapping

<!-- Field-by-field mapping between source and target, with transformations. -->

| Source field | Target field | Transformation | Required |
|---|---|---|---|
|  |  |  |  |

## 9. Business Rules

<!-- Rules, validations and calculations the functionality must enforce. -->

| ID | Rule |
|---|---|
| BR-01 |  |

## 10. Data Requirements

<!-- Entities and fields involved, with their validations. -->

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
|  |  |  |  |  |

## 11. Error Handling

<!-- Error conditions and how the system responds to each, including messages shown. -->

| Condition | System response | Message |
|---|---|---|
|  |  |  |

## 12. Non-Functional Requirements

<!-- Performance, security, accessibility, availability, compliance. -->

| ID | Category | Requirement |
|---|---|---|
| NFR-01 |  |  |

## 13. Assumptions and Dependencies

<!-- Assumptions are believed true but unverified. Dependencies are things this design relies on. -->

### Assumptions

- 

### Dependencies

| Dependency | Owner |
|---|---|
|  |  |

## 14. Diagrams

<!-- Optional. Keep only the diagrams that help; delete the unused blocks, or write "N/A" if there are none. All diagrams are written in Mermaid. The C4 level for this artifact is: Component. -->

### C4: Component (Level 3)

<!-- The components inside one container, their responsibilities and interactions. -->

```mermaid
C4Component
    title Component diagram for {container}
    Container_Boundary(container, "Container") {
        Component(a, "Component A", "Technology", "Description")
        Component(b, "Component B", "Technology", "Description")
    }
    Rel(a, b, "Uses")
```

### Other Diagrams

<!-- Any other Mermaid diagram: flowchart, sequenceDiagram, stateDiagram-v2, erDiagram. One block per diagram, each under its own heading. -->

```mermaid
flowchart LR
    A[Start] --> B[End]
```

## 15. Open Questions

<!-- Unresolved points. Anything unknown elsewhere in this document belongs here. -->

| # | Question | Owner | Due |
|---|---|---|---|
| 1 |  |  |  |
