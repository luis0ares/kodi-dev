---
id: PRD-0000                                # PRD-NNNN, sequential, never reused
slug: short-kebab-case-name                 # lowercase, hyphen-separated
name: Human-Readable Name of the Artifact
artifact: prd                               # hld | prd | fdd | adr | ticket
type: enhancement                           # feature | module | epic | product | enhancement | integration | general
status: draft                               # draft | review | approved | amended | superseded | deprecated
author: John Doe <john.doe@user.com>        # Full Name <email>
created: 2026-12-27 14:30 (UTC-03:00)       # YYYY-MM-DD HH:MM (UTC±HH:MM), 24-hour clock
open_questions: 0                           # rows filled in the Open Questions section; kept in sync by the CLI
derived_from:                               # list of artifact IDs this one originates from
  - HLD-0000
  - HLD-0001
related_adrs:                               # list of ADR IDs that affect this artifact
  - ADR-0000
  - ADR-0001
superseded_by:                              # PRD-NNNN that replaces this one; written by the CLI. This PRD becomes superseded when that one is approved. Empty until a replacement is named
supersedes:                                 # list of PRD IDs this one replaces. The CLI writes this field and the ones below only when they hold something
  - PRD-0000
amended_by:                                 # list of PRD IDs that correct this one, which becomes amended when one of them is approved; read them together with it
  - PRD-0000
amends: PRD-0000                            # the one PRD this one corrects
deprecated_reason: Why it stopped being true # one line; only on a deprecated PRD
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

1. **Overview** — 
2. **Problem Statement** — 
3. **Goals and Non-Goals** — 
4. **Users and Use Cases** — 
5. **Current State** — 
6. **Proposed Changes** — 
7. **Impact on Existing Users** — 
8. **Requirements** — 
9. **Success Metrics** — 
10. **Dependencies** — 
11. **Assumptions and Constraints** — 
12. **Risks** — 
13. **Milestones** — 
14. **Diagrams** — 
15. **Open Questions** — 

## 1. Overview

<!-- One short line per row: what this is, who it is for, and why it matters now. -->

| Item | Description |
|---|---|
| What |  |
| For whom |  |
| Why now |  |

## 2. Problem Statement

<!-- The problem or opportunity, who has it, and the evidence. Describe the problem, not the solution. -->

- **Problem:** 
- **Who is affected:** 
- **Impact of not solving it:** 

### Evidence

| Evidence | Source (data, research, feedback) |
|---|---|
|  |  |

## 3. Goals and Non-Goals

<!-- Goals are outcomes, not features. Non-goals are things explicitly out of scope. -->

### Goals

| ID | Goal |
|---|---|
| G-01 |  |

### Non-Goals

- 

## 4. Users and Use Cases

<!-- Who uses this and what they need to accomplish. -->

| User / Persona | Need | Use case |
|---|---|---|
|  |  |  |

## 5. Current State

<!-- How the existing functionality works today and where it falls short. -->

### How It Works Today

- 

### Limitations

| Limitation | Who is affected | Evidence |
|---|---|---|
|  |  |  |

## 6. Proposed Changes

<!-- What changes, compared against current behavior. -->

| Area | Current behavior | Proposed behavior |
|---|---|---|
|  |  |  |

## 7. Impact on Existing Users

<!-- What existing users will notice and what is needed to move them over. -->

| Aspect | Details |
|---|---|
| Backward compatibility |  |
| Migration |  |
| Communication |  |

## 8. Requirements

<!-- Each requirement is atomic, testable and has a stable ID. Priority: Must | Should | Could. -->

### Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 |  |  |

### Non-Functional Requirements

<!-- Performance, security, accessibility, compliance, availability. -->

| ID | Category | Requirement | Priority |
|---|---|---|---|
| NFR-01 |  |  |  |

## 9. Success Metrics

<!-- How we will know the goals were met. Each metric needs a baseline and a target. -->

| Metric | Baseline | Target | How it is measured |
|---|---|---|---|
|  |  |  |  |

## 10. Dependencies

<!-- Teams, systems, services or other artifacts this depends on. Cite artifact IDs when they exist. -->

| Dependency | Type | Owner | Status |
|---|---|---|---|
|  |  |  |  |

## 11. Assumptions and Constraints

<!-- Assumptions are believed true but unverified. Constraints are fixed limits. Constraint type: budget | time | technical | legal. -->

### Assumptions

- 

### Constraints

| Constraint | Type |
|---|---|
|  |  |

## 12. Risks

<!-- What could go wrong and how it will be handled. Likelihood and impact: Low | Medium | High. -->

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
|  |  |  |  |

## 13. Milestones

<!-- Key deliverables and target dates. -->

| Milestone | Deliverable | Target date |
|---|---|---|
|  |  |  |

## 14. Diagrams

<!-- Optional. Keep only the diagrams that help; delete the unused blocks, or write "N/A" if there are none. All diagrams are written in Mermaid. The C4 level for this artifact is: System Context. -->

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
