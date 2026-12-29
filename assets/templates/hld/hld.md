---
id: HLD-0000                                # HLD-NNNN, sequential, never reused
slug: short-kebab-case-name                 # lowercase, hyphen-separated
name: Human-Readable Name of the Artifact
artifact: hld                               # hld | prd | fdd | adr | ticket
type: feature                               # feature | module
status: draft                               # draft | approved
author: John Doe <john.doe@user.com>        # Full Name <email>
created: 2026-12-27 14:30 (UTC-03:00)       # YYYY-MM-DD HH:MM (UTC±HH:MM), 24-hour clock
open_questions: 0                           # rows filled in the Open Questions section; kept in sync by the CLI
---

<!--
HOW TO FILL THIS TEMPLATE (Skeleton-of-Thought)

1. This is the base document: PRDs, ADRs and FDDs are derived from it, and none
   of them may be created until this HLD has status "approved".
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
2. **Background and Problem** — 
3. **Goals and Non-Goals** — 
4. **Proposed Solution** — 
5. **High-Level Architecture** — 
6. **External Dependencies and Integrations** — 
7. **Key Decisions** — 
8. **Non-Functional Considerations** — 
9. **Assumptions and Constraints** — 
10. **Risks** — 
11. **Derived Artifacts** — 
12. **Diagrams** — 
13. **Open Questions** — 

## 1. Overview

<!-- One short line per row: what the feature or module is, who it is for, and why it is needed. -->

| Item | Description |
|---|---|
| What |  |
| For whom |  |
| Why |  |

## 2. Background and Problem

<!-- The current situation and the problem or opportunity that motivates this work. One fact per bullet. -->

- 

## 3. Goals and Non-Goals

<!-- Goals are outcomes, not features. Non-goals are things explicitly out of scope. -->

### Goals

| ID | Goal |
|---|---|
| G-01 |  |

### Non-Goals

- 

## 4. Proposed Solution

<!-- The solution at a high level: the main capabilities it delivers. No implementation detail; that belongs in the PRDs and FDDs. -->

| Capability | Description |
|---|---|
|  |  |

## 5. High-Level Architecture

<!-- The main components and how they relate. The diagrams themselves go in the Diagrams section. -->

### Components

| Component | Responsibility | New or existing |
|---|---|---|
|  |  |  |

### Interactions

| From | To | What is exchanged |
|---|---|---|
|  |  |  |

## 6. External Dependencies and Integrations

<!-- Systems, services and teams outside this feature or module that it relies on. -->

| Dependency | Type (system / service / team) | Purpose |
|---|---|---|
|  |  |  |

## 7. Key Decisions

<!-- Significant decisions to be made or already made. Each one that needs a record becomes an ADR. -->

| Decision | Options | Needs ADR (yes / no) |
|---|---|---|
|  |  |  |

## 8. Non-Functional Considerations

<!-- High-level quality concerns: performance, security, scalability, availability, compliance. -->

| Category | Consideration |
|---|---|
|  |  |

## 9. Assumptions and Constraints

<!-- Assumptions are believed true but unverified. Constraints are fixed limits. Constraint type: budget | time | technical | legal. -->

### Assumptions

- 

### Constraints

| Constraint | Type |
|---|---|
|  |  |

## 10. Risks

<!-- What could go wrong and how it will be handled. Likelihood and impact: Low | Medium | High. -->

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
|  |  |  |  |

## 11. Derived Artifacts

<!-- The PRDs, ADRs and FDDs expected to originate from this HLD. They can only be created after this HLD is approved; fill in each ID once the artifact exists. -->

| Artifact (prd / adr / fdd) | Type | Name | ID |
|---|---|---|---|
|  |  |  |  |

## 12. Diagrams

<!-- Optional. Keep only the diagrams that help; delete the unused blocks, or write "N/A" if there are none. All diagrams are written in Mermaid. The C4 level for this artifact is: System Context and Container. -->

### C4: System Context (Level 1)

<!-- The system as a single box, with the people who use it and the external systems it talks to. -->

```mermaid
C4Context
    title System Context for {system}
    Person(user, "User", "Description")
    System(system, "System", "Description")
    System_Ext(external, "External System", "Description")
    Rel(user, system, "Uses")
    Rel(system, external, "Calls")
```

### C4: Container (Level 2)

<!-- The applications and data stores that make up the system, and how they communicate. -->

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

## 13. Open Questions

<!-- Unresolved points. Anything unknown elsewhere in this document belongs here. -->

| # | Question | Owner | Due |
|---|---|---|---|
| 1 |  |  |  |
