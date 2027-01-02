---
id: FDD-0023
slug: document-lifecycle
name: Document lifecycle
artifact: fdd
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2027-01-01 13:18 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2027-01-01 13:44 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0018
  - PRD-0010
related_adrs:
  - ADR-0021
  - ADR-0005
  - ADR-0022
superseded_by:
supersedes:
  - FDD-0014
---

# Document lifecycle

## Skeleton

1. **Overview** — Creation, moves, replace, correct, deprecate, readiness and migration.
2. **Scope** — HLD, PRD, FDD and ADR lifecycle; not tickets or tokens.
3. **References** — HLD-0011, PRD-0018, ADR-0021, ADR-0005, ADR-0022, FDD-0024, FDD-0022.
4. **Actors** — Agent, session, human, ticket creation, upgrade, board, git.
5. **Functional Requirements** — Gate, moves, links, replace, correct, deprecate, ready, context, migration.
6. **Functional Decomposition** — One function per lifecycle step, traced to requirements.
7. **Process Flows** — Create, approve, replace, correct, deprecate, transitions, checks, writes, migrate.
8. **Interfaces with Other Modules** — Serves tickets, board, agents; consumes approval, git, configuration.
9. **Business Rules** — Who moves what, what leaves together, what is final.
10. **Data Requirements** — Front matter fields, their order, kinds and migration states.
11. **User Interface** — Document sheet on the board; questions in the session.
12. **Error Handling** — Every refusal names its reason and exits non-zero.
13. **Non-Functional Requirements** — Human decides; links match; failed writes restore; migration idempotent.
14. **Assumptions and Dependencies** — Agents use `kodi spec`; the human answers and upgrades.
15. **Diagrams** — Lifecycle components, and the statuses as a state machine.
16. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The lifecycle of an HLD, PRD, FDD or ADR: the creation gate and scaffold of `kodi spec new`, the status moves and what each needs, replacing (`kodi spec supersede`), correcting (`kodi spec amend`) and deprecating (`kodi spec deprecate`) a document, the links kept on both sides, the writes when one answer changes several documents, `kodi spec ready`, the corrections in `kodi spec context` and on the board, and the front matter migration `kodi upgrade` runs. |
| Purpose | Details PRD-0018 to the level of commands, rules, fields, flows and refusals. Replaces FDD-0014: a replaced document becomes `superseded`, a corrected one `amended`, and `deprecated` is left for one that stopped being true. The approval question and token are in FDD-0024. |

## 2. Scope

### In Scope

- The creation gate of each kind, and the file and front matter `kodi spec new` writes.
- The status moves of each kind, and the preconditions of each move.
- The approval check on approving or deprecating a document and on reopening an HLD.
- The approver and date written on approval, and removed on reopening an HLD.
- `kodi spec supersede`, `kodi spec amend` and `kodi spec deprecate`, and cancelling the first two.
- What happens to the corrections of a document that leaves force, and to a document whose correction leaves force.
- The links kept on both documents, and the lint rules that check them.
- Every check that demanded `approved` and now accepts `amended`.
- Reopening an approved HLD.
- `kodi spec ready`, and its use by ticket creation; which documents a new ticket may cite.
- The corrections named by `kodi spec context` and by the board.
- The protection of an ADR in force from edits.
- The migration of existing documents in `kodi upgrade`, and how a document not migrated yet is read.

### Out of Scope

- What each kind, type and status means: PRD-0018 holds it.
- The approval question, the approval token, the store and the guards on them: FDD-0024 holds them.
- The folder layout and numbering: ADR-0005 decides them.
- The rules `kodi spec lint` checks for each type, beyond statuses, links and their effect on a move: template internals are code-only.
- Ticket statuses, sub tasks, board sync, and how a ticket command reports a refused source: FDD-0022 holds them.
- When the planning commands replace, correct or deprecate a document: FDD-0025 holds it.
- The rest of `kodi upgrade`, the 1.x move included: FDD-0004 holds it.
- New statuses for HLDs and tickets; changing the text of a document in the migration.

## 3. References

| Reference | Description |
|---|---|
| HLD-0011 | Parallel sub tasks and document statuses: the source of the new statuses, links and migration. |
| PRD-0018 | The documents module this FDD details. |
| PRD-0010 | Approval by a mandatory question: the approver record and the removal of the keys. |
| ADR-0021 | Only a human approves or deprecates, by answering the mandatory approval question; superseded, amended and deprecated told apart. |
| ADR-0005 | One folder per HLD, global numbering, the CLI owns the front matter. |
| ADR-0022 | Everything derives from an approved HLD: the creation gate and the readiness check. |
| ADR-0018 | The ticket data of the board carries only the ID, name and status of a cited document. |
| FDD-0024 | The approval question, the approval token, its check and the approver fields. |
| FDD-0022 | The ticket lifecycle, which runs the readiness check and the citation check. |
| FDD-0004 | `kodi upgrade`, which runs the migration. |
| FDD-0014 | The version this FDD replaces. |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Agent | user | Creates documents, fills their bodies, lints them, moves them between `draft` and `review`, names replacements and corrections, and may propose a deprecation. |
| Session | system | Asks the human the approval question and, on the approving answer, runs the approval, deprecation or reopen command. |
| Human | user | Approves and deprecates documents and reopens HLDs by answering the approval question; runs `kodi upgrade`. |
| Ticket creation | system | `kodi tickets create` runs the readiness check and the citation check before it creates a ticket. |
| `kodi upgrade` | system | Runs the document migration and prints its report. |
| Board | system | Shows the status, the links and the corrections of a document. |
| git | system | `git config` gives the author written into a new document's front matter, and the approver written on approval. |

## 5. Functional Requirements

| ID | Requirement | Source |
|---|---|---|
| FR-01 | `kodi spec new` creates a PRD, an FDD or an ADR only with `--from`, naming what it derives from. | PRD-0018#FR-08 |
| FR-02 | `kodi spec new` creates a PRD or an ADR only when the HLD at its root is `approved`, and an FDD only when, in addition, each PRD it derives from is in force (ADR-0022). | PRD-0018#FR-08 |
| FR-03 | `kodi spec new` writes the file from the template of its type, with every template comment stripped, in `draft`, and fills the front matter: ID, slug, name, type, status, author from `git config`, date, `open_questions` and the links (ADR-0005). | PRD-0018#FR-07 |
| FR-04 | `kodi spec set-status` allows a PRD, FDD or ADR `draft → review`, `review → draft` and `review → approved`, and an HLD `draft → approved` and `approved → draft`; no other status is set with it. | PRD-0018#FR-15 |
| FR-05 | Leaving `draft` needs a clean lint at the target status and no open question. | PRD-0018#FR-15 |
| FR-06 | `approved` also needs every ADR in `related_adrs` in force and, for an FDD, every PRD it derives from in force. | PRD-0018#FR-15 |
| FR-07 | `approved`, deprecating a document, and reopening an HLD require a valid approval token for the ID and the action (`approve`, `deprecate` or `reopen`); the CLI runs the approval check of FDD-0024 (ADR-0021). | PRD-0018#FR-16 |
| FR-08 | `kodi spec supersede <old> --by <new>` names a replacement of the same kind for a PRD, FDD or ADR in force; the replacement is still in `draft` or `review`; naming needs no approval token. | PRD-0018#FR-17 |
| FR-09 | The old document stays in force until its replacement is approved; approving the replacement makes it `superseded`. | PRD-0018#FR-17 |
| FR-10 | `kodi spec supersede <old> --cancel` withdraws a replacement that is not approved, on both documents. | PRD-0018#FR-17 |
| FR-11 | Reopening an approved HLD leaves what derives from it as it is, and blocks new derived documents and tickets until it is approved again. | PRD-0018#FR-08 |
| FR-12 | `kodi spec ready <HLD>` walks `derived_from` from the HLD and exits non-zero unless the HLD is `approved` and everything else is in force with no open question, leaving out the documents FR-30 names. | PRD-0018#FR-18 |
| FR-13 | `kodi tickets create` runs the check of `kodi spec ready` and refuses when the HLD is not ready (ADR-0022). | PRD-0018#FR-18 |
| FR-14 | On approval, the CLI writes `approved_by` and `approved_at` into the document's front matter (FDD-0024). | PRD-0018#FR-16 |
| FR-15 | Reopening an HLD removes `approved_by` and `approved_at` from its front matter. | PRD-0018#FR-16 |
| FR-16 | `kodi spec lint` accepts `approved_by` and `approved_at` on an `approved`, `amended`, `superseded` or `deprecated` document, accepts their absence, and rejects them on a `draft` or `review` one. | PRD-0018#NFR-03 |
| FR-17 | No `kodi spec` command has an option, or reads an environment variable, that stands in for the approval token. | PRD-0010#FR-29 |
| FR-18 | `kodi spec amend <corrected> --by <correction>` names a correction of the same kind for a PRD, FDD or ADR in force; the correction is still in `draft` or `review` and corrects no other document; naming needs no approval token. | PRD-0018#FR-20 |
| FR-19 | `kodi spec amend <corrected> --by <correction> --cancel` withdraws a correction that is not approved, on both documents. | PRD-0018#FR-20 |
| FR-20 | Approving a correction makes it `approved` and the document it corrects `amended`; a document that is already `amended` stays so, with one more correction. | PRD-0018#FR-21 |
| FR-21 | `kodi spec deprecate <ID> --reason "<text>"` makes a PRD, FDD or ADR in force `deprecated` and writes the reason in `deprecated_reason`, only with a valid approval token for `deprecate`. | PRD-0018#FR-23 |
| FR-22 | On a document that is already `deprecated` and has no reason, the same command records the reason, with the same approval token, and changes nothing else. | PRD-0018#FR-36 |
| FR-23 | No command moves a document out of `superseded` or `deprecated`. | PRD-0018#FR-24 |
| FR-24 | When a document becomes `superseded`, its corrections taken along (BR-25) become `superseded` with the same `superseded_by`; when it becomes `deprecated`, they become `deprecated` with the same reason. | PRD-0018#FR-25 |
| FR-25 | When a correction is superseded and the document it corrects stays in force, the replacement takes its place in `amended_by`, at the same position, and names the corrected document in `amends`; the corrected document stays `amended`. | PRD-0018#FR-27 |
| FR-26 | When a correction is deprecated and the document it corrects stays in force, it leaves `amended_by`; the corrected document returns to `approved` when no correction in force is left. | PRD-0018#FR-28 |
| FR-27 | The CLI writes both sides of a link in the same command: `superseded_by` with `supersedes`, and `amended_by` with `amends`. | PRD-0018#FR-30 |
| FR-28 | `kodi spec lint` reports sides that do not match, a link to a document that does not exist or is of another kind, and a status that does not fit the links (Error Handling, rules `LNK-01` to `LNK-04`). | PRD-0018#FR-30 |
| FR-29 | Every check listed in "Checks that accept a document in force" accepts `amended` where it accepted only `approved`. | PRD-0018#FR-22 |
| FR-30 | `kodi spec ready` leaves out a `deprecated` document, and a `superseded` one whose chain of replacements ends in a document that is in force or `deprecated`; it lists each with why it is left out. | PRD-0018#FR-18 |
| FR-31 | A `superseded` or `deprecated` PRD, FDD or ADR is refused as a source of a new ticket, and as a source added to an existing one, in `derived_from` and in `related_adrs`; one an existing ticket already cited is accepted with a warning. The ticket commands ask this module (FDD-0022). | PRD-0018#FR-32 |
| FR-32 | `kodi spec context <TASK>` names, under the heading of each `amended` document the ticket cites, every correction in force: its ID, name and path, followed by the corrections of that correction. | PRD-0018#FR-19 |
| FR-33 | An Edit or Write on an ADR in force, `approved` or `amended`, is refused by the ADR edit guard, and `kodi spec link` refuses to change its links. | PRD-0018#FR-31 |
| FR-34 | The board's document sheet shows the status, `superseded_by`, `supersedes`, `amended_by`, `amends` and `deprecated_reason` of a document, each ID a link; the Documents page knows the six statuses. | PRD-0018#FR-33 |
| FR-35 | `kodi upgrade` migrates every PRD, FDD and ADR under `paths.hld` in one run, without asking: a `deprecated` document that names a replacement becomes `superseded`, and every replacement gets the `supersedes` side it lacks, one waiting for approval included. | PRD-0018#FR-34 |
| FR-36 | The migration writes the front matter only and leaves the rest of the file byte for byte. | PRD-0018#FR-35 |
| FR-37 | The migration leaves a `deprecated` document with no replacement as it is and, while it has no reason, reports it with the command that records one. | PRD-0018#FR-36 |
| FR-38 | The migration skips a document it cannot read (BR-41), and reports its path and why. | PRD-0018#FR-37 |
| FR-39 | The migration report names every file changed and what changed in it. | PRD-0018#FR-38 |
| FR-40 | When one command changes several documents, either all are written or none is: a failed write restores the files already written. | PRD-0018#FR-30 |
| FR-41 | A document not migrated yet is read, by every command, as the migration would leave it; lint reports it as a warning. | PRD-0018#NFR-05 |
| FR-42 | `kodi spec get <ID>` also prints what approving the document would replace and correct (BR-45), and the corrections that approving or deprecating it would take along, so the session can put them in the question. | PRD-0018#FR-26 |
| FR-43 | An approval or a deprecation is refused when the documents it replaces, the document it corrects, the reason or the corrections taken along differ from what the approval token holds (FDD-0024). | PRD-0018#FR-39 |
| FR-44 | The help of `kodi spec amend`, the `kodi-cli` skill and the documentation say that `kodi tickets amend` is another command, which edits a ticket. | PRD-0018#NFR-08 |
| FR-45 | When a document is deprecated, the documents that derive from it stay in force, and `kodi spec deprecate` lists the ones still in force, so the human decides about each (BR-46). | PRD-0018#FR-23 |

## 6. Functional Decomposition

| Function | Description | Related requirements |
|---|---|---|
| Creation gate | Checks `--from` and the status of the root HLD and, for an FDD, of each PRD it derives from. | FR-01, FR-02 |
| Scaffold | Takes the next number of the kind and writes the file from the template of its type, in `draft`, with the front matter filled. | FR-03 |
| Status moves | Allows only the moves the kind has. | FR-04, FR-23 |
| Move preconditions | Lints the document as the status it moves to; checks open questions, and the related ADRs and source PRDs before `approved`. | FR-05, FR-06 |
| Approval check | Checks the approval token of a human-only step before its preconditions, and consumes it after the step is written (FDD-0024). | FR-07, FR-17, FR-43 |
| Approver record | Writes the approver and date on approval; removes them on reopen; lint accepts them as FR-16 states. | FR-14, FR-15, FR-16 |
| Supersede | Names, or withdraws, the replacement of a document in force; on approval, supersedes what the approved document replaces. | FR-08, FR-09, FR-10 |
| Amend | Names, or withdraws, a correction; on approval, marks the corrected document. | FR-18, FR-19, FR-20 |
| Deprecate | Deprecates a document with its reason and lists what derives from it, or records the reason of one already deprecated. | FR-21, FR-22, FR-45 |
| Corrections | Lists the corrections a document takes along, moves them with it, and keeps `amended_by` right when a correction leaves force. | FR-24, FR-25, FR-26, FR-42 |
| Links | Writes both sides of a link; lint compares them. | FR-27, FR-28 |
| In force | The one answer to "is this document in force", which every check asks. | FR-29, FR-31, FR-33 |
| Group write | Writes several documents as one: all or none. | FR-40 |
| Reopen | Moves an approved HLD back to `draft`, which closes the creation gate and the readiness check. | FR-11 |
| Readiness | Walks the chain of an HLD and lists what blocks tickets and what is left out. | FR-12, FR-13, FR-30 |
| Corrections in view | Names corrections in a ticket's context and in the board's document sheet; tells the two `amend` commands apart. | FR-32, FR-34, FR-44 |
| Migration | Brings existing front matter to the new statuses and links, and reports it; reads a document not migrated as if it were. | FR-35, FR-36, FR-37, FR-38, FR-39, FR-41 |

## 7. Process Flows

### Create a derived document

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Agent | Runs `kodi spec new <kind> --type <type> --name <name> --from <ID>`. | The CLI checks the type, the name and the slug. |
| 2 | CLI | Checks the creation gate of the kind. | Refused when `--from` is missing, the root HLD is not `approved`, or, for an FDD, a PRD it derives from is not in force. |
| 3 | CLI | Takes the next number of the kind and writes the file in the folder of the root HLD. | A new document in `draft`, with its front matter filled. |
| 4 | CLI | Rewrites the Derived Artifacts table of the root HLD. | The HLD lists the new document. |
| 5 | Agent | Fills the body. | The document is ready for lint. |

### Move a PRD, FDD or ADR to approved

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Agent | Runs `kodi spec lint <ID> --fix`. | `open_questions` is rewritten; findings are listed. |
| 2 | Agent | Runs `kodi spec set-status <ID> review`. | The CLI lints the document as `review`; any error, or any open question, refuses the move. |
| 3 | Human | Answers `Approve` to the approval question; the session runs `kodi spec set-status <ID> approved`. | The CLI runs the approval check (FDD-0024); refused without a valid approval token. |
| 4 | CLI | Lints the document as `approved`, checks every ADR in `related_adrs` and, for an FDD, every PRD in `derived_from`, and checks what the document replaces or corrects (BR-28 to BR-30). | Refused when any check fails; the approval token stays for a retry. |
| 5 | CLI | Writes, as one group, the document (`approved`, approver, date) and every document the approval changes. | What it replaces is `superseded`, with the corrections taken along; what it corrects is `amended`. |
| 6 | CLI | Consumes the approval token and prints one line per document changed. | `ADR-0031 → approved`, `ADR-0013 → superseded, replaced by ADR-0031`, `ADR-0020 → superseded, replaced by ADR-0031`. |

### Approve or reopen an HLD

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Human | Answers `Approve` to the HLD's approval question; the session runs `kodi spec set-status <HLD> approved`. | The CLI runs the approval check, then lints the HLD as `approved`; any error or open question refuses the move. |
| 2 | CLI | Writes `status: approved`, the approver and the date; consumes the approval token. | PRDs and ADRs can now be created from the HLD. |
| 3 | Human | Answers `Reopen` to the HLD's reopen question; the session runs `kodi spec set-status <HLD> draft`. | After the approval check, the HLD is `draft`, its approver and date removed; what derives from it stays as it is. |
| 4 | CLI | Refuses new derived documents, and `kodi spec ready` fails. | No new document and no ticket until the HLD is approved again. |

### Replace a document in force

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Agent | Creates the replacement, of the same kind, with `kodi spec new`. | The replacement is in `draft`. |
| 2 | Agent | Runs `kodi spec supersede <old> --by <new>`. | The old document records `superseded_by: <new>` and keeps its status; the new one records the old in `supersedes`. |
| 3 | Session | Asks the replacement's approval question, with what it replaces and the corrections taken along, as `kodi spec get <new>` prints them (FDD-0024). | The human sees which document leaves force, and what leaves with it. |
| 4 | Human | Answers `Approve`; the session runs the approval. | The old document and its corrections are `superseded`, all naming the replacement. |
| 5 | CLI | When the old document was itself a correction, and the document it corrected stays in force, puts the replacement in its place. | That document stays `amended`, now by the replacement. |
| 6 | Agent | Runs `kodi spec supersede <old> --cancel` instead, while the replacement is not approved. | `superseded_by` is emptied and the old ID leaves `supersedes`; the old document keeps its status. |

### Correct a document in force

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Agent | Creates a document of the same kind with `kodi spec new`, and writes only the correction in it. | The correction is in `draft`. |
| 2 | Agent | Runs `kodi spec amend <corrected> --by <correction>`. | The correction records `amends: <corrected>`; the corrected one adds the correction to `amended_by` and keeps its status. |
| 3 | Human | Answers `Approve` to the correction's approval question, which names the document it corrects; the session runs `kodi spec set-status <correction> approved`. | The correction is `approved` and the corrected document `amended`; both are in force. |
| 4 | Agent | Runs `kodi spec amend <corrected> --by <correction> --cancel` instead, while the correction is not approved. | The link leaves both documents; the corrected one keeps its status. |

### Deprecate a document

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Agent or human | Says that a document in force stopped being true, and why. | The session has a reason of one line. |
| 2 | Session | Runs `kodi spec get <ID>` and asks the approval question for `deprecate`, with the reason and the corrections taken along (FDD-0024). | The human sees the document, the reason and what leaves with it. |
| 3 | Human | Answers `Approve`. | An approval token bound to the content, the reason and the corrections. |
| 4 | Session | Runs `kodi spec deprecate <ID> --reason "<the reason of the question>"`. | The CLI checks the kind and the status, then runs the approval check. |
| 5 | CLI | Refuses while the document, or a correction it takes along, has a replacement or a correction waiting for approval (BR-30). | The approval token stays; the refusal names what to cancel or approve. |
| 6 | CLI | Writes, as one group, the corrections taken along, the document this one corrected when there is one (FR-26), and last the document itself. | `deprecated`, each with `deprecated_reason`. |
| 7 | CLI | Consumes the approval token. | `ADR-0013 → deprecated`, `ADR-0020 → deprecated, with ADR-0013`. |
| 8 | CLI | Lists the documents still in force that derive from those it deprecated (BR-46). | None of them changed. |
| 9 | Session | Shows the list, and asks the human about each document on it, one by one: keep it, correct it, replace it or deprecate it. | A document the human keeps stays in force; any change follows its own flow and its own approval question. |

### Give the reason of a document already deprecated

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Human | Reads in the migration report that a document is `deprecated` with no reason, and tells the session the reason. | The session has a reason of one line. |
| 2 | Session | Asks the approval question for `deprecate`, whose status line says `deprecated`. | The human answers `Approve`. |
| 3 | Session | Runs `kodi spec deprecate <ID> --reason "<text>"`. | `deprecated_reason` is written; the status does not change. |

### Transitions

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Human | HLD `draft → approved`: `kodi spec set-status`. | Token `approve`; clean lint; no open question; approver written. |
| 2 | Human | HLD `approved → draft`: `kodi spec set-status`. | Token `reopen`; approver removed. |
| 3 | Agent | `draft → review`: `kodi spec set-status`. | Clean lint as `review`; no open question. |
| 4 | Agent | `review → draft`: `kodi spec set-status`. | No precondition; its links to what it replaces or corrects stay. |
| 5 | Human | `review → approved`: `kodi spec set-status`. | Token `approve`; clean lint as `approved`; related ADRs and source PRDs in force; approver written. |
| 6 | CLI | `approved → amended`: a correction is approved. | No command of its own; happens with transition 5 of the correction. |
| 7 | CLI | `amended → amended`: another correction is approved, or a correction is superseded by its replacement. | `amended_by` gains an ID, or one ID takes the place of another. |
| 8 | CLI | `amended → approved`: its last correction in force is deprecated. | `amended_by` has no correction in force left; the approver of the document is kept. |
| 9 | CLI | `approved → superseded` and `amended → superseded`: its replacement is approved. | `superseded_by` names the replacement; its corrections go along. |
| 10 | CLI | In-force correction `→ superseded`: the document it corrects is superseded. | Same `superseded_by` as that document. |
| 11 | Human | `approved → deprecated` and `amended → deprecated`: `kodi spec deprecate`. | Token `deprecate`; a reason; its corrections go along. |
| 12 | CLI | In-force correction `→ deprecated`: the document it corrects is deprecated. | Same `deprecated_reason` as that document. |
| 13 | CLI | `deprecated → superseded`: the migration only, for a document that already names its replacement. | The one correction of a past status; no command does it. |
| 14 | CLI | Anything else, and any move out of `superseded` or `deprecated`. | Refused. |

### Checks that accept a document in force

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Creation gate (`src/spec/lifecycle.ts`, `assertCanCreate`) | Checks each PRD a new FDD derives from. | Accepts `approved` and `amended`; the HLD check stays `approved` only. |
| 2 | Approval preconditions (`src/spec/lifecycle.ts`, `setStatus`) | Check the related ADRs and, for an FDD, the source PRDs. | Accept `approved` and `amended`. |
| 3 | Naming and cancelling a replacement (`src/spec/lifecycle.ts`, `supersede`, `cancelSupersede`) | Check the status of the old document. | Accept `approved` and `amended`. |
| 4 | Effect of an approval (`src/spec/lifecycle.ts`, `deprecateReplaced`) | Finds the documents the approved one replaces. | Takes `approved` and `amended`, and sets `superseded`. |
| 5 | Links (`src/spec/lifecycle.ts`, `changeLinks`) | Protects an ADR from new links. | Refuses for `approved` and `amended`. |
| 6 | Readiness (`src/spec/lifecycle.ts`, `readiness`) | Checks everything derived from the HLD. | Accepts `approved` and `amended`; leaves out as FR-30 states; the HLD stays `approved` only. |
| 7 | Ticket sources (`src/providers/base.ts`, `checkLinks`) | Checks each PRD and FDD a ticket derives from, and now each ADR that binds it. | On `create`, and for a source `kodi tickets amend` adds: a PRD or FDD must be in force with no open question, and an ADR must not be `superseded` or `deprecated`. On `amend`, a source the ticket already cited is accepted when it left force, with a warning that names its replacement (FDD-0022). |
| 8 | ADR edit guard (`src/hooks.ts`, `isApproved`, `guardAdr`) | Reads the status of the ADR file an Edit or Write names. | Refuses for `approved` and `amended`. |
| 9 | Placeholder rules (`src/spec/lint.ts`, `lintArtifact`) | Bind once a document is `approved`. | Bind for `approved` and `amended`. |
| 10 | Approver rule (`src/spec/lint.ts`, `lintApprover`) | Rejects the approver on `draft` and `review`. | Accepts it on the four other statuses. |
| 11 | Links to a document that left force (`src/spec/lint.ts`, `lintLinks`, `lintAdr`) | Warn on a link to a `deprecated` document. | Warn for `superseded` too, and name the status. |
| 12 | Replacement rules (`src/spec/lint.ts`, `lintSupersede`, and the schema of each kind) | Allow `superseded_by` on `approved` and `deprecated` only. | Allow it on `approved`, `amended` and `superseded`. |
| 13 | Output of an approval (`src/commands/spec.ts`, `set-status`) | Lists what the approval deprecated. | Lists what it superseded and amended; the JSON keys are `superseded` and `amended`. |

### Write several documents as one group

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | CLI | Works out the new front matter of every document the command changes, and runs every check on it. | A refusal here writes nothing. |
| 2 | CLI | Writes each new content to a temporary file beside its document. | A failure deletes the temporary files; no document changed. |
| 3 | CLI | Renames them into place in this order: corrections taken along; documents replaced or deprecated along; the corrected document whose `amended_by` or status changes; last, the document the command names. | The document the human answered for changes only once all the others have. |
| 4 | CLI | On a failed rename, puts back the previous content of the files already renamed. | Every document is as before; exits 1; the approval token stays. |
| 5 | CLI | After the last rename, consumes the approval token. | The step is done. |
| 6 | Session | After a crash between two renames, runs the same command again, or asks the question again when the token expired. | Documents already in the state the command gives count as done, and still count among what the question showed: replaced, corrected and taken along; the rest is written. |

### Check readiness for tickets

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Session | Runs `kodi spec ready <HLD>`. | The CLI collects the HLD and every document that derives from it, directly or through another, through documents that left force too. |
| 2 | CLI | Leaves out each `deprecated` document, and each `superseded` one whose chain of replacements ends in force or `deprecated`. | Each is listed with `left out: <why>`. |
| 3 | CLI | Checks the others for their status and their open questions. | One line per document, with what blocks it. |
| 4 | CLI | Exits 0 when nothing blocks, non-zero otherwise. | `kodi tickets create` runs the same check and refuses when it fails. |

### Migrate existing documents

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Human | Runs `kodi upgrade`. | The harness is upgraded first (FDD-0004); the migration is its last step, on every upgrade that is not refused, whatever the recorded version. |
| 2 | CLI | Reads every PRD, FDD and ADR under `paths.hld`, in order of kind and number; never the archive folder `docs/kodi-v1`. | Tickets and HLDs are not read for migration. |
| 3 | CLI | Sets aside each document it cannot read (BR-41). | Reported under `Skipped`, not changed. |
| 4 | CLI | For each `deprecated` document that names a replacement in `superseded_by`, sets `status: superseded`. | `superseded_by`, the approver and the date stay as they are. |
| 5 | CLI | For each document that is named in the `superseded_by` of another, adds the missing IDs to its `supersedes`, in order of number. | Both sides match, for a replacement in force or still waiting. |
| 6 | CLI | Leaves each `deprecated` document with no `superseded_by` as it is. | Reported when it has no `deprecated_reason`. |
| 7 | CLI | Writes each changed file once, replacements first, each one atomically. | A file that cannot be written is reported as skipped with the error; the others go on. |
| 8 | CLI | Prints the report (User Interface). | Exits 1 when a file could not be written; 0 otherwise. |
| 9 | Human | Reviews the changes in git and commits them. | The next `kodi upgrade` changes nothing more. |

## 8. Interfaces with Other Modules

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| Tickets (FDD-0022) | provides | The readiness of an HLD's chain, checked before a ticket is created; whether a document may be cited as a source, and what replaced one that left force; the context of a ticket with the corrections |
| Lint (HLD-0003) | consumes | The findings of a document, linted as the status it moves to |
| Approval check (FDD-0024) | consumes | Whether a valid approval token exists for the ID, the action, what is replaced and corrected, the reason and the corrections taken along; its consumption after the step |
| Approval question (FDD-0024) | provides | What an approval replaces and corrects, and the corrections a replacement or a deprecation takes along |
| `kodi upgrade` (FDD-0004) | provides | The document migration and the lines of its report |
| Project configuration (HLD-0002) | consumes | `paths.hld`, the root of the HLD folders |
| git | consumes | The author written into the front matter, and the approver written on approval, from `git config` |
| Board document sheet and Documents page (HLD-0007) | provides | The front matter of a document, links and approver included; the ticket data gains no field (ADR-0018) |

## 9. Business Rules

| ID | Rule |
|---|---|
| BR-01 | An HLD needs nothing to be created; a PRD, FDD or ADR needs at least one `--from`. |
| BR-02 | A PRD or ADR is created only when the HLD at the root of each `--from` is `approved`. |
| BR-03 | An FDD is created only when the root HLD is `approved` and each PRD in `--from` is in force. |
| BR-04 | A new document is always `draft`, with `open_questions: 0` and, outside an HLD, an empty `superseded_by`; the other link fields are absent. |
| BR-05 | An HLD has no `review`: the human approves it from `draft`. |
| BR-06 | A document becomes `superseded` only when its named replacement is approved, or along with the document it corrects. |
| BR-07 | A move to `review` or `approved` lints the document as the status it moves to; any lint error refuses the move. |
| BR-08 | Linted as any status but `draft`, every Skeleton entry needs at most 10 words (rule `SEC-02`), every section needs content or `N/A` and why, and Open Questions needs no row. |
| BR-09 | Linted as `approved` or `amended`, a document also holds no template placeholder in curly braces and no "to be decided" marker. |
| BR-10 | `kodi spec lint` lints a document as its current status, so on a `draft` it does not report the rules that bind from `review` on, such as the 10-word Skeleton limit of BR-08. |
| BR-11 | `approved` needs every ADR in `related_adrs` in force and, for an FDD, every PRD in `derived_from` in force. |
| BR-12 | `approved`, deprecating a document, and moving an approved HLD back to `draft` need a valid approval token for the ID and action, written from the human's answer to the approval question; the session runs the command (ADR-0021; FDD-0024). |
| BR-13 | Approving a document supersedes every document in force whose `superseded_by` names it. |
| BR-14 | Only a PRD, FDD or ADR in force is superseded, by a document of the same kind, not by itself. |
| BR-16 | `supersede --cancel` works only on a document in force that names a replacement; it changes the link on both documents and nothing else. |
| BR-17 | Reopening an HLD leaves what derives from it as it is; the creation gate and `kodi spec ready` refuse while it is `draft`. |
| BR-18 | The chain of an HLD is every PRD, FDD and ADR that names it in `derived_from`, then whatever names those; tickets are not in it. |
| BR-19 | `kodi spec ready` blocks on an HLD that is not `approved`, and on any other document of the chain that is not in force or has an open question, except those left out (FR-30). |
| BR-20 | The approval check runs before the step's preconditions; the approval token is consumed only after the step is written (FDD-0024#BR-08). |
| BR-21 | The approver and date are written on every approval, an HLD's included, and removed only by reopening an HLD; an `amended`, `superseded` or `deprecated` document keeps them. |
| BR-22 | A document approved before the approver record existed has no approver and date; lint accepts that. |
| BR-23 | A PRD, FDD or ADR is in force when it is `approved` or `amended`. |
| BR-24 | A document is `amended` exactly while at least one document in its `amended_by` is in force; a correction waiting for approval is in the list but does not change the status. |
| BR-25 | The corrections a document takes along are the corrections in force in its `amended_by`, then the corrections in force of each of those, each once, in order of number. For a document waiting for approval, they are those of every document it replaces. |
| BR-26 | A document that replaces or corrects another is named while it is in `draft` or `review`, never once it is in force: only the human's answer to its approval question supersedes or amends the other. |
| BR-27 | A correction has one target. Naming a second one, or naming it as the replacement of the document it corrects, is refused; withdraw the first link to change it. |
| BR-28 | One document may replace several. When it replaces corrections, they must all correct the same document, and its own `amends`, when it has one, must be that document: taking their place may not give it two targets. |
| BR-29 | Naming another replacement for a document that already has one waiting takes the place of the earlier one, on both sides. |
| BR-30 | A document does not leave force while it, or a correction it takes along, has a correction waiting for approval, or a replacement waiting other than the one being approved: each is approved or cancelled first, so no draft is left correcting a document that left force. |
| BR-31 | A document that leaves force together with its corrections keeps `amended_by`, and they keep `amends`: history of what corrected it. |
| BR-32 | A correction that leaves force while the document it corrects stays in force loses `amends`, as that document loses its ID in `amended_by`. |
| BR-33 | Only its corrections move with a document that leaves force; no command changes the status of anything else because of it. |
| BR-34 | The reason is one line of 1 to 300 characters, trimmed; it is written once and no command changes it. |
| BR-35 | The same `deprecate` command on a document already `deprecated` with a reason is refused. |
| BR-36 | Deprecating needs no clean lint: a document that stopped being true is not repaired first. |
| BR-37 | `kodi spec supersede`, `kodi spec amend` and the two cancels need no approval token: they change no status. |
| BR-38 | A new ticket, or a source added to an existing one, may cite a PRD or FDD in force with no open question, and an ADR that is not `superseded` or `deprecated`. A source an existing ticket already cited stays valid after it leaves force. |
| BR-39 | The migration changes nothing in a document that already has the statuses and links it would write, so a second run changes no file. |
| BR-40 | The migration asks nothing and needs no approval token: the human already approved each replacement, and the migration only gives that outcome its new name. |
| BR-41 | The migration cannot read a document when its front matter is missing or not valid YAML, its kind, type or status is unknown, its fields are not the ones the CLI writes in their order, or its `superseded_by` names itself, a document that does not exist, is of another kind or was itself skipped, or leads back to it through a chain of replacements. |
| BR-42 | A document not migrated yet is one that is `deprecated` and names a replacement (read as `superseded`), that is named in a `superseded_by` and has no `supersedes` field (read from the other side), or that is `deprecated` with neither a replacement nor a reason. |
| BR-43 | A command that writes `supersedes` into a document not migrated yet writes every document that names it in `superseded_by`, not only the new one. |
| BR-44 | `kodi spec lint` exits non-zero on an error, not on a warning, so documents not migrated do not fail a check. |
| BR-45 | What an approval replaces is every document whose `superseded_by` names the approved one. What it corrects is the document in its `amends` or, when it replaces a correction, the document that correction corrects, if that document stays in force. |
| BR-46 | The list of a deprecation holds every PRD, FDD and ADR in force that derives from a document it deprecated, corrections taken along included, directly or through another document; each once, in order of kind and number. It is information: it stops nothing, and is not part of the approval token. |

## 10. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| Front matter | `id` | string | yes | `HLD-NNNN`, `PRD-NNNN`, `FDD-NNNN` or `ADR-NNNN`; the next number of the kind, computed by the CLI (ADR-0005). |
| Front matter | `slug` | string | yes | Kebab-case, at most 60 characters; taken from the name unless `--slug` is given. |
| Front matter | `name` | string | yes | At least 3 characters. |
| Front matter | `artifact` | string | yes | The kind: `hld`, `prd`, `fdd` or `adr`. |
| Front matter | `type` | string | yes | A type of the kind; it cannot change after creation. |
| Front matter | `status` | string | yes | HLD: `draft` or `approved`. PRD, FDD, ADR: `draft`, `review`, `approved`, `amended`, `superseded` or `deprecated`. Changed only by the commands and effects of Transitions. |
| Front matter | `author` | string | yes | `Full Name <email>`, from `git config`. |
| Front matter | `created` | string | yes | `YYYY-MM-DD HH:MM (UTC±HH:MM)`, on the local clock. |
| Front matter | `approved_by` | string | no | `Full Name <email>`, from `git config`; written on approval, removed on reopen (FDD-0024). |
| Front matter | `approved_at` | string | no | `YYYY-MM-DD HH:MM (UTC±HH:MM)`, as `created`; written and removed with `approved_by` (FDD-0024). |
| Front matter | `open_questions` | integer | yes | Equals the filled rows of Open Questions; `kodi spec lint --fix` rewrites it. |
| Front matter | `derived_from` | list of IDs | yes | PRD, FDD and ADR only, at least one ID: a PRD names an HLD or a PRD, an FDD names PRDs, an ADR names an HLD, PRD or FDD. |
| Front matter | `related_adrs` | list of IDs | no | PRD and FDD only; the key is always written; ADR IDs; may be empty. |
| Front matter | `superseded_by` | ID | no | PRD, FDD and ADR only; the key is always written; one document of the same kind. Empty on `draft`, `review` and a migrated `deprecated`; the waiting replacement on `approved` and `amended`; required on `superseded`. |
| Front matter | `supersedes` | list of IDs | no | PRD, FDD and ADR only; the key is written only when it holds an ID; every document of the same kind whose `superseded_by` names this one, corrections taken along included, in order of number. |
| Front matter | `amended_by` | list of IDs | no | PRD, FDD and ADR only; the key is written only when it holds an ID; the corrections of this document, in force or waiting, in the order they were named. Never on `draft` or `review`. |
| Front matter | `amends` | ID | no | PRD, FDD and ADR only; the key is written only when it holds an ID; the one document of the same kind this one corrects. |
| Front matter | `deprecated_reason` | string | no | PRD, FDD and ADR only; written with `deprecated`; one line, 1 to 300 characters. Never on another status. |
| Front matter | Order of the fields | rule | yes | `id`, `slug`, `name`, `artifact`, `type`, `status`, `author`, `created`, `approved_by`, `approved_at`, `open_questions`, `derived_from`, `related_adrs`, `superseded_by`, `supersedes`, `amended_by`, `amends`, `deprecated_reason`. An ADR has no `related_adrs`; an HLD stops at `open_questions`. Rule `FM-02` accepts an optional key left out and no other difference. |
| `kodi spec supersede` | `<old>`, `--by <new>`, `--cancel` | arguments | yes | `--by` or `--cancel`, not both. |
| `kodi spec amend` | `<corrected>`, `--by <correction>`, `--cancel` | arguments | yes | `--by` always, since a document can have several corrections; `--cancel` withdraws the one named. |
| `kodi spec deprecate` | `<ID>`, `--reason <text>` | arguments | yes | The same text as the `Reason` line of the approval question. |
| `kodi spec get` | `replaces` | list of IDs | no | Computed (BR-45); printed for a `draft` or `review` document, when it is not empty; `replaces` in the JSON output. |
| `kodi spec get` | `corrects` | ID | no | Computed (BR-45); printed for a `draft` or `review` document, when there is one; `corrects` in the JSON output. |
| `kodi spec deprecate --json` | `still_in_force` | list of IDs | yes | The list of BR-46; may be empty. |
| `kodi spec get` | `takes along` | list of IDs | no | Computed, not stored (BR-25); printed when it is not empty; `takesAlong` in the JSON output. |
| `kodi spec ready --json` | `left_out` | string | no | Why a document is left out of the check; absent when it is checked. |

## 11. User Interface

| Screen | Element | Behavior |
|---|---|---|
| Claude Code session | Approval question (approve, deprecate, reopen) | As FDD-0024 defines; the CLI's refusal text is in Error Handling. |
| Board, document sheet | Status and front matter lines | The status beside the title; one line per front matter field, the new ones included; each document ID a link that opens that document. |
| Board, document sheet | Notice of a replacement | `superseded`: "Replaced by" and the link. In force with a replacement waiting: "Will be replaced, once it is approved, by" and the link. |
| Board, document sheet | Notice of corrections | `amended`: "Corrected by" and one link per correction in force; the sheet of the correction says "Corrects" and links back. A correction waiting for approval reads "Will be corrected, once it is approved, by". |
| Board, document sheet | Notice of a deprecation | `deprecated`: "No longer true" and the reason; without one, "No reason recorded". |
| Board, Documents page | Status dot and its legend | `draft`, `review`, `approved`, `amended`, `superseded` and `deprecated`, each told apart by its name as well as its color. |
| Output of `kodi spec context` | Line under the heading of an amended document | `Corrected by: ADR-0020 — <name> (<path>). Read it with this document; where they differ, the correction holds.` One line per correction in force. |
| Output of `kodi spec deprecate` | Documents that derive from it | `Still in force, and derived from what was deprecated; decide about each one:` then `<ID>  <status>  <name>` per document. Not printed when there is none. |
| Output of `kodi upgrade` | Changed documents | `Documents migrated (front matter only; review them with git diff):` then, per file, `<path>: deprecated -> superseded (superseded_by ADR-0015)` or `<path>: supersedes ADR-0003`; both changes of one file on one line, joined by `; `. |
| Output of `kodi upgrade` | Skipped documents | `Documents skipped, not changed:` then `<path>: <why>`. |
| Output of `kodi upgrade` | Deprecated without a reason | `Deprecated with no replacement and no reason. Tell the session why each one stopped being true:` then `<ID>  <path>: kodi spec deprecate <ID> --reason "<why>", after the approval question`. |
| Output of `kodi upgrade` | Nothing to do | `Documents: nothing to migrate.` A heading with no row is not printed. |

### Design References

| Reference | Link |
|---|---|
| None | N/A: the board notices follow the existing style of the document sheet; the rest is a CLI with no mockup. |

## 12. Error Handling

| Condition | System response | Message |
|---|---|---|
| Any refusal | Prints the reason on stderr and exits 1, with no stack. | The reason, as in the rows below. |
| A PRD, FDD or ADR without `--from` | Refuses the creation. | `<kind> needs --from: <kinds it accepts>` |
| The root HLD is not `approved`, or an FDD's PRD is not in force | Refuses the creation, listing each blocker. | `cannot create the <kind>:` then `<ID> is <status>; the HLD must be approved` or `<ID> is <status>; an FDD needs its PRD in force (approved or amended)` |
| A move the kind does not have | Refuses, naming the moves allowed. | `<ID> is <from> and cannot move to "<to>". From <from> it can move to: <list>.`; for `superseded` and `deprecated`, `<from> is final.` |
| `set-status` to `superseded`, `amended` or `deprecated` | Refuses, naming the command that leads there. | `<ID> becomes superseded when its replacement is approved. Name it: kodi spec supersede <ID> --by <new>`; `<ID> becomes amended when its correction is approved. Name it: kodi spec amend <ID> --by <correction>`; `<ID> is deprecated with: kodi spec deprecate <ID> --reason "<why>"` |
| A human-only step without a valid approval token | Refuses, as FDD-0024 Error Handling states for a missing, expired or mismatched approval token. | `refused: <ID> needs the human's "<label>" on the approval question (<action>). Ask it, then run this command again. If it was answered, the approval hook recorded nothing: check it is wired (kodi upgrade).` |
| A lint error on a move to `review` or `approved` | Refuses, listing the errors. | `<ID> cannot move to <to>:` then one line per error, with its rule |
| A related ADR, or an FDD's PRD, not in force | Refuses the approval. | `<ID> cannot be approved before <ID> (<status>)` |
| Supersede or amend of a document that is not in force | Refuses. | `<ID> is <status>; only a document in force (approved or amended) is superseded`, or `is corrected` |
| Supersede or amend of an HLD or a ticket | Refuses. | `<ID> cannot be superseded: only a PRD, an FDD or an ADR can`, or `cannot be corrected` |
| Supersede or amend by a document of another kind | Refuses. | `<ID> is replaced by an artifact of its own kind; <ID> is not <kind>`, or `is corrected by` |
| Supersede or amend by itself | Refuses. | `<ID> cannot supersede itself`, or `cannot correct itself` |
| Supersede or amend by a document that is not `draft` or `review` | Refuses. | `<ID> is <status>; a replacement is named before it is approved, so the human's answer covers it`, or `a correction is named` |
| The correction already corrects another document, or a replacement would get two targets | Refuses. | `<ID> already corrects <ID>; a correction has one target. Withdraw it first: kodi spec amend <ID> --by <ID> --cancel`, or `<ID> cannot replace <ID>: it would correct both <ID> and <ID>` |
| A document named both as correction and as replacement of the same one | Refuses. | `<ID> is named to correct <ID>; it cannot also replace it`, or the reverse |
| Cancel with no replacement waiting | Refuses. | `<ID> has no replacement waiting for approval` |
| Cancel of a correction that is not waiting | Refuses. | `<ID> is not a correction of <ID> waiting for approval` |
| `amend` without `--by` | Refuses. | `amend needs --by <ID of the correction>` |
| `deprecate` without a reason, or with one of more than a line or 300 characters | Refuses before the approval check; the approval token stays. | `deprecate needs --reason "<why it stopped being true>", one line of at most 300 characters` |
| `deprecate` of an HLD, of a `draft` or `review`, of a `superseded`, or of a `deprecated` with a reason | Refuses. | `<ID> cannot be deprecated: only a PRD, an FDD or an ADR can`; `<ID> is <status>; only a document in force is deprecated`; `<ID> is already deprecated: <reason>` |
| Something waits for approval on a document that would leave force | Refuses; the approval token stays. | `<ID> cannot leave force while <ID> waits to correct it: approve it, or run kodi spec amend <ID> --by <ID> --cancel`, or `waits to replace it` with `kodi spec supersede <ID> --cancel` |
| What is replaced or corrected, the corrections taken along or the reason changed after the answer | Refuses, deletes the approval token (FDD-0024). | The message of FDD-0024 for what changed. |
| A write fails in a group | Restores what was written, keeps the approval token, exits 1. | `<ID> was not changed: could not write <path> (<error>). Every document was left as it was; run this command again.` |
| A restore fails too | Exits 1, naming the files. | `could not restore <paths>: check them with git diff, then run this command again.` |
| The chain of an HLD is not ready | `kodi spec ready` exits 1; `kodi tickets create` refuses, listing each blocker. | `<HLD> is not ready for tickets.` |
| A `superseded` document whose chain of replacements ends in neither force nor `deprecated` | `kodi spec ready` blocks on it. | `superseded by <ID>, which is <status>` |
| A new ticket cites a document that left force, or `kodi tickets amend` adds one | Refuses (FDD-0022). | `<field>: <ID> is superseded by <ID>; cite the one in force`, or `<field>: <ID> is deprecated: <reason>` |
| `kodi tickets amend` keeps a source the ticket already cited and that left force | Accepts the edit and warns, naming the replacement (FDD-0022). | As FDD-0022 states |
| Edit or Write on an ADR in force | The ADR edit guard refuses (exit 2). | `refused: <path> is an ADR in force (<status>). Changing a decision is a new ADR (kodi spec new adr) that replaces it (kodi spec supersede) or corrects it (kodi spec amend) once the human approves it.` |
| `kodi spec link` on an ADR in force | Refuses. | `<ID> is <status>: an ADR in force is not edited, only replaced or corrected` |
| Lint `LNK-01`, error: the two sides of a link differ | Reports it. | `supersedes: <ID> does not name this document in superseded_by`, and the same for `superseded_by`, `amends` and `amended_by` with their other side |
| Lint `LNK-02`, error: a link names no document of the same kind, the document itself, or an ID twice | Reports it; the kind's own rule (`PRD-08`, `FDD-08`, `ADR-09`) still reports it for `superseded_by`. | `<field>: <ID> is not an existing <kind>`, `<field>: the artifact names itself`, `<field>: an ID is listed twice` |
| Lint `LNK-03`, error: the status does not fit the links | Reports it. | `superseded needs superseded_by`; `superseded_by: <ID> is <status>, so it replaced nothing`; `amended needs a correction in force in amended_by`; `approved, but <ID> in amended_by is in force: it is amended`; `<status>, but its correction <ID> is still in force`; `deprecated_reason belongs to a deprecated document only`; `a <status> document has no <field>` |
| Lint `LNK-04`, warning: the document is not migrated yet, or deprecated with no reason | Reports it; does not fail the lint. | `not migrated: it was replaced by <ID>, so it is superseded; run kodi upgrade`; `not migrated: supersedes is missing <IDs>; run kodi upgrade`; `deprecated with no reason; record it with kodi spec deprecate <ID> --reason "<why>"` |
| The migration cannot read a document | Skips it, reports it, goes on. | `<path>: <why>`, for example `front matter is not valid YAML` or `superseded_by ADR-0099 does not exist` |
| The migration cannot write a document | Reports it, goes on with the others, exits 1. | `<path>: could not be written (<error>); run kodi upgrade again` |

## 13. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Security | A human-only step needs a valid approval token written from the human's answer to the approval question, so no habit of an agent reaches it (ADR-0021; FDD-0024). |
| NFR-02 | Integrity | A document becomes `superseded` or `amended` only through the human's approval of the document that replaces or corrects it, or along with the document it corrects; it becomes `deprecated` only through the human's answer, with a reason. |
| NFR-03 | Determinism | The CLI computes every number and writes every front matter; no agent picks one (ADR-0005). |
| NFR-04 | Usability | Every refusal states what stands in its way, and exits non-zero. |
| NFR-05 | Integrity | Both sides of a link are written in one command, all or none, and lint reports any difference. |
| NFR-06 | Reliability | A failed or interrupted group write is completed by running the same command again. |
| NFR-07 | Reliability | Running the migration again changes no file (PRD-0018#NFR-06). |
| NFR-08 | Safety | The migration never reads or writes `docs/kodi-v1`, and never changes the text of a document (PRD-0018#NFR-07). |
| NFR-09 | Compatibility | Every `kodi spec` and `kodi tickets` command works on documents not migrated yet (PRD-0018#NFR-05). |
| NFR-10 | Auditability | Every migrated file is listed, and a deprecated document keeps its reason in its front matter. |

## 14. Assumptions and Dependencies

### Assumptions

- Agents create and move documents only through `kodi spec`.
- The human approves, deprecates and reopens by answering the approval question in the session; the approval hooks are wired (`kodi init`, `kodi upgrade`).
- The human runs `kodi upgrade`, reviews the migration in git and commits it; until then a newer kodi meets documents not migrated.
- One session at a time changes the status of documents in a checkout.

### Dependencies

| Dependency | Owner |
|---|---|
| PRD-0018: documents, kinds, types and statuses | kodi |
| PRD-0010: approval by a mandatory question | kodi |
| ADR-0021: approval by a mandatory question | kodi |
| ADR-0005: one folder per HLD, global numbering, the CLI owns front matter | kodi |
| ADR-0022: everything derives from an approved HLD | kodi |
| FDD-0024: approval question, token and guards | kodi |
| FDD-0022: ticket lifecycle, which asks for readiness and citation | kodi |
| FDD-0004: `kodi upgrade`, which runs the migration | kodi |
| Project configuration (HLD-0002): `paths.hld` | kodi |
| git: `git config` | External |

## 15. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for the document lifecycle
    Container_Boundary(spec, "kodi spec") {
        Component(cmd, "Spec command", "src/commands/spec.ts", "new, set-status, supersede, amend, deprecate, get, ready")
        Component(life, "Lifecycle", "src/spec/lifecycle.ts", "Creation gate, moves, links, corrections, readiness")
        Component(chain, "Chain", "src/spec/chain.ts", "Root HLD, chain, Derived Artifacts")
        Component(lint, "Lint", "src/spec/lint.ts", "Checks as the target status; links on both sides")
        Component(ctx, "Context", "src/spec/context.ts", "A ticket, what it cites, and the corrections")
        Component(mig, "Document migration", "new", "New statuses and links in existing front matter")
    }
    Component_Ext(approval, "Approval check", "src/approval.ts", "Approval token: check and consume")
    Component_Ext(tickets, "Ticket creation", "src/providers/base.ts", "Runs the readiness and citation checks")
    Component_Ext(upgrade, "kodi upgrade", "src/commands/upgrade.ts", "Runs the migration last")
    Component_Ext(guard, "ADR edit guard", "src/hooks.ts", "Refuses edits to an ADR in force")
    Component_Ext(board, "Board", "Web app", "Document sheet and Documents page")
    Rel(cmd, life, "Calls")
    Rel(cmd, ctx, "Calls")
    Rel(life, chain, "Finds the root HLD and the chain")
    Rel(life, lint, "Lints before a move")
    Rel(life, approval, "Checks human-only steps")
    Rel(ctx, life, "Asks the corrections in force")
    Rel(tickets, life, "Asks readiness and what may be cited")
    Rel(upgrade, mig, "Runs")
    Rel(guard, life, "Asks whether an ADR is in force")
    Rel(board, life, "Reads statuses and links")
```

### Other Diagrams

```mermaid
stateDiagram-v2
    state "HLD" as H {
        [*] --> hdraft
        hdraft --> happroved: approval token, clean lint, no open question
        happroved --> hdraft: approval token for reopen
    }
    state "PRD, FDD, ADR" as D {
        [*] --> draft
        draft --> review: clean lint as review, no open question
        review --> draft
        review --> approved: approval token, clean lint, related ADRs and source PRDs in force
        approved --> amended: a correction is approved
        amended --> amended: another correction, or a correction replaced
        amended --> approved: last correction in force deprecated
        approved --> superseded: replacement approved
        amended --> superseded: replacement approved, corrections go along
        approved --> deprecated: approval token and reason
        amended --> deprecated: approval token and reason, corrections go along
        superseded --> [*]
        deprecated --> [*]
    }
```

## 16. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
