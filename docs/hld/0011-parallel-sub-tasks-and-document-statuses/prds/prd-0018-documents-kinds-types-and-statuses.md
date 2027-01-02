---
id: PRD-0018
slug: documents-kinds-types-and-statuses
name: "Documents: kinds, types and statuses"
artifact: prd
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2027-01-01 12:58 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2027-01-01 13:18 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0011
related_adrs:
  - ADR-0021
  - ADR-0005
  - ADR-0022
superseded_by:
supersedes:
  - PRD-0011
---

# Documents: kinds, types and statuses

## Skeleton

1. **Overview** — Document kinds, types, statuses, links and the spec commands.
2. **Problem Statement** — One status for replaced and untrue; corrections need replacements.
3. **Goals and Non-Goals** — Statuses tell what happened; corrections; HLD statuses stay.
4. **Users and Use Cases** — Agents create and fill; the human approves and deprecates.
5. **Module Capabilities** — Kinds, statuses, replace, correct, deprecate, readiness, migration.
6. **Module Boundaries and Interfaces** — Owns document files and links; serves tickets and board.
7. **Requirements** — Kinds, types, statuses, links, readiness, migration.
8. **Success Metrics** — No HLD blocked by replaced documents; all documents migrated.
9. **Dependencies** — HLD-0002 configuration, git, PRD-0010, ADR-0021, ADR-0005, ADR-0022.
10. **Assumptions and Constraints** — Agents use `kodi spec`; types fixed; archive folder ignored.
11. **Risks** — Hand edits, missed corrections, missed checks, unmigrated documents.
12. **Milestones** — Specifications, then statuses and links, then the migration.
13. **Diagrams** — System context, how kinds derive, document statuses.
14. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The documents kodi keeps (HLD, PRD, FDD, ADR): the question each kind answers, its types, its statuses and its links, the `kodi spec` commands that create, query, lint, link and move them, and the migration of existing documents. |
| For whom | The agents that create and fill documents, and the human who approves them. |
| Why now | Replaces PRD-0011 (HLD-0011): a replaced document becomes `superseded`, a corrected one `amended`, and `deprecated` is left for one that stopped being true with no replacement. The rest of the module stays. |

## 2. Problem Statement

- **Problem:** A replaced document and one that stopped being true share one status, a document cannot be deprecated without a replacement, and a correction, however small, needs a whole replacement.
- **Who is affected:** The agents that read documents to plan and build, and the human who approves them.
- **Impact of not solving it:** The status does not tell what happened to a document, and an HLD that holds a replaced document can receive no new ticket.

### Evidence

| Evidence | Source (data, research, feedback) |
|---|---|
| "hoje quando um artefato é substituído por outro, o antigo fica como status deprecated, quero que mude isso para superseded e o deprecated fica valendo apenas quando aquele artefato deixa de ser verdade e não foi substituído por ninguém" | Owner's story, HLD-0011 |
| "quero também um novo status de amended, um artefato que corrige um existente sem substituí-lo, novos atributos no front matter também são necessários e migrados durante o upgrade" | Owner's story, HLD-0011 |
| `kodi spec ready` fails for HLD-0001, HLD-0003, HLD-0004 and HLD-0008 only because they hold replaced documents | HLD-0011, discovery |
| This repository has nine deprecated documents, all replaced by approved ones | HLD-0011, discovery |
| The context agents read gives no hint that a document was corrected | HLD-0011, discovery |
| The CLI creates every artifact and owns its front matter | ADR-0005 |

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | Each kind of document answers one question, and each document has a type that decides its sections. |
| G-02 | The CLI creates every document: file, number, front matter and the skeleton of its type; an agent only fills the body (ADR-0005). |
| G-03 | Everything starts from an HLD, however small the work: nothing derives from it until a human approves it (ADR-0022). |
| G-04 | An agent moves a document from `draft` to `review`; only a human sets `approved`, by answering the mandatory approval question (ADR-0021). |
| G-05 | An approved PRD, FDD or ADR is never edited into another: it is replaced, corrected by another document, or deprecated by the human. |
| G-06 | The status of a PRD, FDD or ADR tells whether it was replaced, corrected or stopped being true. |
| G-07 | Whoever reads a corrected document learns of its corrections. |
| G-08 | Replaced and deprecated documents no longer stop new tickets from their HLD. |
| G-09 | Existing documents move to the new statuses and links with one `kodi upgrade`. |

### Non-Goals

- The detailed behaviour of the creation gate, the status moves and their preconditions, replacement, correction, readiness and the migration is out: it belongs to the FDD "Document lifecycle" that derives from this PRD.
- The approval question, the approval token and their guards are out: PRD-0010 and ADR-0021 hold them.
- Ticket creation, ticket statuses and board sync are out: PRD-0016 and PRD-0005 hold them.
- New statuses for HLDs or tickets are out: an HLD keeps `draft` and `approved`, and tickets keep their own.
- Changing the text of any document during the migration is out.
- `kodi tickets amend`, which edits a ticket, is unrelated to the `amended` status.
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
| Agent | Correct an approved PRD, FDD or ADR without replacing it | Creates a document of the same kind with only the correction, and names the one it corrects. |
| Agent | Propose that a document is no longer true | Asks the approval question with the reason. |
| Agent | Follow a document together with its corrections | Reads the context of a ticket, which names them. |
| Human | Approve or deprecate a document, or reopen an HLD | Answers the mandatory approval question; on Approve the session runs the command (PRD-0010; ADR-0021). |
| Human | Move existing documents to the new statuses | Runs `kodi upgrade` and reads its report. |
| Session | Know whether tickets can be created from an HLD | Runs `kodi spec ready <HLD>`. |
| Session | Give a builder only what a ticket needs | Runs `kodi spec context <TASK>`. |

## 5. Module Capabilities

| Capability | Description | Priority |
|---|---|---|
| Document kinds | Four kinds of document, each answering one question: HLD, PRD, FDD and ADR. | Must |
| Types | Each document has a type, chosen at creation, that decides its sections. | Must |
| Statuses | An HLD is `draft` or `approved`; a PRD, FDD or ADR is `draft`, `review`, `approved`, `amended`, `superseded` or `deprecated`. | Must |
| Creation | `kodi spec new` creates a document of a kind and type, in `draft`, behind the creation gate of its kind (ADR-0005, ADR-0022). | Must |
| Query | `kodi spec next-id`, `kodi spec list` and `kodi spec get`. | Must |
| Lint | `kodi spec lint` checks a document against its type, the rules of its status and its links on both sides; `--fix` rewrites only what the CLI owns. | Must |
| Links and index | `kodi spec link` adds or removes a link; `kodi spec index` rewrites an HLD's Derived Artifacts table from the links. | Must |
| Status moves | `kodi spec set-status` allows only the moves a kind has. | Must |
| Replace | `kodi spec supersede` names the replacement of a PRD, FDD or ADR in force. | Must |
| Correct | A document corrects another of its kind, and both stay in force. | Must |
| Deprecate | The human deprecates a document that stopped being true, with a reason. | Must |
| Readiness | `kodi spec ready` tells whether an HLD is approved and everything derived from it is in force with no open question. | Must |
| Ticket context | `kodi spec context` gives a ticket and only what it cites of other artifacts, with their corrections. | Must |
| Migration | `kodi upgrade` moves existing documents to the new statuses and links, and reports it. | Must |

## 6. Module Boundaries and Interfaces

### Responsibilities

- Owns every HLD, PRD, FDD and ADR file: its number, its front matter, the skeleton of its type and its status.
- Owns the links between documents, on both sides, and the Derived Artifacts table of each HLD.
- Owns what follows when a document is replaced, corrected or deprecated.
- Owns the migration of existing documents to the new statuses and links.
- Does not own ticket statuses or the board: PRD-0016 and PRD-0005 do.
- Does not decide where the `hld` folder lives: HLD-0002 does.
- Does not own the approval question or the approval token: PRD-0010 does.

### Interfaces

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| Agents | provides | A new document's ID and file, from a kind, a type, a name and what it derives from; lint findings; `draft → review`; a document with its corrections |
| Human | provides | `approved`, `deprecated`, and reopening an HLD, decided by the human's answer to the mandatory approval question (PRD-0010); the migration report |
| Approval by a mandatory question (PRD-0010) | consumes | The approval token an approval, a deprecation or a reopen needs |
| Approval by a mandatory question (PRD-0010) | provides | The corrections a replacement or a deprecation takes along, and the reason of a deprecation, to show in the question |
| Project configuration (HLD-0002) | consumes | `paths.hld`, the root of the HLD folders |
| git | consumes | The author written into the front matter, and the approver on approval, from `git config` |
| Tickets (PRD-0016) | provides | The readiness of an HLD's chain before a ticket is created; which documents a ticket may cite; a ticket's context |
| Board | provides | Status, links and corrections of every document |

## 7. Requirements

A document is **in force** when it is `approved` or `amended`.

### Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | The spec engine handles four kinds of document: `hld`, `prd`, `fdd` and `adr`; tickets are a fifth kind, handled by PRD-0016. | Must |
| FR-02 | An HLD answers what it is, at a high level, and what derives from it; its types are `feature` and `module`; its statuses are `draft` and `approved`. | Must |
| FR-03 | A PRD answers what is built, for whom and why; its types are `feature`, `module`, `epic`, `product`, `enhancement`, `integration` and `general`; its statuses are `draft`, `review`, `approved`, `amended`, `superseded` and `deprecated`. | Must |
| FR-04 | An FDD answers how it behaves, and always derives from a PRD; its types are `feature`, `module`, `integration` and `general`; its statuses are those of a PRD. | Must |
| FR-05 | An ADR answers why one technical decision was made; its types are `full` and `lightweight`; its statuses are those of a PRD. | Must |
| FR-06 | A document's type decides its sections. | Must |
| FR-07 | `kodi spec new` creates every document: the file from the template of its type, in `draft`, with the front matter filled by the CLI; an agent only fills the body (ADR-0005). | Must |
| FR-08 | `kodi spec new` creates a PRD, an ADR or an FDD only behind the creation gate of its kind (ADR-0022). | Must |
| FR-09 | `kodi spec next-id` prints the ID the next document of a kind would get, and creates nothing. | Must |
| FR-10 | `kodi spec list` shows ID, type, status, open questions and name, filtered by kind and by status. | Must |
| FR-11 | `kodi spec get` shows a document's path and front matter. | Must |
| FR-12 | `kodi spec lint` checks a document against its type and the rules of its status; `--fix` also rewrites `open_questions` and an HLD's Derived Artifacts table. | Must |
| FR-13 | `kodi spec link` adds a link, such as `--adr`, or removes it with `--remove`. | Must |
| FR-14 | `kodi spec index` rewrites an HLD's Derived Artifacts table from the links. | Must |
| FR-15 | `kodi spec set-status` allows only the moves a kind has. | Must |
| FR-16 | An agent moves a document from `draft` to `review`; only a human sets `approved`, deprecates a document or reopens an HLD, by answering the mandatory approval question; the session then runs the command, and the approver and date are recorded on approval and cleared on reopen (PRD-0010; ADR-0021). | Must |
| FR-17 | `kodi spec supersede <old> --by <new>` names a replacement of the same kind for a PRD, FDD or ADR in force; the old one stays in force until the replacement is approved, then becomes `superseded`; `--cancel` withdraws a replacement that is not approved. | Must |
| FR-18 | `kodi spec ready <HLD>` exits non-zero unless the HLD is `approved` and everything derived from it is in force with no open question, leaving out `deprecated` documents and `superseded` ones whose replacement, followed to the end of its chain, is in force or was itself deprecated (ADR-0022). | Must |
| FR-19 | `kodi spec context <TASK>` prints the ticket and only what it cites of other artifacts, and names the corrections of each amended document it cites. | Must |
| FR-20 | A document can be named as the correction of a PRD, FDD or ADR in force of the same kind: a PRD corrects a PRD, an FDD an FDD, an ADR an ADR. A correction corrects exactly one document. | Must |
| FR-21 | When the human approves a correction, the corrected document becomes `amended` and the correcting one `approved`; both are in force, and one document can have several corrections. | Must |
| FR-22 | Wherever a PRD, FDD or ADR had to be `approved`, `amended` is accepted too. | Must |
| FR-23 | A PRD, FDD or ADR in force that stopped being true, with no replacement, becomes `deprecated` only when the human approves it, with a reason; an agent may propose it. | Must |
| FR-24 | `superseded` and `deprecated` are final: no command moves a document out of them. | Must |
| FR-25 | When an amended document is superseded, its corrections become `superseded` too, pointing to the same replacement; when it is deprecated, they become `deprecated`, with the same reason. | Must |
| FR-26 | The corrections that a replacement or a deprecation takes along are listed in the approval question before the human confirms. | Must |
| FR-27 | When a correction is superseded, its replacement takes its place among the corrections of the corrected document, which stays `amended`. | Must |
| FR-28 | When a correction is deprecated, it leaves the corrections of the corrected document, which returns to `approved` when none is left. | Must |
| FR-29 | Links are kept on both documents: `superseded_by` and `supersedes` for a replacement, `amended_by` and `amends` for a correction, where `amended_by` is a list and `amends` holds one ID; a deprecated document keeps its `deprecated_reason`. | Must |
| FR-30 | The CLI writes both sides of a link together, and `kodi spec lint` reports sides that do not match. | Must |
| FR-31 | An amended ADR is protected from edits as an approved one is. | Must |
| FR-32 | A new ticket cannot cite a `superseded` or a `deprecated` document as its source: a PRD or FDD it derives from, or an ADR that binds it. | Must |
| FR-33 | The board shows the new statuses and the links between documents, and names the corrections of an amended document. | Must |
| FR-34 | `kodi upgrade` migrates every PRD, FDD and ADR at once, approved ones included: it writes the missing links on both sides, and a `deprecated` document with a replacement becomes `superseded`. | Must |
| FR-35 | The migration changes the front matter only, never the text of a document. | Must |
| FR-36 | The migration leaves a `deprecated` document with no replacement as it is, and reports it so the human gives the reason. | Must |
| FR-37 | The migration skips a document it cannot read, and reports it. | Must |
| FR-38 | The migration report lists every file it changed. | Must |
| FR-39 | A replacement or a deprecation is refused, and the question asked again, when the reason or the list of corrections taken along differs from what the approval question showed (ADR-0021). | Must |

### Non-Functional Requirements

| ID | Category | Requirement | Priority |
|---|---|---|---|
| NFR-01 | Determinism | Numbering is global per kind and the CLI computes every number: there is one `ADR-0007` in a project, whatever HLD folder holds it (ADR-0005). | Must |
| NFR-02 | Security | `approved`, `deprecated`, and reopening an HLD, require a valid approval token minted from the human's answer to the mandatory approval question, so no habit of an agent reaches them (PRD-0010; ADR-0021). | Must |
| NFR-03 | Integrity | `kodi spec lint` rejects any front-matter shape the CLI did not write, except that of a document not migrated yet; `--fix` rewrites only what the CLI owns (ADR-0005). | Must |
| NFR-04 | Integrity | A document becomes `superseded` or `amended` only through the human's approval of the document that replaces or corrects it, or along with the document it corrects. | Must |
| NFR-05 | Compatibility | A document without the new fields stays readable, and its HLD usable, until it is migrated. | Must |
| NFR-06 | Reliability | Running the migration again changes nothing more. | Must |
| NFR-07 | Safety | The archive folder for 1.x artifacts is never touched by the migration. | Must |
| NFR-08 | Usability | The documentation tells the `amended` status apart from `kodi tickets amend`. | Should |

## 8. Success Metrics

| Metric | Baseline | Target | How it is measured |
|---|---|---|---|
| HLDs of this repository that are not ready only because of replaced documents | 4 | 0 | `kodi spec ready` on each HLD |
| Replaced documents of this repository still marked `deprecated` | 9 when HLD-0011 was written | 0 after `kodi upgrade` | `kodi spec list` by status |
| Files changed by a second run of the migration | N/A: no migration exists | 0 | Test that runs it twice |
| Amended documents whose corrections are missing from a ticket's context | N/A: none exist | 0 | Tests on `kodi spec context` |

## 9. Dependencies

| Dependency | Type | Owner | Status |
|---|---|---|---|
| Project configuration (HLD-0002) | artifact | kodi | Exists |
| git | system | External | In use |
| PRD-0010: approval by a mandatory question | artifact | kodi | Exists |
| PRD-0016: tickets and sub tasks | artifact | kodi | Draft |
| ADR-0005: one folder per HLD, global numbering, the CLI owns front matter | artifact | kodi | Exists |
| ADR-0021: approval by a mandatory question | artifact | kodi | Draft |
| ADR-0022: everything derives from an approved HLD | artifact | kodi | Draft |

## 10. Assumptions and Constraints

### Assumptions

- Agents create and move documents only through `kodi spec`.
- The human reviews the migration in git before committing it.

### Constraints

| Constraint | Type |
|---|---|
| A document's type cannot change after creation, as HLD-0003 states. | technical |
| A replacement or a correction is of the same kind as the document it acts on, for a PRD, FDD or ADR only. | technical |
| Nothing in the archive folder for 1.x artifacts is read, numbered or written. | technical |
| The kodi binary updates itself but `kodi upgrade` is run by hand, so a new kodi meets documents not migrated yet. | technical |

## 11. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| An agent edits the front matter by hand | Medium | Medium | `kodi spec lint` rejects any other shape, and leaving `draft` needs a clean lint. |
| An agent follows an amended document and misses its correction | Medium | High | The context and the board name the corrections beside the document. |
| A check that demands `approved` is missed and refuses an amended document | Medium | Medium | The FDD "Document lifecycle" lists every such check. |
| Replacing or deprecating an amended document takes away a correction that still holds | Low | Medium | The approval question lists the corrections before the human confirms. |
| The migration changes approved documents in a way nobody expected | Low | High | Front matter only, every file listed, and the change is visible in git before it is committed. |
| Documents stay unmigrated after the binary updates | High | Low | They stay readable, and the next `kodi upgrade` migrates them. |
| `amended` is confused with `kodi tickets amend` | Medium | Low | The documentation tells them apart. |

## 12. Milestones

| Milestone | Deliverable | Target date |
|---|---|---|
| Specifications approved | This PRD, ADR-0021, ADR-0022 and the FDDs "Document lifecycle" and "Approval question, token and guards" | No date set in HLD-0011 |
| Statuses and links | Replace, correct, deprecate, readiness, context and board | No date set in HLD-0011 |
| Migration | `kodi upgrade` migrates existing documents and reports it | No date set in HLD-0011 |

## 13. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for the documents of the spec engine
    System_Ext(agent, "Agents", "Create, fill, lint and move documents")
    Person(human, "Human", "Approves and deprecates documents by answering the approval question")
    System(spec, "Spec engine", "kodi spec, and the document migration of kodi upgrade")
    System_Ext(config, "Project configuration", "paths.hld")
    System_Ext(git, "git", "Author and approver from git config")
    System_Ext(tickets, "Tickets and sub tasks", "Create tickets")
    System_Ext(board, "Board", "Shows statuses, links and corrections")
    Rel(agent, spec, "Creates, lints, moves to review; runs the approval on Approve")
    Rel(human, agent, "Answers the approval question")
    Rel(human, spec, "Runs kodi upgrade")
    Rel(spec, config, "Reads the HLD root")
    Rel(spec, git, "Reads the author and the approver")
    Rel(tickets, spec, "Asks readiness and context")
    Rel(board, spec, "Reads documents")
```

### Other Diagrams

```mermaid
flowchart LR
    HLD[HLD: what it is, what derives] --> PRD[PRD: what, for whom, why]
    HLD --> ADR[ADR: why one decision]
    PRD --> FDD[FDD: how it behaves]
    HLD -. whole chain in force .-> T[Tickets]
```

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> review
    review --> draft: human answers Change it
    review --> approved: human approves
    approved --> amended: a correction is approved
    amended --> amended: another correction is approved, or a correction is superseded by its replacement
    amended --> approved: its last correction is deprecated
    approved --> superseded: its replacement is approved
    amended --> superseded: its replacement is approved, its corrections go too
    approved --> deprecated: human deprecates, with a reason
    amended --> deprecated: human deprecates, with a reason, its corrections go too
    superseded --> [*]
    deprecated --> [*]
```

## 14. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|