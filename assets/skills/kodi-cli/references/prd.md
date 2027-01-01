# PRD — Product Requirements Document

WHAT is built, for whom, and WHY. No stack, no schema, no component, no file path.

## Types

The type is required, decides the sections, and never changes after creation. To change
it, discard the draft and create a new PRD.

| `type` | Use for | Sections it adds to the common ones |
|---|---|---|
| `feature` | One user-facing feature | User Stories and Acceptance Criteria; User Experience |
| `module` | A module with several capabilities | Module Capabilities; Module Boundaries and Interfaces |
| `epic` | A large body of work delivered in phases | Epic Breakdown; Release Plan |
| `product` | A whole product or product line | Product Vision; Target Market; Competitive Landscape; Key Features |
| `enhancement` | An improvement to something that exists | Current State; Proposed Changes; Impact on Existing Users |
| `integration` | A connection to an external system | External System; Integration Flows; Authentication and Security; Error Handling and Limits |
| `general` | Anything that fits none of the above | None |

**Common sections:** Overview, Problem Statement, Goals and Non-Goals, Users and Use
Cases, Requirements, Success Metrics, Dependencies, Assumptions and Constraints, Risks,
Milestones, Diagrams, Open Questions.

## Create

```bash
kodi spec new prd --type feature --name "Channel opt-in" --from HLD-0001
kodi spec new prd --type feature --name "Quiet hours" --from PRD-0003 --adr ADR-0007
```

- `--from` is required: an `approved` HLD, or a parent PRD (a feature of an epic).
- `--adr` (repeatable) lists the ADRs that bind this PRD.
- The file lands in `prds/` of the HLD's folder, in `draft`.

## Fill

- **Requirements** are atomic and testable. IDs `FR-NN` (functional) and `NFR-NN`
  (non-functional), each with a priority: `Must`, `Should` or `Could`.
- **User stories** (`feature` only) use `US-NN`; each needs at least one acceptance
  criterion in Given / When / Then.
- **Success Metrics** need a baseline and a target.
- **Diagrams** are optional: C4 Level 1 (`C4Context`), plus any Mermaid.
- A PRD may raise open questions when it is created. They must be resolved before it
  leaves `draft`.

## When a topic outgrows the PRD

If a requirement needs step-by-step behaviour, business rules, field validations or
error handling, do not write it in the PRD. Create an FDD of the fitting type from this
PRD. See `references/fdd.md`.

## Status

```bash
kodi spec lint PRD-0003 --fix
kodi spec set-status PRD-0003 review
```

Approval is the human's, by answering the PRD's approval question, and needs every ADR
in `related_adrs` to be in force.

## Change one in force

Create the new PRD, then name what it does to the old one:

```bash
kodi spec supersede PRD-0003 --by PRD-0009   # PRD-0009 replaces it
kodi spec amend PRD-0003 --by PRD-0009       # or corrects it, and both stay in force
```

PRD-0003 keeps its status until the human approves PRD-0009; then it becomes `superseded` or
`amended`. One that stopped being true, with nothing in its place, is deprecated. See
`references/lifecycle.md`, "Change a document in force".

A correction holds only what it corrects: every other section says `N/A` and why.
