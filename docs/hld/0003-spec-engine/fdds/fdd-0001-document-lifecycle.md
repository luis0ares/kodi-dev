---
id: FDD-0001
slug: document-lifecycle
name: Document lifecycle
artifact: fdd
type: module
status: superseded
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 19:48 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0002
related_adrs:
  - ADR-0003
  - ADR-0005
  - ADR-0006
superseded_by: FDD-0014
---

# Document lifecycle

## Skeleton

1. **Overview** — Creation gate, status moves, supersede and readiness of documents.
2. **Scope** — Lifecycle of HLD, PRD, FDD and ADR; not tickets.
3. **References** — HLD-0003, PRD-0002, ADR-0003, ADR-0005, ADR-0006.
4. **Actors** — Agent, human, ticket creation, git.
5. **Functional Requirements** — Gate, scaffold, moves, preconditions, human guard, supersede, ready.
6. **Functional Decomposition** — One function per lifecycle step, traced to requirements.
7. **Process Flows** — Create, approve, reopen, replace, check readiness.
8. **Interfaces with Other Modules** — Provides readiness to tickets; consumes git and configuration.
9. **Business Rules** — Who may move what, and what each move needs.
10. **Data Requirements** — The front matter the CLI writes at creation.
11. **User Interface** — N/A: a CLI; outcomes are in Error Handling.
12. **Error Handling** — Every refusal names its reason and exits non-zero.
13. **Non-Functional Requirements** — Two-key human steps; deprecation only through a replacement.
14. **Assumptions and Dependencies** — Agents use `kodi spec`; the human holds `KODI_HUMAN`.
15. **Diagrams** — Lifecycle components, and the statuses as a state machine.
16. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The lifecycle of an HLD, PRD, FDD or ADR: the creation gate and scaffold of `kodi spec new`, the moves of `kodi spec set-status` and what each needs, the human guard, `kodi spec supersede`, reopening an HLD, and `kodi spec ready`. |
| Purpose | Details the creation, status-move, supersede and readiness topics of PRD-0002 to the level of rules, flows and refusals. |

## 2. Scope

### In Scope

- The creation gate of each kind, and the file and front matter `kodi spec new` writes.
- The status moves of each kind, and the preconditions of each move.
- The human guard on approving a document and on reopening an HLD.
- `kodi spec supersede`, `--cancel`, and the deprecation that follows a replacement's approval.
- Reopening an approved HLD.
- `kodi spec ready`, and its use by ticket creation.

### Out of Scope

- What each kind, type and status means: PRD-0002 holds it.
- The folder layout and numbering: ADR-0005 decides them.
- The rules `kodi spec lint` checks for each type, beyond their effect on a status move: template internals are code-only.
- Ticket statuses, sub tasks and board sync: they belong to the "Tickets and board providers" HLD.
- The hook that refuses an edit to an approved ADR: it belongs to the "Gate and hooks" HLD.

## 3. References

| Reference | Description |
|---|---|
| HLD-0003 | The spec engine this lifecycle belongs to. |
| ADR-0003 | Only a human approves; the two keys `--human` and `KODI_HUMAN=1`. |
| ADR-0005 | One folder per HLD, global numbering, the CLI owns the front matter. |
| ADR-0006 | Everything derives from an approved HLD: the creation gate and the readiness check. |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Agent | user | Creates documents, fills their bodies, lints them, moves them between `draft` and `review`, and names replacements. |
| Human | user | Approves documents and reopens HLDs, with `--human` and `KODI_HUMAN=1`. |
| Ticket creation | system | `kodi tickets create` runs the readiness check before it creates a ticket. |
| git | system | `git config` gives the author written into a new document's front matter. |

## 5. Functional Requirements

| ID | Requirement | Source |
|---|---|---|
| FR-01 | `kodi spec new` creates a PRD, an FDD or an ADR only with `--from`, naming what it derives from (`src/spec/lifecycle.ts`, lines 110-116). | PRD-0002#FR-08 |
| FR-02 | `kodi spec new` creates a PRD or an ADR only when the HLD at its root is `approved`, and an FDD only when, in addition, each PRD it derives from is `approved` (`src/spec/lifecycle.ts`, lines 106-135; `src/spec/chain.ts`, line 45; ADR-0006). | PRD-0002#FR-08 |
| FR-03 | `kodi spec new` writes the file from the template of its type, with every template comment stripped, in `draft`, and fills the front matter: ID, slug, name, type, status, author from `git config`, date, `open_questions` and the links (`src/spec/lifecycle.ts`, lines 143-201; ADR-0005). | PRD-0002#FR-07 |
| FR-04 | `kodi spec set-status` allows a PRD, FDD or ADR `draft → review`, `review → draft` and `review → approved`, and an HLD `draft → approved` and `approved → draft` (`src/spec/lifecycle.ts`, lines 210-228). | PRD-0002#FR-15 |
| FR-05 | Leaving `draft` needs a clean lint at the target status and no open question (`src/spec/lifecycle.ts`, lines 284-289). | PRD-0002#FR-15 |
| FR-06 | `approved` also needs every ADR in `related_adrs` approved and, for an FDD, every PRD it derives from (`src/spec/lifecycle.ts`, lines 290-303). | PRD-0002#FR-15 |
| FR-07 | `approved`, and reopening an HLD, require both `--human` and `KODI_HUMAN=1` (`src/human.ts`; `src/spec/lifecycle.ts`, lines 274-276; ADR-0003). | PRD-0002#FR-16 |
| FR-08 | `kodi spec supersede <old> --by <new>` names a replacement of the same kind for an approved PRD, FDD or ADR in `superseded_by`, and needs neither `--human` nor `KODI_HUMAN=1` (`src/spec/lifecycle.ts`, lines 366-400). | PRD-0002#FR-17 |
| FR-09 | The old document stays `approved` until its replacement is approved; approving the replacement makes it `deprecated` (`src/spec/lifecycle.ts`, lines 307 and 311-326). | PRD-0002#FR-17 |
| FR-10 | `kodi spec supersede <old> --cancel` withdraws a replacement that is not approved (`src/spec/lifecycle.ts`, lines 402-410). | PRD-0002#FR-17 |
| FR-11 | Reopening an approved HLD leaves what derives from it as it is, and blocks new derived documents and tickets until it is approved again (`src/spec/lifecycle.ts`, lines 120-122 and 429-458). | PRD-0002#FR-08 |
| FR-12 | `kodi spec ready <HLD>` walks `derived_from` from the HLD and exits non-zero unless everything is `approved` with no open question; a `deprecated` artifact in the chain fails it (`src/spec/lifecycle.ts`, lines 429-458; `src/spec/chain.ts`, lines 21-42). | PRD-0002#FR-18 |
| FR-13 | `kodi tickets create` runs the check of `kodi spec ready` and refuses when the HLD is not ready (`src/providers/base.ts`, lines 438-447; ADR-0006). | PRD-0002#FR-18 |

## 6. Functional Decomposition

| Function | Description | Related requirements |
|---|---|---|
| Creation gate | Checks `--from` and the status of the root HLD and, for an FDD, of each PRD it derives from. | FR-01, FR-02 |
| Scaffold | Takes the next number of the kind and writes the file from the template of its type, in `draft`, with the front matter filled. | FR-03 |
| Status moves | Allows only the moves the kind has. | FR-04 |
| Move preconditions | Lints the document as the status it moves to; checks open questions, and the related ADRs and source PRDs before `approved`. | FR-05, FR-06 |
| Human guard | Refuses a human-only move without `--human` and `KODI_HUMAN=1`. | FR-07 |
| Supersede | Names, or withdraws, the replacement of an approved PRD, FDD or ADR. | FR-08, FR-10 |
| Deprecation | On approval, deprecates every approved document that names the approved one in `superseded_by`. | FR-09 |
| Reopen | Moves an approved HLD back to `draft`, which closes the creation gate and the readiness check. | FR-11 |
| Readiness | Walks the chain of an HLD and lists what blocks tickets. | FR-12, FR-13 |

## 7. Process Flows

### Create a derived document

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Agent | Runs `kodi spec new <kind> --type <type> --name <name> --from <ID>`. | The CLI checks the type, the name and the slug. |
| 2 | CLI | Checks the creation gate of the kind. | Refused when `--from` is missing, the root HLD is not `approved`, or, for an FDD, a PRD it derives from is not `approved`. |
| 3 | CLI | Takes the next number of the kind and writes the file in the folder of the root HLD. | A new document in `draft`, with its front matter filled. |
| 4 | CLI | Rewrites the Derived Artifacts table of the root HLD. | The HLD lists the new document. |
| 5 | Agent | Fills the body. | The document is ready for lint. |

### Move a PRD, FDD or ADR to approved

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Agent | Runs `kodi spec lint <ID> --fix`. | `open_questions` is rewritten; findings are listed. |
| 2 | Agent | Runs `kodi spec set-status <ID> review`. | The CLI lints the document as `review`; any error, or any open question, refuses the move. |
| 3 | Human | Runs `KODI_HUMAN=1 kodi spec set-status <ID> approved --human`. | Refused without both keys. |
| 4 | CLI | Lints the document as `approved`, and checks every ADR in `related_adrs` and, for an FDD, every PRD in `derived_from`. | Refused when any is not `approved`. |
| 5 | CLI | Writes `status: approved`. | Every approved document whose `superseded_by` names this one becomes `deprecated`. |

### Approve or reopen an HLD

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Human | Runs `KODI_HUMAN=1 kodi spec set-status <HLD> approved --human`. | The CLI lints the HLD as `approved`; any error or open question refuses the move. |
| 2 | CLI | Writes `status: approved`. | PRDs and ADRs can now be created from the HLD. |
| 3 | Human | Runs `KODI_HUMAN=1 kodi spec set-status <HLD> draft --human` to reopen it. | The HLD is `draft`; what derives from it stays as it is. |
| 4 | CLI | Refuses new derived documents, and `kodi spec ready` fails. | No new document and no ticket until the HLD is approved again. |

### Replace an approved document

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Agent | Creates the replacement, of the same kind, with `kodi spec new`. | The replacement is in `draft`. |
| 2 | Agent | Runs `kodi spec supersede <old> --by <new>`. | The old document records `superseded_by: <new>` and stays `approved`. |
| 3 | Human | Approves the replacement. | The old document becomes `deprecated`. |
| 4 | Agent | Runs `kodi spec supersede <old> --cancel` instead, while the replacement is not approved. | `superseded_by` is emptied; the old document stays `approved`. |

### Check readiness for tickets

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Session | Runs `kodi spec ready <HLD>`. | The CLI collects the HLD and every document that derives from it, directly or through another. |
| 2 | CLI | Checks each one for its status and its open questions. | One line per document, with what blocks it. |
| 3 | CLI | Exits 0 when nothing blocks, non-zero otherwise. | `kodi tickets create` runs the same check and refuses when it fails. |

## 8. Interfaces with Other Modules

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| Tickets and board providers | provides | The readiness of an HLD's chain, checked before a ticket is created (`src/providers/base.ts`, lines 438-447) |
| Lint (HLD-0003) | consumes | The findings of a document, linted as the status it moves to |
| Human guard (HLD-0003) | consumes | Whether `--human` and `KODI_HUMAN=1` are both present |
| Project configuration (HLD-0002) | consumes | `paths.hld`, the root of the HLD folders |
| git | consumes | The author written into the front matter, from `git config` |

## 9. Business Rules

| ID | Rule |
|---|---|
| BR-01 | An HLD needs nothing to be created; a PRD, FDD or ADR needs at least one `--from` (`src/spec/lifecycle.ts`, lines 110-116). |
| BR-02 | A PRD or ADR is created only when the HLD at the root of each `--from` is `approved` (`src/spec/lifecycle.ts`, lines 118-122). |
| BR-03 | An FDD is created only when the root HLD and each PRD in `--from` are `approved` (`src/spec/lifecycle.ts`, lines 123-127). |
| BR-04 | A new document is always `draft`, with `open_questions: 0` and, outside an HLD, an empty `superseded_by` (`src/spec/lifecycle.ts`, lines 169-184). |
| BR-05 | An HLD has no `review`: the human approves it from `draft` (`src/spec/lifecycle.ts`, lines 210-215). |
| BR-06 | A document becomes `deprecated` only when its named replacement is approved (`src/spec/lifecycle.ts`, lines 311-326). |
| BR-07 | A move to `review` or `approved` lints the document as the status it moves to; any lint error refuses the move (`src/spec/lifecycle.ts`, lines 284-289; `src/spec/lint.ts`, lines 137-140). |
| BR-08 | Linted as `review` or `approved`, every Skeleton entry needs at most 10 words (rule `SEC-02`), every section needs content or `N/A` and why, and Open Questions needs no row (`src/templates/artifact.ts`, lines 26-41; `src/spec/lint.ts`, lines 177-187 and 260). |
| BR-09 | Linted as `approved`, a document also holds no template placeholder in curly braces and no "to be decided" marker (`src/spec/lint.ts`, lines 193-198). |
| BR-10 | `kodi spec lint` lints a document as its current status, so on a `draft` it does not report the rules that bind from `review` on, such as the 10-word Skeleton limit of BR-08 (`src/commands/spec.ts`, line 217; `src/spec/lint.ts`, lines 137-140). |
| BR-11 | `approved` needs every ADR in `related_adrs` approved and, for an FDD, every PRD in `derived_from` approved (`src/spec/lifecycle.ts`, lines 290-303). |
| BR-12 | `approved`, and moving an approved HLD back to `draft`, need both `--human` and `KODI_HUMAN=1`; the human sets `KODI_HUMAN` in their own shell (`src/human.ts`; ADR-0003). |
| BR-13 | Approving a document deprecates every approved document whose `superseded_by` names it (`src/spec/lifecycle.ts`, lines 311-326). |
| BR-14 | Only an approved PRD, FDD or ADR is superseded, by a document of the same kind, not by itself and not by a `deprecated` one (`src/spec/lifecycle.ts`, lines 377-391). |
| BR-16 | `--cancel` works only on an approved document that names a replacement; it empties `superseded_by` and changes nothing else (`src/spec/lifecycle.ts`, lines 402-410). |
| BR-17 | Reopening an HLD leaves what derives from it as it is; the creation gate and `kodi spec ready` refuse while it is `draft` (`src/spec/lifecycle.ts`, lines 120-122 and 441). |
| BR-18 | The chain of an HLD is every PRD, FDD and ADR that names it in `derived_from`, then whatever names those; tickets are not in it (`src/spec/chain.ts`, lines 21-42). |
| BR-19 | `kodi spec ready` blocks on a document that is not `approved`, that is `deprecated`, or that has an open question (`src/spec/lifecycle.ts`, lines 438-442). |

## 10. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| Front matter | `id` | string | yes | `HLD-NNNN`, `PRD-NNNN`, `FDD-NNNN` or `ADR-NNNN`; the next number of the kind, computed by the CLI (ADR-0005). |
| Front matter | `slug` | string | yes | Kebab-case, at most 60 characters; taken from the name unless `--slug` is given (`src/spec/lifecycle.ts`, lines 152-155). |
| Front matter | `name` | string | yes | At least 3 characters (`src/spec/lifecycle.ts`, line 151). |
| Front matter | `artifact` | string | yes | The kind: `hld`, `prd`, `fdd` or `adr`. |
| Front matter | `type` | string | yes | A type of the kind; it cannot change after creation. |
| Front matter | `status` | string | yes | `draft` at creation; changed only by `kodi spec set-status`, or by a replacement's approval. |
| Front matter | `author` | string | yes | `Full Name <email>`, from `git config` (`src/templates/artifact.ts`, lines 57-59). |
| Front matter | `created` | string | yes | `YYYY-MM-DD HH:MM (UTC±HH:MM)`, on the local clock (`src/spec/lifecycle.ts`, lines 48-55). |
| Front matter | `open_questions` | integer | yes | Equals the filled rows of Open Questions; `kodi spec lint --fix` rewrites it. |
| Front matter | `derived_from` | list of IDs | yes | PRD, FDD and ADR only, at least one ID: a PRD names an HLD or a PRD, an FDD names PRDs, an ADR names an HLD, PRD or FDD (`src/spec/lint.ts`, lines 37-44). |
| Front matter | `related_adrs` | list of IDs | no | PRD and FDD only; the key is always written; ADR IDs; may be empty. |
| Front matter | `superseded_by` | ID | no | PRD, FDD and ADR only; the key is always written; empty until a replacement of the same kind is named. |

## 11. User Interface

- N/A: the lifecycle is a CLI with no screen; what each command answers when it refuses is in Error Handling.

## 12. Error Handling

| Condition | System response | Message |
|---|---|---|
| Any refusal | Prints the reason on stderr and exits 1, with no stack (`src/commands/spec.ts`, lines 88-97). | The reason, as in the rows below. |
| A PRD, FDD or ADR without `--from` | Refuses the creation. | `<kind> needs --from: <kinds it accepts>` |
| The root HLD, or an FDD's PRD, is not `approved` | Refuses the creation, listing each blocker. | `cannot create the <kind>:` then `<ID> is <status>; the HLD must be approved` or `<ID> is <status>; an FDD needs its PRD approved` |
| A move the kind does not have | Refuses, naming the moves allowed. | `<ID> is <from> and cannot move to "<to>". From <from> it can move to: <list>.` |
| A human-only move without both keys | Refuses. | `refused: only a human moves <ID> to <to> — a human runs it with --human and KODI_HUMAN=1.` |
| A lint error on a move to `review` or `approved` | Refuses, listing the errors. | `<ID> cannot move to <to>:` then one line per error, with its rule |
| A related ADR, or an FDD's PRD, not `approved` | Refuses the approval. | `<ID> cannot be approved before <ID> (<status>)` |
| Supersede of a document that is not approved | Refuses. | `<ID> is <status>; only an approved artifact is superseded` |
| Supersede by a document of another kind | Refuses. | `<ID> is replaced by an artifact of its own kind; <ID> is not <kind>` |
| Cancel with no replacement waiting | Refuses. | `<ID> has no replacement waiting for approval` |
| The chain of an HLD is not ready | `kodi spec ready` exits 1; `kodi tickets create` refuses, listing each blocker. | `<HLD> is not ready for tickets.` |

## 13. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Security | A human-only step needs both `--human` and `KODI_HUMAN=1`, so no single habit of an agent reaches it (`src/human.ts`; ADR-0003). |
| NFR-02 | Integrity | A document becomes `deprecated` only through the approval of its replacement, so an approved document is never left without a successor (`src/spec/lifecycle.ts`). |
| NFR-03 | Determinism | The CLI computes every number and writes every front matter; no agent picks one (`src/spec/store.ts`; ADR-0005). |
| NFR-04 | Usability | Every refusal states what stands in its way, and exits non-zero (`src/commands/spec.ts`, lines 88-97). |

## 14. Assumptions and Dependencies

### Assumptions

- Agents create and move documents only through `kodi spec`.
- The human sets `KODI_HUMAN=1` in their own shell; the SessionStart hook never injects it, so an agent's session does not carry it (`src/human.ts`, lines 1-5).

### Dependencies

| Dependency | Owner |
|---|---|
| PRD-0002: documents, kinds, types and statuses | kodi |
| ADR-0003: only a human approves | kodi |
| ADR-0005: one folder per HLD, global numbering, the CLI owns front matter | kodi |
| ADR-0006: everything derives from an approved HLD | kodi |
| Project configuration (HLD-0002): `paths.hld` | kodi |
| git: `git config` | External |

## 15. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for the document lifecycle
    Container_Boundary(spec, "kodi spec") {
        Component(cmd, "Spec command", "src/commands/spec.ts", "new, set-status, supersede, ready")
        Component(life, "Lifecycle", "src/spec/lifecycle.ts", "Creation gate, moves, supersede, readiness")
        Component(chain, "Chain", "src/spec/chain.ts", "Root HLD, chain, Derived Artifacts")
        Component(lint, "Lint", "src/spec/lint.ts", "Checks as the target status")
        Component(guard, "Human guard", "src/human.ts", "--human and KODI_HUMAN=1")
    }
    Component_Ext(tickets, "Ticket creation", "src/providers/base.ts", "Runs the readiness check")
    Rel(cmd, life, "Calls")
    Rel(life, chain, "Finds the root HLD and the chain")
    Rel(life, lint, "Lints before a move")
    Rel(life, guard, "Checks human-only moves")
    Rel(tickets, life, "Asks readiness")
```

### Other Diagrams

```mermaid
stateDiagram-v2
    state "HLD" as H {
        [*] --> hdraft
        hdraft --> happroved: human, clean lint, no open question
        happroved --> hdraft: human reopens
    }
    state "PRD, FDD, ADR" as D {
        [*] --> draft
        draft --> review: clean lint as review, no open question
        review --> draft
        review --> approved: human, clean lint, related ADRs and source PRDs approved
        approved --> deprecated: named replacement approved
    }
```

## 16. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
