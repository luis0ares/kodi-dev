# FDD — Functional Design Document

HOW the system behaves for the user and the business: flows step by step, business
rules, validations, data, errors. It details one topic of a PRD.

## When to create one

Create an FDD when a PRD topic needs more detail than a PRD holds. A PRD whose
requirements are already buildable needs none.

**Every FDD derives from a PRD.** There is no FDD without one.

## Types

| `type` | Use for | Sections specific to the type |
|---|---|---|
| `feature` | The behaviour of one feature | Use Cases; User Interface |
| `module` | A module with several functions | Functional Decomposition; Process Flows; Interfaces with Other Modules; User Interface |
| `integration` | An exchange with an external system | Integration Flows; Interface Specification; Data Mapping |
| `general` | Anything that fits none of the above | Use Cases; User Interface |

**Common sections:** Overview, Scope, References, Actors, Functional Requirements,
Business Rules, Data Requirements, Error Handling, Non-Functional Requirements,
Assumptions and Dependencies, Diagrams, Open Questions.

## Create

```bash
kodi spec new fdd --type feature --name "Opt-in flow" --from PRD-0003
kodi spec new fdd --type integration --name "SMS gateway" --from PRD-0003 --adr ADR-0007
```

- `--from` is required and names PRDs only; each must be in force, `approved` or
  `amended`.
- The file lands in `fdds/` of the HLD's folder, in `draft`.

## Fill

- **Functional Requirements** use `FR-NN`. Put the PRD requirement each one comes from in
  the Source column, as `PRD-0003#FR-02`.
- **Business Rules** use `BR-NN`; **Non-Functional Requirements** use `NFR-NN`.
- **Use Cases** use `UC-NN`. Each main-flow step pairs an actor action with the system
  response. Alternative and exception flows use `AF-NN` and name the step they leave
  from.
- **Data Requirements** list every field with type, required or not, and validation.
- **Error Handling** gives the condition, the system response and the message shown.
- **Diagrams** are optional: C4 Level 3 (`C4Component`), plus flowcharts, sequence and
  state diagrams.

## Status

```bash
kodi spec lint FDD-0002 --fix
kodi spec set-status FDD-0002 review
```

Approval is the human's, by answering the FDD's approval question, and needs every PRD
in `derived_from` and every ADR in `related_adrs` to be in force.

## Change one in force

Create the new FDD, then name what it does to the old one:

```bash
kodi spec supersede FDD-0003 --by FDD-0009   # FDD-0009 replaces it
kodi spec amend FDD-0003 --by FDD-0009       # or corrects it, and both stay in force
```

FDD-0003 keeps its status until the human approves FDD-0009; then it becomes `superseded` or
`amended`. One that stopped being true, with nothing in its place, is deprecated. See
`references/lifecycle.md`, "Change a document in force".

A correction holds only what it corrects: every other section says `N/A` and why.
