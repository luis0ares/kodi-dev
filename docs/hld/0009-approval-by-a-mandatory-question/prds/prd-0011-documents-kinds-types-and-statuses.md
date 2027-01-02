---
id: PRD-0011
slug: documents-kinds-types-and-statuses
name: "Documents: kinds, types and statuses"
artifact: prd
type: module
status: superseded
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 23:38 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0009
related_adrs:
  - ADR-0015
  - ADR-0005
  - ADR-0016
superseded_by: PRD-0018
supersedes:
  - PRD-0002
---

# Documents: kinds, types and statuses

## Skeleton

1. **Overview** — Document kinds, types, statuses and the spec commands.
2. **Problem Statement** — N/A: no problem recorded beyond HLD-0003's stated reason.
3. **Goals and Non-Goals** — One question per kind; CLI creates; human approves.
4. **Users and Use Cases** — Agents create and fill; the human approves.
5. **Module Capabilities** — Document kinds and the `kodi spec` subcommands, one row each.
6. **Module Boundaries and Interfaces** — Owns document files; consumes configuration and git; serves tickets.
7. **Requirements** — Kinds, types, statuses and commands as present-tense facts.
8. **Success Metrics** — N/A: no metric is recorded.
9. **Dependencies** — HLD-0002 configuration, git, PRD-0010, ADR-0015, ADR-0005, ADR-0016.
10. **Assumptions and Constraints** — Agents use `kodi spec`; types fixed; archive folder ignored.
11. **Risks** — Hand-edited front matter; deprecated artifact left in a chain.
12. **Milestones** — N/A: the module is built.
13. **Diagrams** — System context and how the document kinds derive.
14. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The documents kodi keeps (HLD, PRD, FDD, ADR): the question each kind answers, its types and its statuses, and the `kodi spec` commands that create, query, lint, link and move them. |
| For whom | The agents that create and fill documents, and the human who approves them. |
| Why now | Replaces PRD-0002 (HLD-0009): the human now approves by answering a mandatory question (PRD-0010); the rest of the module is as built (kodi-dev 2.0.0). |

## 2. Problem Statement

- **Problem:** N/A: no problem is recorded beyond the reason HLD-0003 gives: the CLI creates every artifact, so numbering, front matter and the derivation gates stay deterministic and an agent only fills the body.
- **Who is affected:** the agents that create and fill documents, and the human who approves them.
- **Impact of not solving it:** N/A: the module is built; no impact is recorded.

### Evidence

| Evidence | Source (data, research, feedback) |
|---|---|
| The CLI creates every artifact and owns its front matter | ADR-0005 |
| PRD-0002 names the approval path this replacement rewrites | HLD-0009 §2 |

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | Each kind of document answers one question, and each document has a type that decides its sections. |
| G-02 | The CLI creates every document: file, number, front matter and the skeleton of its type; an agent only fills the body (ADR-0005). |
| G-03 | Everything starts from an HLD, however small the work: nothing derives from it until a human approves it (ADR-0016). |
| G-04 | An agent moves a document from `draft` to `review`; only a human sets `approved`, by answering the mandatory approval question (ADR-0015). |
| G-05 | An approved PRD, FDD or ADR is replaced, never edited into another: it becomes `deprecated` when its replacement is approved. |

### Non-Goals

- The detailed behaviour of the creation gate, the status moves and their preconditions, supersede and readiness is out: it belongs to the FDD "Document lifecycle" that derives from this PRD (replacement of FDD-0001).
- The approval question, the approval token and their guards are out: PRD-0010 holds them.
- Ticket creation, ticket statuses and board sync are out: they belong to the "Tickets and board providers" HLD.
- Where the `hld` folder lives is out: it belongs to HLD-0002.
- Template internals (scaffold, render, parse) are out: they are code-only.

## 4. Users and Use Cases

| User / Persona | Need | Use case |
|---|---|---|
| Agent | Start a document of the right kind and type | Runs `kodi spec new` with a kind, a type, a name and the artifact it derives from; gets a file in `draft` and fills its body. |
| Agent | Know what exists | Runs `kodi spec next-id`, `kodi spec list` or `kodi spec get`. |
| Agent | Hand a clean document to the human | Runs `kodi spec lint`, then `kodi spec set-status <ID> review`. |
| Agent | Keep links and an HLD's Derived Artifacts table in step | Runs `kodi spec link` and `kodi spec index`. |
| Agent | Replace an approved PRD, FDD or ADR | Creates the replacement, then runs `kodi spec supersede <old> --by <new>`. |
| Human | Approve a document, or reopen an HLD | Answers the mandatory approval question; on Approve the session runs `kodi spec set-status <ID> approved` (PRD-0010; ADR-0015). |
| Session | Know whether tickets can be created from an HLD | Runs `kodi spec ready <HLD>`. |
| Session | Give a builder only what a ticket needs | Runs `kodi spec context <TASK>`. |

## 5. Module Capabilities

| Capability | Description | Priority |
|---|---|---|
| Document kinds | Four kinds of document, each answering one question: HLD, PRD, FDD and ADR. | Must |
| Types | Each document has a type, chosen at creation, that decides its sections. | Must |
| Statuses | An HLD is `draft` or `approved`; a PRD, FDD or ADR is `draft`, `review`, `approved` or `deprecated`. | Must |
| Creation | `kodi spec new` creates a document of a kind and type, in `draft`, behind the creation gate of its kind (ADR-0005, ADR-0016). | Must |
| Query | `kodi spec next-id`, `kodi spec list` and `kodi spec get`. | Must |
| Lint | `kodi spec lint` checks a document against its type and the rules of its status; `--fix` rewrites only what the CLI owns. | Must |
| Links and index | `kodi spec link` adds or removes a link; `kodi spec index` rewrites an HLD's Derived Artifacts table from the links. | Must |
| Status moves | `kodi spec set-status` allows only the moves a kind has. | Must |
| Supersede | `kodi spec supersede` names the replacement of an approved PRD, FDD or ADR. | Must |
| Readiness | `kodi spec ready` tells whether an HLD and everything derived from it is approved with no open question. | Must |
| Ticket context | `kodi spec context` gives a ticket and only what it cites of other artifacts. | Must |

## 6. Module Boundaries and Interfaces

### Responsibilities

- Owns every HLD, PRD, FDD and ADR file: its number, its front matter, the skeleton of its type and its status.
- Owns the links between documents and the Derived Artifacts table of each HLD.
- Does not own ticket statuses or the board: they belong to the "Tickets and board providers" HLD.
- Does not decide where the `hld` folder lives: HLD-0002 does.
- Does not own the approval question or the approval token: PRD-0010 does.

### Interfaces

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| Agents | provides | A new document's ID and file, from a kind, a type, a name and what it derives from; lint findings; `draft → review` |
| Human | provides | `approved`, and reopening an HLD, decided by the human's answer to the mandatory approval question (PRD-0010) |
| Approval by a mandatory question (PRD-0010) | consumes | The approval token an approval or a reopen needs |
| Project configuration (HLD-0002) | consumes | `paths.hld`, the root of the HLD folders |
| git | consumes | The author written into the front matter, and the approver on approval, from `git config` |
| Tickets and board providers | provides | The readiness of an HLD's chain before a ticket is created; a ticket's context |

## 7. Requirements

### Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | The spec engine handles four kinds of document: `hld`, `prd`, `fdd` and `adr`; tickets are a fifth kind, handled by the "Tickets and board providers" HLD (`src/spec/store.ts`, line 17). | Must |
| FR-02 | An HLD answers what it is, at a high level, and what derives from it; its types are `feature` and `module`; its statuses are `draft` and `approved` (`src/spec/lint.ts`, `src/spec/lifecycle.ts`). | Must |
| FR-03 | A PRD answers what is built, for whom and why; its types are `feature`, `module`, `epic`, `product`, `enhancement`, `integration` and `general`; its statuses are `draft`, `review`, `approved` and `deprecated` (`src/spec/lint.ts`, `src/spec/lifecycle.ts`). | Must |
| FR-04 | An FDD answers how it behaves, and always derives from a PRD; its types are `feature`, `module`, `integration` and `general`; its statuses are `draft`, `review`, `approved` and `deprecated` (`src/spec/lint.ts`, `src/spec/lifecycle.ts`). | Must |
| FR-05 | An ADR answers why one technical decision was made; its types are `full` and `lightweight`; its statuses are `draft`, `review`, `approved` and `deprecated` (`src/spec/lint.ts`, `src/spec/lifecycle.ts`). | Must |
| FR-06 | A document's type decides its sections (`src/spec/lint.ts`). | Must |
| FR-07 | `kodi spec new` creates every document: the file from the template of its type, in `draft`, with the front matter filled by the CLI; an agent only fills the body (`src/spec/lifecycle.ts`, line 143; ADR-0005). | Must |
| FR-08 | `kodi spec new` creates a PRD, an ADR or an FDD only behind the creation gate of its kind (`src/spec/lifecycle.ts`, line 110; ADR-0016). | Must |
| FR-09 | `kodi spec next-id` prints the ID the next document of a kind would get, and creates nothing (`src/commands/spec.ts`, `src/spec/store.ts`, line 176). | Must |
| FR-10 | `kodi spec list` shows ID, type, status, open questions and name, filtered by kind and by status (`src/commands/spec.ts`). | Must |
| FR-11 | `kodi spec get` shows a document's path and front matter (`src/commands/spec.ts`). | Must |
| FR-12 | `kodi spec lint` checks a document against its type and the rules of its status; `--fix` also rewrites `open_questions` and an HLD's Derived Artifacts table (`src/spec/lint.ts`, lines 89 and 496). | Must |
| FR-13 | `kodi spec link` adds a link, such as `--adr`, or removes it with `--remove` (`src/commands/spec.ts`; `src/spec/lifecycle.ts`, line 335). | Must |
| FR-14 | `kodi spec index` rewrites an HLD's Derived Artifacts table from the links (`src/spec/chain.ts`, line 124). | Must |
| FR-15 | `kodi spec set-status` allows only the moves a kind has (`src/spec/lifecycle.ts`, line 255). | Must |
| FR-16 | An agent moves a document from `draft` to `review`; only a human sets `approved`, or reopens an HLD, by answering the mandatory approval question; the session then runs the command, and the approver and date are recorded on approval and cleared on reopen (PRD-0010; ADR-0015). | Must |
| FR-17 | `kodi spec supersede <old> --by <new>` names a replacement of the same kind for an approved PRD, FDD or ADR; the old one records it in `superseded_by` and becomes `deprecated` when the replacement is approved; `--cancel` withdraws a replacement that is not approved (`src/spec/lifecycle.ts`, lines 372-403). | Must |
| FR-18 | `kodi spec ready <HLD>` exits non-zero unless the HLD and everything derived from it is `approved` with no open question (`src/spec/lifecycle.ts`, line 429). | Must |
| FR-19 | `kodi spec context <TASK>` prints the ticket and only what it cites of other artifacts (`src/spec/context.ts`, line 71). | Must |

### Non-Functional Requirements

| ID | Category | Requirement | Priority |
|---|---|---|---|
| NFR-01 | Determinism | Numbering is global per kind and the CLI computes every number: there is one `ADR-0007` in a project, whatever HLD folder holds it (`src/spec/store.ts`, lines 168-176; ADR-0005). | Must |
| NFR-02 | Security | `approved`, and reopening an HLD, require a valid approval token minted from the human's answer to the mandatory approval question, so no habit of an agent reaches them (PRD-0010; ADR-0015). | Must |
| NFR-03 | Integrity | `kodi spec lint` rejects any front-matter shape the CLI did not write; `--fix` rewrites only what the CLI owns (`src/spec/lint.ts`, lines 121-129 and 496; ADR-0005). | Must |
| NFR-04 | Integrity | A document becomes `deprecated` only through the approval of its replacement (`src/spec/lifecycle.ts`). | Must |

## 8. Success Metrics

- N/A: no success metric is recorded; this PRD records the module as built, and PRD-0010 carries the metrics of the approval change.

## 9. Dependencies

| Dependency | Type | Owner | Status |
|---|---|---|---|
| Project configuration (HLD-0002) | artifact | kodi | Exists |
| git | system | External | In use |
| PRD-0010: approval by a mandatory question | artifact | kodi | Draft |
| ADR-0015: approval by a mandatory question | artifact | kodi | Draft |
| ADR-0005: one folder per HLD, global numbering, the CLI owns front matter | artifact | kodi | Exists |
| ADR-0016: everything derives from an approved HLD | artifact | kodi | Draft |

## 10. Assumptions and Constraints

### Assumptions

- Agents create and move documents only through `kodi spec`.

### Constraints

| Constraint | Type |
|---|---|
| A document's type cannot change after creation, as HLD-0003 states. | technical |
| `kodi spec supersede` takes a replacement of the same kind, for a PRD, FDD or ADR only. | technical |
| Nothing in the archive folder for 1.x artifacts is read, numbered or written. | technical |

## 11. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| An agent edits the front matter by hand | Medium | Medium | `kodi spec lint` rejects any other shape, and leaving `draft` needs a clean lint. |
| A deprecated artifact stays in a chain | Low | Medium | `kodi spec ready` fails, so no ticket is created from it. |

## 12. Milestones

- N/A: the module is built; the approval change ships with the milestones of PRD-0010.

## 13. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for the documents of the spec engine
    System_Ext(agent, "Agents", "Create, fill, lint and move documents")
    Person(human, "Human", "Approves documents by answering the approval question")
    System(spec, "Spec engine", "kodi spec")
    System_Ext(config, "Project configuration", "paths.hld")
    System_Ext(git, "git", "Author and approver from git config")
    System_Ext(tickets, "Tickets and board providers", "Create tickets")
    Rel(agent, spec, "Creates, lints, moves to review; runs the approval on Approve")
    Rel(human, agent, "Answers the approval question")
    Rel(spec, config, "Reads the HLD root")
    Rel(spec, git, "Reads the author and the approver")
    Rel(tickets, spec, "Asks readiness and context")
```

### Other Diagrams

```mermaid
flowchart LR
    HLD[HLD: what it is, what derives] --> PRD[PRD: what, for whom, why]
    HLD --> ADR[ADR: why one decision]
    PRD --> FDD[FDD: how it behaves]
    HLD -. whole chain approved .-> T[Tickets]
```

## 14. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
