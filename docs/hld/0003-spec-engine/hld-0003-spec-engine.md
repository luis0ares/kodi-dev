---
id: HLD-0003
slug: spec-engine
name: Spec engine
artifact: hld
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 19:29 (UTC-03:00)
open_questions: 0
---

# Spec engine

## Skeleton

1. **Overview** — `kodi spec`: create, link, lint and move every document.
2. **Background and Problem** — As built: kinds, types, statuses, layout, gates, supersede, ready.
3. **Goals and Non-Goals** — CLI owns files and front matter; HLD first; human approves.
4. **Proposed Solution** — Creation, layout and numbering, lint, status moves, supersede, ready, context.
5. **High-Level Architecture** — Spec command, store, lifecycle, lint, chain, context, human guard.
6. **External Dependencies and Integrations** — git config and the project configuration.
7. **Key Decisions** — Two ADRs: folder and numbering; everything derives from an HLD.
8. **Non-Functional Considerations** — Deterministic numbering; human-only approval; front matter guarded.
9. **Assumptions and Constraints** — Agents go through the CLI; the archive folder is ignored.
10. **Risks** — Agent edits front matter; deprecated artifact left in a chain.
11. **Derived Artifacts** — One PRD, one FDD, two ADRs.
12. **Diagrams** — Context, containers, and the document lifecycle.
13. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The spec engine: the `kodi spec` commands that create, link, lint and move every HLD, PRD, FDD and ADR through its statuses. |
| For whom | The agents that fill documents, and the human who approves them. |
| Why | The CLI creates every artifact, so numbering, front matter and the derivation gates stay deterministic and an agent only fills the body. |

## 2. Background and Problem

- This HLD details the capability "Spec engine" of HLD-0001: "The CLI creates every artifact (HLD, PRD, FDD, ADR): file, number, front matter and the skeleton of its type; an agent only fills the body."
- Built: the kinds are `hld`, `prd`, `fdd`, `adr` and `ticket` (`src/spec/store.ts`, line 17). Ticket behaviour belongs to the "Tickets and board providers" HLD.
- Built: an HLD answers what it is, at a high level, and what derives; types `feature`, `module`; statuses `draft`, `approved` (`src/spec/lint.ts`, `src/spec/lifecycle.ts`).
- Built: a PRD answers what is built, for whom, why; types `feature`, `module`, `epic`, `product`, `enhancement`, `integration`, `general`; statuses `draft`, `review`, `approved`, `deprecated` (`src/spec/lint.ts`, `src/spec/lifecycle.ts`).
- Built: an FDD answers how it behaves and always derives from a PRD; types `feature`, `module`, `integration`, `general`; statuses `draft`, `review`, `approved`, `deprecated` (`src/spec/lint.ts`, `src/spec/lifecycle.ts`).
- Built: an ADR answers why one technical decision was made; types `full`, `lightweight`; statuses `draft`, `review`, `approved`, `deprecated` (`src/spec/lint.ts`, `src/spec/lifecycle.ts`).

- Built: each HLD owns one folder `<hld>/NNNN-<slug>/`, holding `hld-NNNN-<slug>.md` and the sub-folders `prds/`, `fdds/`, `adrs/` and `tickets/` (`src/spec/store.ts`, lines 30 and 82-91). The `<hld>` folder is `paths.hld` of HLD-0002.
- Built: IDs are `HLD-NNNN`, `PRD-NNNN`, `FDD-NNNN`, `ADR-NNNN` and `TASK-NNNN`; numbering is global per kind, whatever HLD folder holds the artifact, and the CLI computes every number (`src/spec/store.ts`, lines 21 and 168-176).
- Built: the archive folder for 1.x artifacts is history: nothing in it is read, numbered or written (`src/spec/store.ts`).
- Built: `kodi spec new` creates the file from the template of its type, with every template comment stripped, in `draft`, and fills the front matter: ID, slug, name, type, status, author from `git config`, date, `open_questions` and the links (`src/spec/lifecycle.ts`, line 143).
- Built: the creation gate: a PRD or an ADR needs the HLD at its root `approved`; an FDD needs each PRD it derives from `approved` (`src/spec/lifecycle.ts`, `src/spec/chain.ts`, line 45).
- Built: `kodi spec next-id` prints the ID the next artifact of a kind would get and creates nothing (`src/commands/spec.ts`, `src/spec/store.ts`, line 176).
- Built: `kodi spec list` shows ID, type, status, open questions and name, filtered by kind and status; `kodi spec get` shows the path and front matter (`src/commands/spec.ts`).
- Built: `kodi spec lint` checks a document against its type and the rules of its status, and rejects any other front-matter shape; `--fix` rewrites only what the CLI owns: `open_questions` and an HLD's Derived Artifacts (`src/spec/lint.ts`, lines 89 and 496).
- Built: `kodi spec link` adds or removes a link, such as `--adr`; `kodi spec index` rewrites an HLD's Derived Artifacts table from the links (`src/spec/lifecycle.ts`, line 335; `src/spec/chain.ts`, line 124).
- Built: `kodi spec set-status` allows `draft → review → approved → deprecated` and `review → draft`; an HLD goes `draft → approved` and back (`src/spec/lifecycle.ts`, line 255).
- Built: leaving `draft` needs a clean lint and no open question; `approved` also needs every ADR in `related_adrs` approved, and, for an FDD, every PRD it derives from (`src/spec/lifecycle.ts`).
- Planned (HLD-0009): `approved`, and reopening an HLD, are refused without the human's answer to the mandatory approval question; on Approve a hook mints a one-use approval token that `kodi spec set-status` requires and consumes. The decision is ADR-0003 (to be superseded by HLD-0009's ADR).
- Built: reopening an approved HLD leaves what derives from it as it is, and blocks new derived documents and tickets until it is approved again (`src/spec/lifecycle.ts`).
- Built: `kodi spec supersede <old> --by <new>` names a replacement of the same kind for an approved PRD, FDD or ADR in `superseded_by`; it needs no human approval; the old one stays `approved` until the replacement is approved, then becomes `deprecated`; `--cancel` withdraws a replacement that is not approved (`src/spec/lifecycle.ts`, lines 372-403).
- Built: a document becomes `deprecated` only through the approval of its replacement (`src/spec/lifecycle.ts`).
- Built: `kodi spec ready <HLD>` walks `derived_from` from the HLD and exits non-zero unless everything is `approved` with no open question; a `deprecated` artifact in the chain fails it (`src/spec/lifecycle.ts`, line 429; `src/spec/chain.ts`, line 25).
- Built: `kodi tickets create` runs the check of `kodi spec ready`, so no ticket exists before the whole chain is approved (`src/providers/base.ts`, `src/spec/lifecycle.ts`, line 429).
- Built: `kodi spec context <TASK>` prints the ticket and only what it cites of other artifacts (`src/spec/context.ts`, line 71).

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | The CLI creates every artifact: file, number, front matter and the skeleton of its type. |
| G-02 | An agent fills only the body of an artifact the CLI created; it never writes an artifact file, picks its number or edits its front matter. |
| G-03 | Everything starts from an HLD: no PRD, ADR or FDD before its HLD is approved, and no ticket before the HLD and everything derived from it is approved with no open question. |
| G-04 | No document leaves `draft` over a lint error or an open question. |
| G-05 | Only a human approves a document, as ADR-0003 decides. |
| G-06 | An approved document is replaced, never edited into another: its replacement deprecates it on approval. |

### Non-Goals

- Template internals (scaffold, render, parse) are out: they are code-only.
- Ticket creation, ticket statuses and board sync are out: they belong to the "Tickets and board providers" HLD.
- Where the `hld` and `design` folders live is out: it belongs to HLD-0002.
- The guard on approved ADRs is out: it belongs to the "Gate and hooks" HLD.

## 4. Proposed Solution

| Capability | Description |
|---|---|
| Document creation | `kodi spec new` scaffolds a document of a kind and type in `draft`, behind the creation gate. |
| Layout and numbering | One folder per HLD; global numbering per kind, computed by the CLI. |
| Query | `kodi spec next-id`, `list` and `get`. |
| Lint | `kodi spec lint` checks a document against its type and status; `--fix` rewrites only what the CLI owns. |
| Links and index | `kodi spec link` and `kodi spec index` keep the links and an HLD's Derived Artifacts table in sync. |
| Status moves | `kodi spec set-status` allows only the moves a kind has, with their preconditions and the human guard. |
| Supersede | `kodi spec supersede` names a replacement; its approval deprecates the old document. |
| Readiness | `kodi spec ready` tells whether an HLD's whole chain is approved with no open question. |
| Ticket context | `kodi spec context` gives a ticket and only what it cites. |

## 5. High-Level Architecture

### Components

| Component | Responsibility | New or existing |
|---|---|---|
| `kodi spec` (`src/commands/spec.ts`) | The subcommands `new`, `next-id`, `list`, `get`, `lint`, `set-status`, `link`, `supersede`, `index`, `ready`, `context` | existing |
| Store (`src/spec/store.ts`) | Kinds, ID prefixes, folders, file names, scan and next number | existing |
| Lifecycle (`src/spec/lifecycle.ts`) | Creation, status moves, links, supersede, readiness | existing |
| Lint (`src/spec/lint.ts`) | Front-matter and section checks; the fix | existing |
| Chain (`src/spec/chain.ts`) | The root HLD of an artifact, the chain of an HLD, the Derived Artifacts table | existing |
| Context (`src/spec/context.ts`) | A ticket and what it cites | existing |
| Human guard (`src/human.ts`) | Refuses a human-only step without the human's answer to the mandatory approval question | existing |

### Interactions

| From | To | What is exchanged |
|---|---|---|
| Agent | `kodi spec new` | Kind, type, name, the artifact it derives from |
| `kodi spec new` | Lifecycle and chain | The creation gate check |
| Lifecycle | Store | The next number and the file path |
| Agent | Artifact file | The body only |
| Agent | `kodi spec set-status` | `draft → review` |
| Human | `kodi spec set-status` | `approved`, by answering the mandatory approval question |
| `kodi spec set-status` | Lint and human guard | Lint findings, open questions, the human check |
| `kodi tickets create` | `kodi spec ready` | The chain check before a ticket is created |

## 6. External Dependencies and Integrations

| Dependency | Type (system / service / team) | Purpose |
|---|---|---|
| git | system | `git config` gives the author written into the front matter |
| Project configuration (HLD-0002) | system | `paths.hld` gives the root of the HLD folders |

## 7. Key Decisions

| Decision | Options | Needs ADR (yes / no) |
|---|---|---|
| One folder per HLD holds the HLD and its PRDs, FDDs, ADRs and tickets; numbering is global per kind; the CLI computes every number and owns the front matter | one folder per HLD with global numbering; folder per kind; per-folder numbering | yes |
| Everything derives from an approved HLD: no PRD, ADR or FDD before its HLD is approved, and no ticket before the whole chain is approved with no open question | HLD first; documents created freely | yes |
| Only a human approves | rests on ADR-0003 | no |

## 8. Non-Functional Considerations

| Category | Consideration |
|---|---|
| Determinism | The CLI computes every number from what exists; there is one `ADR-0007` in a project, whatever HLD folder holds it. |
| Security | Only the human approves: `approved`, and reopening an HLD, are refused without the human's answer to the mandatory approval question. |
| Integrity | `kodi spec lint` rejects any front-matter shape the CLI did not write; `--fix` rewrites only what the CLI owns. |
| Integrity | A document is deprecated only through its replacement's approval, so an approved document is never left without a successor. |

## 9. Assumptions and Constraints

### Assumptions

- Agents create and move documents only through `kodi spec`.

### Constraints

| Constraint | Type |
|---|---|
| A document's type cannot change after creation. | technical |
| A PRD or ADR is created only under an approved HLD; an FDD only under approved PRDs. | technical |
| No document leaves `draft` with a lint error or an open question. | technical |
| `supersede` takes a replacement of the same kind, for a PRD, FDD or ADR. | technical |
| Nothing in the archive folder for 1.x artifacts is read or numbered. | technical |

## 10. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| An agent edits the front matter by hand | Medium | Medium | `kodi spec lint` rejects any other shape, and leaving `draft` needs a clean lint. |
| A deprecated artifact stays in a chain | Low | Medium | `kodi spec ready` fails, so no ticket is created from it. |
| A reopened HLD leaves derived documents out of step | Low | Medium | New derived documents and tickets are blocked until the HLD is approved again. |

## 11. Derived Artifacts

| Artifact (prd / adr / fdd) | Type | Name | ID |
|---|---|---|---|
| prd | module | Documents: kinds, types and statuses | PRD-0002 |
| fdd | module | Document lifecycle | FDD-0001 |
| adr | lightweight | One folder per HLD, global numbering, the CLI owns front matter | ADR-0005 |
| adr | lightweight | Everything derives from an approved HLD | ADR-0006 |

## 12. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for the spec engine
    Person(human, "Human", "Approves documents")
    System_Ext(agent, "Agents", "Create and fill documents")
    System(spec, "Spec engine", "kodi spec")
    System_Ext(git, "git", "Author from git config")
    Rel(agent, spec, "Creates, lints, moves to review")
    Rel(human, spec, "Approves by answering the approval question")
    Rel(spec, git, "Reads the author")
```

### C4: Container (Level 2)

```mermaid
C4Container
    title Container diagram for the spec engine
    Person(human, "Human", "Approves")
    System_Boundary(spec, "Spec engine") {
        Container(cmd, "kodi spec", "src/commands/spec.ts", "Subcommands")
        Container(life, "Lifecycle", "src/spec/lifecycle.ts", "Create, move, supersede, ready")
        Container(lint, "Lint", "src/spec/lint.ts", "Checks and fix")
        Container(chain, "Chain", "src/spec/chain.ts", "Root HLD, chain, Derived Artifacts")
        Container(guard, "Human guard", "src/human.ts", "Refuses a human-only step without the approval answer")
        ContainerDb(files, "HLD folders", "src/spec/store.ts", "One folder per HLD")
    }
    Rel(human, cmd, "Runs set-status approved")
    Rel(cmd, life, "Calls")
    Rel(life, lint, "Checks before a move")
    Rel(life, chain, "Gates creation and readiness")
    Rel(life, guard, "Checks human-only steps")
    Rel(life, files, "Reads and writes")
```

### Other Diagrams

```mermaid
stateDiagram-v2
    state "HLD" as H {
        [*] --> hdraft
        hdraft --> happroved: human
        happroved --> hdraft: human reopens
    }
    state "PRD, FDD, ADR" as D {
        [*] --> draft
        draft --> review: clean lint, no open question
        review --> draft
        review --> approved: human, related ADRs approved
        approved --> deprecated: replacement approved
    }
```

## 13. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
