---
id: TASK-0005
slug: document-statuses-superseded-amended-deprecated
name: "Document statuses: superseded, amended, deprecated"
artifact: ticket
type: task
status: Done
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2027-01-01 13:55 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2027-01-01 19:53 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0018
  - PRD-0017
  - PRD-0019
  - FDD-0023
  - FDD-0024
  - FDD-0025
  - FDD-0022
related_adrs:
  - ADR-0021
  - ADR-0022
  - ADR-0005
  - ADR-0010
  - ADR-0017
  - ADR-0018
  - ADR-0004
depends_on: []
---

# Document statuses: superseded, amended, deprecated

## Skeleton

1. **Description** — Documents say whether they were replaced, corrected or deprecated
2. **Scope** — Lifecycle, approval question, migration, planning skills, board documents
3. **Acceptance Criteria** — Document requirements, then regression, lint, typecheck and prettier
4. **Sub Tasks** — Fields, lifecycle, lint, approval, migration, board, skills, tests
5. **Technical Notes** — Extend the existing lifecycle, approval and upgrade modules
6. **Diagrams** — None
7. **Open Questions** — None

## 1. Description

| Item | Description |
|---|---|
| What | A replaced PRD, FDD or ADR becomes `superseded`, a corrected one `amended`, and one that stopped being true with no replacement `deprecated`, with a reason. The CLI gains `kodi spec amend` and `kodi spec deprecate`, writes the links on both documents as one group, and lints them. The approval question, token and guards carry what a step replaces, corrects and takes along, and the reason. `kodi spec ready`, `kodi spec context`, ticket sources, the ADR guard, the board's documents and the planning skills follow the new statuses, and `kodi upgrade` migrates existing documents. |
| Why | One status, `deprecated`, covers every document no longer current, a small correction needs a whole replacement, and replaced documents stop new tickets from their HLD (HLD-0011 §2, the owner's second story). It is built first because until it exists `kodi spec lint` reports errors on replacements that were themselves replaced, and nothing can be `amended`. |

## 2. Scope

### In Scope

- Front matter fields supersedes, amended_by, amends and deprecated_reason, in the schemas and templates of PRD, FDD and ADR
- kodi spec supersede, amend and deprecate, their cancels, and the effects of an approval, written to several documents as one group
- Every check that accepted only approved and now accepts amended
- Lint rules LNK-01 to LNK-04, and documents not migrated yet read as the migration would leave them
- kodi spec ready, kodi spec context, kodi spec get, and which documents a ticket may cite
- The approval question, token, hook and guard for approve, reopen, deprecate and done
- The document migration as the last step of kodi upgrade, with its report
- The board's document sheet and Documents page, and the document statuses shown in the ticket sheet
- kodi-plan, kodi-clarify, kodi-tasks (readiness only), kodi-discover, kodi-reconciliate, kodi-cli, the planning agents, the session laws and the README, where they name document statuses
- The lines of the next CHANGELOG entry about documents

### Out of Scope

- New statuses for HLDs or tickets
- Changing the text of a document in the migration, or touching docs/kodi-v1
- Any agent replacing, correcting or deprecating a document without the human's answer
- Sub task dependencies, the sub task table and the promotion removal (next ticket)
- Parallel builds, the judge, task memory and worktrees (last ticket)
- The version number in package.json (last ticket)
- Running kodi upgrade, in this repository or any other: the human runs it, and agents are denied it

## 3. Acceptance Criteria

| # | Criterion |
|---|---|
| 1 | PRD-0018#FR-01: The spec engine handles four kinds of document: `hld`, `prd`, `fdd` and `adr`; tickets are a fifth kind, handled by PRD-0016. |
| 2 | PRD-0018#FR-02: An HLD answers what it is, at a high level, and what derives from it; its types are `feature` and `module`; its statuses are `draft` and `approved`. |
| 3 | PRD-0018#FR-03: A PRD answers what is built, for whom and why; its types are `feature`, `module`, `epic`, `product`, `enhancement`, `integration` and `general`; its statuses are `draft`, `review`, `approved`, `amended`, `superseded` and `deprecated`. |
| 4 | PRD-0018#FR-04: An FDD answers how it behaves, and always derives from a PRD; its types are `feature`, `module`, `integration` and `general`; its statuses are those of a PRD. |
| 5 | PRD-0018#FR-05: An ADR answers why one technical decision was made; its types are `full` and `lightweight`; its statuses are those of a PRD. |
| 6 | PRD-0018#FR-06: A document's type decides its sections. |
| 7 | PRD-0018#FR-07: `kodi spec new` creates every document: the file from the template of its type, in `draft`, with the front matter filled by the CLI; an agent only fills the body (ADR-0005). |
| 8 | PRD-0018#FR-08: `kodi spec new` creates a PRD, an ADR or an FDD only behind the creation gate of its kind (ADR-0022). |
| 9 | PRD-0018#FR-09: `kodi spec next-id` prints the ID the next document of a kind would get, and creates nothing. |
| 10 | PRD-0018#FR-10: `kodi spec list` shows ID, type, status, open questions and name, filtered by kind and by status. |
| 11 | PRD-0018#FR-11: `kodi spec get` shows a document's path and front matter. |
| 12 | PRD-0018#FR-12: `kodi spec lint` checks a document against its type and the rules of its status; `--fix` also rewrites `open_questions` and an HLD's Derived Artifacts table. |
| 13 | PRD-0018#FR-13: `kodi spec link` adds a link, such as `--adr`, or removes it with `--remove`. |
| 14 | PRD-0018#FR-14: `kodi spec index` rewrites an HLD's Derived Artifacts table from the links. |
| 15 | PRD-0018#FR-15: `kodi spec set-status` allows only the moves a kind has. |
| 16 | PRD-0018#FR-16: An agent moves a document from `draft` to `review`; only a human sets `approved`, deprecates a document or reopens an HLD, by answering the mandatory approval question; the session then runs the command, and the approver and date are recorded on approval and cleared on reopen (PRD-0010; ADR-0021). |
| 17 | PRD-0018#FR-17: `kodi spec supersede <old> --by <new>` names a replacement of the same kind for a PRD, FDD or ADR in force; the old one stays in force until the replacement is approved, then becomes `superseded`; `--cancel` withdraws a replacement that is not approved. |
| 18 | PRD-0018#FR-18: `kodi spec ready <HLD>` exits non-zero unless the HLD is `approved` and everything derived from it is in force with no open question, leaving out `deprecated` documents and `superseded` ones whose replacement, followed to the end of its chain, is in force or was itself deprecated (ADR-0022). |
| 19 | PRD-0018#FR-19: `kodi spec context <TASK>` prints the ticket and only what it cites of other artifacts, and names the corrections of each amended document it cites. |
| 20 | PRD-0018#FR-20: A document can be named as the correction of a PRD, FDD or ADR in force of the same kind: a PRD corrects a PRD, an FDD an FDD, an ADR an ADR. A correction corrects exactly one document. |
| 21 | PRD-0018#FR-21: When the human approves a correction, the corrected document becomes `amended` and the correcting one `approved`; both are in force, and one document can have several corrections. |
| 22 | PRD-0018#FR-22: Wherever a PRD, FDD or ADR had to be `approved`, `amended` is accepted too. |
| 23 | PRD-0018#FR-23: A PRD, FDD or ADR in force that stopped being true, with no replacement, becomes `deprecated` only when the human approves it, with a reason; an agent may propose it. |
| 24 | PRD-0018#FR-24: `superseded` and `deprecated` are final: no command moves a document out of them. |
| 25 | PRD-0018#FR-25: When an amended document is superseded, its corrections become `superseded` too, pointing to the same replacement; when it is deprecated, they become `deprecated`, with the same reason. |
| 26 | PRD-0018#FR-26: The corrections that a replacement or a deprecation takes along are listed in the approval question before the human confirms. |
| 27 | PRD-0018#FR-27: When a correction is superseded, its replacement takes its place among the corrections of the corrected document, which stays `amended`. |
| 28 | PRD-0018#FR-28: When a correction is deprecated, it leaves the corrections of the corrected document, which returns to `approved` when none is left. |
| 29 | PRD-0018#FR-29: Links are kept on both documents: `superseded_by` and `supersedes` for a replacement, `amended_by` and `amends` for a correction, where `amended_by` is a list and `amends` holds one ID; a deprecated document keeps its `deprecated_reason`. |
| 30 | PRD-0018#FR-30: The CLI writes both sides of a link together, and `kodi spec lint` reports sides that do not match. |
| 31 | PRD-0018#FR-31: An amended ADR is protected from edits as an approved one is. |
| 32 | PRD-0018#FR-32: A new ticket cannot cite a `superseded` or a `deprecated` document as its source: a PRD or FDD it derives from, or an ADR that binds it. |
| 33 | PRD-0018#FR-33: The board shows the new statuses and the links between documents, and names the corrections of an amended document. |
| 34 | PRD-0018#FR-34: `kodi upgrade` migrates every PRD, FDD and ADR at once, approved ones included: it writes the missing links on both sides, and a `deprecated` document with a replacement becomes `superseded`. |
| 35 | PRD-0018#FR-35: The migration changes the front matter only, never the text of a document. |
| 36 | PRD-0018#FR-36: The migration leaves a `deprecated` document with no replacement as it is, and reports it so the human gives the reason. |
| 37 | PRD-0018#FR-37: The migration skips a document it cannot read, and reports it. |
| 38 | PRD-0018#FR-38: The migration report lists every file it changed. |
| 39 | PRD-0018#FR-39: A replacement or a deprecation is refused, and the question asked again, when the reason or the list of corrections taken along differs from what the approval question showed (ADR-0021). |
| 40 | PRD-0018#NFR-01: Numbering is global per kind and the CLI computes every number: there is one `ADR-0007` in a project, whatever HLD folder holds it (ADR-0005). |
| 41 | PRD-0018#NFR-02: `approved`, `deprecated`, and reopening an HLD, require a valid approval token minted from the human's answer to the mandatory approval question, so no habit of an agent reaches them (PRD-0010; ADR-0021). |
| 42 | PRD-0018#NFR-03: `kodi spec lint` rejects any front-matter shape the CLI did not write, except that of a document not migrated yet; `--fix` rewrites only what the CLI owns (ADR-0005). |
| 43 | PRD-0018#NFR-04: A document becomes `superseded` or `amended` only through the human's approval of the document that replaces or corrects it, or along with the document it corrects. |
| 44 | PRD-0018#NFR-05: A document without the new fields stays readable, and its HLD usable, until it is migrated. |
| 45 | PRD-0018#NFR-06: Running the migration again changes nothing more. |
| 46 | PRD-0018#NFR-07: The archive folder for 1.x artifacts is never touched by the migration. |
| 47 | PRD-0018#NFR-08: The documentation tells the `amended` status apart from `kodi tickets amend`. |
| 48 | PRD-0017#FR-02: ADR is law: ADRs in force, `approved` or `amended`, are followed together with their corrections. An approved ADR is never edited: it changes through a new ADR that replaces it or corrects it, or it is deprecated by the human (PRD-0018). |
| 49 | PRD-0017#FR-03: The owner's words are the anchor: they are copied verbatim into the HLD, never paraphrased. |
| 50 | PRD-0017#FR-04: No command auto-advances: the human runs each command, one at a time. |
| 51 | PRD-0017#FR-06: `/kodi-discover` grills topic by topic, spawns `discover-investigator` and `discover-writer`, and outputs a thin `CLAUDE.md`, rules, the HLDs first, then the PRDs, ADRs and FDDs that derive from them. |
| 52 | PRD-0017#FR-07: `/kodi-discover` sets a new project up with a foundation HLD, the product PRD and one ADR per stack choice, and, on a project upgraded from kodi 1.x, migrates its old artifacts to the kodi 2 layout. |
| 53 | PRD-0017#FR-08: `/kodi-reconciliate` grills topic by topic, then the plan, spawns `discover-investigator` and `discover-writer`, and outputs old documents as several small HLDs and what derives from them, in waves the human approves before anything is created. |
| 54 | PRD-0017#FR-09: `/kodi-reconciliate` only changes the format of documentation that already exists, from the archive folder for 1.x artifacts or wherever the human says the project's documents are; it never creates, migrates or touches a ticket, and it writes no `CLAUDE.md` and no rule. |
| 55 | PRD-0017#FR-10: `/kodi-plan <story \| HLD-ID>` grills twenty questions at most, spawns `plan-investigator` and `plan-writer`, and outputs one HLD; after the human approves it, the PRDs, ADRs and FDDs that derive from it. |
| 56 | PRD-0017#FR-11: `/kodi-clarify <HLD-ID>` grills twenty questions at most, spawns `plan-writer`, writes each answer into its section and removes its row from Open Questions. |
| 57 | PRD-0017#FR-14: `/kodi-design <user story>` is optional: nothing requires it and no other command recommends it. |
| 58 | PRD-0017#FR-15: `/kodi-design` runs in the session with no sub-agent, because the artifact is iterated with the human and the drawing tools belong to the session; it grills twenty questions at most and saves an approved visual artifact in the design folder, with a row in the design folder's index file. |
| 59 | PRD-0017#FR-16: An approved design artifact for a story is the source of truth for everything visible: `plan-writer` describes what it shows and the build builds it. |
| 60 | PRD-0017#FR-18: The everyday flow is: `kodi init` once per project; then, in a Claude Code session, `/kodi-discover`; `/kodi-plan <story>`; `/kodi-clarify <HLD-ID>`; the human answers Approve to the HLD's approval question and the session runs `kodi spec set-status <HLD-ID> approved`; `/kodi-plan <HLD-ID>`; the human approves each derived artifact the same way; `/kodi-tasks <HLD-ID>`; `/kodi-build <ticket>`; the human answers Approve to the ticket's Done question and the session runs `kodi tickets set-status <key> Done` (PRD-0010). |
| 61 | PRD-0017#FR-19: A small change or a follow-up is planned like anything else: they are gathered in one HLD. |
| 62 | PRD-0017#FR-23: An agent may propose to replace, correct or deprecate a document; none of them takes effect without the human's answer to the approval question (ADR-0021). |
| 63 | PRD-0017#NFR-01: `/kodi-plan`, `/kodi-clarify` and `/kodi-design` ask at most twenty questions per run, one at a time. |
| 64 | PRD-0019#FR-12: Each document in Planning, Derived from and Related ADRs shows its ID, name and status, `amended`, `superseded` and `deprecated` included. |
| 65 | PRD-0019#FR-36: The document sheet opened from a ticket lists, for an `amended` document, the documents that correct it, each a document link; the ticket sheet itself shows only the status (FR-12). |
| 66 | FDD-0022#FR-42: `amend -f` accepts a `superseded` or `deprecated` document in `derived_from` or `related_adrs` when the ticket already cited it, with a warning that names its replacement when there is one; it refuses to add one the ticket did not cite. `create` refuses any. |
| 67 | FDD-0023#FR-01: `kodi spec new` creates a PRD, an FDD or an ADR only with `--from`, naming what it derives from. |
| 68 | FDD-0023#FR-02: `kodi spec new` creates a PRD or an ADR only when the HLD at its root is `approved`, and an FDD only when, in addition, each PRD it derives from is in force (ADR-0022). |
| 69 | FDD-0023#FR-03: `kodi spec new` writes the file from the template of its type, with every template comment stripped, in `draft`, and fills the front matter: ID, slug, name, type, status, author from `git config`, date, `open_questions` and the links (ADR-0005). |
| 70 | FDD-0023#FR-04: `kodi spec set-status` allows a PRD, FDD or ADR `draft → review`, `review → draft` and `review → approved`, and an HLD `draft → approved` and `approved → draft`; no other status is set with it. |
| 71 | FDD-0023#FR-05: Leaving `draft` needs a clean lint at the target status and no open question. |
| 72 | FDD-0023#FR-06: `approved` also needs every ADR in `related_adrs` in force and, for an FDD, every PRD it derives from in force. |
| 73 | FDD-0023#FR-07: `approved`, deprecating a document, and reopening an HLD require a valid approval token for the ID and the action (`approve`, `deprecate` or `reopen`); the CLI runs the approval check of FDD-0024 (ADR-0021). |
| 74 | FDD-0023#FR-08: `kodi spec supersede <old> --by <new>` names a replacement of the same kind for a PRD, FDD or ADR in force; the replacement is still in `draft` or `review`; naming needs no approval token. |
| 75 | FDD-0023#FR-09: The old document stays in force until its replacement is approved; approving the replacement makes it `superseded`. |
| 76 | FDD-0023#FR-10: `kodi spec supersede <old> --cancel` withdraws a replacement that is not approved, on both documents. |
| 77 | FDD-0023#FR-11: Reopening an approved HLD leaves what derives from it as it is, and blocks new derived documents and tickets until it is approved again. |
| 78 | FDD-0023#FR-12: `kodi spec ready <HLD>` walks `derived_from` from the HLD and exits non-zero unless the HLD is `approved` and everything else is in force with no open question, leaving out the documents FR-30 names. |
| 79 | FDD-0023#FR-13: `kodi tickets create` runs the check of `kodi spec ready` and refuses when the HLD is not ready (ADR-0022). |
| 80 | FDD-0023#FR-14: On approval, the CLI writes `approved_by` and `approved_at` into the document's front matter (FDD-0024). |
| 81 | FDD-0023#FR-15: Reopening an HLD removes `approved_by` and `approved_at` from its front matter. |
| 82 | FDD-0023#FR-16: `kodi spec lint` accepts `approved_by` and `approved_at` on an `approved`, `amended`, `superseded` or `deprecated` document, accepts their absence, and rejects them on a `draft` or `review` one. |
| 83 | FDD-0023#FR-17: No `kodi spec` command has an option, or reads an environment variable, that stands in for the approval token. |
| 84 | FDD-0023#FR-18: `kodi spec amend <corrected> --by <correction>` names a correction of the same kind for a PRD, FDD or ADR in force; the correction is still in `draft` or `review` and corrects no other document; naming needs no approval token. |
| 85 | FDD-0023#FR-19: `kodi spec amend <corrected> --by <correction> --cancel` withdraws a correction that is not approved, on both documents. |
| 86 | FDD-0023#FR-20: Approving a correction makes it `approved` and the document it corrects `amended`; a document that is already `amended` stays so, with one more correction. |
| 87 | FDD-0023#FR-21: `kodi spec deprecate <ID> --reason "<text>"` makes a PRD, FDD or ADR in force `deprecated` and writes the reason in `deprecated_reason`, only with a valid approval token for `deprecate`. |
| 88 | FDD-0023#FR-22: On a document that is already `deprecated` and has no reason, the same command records the reason, with the same approval token, and changes nothing else. |
| 89 | FDD-0023#FR-23: No command moves a document out of `superseded` or `deprecated`. |
| 90 | FDD-0023#FR-24: When a document becomes `superseded`, its corrections taken along (BR-25) become `superseded` with the same `superseded_by`; when it becomes `deprecated`, they become `deprecated` with the same reason. |
| 91 | FDD-0023#FR-25: When a correction is superseded and the document it corrects stays in force, the replacement takes its place in `amended_by`, at the same position, and names the corrected document in `amends`; the corrected document stays `amended`. |
| 92 | FDD-0023#FR-26: When a correction is deprecated and the document it corrects stays in force, it leaves `amended_by`; the corrected document returns to `approved` when no correction in force is left. |
| 93 | FDD-0023#FR-27: The CLI writes both sides of a link in the same command: `superseded_by` with `supersedes`, and `amended_by` with `amends`. |
| 94 | FDD-0023#FR-28: `kodi spec lint` reports sides that do not match, a link to a document that does not exist or is of another kind, and a status that does not fit the links (Error Handling, rules `LNK-01` to `LNK-04`). |
| 95 | FDD-0023#FR-29: Every check listed in "Checks that accept a document in force" accepts `amended` where it accepted only `approved`. |
| 96 | FDD-0023#FR-30: `kodi spec ready` leaves out a `deprecated` document, and a `superseded` one whose chain of replacements ends in a document that is in force or `deprecated`; it lists each with why it is left out. |
| 97 | FDD-0023#FR-31: A `superseded` or `deprecated` PRD, FDD or ADR is refused as a source of a new ticket, and as a source added to an existing one, in `derived_from` and in `related_adrs`; one an existing ticket already cited is accepted with a warning. The ticket commands ask this module (FDD-0022). |
| 98 | FDD-0023#FR-32: `kodi spec context <TASK>` names, under the heading of each `amended` document the ticket cites, every correction in force: its ID, name and path, followed by the corrections of that correction. |
| 99 | FDD-0023#FR-33: An Edit or Write on an ADR in force, `approved` or `amended`, is refused by the ADR edit guard, and `kodi spec link` refuses to change its links. |
| 100 | FDD-0023#FR-34: The board's document sheet shows the status, `superseded_by`, `supersedes`, `amended_by`, `amends` and `deprecated_reason` of a document, each ID a link; the Documents page knows the six statuses. |
| 101 | FDD-0023#FR-35: `kodi upgrade` migrates every PRD, FDD and ADR under `paths.hld` in one run, without asking: a `deprecated` document that names a replacement becomes `superseded`, and every replacement gets the `supersedes` side it lacks, one waiting for approval included. |
| 102 | FDD-0023#FR-36: The migration writes the front matter only and leaves the rest of the file byte for byte. |
| 103 | FDD-0023#FR-37: The migration leaves a `deprecated` document with no replacement as it is and, while it has no reason, reports it with the command that records one. |
| 104 | FDD-0023#FR-38: The migration skips a document it cannot read (BR-41), and reports its path and why. |
| 105 | FDD-0023#FR-39: The migration report names every file changed and what changed in it. |
| 106 | FDD-0023#FR-40: When one command changes several documents, either all are written or none is: a failed write restores the files already written. |
| 107 | FDD-0023#FR-41: A document not migrated yet is read, by every command, as the migration would leave it; lint reports it as a warning. |
| 108 | FDD-0023#FR-42: `kodi spec get <ID>` also prints what approving the document would replace and correct (BR-45), and the corrections that approving or deprecating it would take along, so the session can put them in the question. |
| 109 | FDD-0023#FR-43: An approval or a deprecation is refused when the documents it replaces, the document it corrects, the reason or the corrections taken along differ from what the approval token holds (FDD-0024). |
| 110 | FDD-0023#FR-44: The help of `kodi spec amend`, the `kodi-cli` skill and the documentation say that `kodi tickets amend` is another command, which edits a ticket. |
| 111 | FDD-0023#FR-45: When a document is deprecated, the documents that derive from it stay in force, and `kodi spec deprecate` lists the ones still in force, so the human decides about each (BR-46). |
| 112 | FDD-0023#NFR-01: A human-only step needs a valid approval token written from the human's answer to the approval question, so no habit of an agent reaches it (ADR-0021; FDD-0024). |
| 113 | FDD-0023#NFR-02: A document becomes `superseded` or `amended` only through the human's approval of the document that replaces or corrects it, or along with the document it corrects; it becomes `deprecated` only through the human's answer, with a reason. |
| 114 | FDD-0023#NFR-03: The CLI computes every number and writes every front matter; no agent picks one (ADR-0005). |
| 115 | FDD-0023#NFR-04: Every refusal states what stands in its way, and exits non-zero. |
| 116 | FDD-0023#NFR-05: Both sides of a link are written in one command, all or none, and lint reports any difference. |
| 117 | FDD-0023#NFR-06: A failed or interrupted group write is completed by running the same command again. |
| 118 | FDD-0023#NFR-07: Running the migration again changes no file (PRD-0018#NFR-06). |
| 119 | FDD-0023#NFR-08: The migration never reads or writes `docs/kodi-v1`, and never changes the text of a document (PRD-0018#NFR-07). |
| 120 | FDD-0023#NFR-09: Every `kodi spec` and `kodi tickets` command works on documents not migrated yet (PRD-0018#NFR-05). |
| 121 | FDD-0023#NFR-10: Every migrated file is listed, and a deprecated document keeps its reason in its front matter. |
| 122 | FDD-0024#FR-01: The first line of an approval question's text is `[kodi-approval] <action> <ID>`: `<action>` is `approve`, `reopen`, `deprecate` or `done`; `<ID>` is an `HLD`, `PRD`, `FDD` or `ADR` ID for `approve`, an `HLD` ID for `reopen`, a `PRD`, `FDD` or `ADR` ID for `deprecate`, a `TASK` ID for `done`. The question's header holds the ID. |
| 123 | FDD-0024#FR-02: After the first line, the question text holds one line each: `Title: <name>`, `Status: <status>`, `Open questions: <n>`, `Path: <path from the project root>`, then, when they apply and in this order, the lines `Replaces`, `Corrects` (FR-30), `Reason` (FR-24) and `Corrections taken along` (FR-25). |
| 124 | FDD-0024#FR-03: Options per action: `approve`, `deprecate` and `done` offer `Approve`, `Change it`, `Not now (Recommended)`; `reopen` offers `Reopen`, `Not now`. The approving label is exactly `Approve`, or exactly `Reopen` for `reopen` only. |
| 125 | FDD-0024#FR-04: An approval question is single-choice; each artifact or ticket gets its own question; one call holds up to 4 questions, and more artifacts take further calls. |
| 126 | FDD-0024#FR-05: The approval-question guard refuses a call in which any approval question arrives with an answer already filled. |
| 127 | FDD-0024#FR-06: The approval-question guard refuses a call holding a malformed approval question: first line starting with `[kodi-approval]` but an unknown action, an ID of the wrong kind for the action, a header without the ID, no option or more than one with the approving label, multi-select on, or a `Replaces`, `Corrects`, `Reason` or `Corrections taken along` line that FR-24 to FR-26 and FR-30 do not allow. |
| 128 | FDD-0024#FR-07: The approval hook reads every approval question of the call and the human's answer to it from the tool's result, keyed by question text. |
| 129 | FDD-0024#FR-08: On the approving label, the approval hook resolves the artifact or ticket file of the ID, computes its fingerprint, and writes the approval token `<ID>.<action>.json` in the approval store, replacing any earlier one. |
| 130 | FDD-0024#FR-09: An approval token expires 10 minutes after it is written and is consumed by the first successful command. |
| 131 | FDD-0024#FR-10: An approval token holds the `session_id` and `tool_use_id` of the payload; neither is checked. |
| 132 | FDD-0024#FR-11: On any answer other than the approving label, the approval hook deletes the pending approval token for the same ID and action. |
| 133 | FDD-0024#FR-12: The approval store is the folder `kodi-approvals` in the directory `git rev-parse --git-common-dir` names, so every worktree of the repository resolves the same store. |
| 134 | FDD-0024#FR-13: Before a human-only step, the CLI loads `<ID>.<action>.json` and refuses unless it exists, its `id` and `action` match the step, it has not expired, its fingerprint equals the fingerprint of the current file, and FR-28 holds. |
| 135 | FDD-0024#FR-14: The CLI deletes the approval token only after the step is written; a step refused for any other reason leaves it for a retry within the window; a change in the content, in what is replaced or corrected, in the reason or in the corrections taken along deletes it. |
| 136 | FDD-0024#FR-15: The approval hook and the CLI delete every expired or unreadable approval token each time they open the store. |
| 137 | FDD-0024#FR-16: The Edit and Write guard refuses a `file_path` that resolves inside the approval store. |
| 138 | FDD-0024#FR-17: The Bash guard refuses a command whose text names the store folder `kodi-approvals`. |
| 139 | FDD-0024#FR-18: On approval of a document or a local ticket the CLI writes two front-matter keys: `approved_by`, `Full Name <email>` from `git config user.name` and `user.email`, and `approved_at`, in the format of `created`; an Azure DevOps ticket gets neither; reopening an HLD removes both; a deprecation changes neither. |
| 140 | FDD-0024#FR-19: When the payload of a call holding an approval question cannot be read, the approval hook writes no approval token and reports, naming itself; the CLI's refusal for a missing approval token names the hook; nothing bypasses the check. |
| 141 | FDD-0024#FR-20: `kodi init` wires the approval-question guard and the approval hook on AskUserQuestion. |
| 142 | FDD-0024#FR-21: `kodi upgrade` adds the two hooks to an existing install's settings when absent, and keeps every other entry. |
| 143 | FDD-0024#FR-22: The hook tests run against a payload of AskUserQuestion recorded from Claude Code and kept with the tests. |
| 144 | FDD-0024#FR-23: When git `user.name` or `user.email` is unset at approval, the CLI refuses the step before writing anything and keeps the approval token for a retry within the window; the message names `git config`. |
| 145 | FDD-0024#FR-24: A `deprecate` question has the line `Reason: <text>`, one line of 1 to 300 characters; no other action has it. |
| 146 | FDD-0024#FR-25: A question whose step takes corrections along, a `deprecate` or the `approve` of a replacement, has the line `Corrections taken along: <ID>, <ID>`, with every ID in order of number; when the step takes none, the line is absent. |
| 147 | FDD-0024#FR-26: The approval-question guard works out what the step would replace and correct (FDD-0023#BR-45) and the corrections it would take along (FDD-0023#BR-25), and refuses a question whose `Replaces`, `Corrects` or `Corrections taken along` line is missing, wrong or not needed, before the human sees it. |
| 148 | FDD-0024#FR-27: On the approving label, the approval hook writes into the approval token what is replaced and corrected, the corrections taken along and, for `deprecate`, the reason, all as the question showed them. |
| 149 | FDD-0024#FR-28: Before an `approve` or a `deprecate`, the CLI works out again what is replaced, corrected and taken along, and refuses when any of them differs from the token's; before a `deprecate`, it also refuses when `--reason` differs from the token's reason. |
| 150 | FDD-0024#FR-29: A `deprecate` question is also asked for a document already `deprecated` with no reason; its status line says `deprecated`, and its answer allows only the reason to be recorded (FDD-0023#FR-22). |
| 151 | FDD-0024#FR-30: An `approve` question of a document that replaces others has the line `Replaces: <ID>, <ID>`, with every ID in order of number, and one of a document that corrects another has the line `Corrects: <ID>`; each line is absent when there is none, and no other action has them. |
| 152 | FDD-0024#NFR-01: The guard and the hook fail closed: any unreadable input allows no approval (ADR-0010). |
| 153 | FDD-0024#NFR-02: The protection stops an agent's habit of approving or deprecating by itself, not an adversarial agent with a shell (ADR-0021). |
| 154 | FDD-0024#NFR-03: Every refusal names the missing question or the hook, never a flag that would replace the answer. |
| 155 | FDD-0024#NFR-04: The two hooks match AskUserQuestion only and do local file work only; the guard reads documents only when a question is an approval of one. |
| 156 | FDD-0024#NFR-05: A change in the recorded payload's shape fails the hook tests. |
| 157 | FDD-0024#NFR-06: The human approves what the question showed: content, what is replaced or corrected, reason and corrections taken along; a change in any of them needs the question again (ADR-0021). |
| 158 | FDD-0025#FR-01: `/kodi-plan` copies the user story typed after the command verbatim. |
| 159 | FDD-0025#FR-02: A list of small changes or follow-ups is one story: they are planned together, in one HLD. |
| 160 | FDD-0025#FR-03: `plan-investigator` runs first, always. It reports what the project already has that the story touches, the artifacts in force that bind it, each `amended` one together with its corrections, and the conflicts: findings that contradict what the owner asked. It investigates; it never interviews or writes. |
| 161 | FDD-0025#FR-04: Every conflict is settled with the human before anything else. An ADR in force that forbids the story is a conflict of this kind. |
| 162 | FDD-0025#FR-05: The main-loop asks at most twenty questions, one at a time, each with the quoted sentence that admits two readings, concrete options, and a recommendation. |
| 163 | FDD-0025#FR-06: The CLI creates the HLD with `kodi spec new hld` and prints its ID, which is the ID `/kodi-clarify` and `/kodi-tasks` take. |
| 164 | FDD-0025#FR-07: `plan-writer` in HLD mode fills the HLD; `kodi spec lint <ID> --fix` syncs the open-question count. |
| 165 | FDD-0025#FR-08: `/kodi-plan` stops there until the human approves the HLD: the main-loop asks the HLD's approval question and, on `Approve`, runs `kodi spec set-status <HLD-ID> approved`; on `Change it`, `plan-writer` revises the HLD, which stays `draft`, and the question is asked again; open questions block approval. |
| 166 | FDD-0025#FR-09: `/kodi-plan <HLD-ID>` continues a planning: with the HLD approved, the CLI creates each PRD and ADR the HLD's Derived Artifacts table lists, and `plan-writer` in DERIVE mode fills them. |
| 167 | FDD-0025#FR-10: An FDD is created when a PRD topic needs more detail than a PRD holds, after that PRD is approved. |
| 168 | FDD-0025#FR-11: A clean artifact with no open question moves to `review`; approval is the human's, artifact by artifact, by answering its approval question (FR-24, FR-25). |
| 169 | FDD-0025#FR-12: `/kodi-clarify` closes what the planning left open, as many times as needed, and does not run without the HLD ID. |
| 170 | FDD-0025#FR-13: `kodi spec ready <HLD-ID> --json` gives the chain: the HLD and every artifact that derives from it, with status and open questions. Only `draft` and `review` artifacts are clarified; one in any other status is never edited here. |
| 171 | FDD-0025#FR-14: `plan-writer` in CLARIFY mode scans the chain, open questions first, and returns at most twenty questions. |
| 172 | FDD-0025#FR-15: The main-loop asks the questions one at a time and sends the answers back; the writer writes each answer into the section it belongs to and deletes its row from Open Questions; no obsolete text survives. |
| 173 | FDD-0025#FR-16: `/kodi-tasks` refuses unless `kodi spec ready <HLD-ID>` passes: the HLD `approved`, everything derived from it in force with no open question, and superseded and deprecated artifacts left out as FDD-0023 states. |
| 174 | FDD-0025#FR-24: The main-loop asks one approval question per artifact in review, up to four per call, in the format of FDD-0024, and applies the `Approve` answers in dependency order: ADRs, then PRDs, then FDDs. |
| 175 | FDD-0025#FR-25: `Change it` on a PRD, FDD or ADR: the main-loop asks what to change, moves it `review → draft`, `plan-writer` revises it, the main-loop moves it back to `review` and asks the question again; `Not now` stops with the status unchanged. |
| 176 | FDD-0025#FR-26: At the start of `/kodi-plan`, before `plan-investigator` runs, the main-loop checks git `user.name` and `user.email`; if either is unset it stops the planning and asks the human to set them with `git config`, then the planning resumes. |
| 177 | FDD-0025#FR-27: When a story changes a document in force, the main-loop offers the human what to do with it: correct it with a new document of the same kind, replace it, or, when it is no longer true and nothing takes its place, deprecate it; the human chooses, and the HLD records the choice in its Key Decisions. |
| 178 | FDD-0025#FR-28: Once the new document exists, the main-loop names it with `kodi spec supersede <old> --by <new>` or `kodi spec amend <corrected> --by <correction>`, before its approval question is asked; the question names what the new document replaces or corrects (FDD-0024). |
| 179 | FDD-0025#FR-29: A deprecation the human chose is asked with its own approval question, which shows the reason, after the HLD that records it is approved; on `Approve` the main-loop runs `kodi spec deprecate <ID> --reason "<text>"`, then shows the documents still in force that derive from it and asks the human about each, one by one (FDD-0023#FR-45). |
| 180 | FDD-0025#NFR-01: `/kodi-plan` and `/kodi-clarify` ask at most twenty questions per run, one at a time (PRD-0017#NFR-01). |
| 181 | FDD-0025#NFR-02: `/kodi-clarify` runs as many times as needed; each run reads the chain from disk (PRD-0017#NFR-02). |
| 182 | Regression (CLI): pnpm vitest run tests/spec-lifecycle.test.ts tests/spec-commands.test.ts tests/spec-lint.test.ts tests/spec-store.test.ts tests/artifacts.test.ts tests/templates-roundtrip.test.ts tests/approval.test.ts tests/hooks.test.ts tests/init.test.ts tests/upgrade.test.ts tests/local-tickets.test.ts tests/azure-tickets.test.ts tests/tickets-commands.test.ts tests/board-data.test.ts tests/server.test.ts tests/shell.test.ts tests/assets-cli-surface.test.ts tests/assets-approval-question.test.ts passes, with the new tests/spec-migrate.test.ts |
| 183 | Regression (board): pnpm -C board test passes for board/test/data.test.ts, board/test/components/ArtifactSheet.test.tsx, board/test/components/Documents.test.tsx, board/test/components/TicketSheet.test.tsx, board/test/components/sheet-history.test.tsx and board/test/components/registers.test.tsx |
| 184 | Linter passes on the changed paths: pnpm exec eslint over the changed src/ and tests/ files; pnpm exec eslint in board/ over the changed board files |
| 185 | Typecheck passes: pnpm typecheck |
| 186 | Prettier check passes on the changed paths: pnpm exec prettier --check --ignore-unknown |
| 187 | No test infrastructure left behind by the new tests: no temporary project directory and no approval store outside them |

## 4. Sub Tasks

| ID | Sub task | Status | Notes |
|---|---|---|---|
| ST-01 | Add the link and reason fields to the document schemas | done | src/templates/artifact.ts, src/templates/registry.ts, src/templates/prd/base.ts, src/templates/fdd/base.ts, src/templates/adr/full.ts, src/templates/adr/lightweight.ts: statuses amended and superseded; supersedes, amended_by, amends, deprecated_reason, in the order of FDD-0023#data-requirements; absent fields stay valid |
| ST-02 | Add one in-force test and use it in every check that demanded approved | done | src/spec/lifecycle.ts (assertCanCreate, setStatus, changeLinks), src/spec/lint.ts (lintApprover, lintLinks, lintAdr, placeholder rules), src/hooks.ts (isApproved, guardAdr). The 13 rows are in FDD-0023 "Checks that accept a document in force" |
| ST-03 | Write several documents as one group, all or none | done | src/spec/files.ts (writeFileAtomic), src/spec/artifacts.ts (writeFrontMatter): temporary files, rename order, restore on failure, completed by a second run (FDD-0023 "Write several documents as one group") |
| ST-04 | Rework supersede so an approval makes the old document superseded | done | src/spec/lifecycle.ts (supersede, cancelSupersede, deprecateReplaced): both sides written; an already approved replacement is refused, which today is accepted; corrections taken along; a replaced correction gives its place (FDD-0023#BR-25 to BR-32) |
| ST-05 | Add the correction of a document and its cancel | done | src/spec/lifecycle.ts, src/commands/spec.ts: kodi spec amend --by, --cancel; the help tells it apart from kodi tickets amend; approval of the correction sets amended |
| ST-06 | Add the deprecation of a document with its reason | done | src/spec/lifecycle.ts, src/commands/spec.ts: kodi spec deprecate --reason; corrections taken along; the reason of one already deprecated; the list of derived documents still in force (FDD-0023#BR-33 to BR-36, BR-46) |
| ST-07 | Read a document not migrated yet as the migration would leave it | done | src/spec/artifacts.ts (loadIndex, statusOf), src/spec/lint.ts: warning, not error, for the old shape (FDD-0023#BR-42 to BR-44) |
| ST-08 | Lint the links on both sides and the status that fits them | done | src/spec/lint.ts (lintSupersede, lintLinks): rules LNK-01 to LNK-04 of FDD-0023#error-handling |
| ST-09 | Leave replaced and deprecated documents out of readiness | done | src/spec/lifecycle.ts (readiness), src/spec/chain.ts, src/commands/spec.ts (ready, --json): each left out is listed with why |
| ST-10 | Refuse a ticket source that left force, and warn on one already cited | done | src/providers/base.ts (checkLinks, create, amend), src/commands/tickets.ts: ADRs checked too; the warning names the replacement (FDD-0022#BR-30, FDD-0023#BR-38) |
| ST-11 | Name the corrections in the context and in spec get | done | src/spec/context.ts (ticketContext), src/commands/spec.ts (get, set-status): replaces, corrects and corrections taken along; set-status JSON keys superseded and amended |
| ST-12 | Carry deprecate and the extra lines in the question and the token | done | src/approval.ts (APPROVAL_ACTIONS, ACTION_KINDS, readApprovalQuestion, ApprovalToken, newToken, checkApproval): Replaces, Corrects, Reason, Corrections taken along; refusal and token removal on a difference (FDD-0024#FR-13, FR-14, FR-28) |
| ST-13 | Make the guard and the hook check and record those lines | done | src/hooks.ts (guardApproval, approvalHook), src/commands/hook.ts: the guard works the lines out from the documents, only for an approval question, and fails closed |
| ST-14 | Migrate existing documents as the last step of kodi upgrade | done | src/spec/migrate.ts (new), src/commands/upgrade.ts (upgradeProject, registerUpgradeCommand): front matter only, report of changed, skipped and without a reason, exit 1 on a failed write (FDD-0023 "Migrate existing documents", BR-39 to BR-41). Exercised through tests on temporary projects, never by running kodi upgrade |
| ST-15 | Show the six statuses and the links on the board | done | parallel: board/app/components/ArtifactSheet.tsx, board/app/components/Documents.tsx, board/app/components/TicketSheet.tsx, board/app/components/ui.ts, board/lib/tickets/types.ts (DOCUMENT_STATUSES), assets/shell/shell.css: alert for superseded, amended and deprecated; each linked ID a document link; the board's ticket data gains no field |
| ST-16 | Update the document templates for the new fields | done | assets/templates/prd/, assets/templates/fdd/, assets/templates/adr/: status and link comments |
| ST-17 | Teach the planning skills and agents the three outcomes | done | assets/skills/kodi-plan/SKILL.md, assets/skills/kodi-clarify/SKILL.md, assets/skills/kodi-tasks/SKILL.md (readiness only), assets/skills/kodi-discover/SKILL.md, assets/skills/kodi-reconciliate/SKILL.md, assets/agents/planning/plan-investigator.md, assets/agents/planning/plan-writer.md: correct, replace or deprecate (FDD-0025 UC-04) |
| ST-18 | Update the CLI skill, the session laws, the README and the CHANGELOG | done | assets/skills/kodi-cli/SKILL.md and its references lifecycle.md, adr.md, fdd.md, prd.md, hld.md, layout-and-ids.md, tickets.md; src/bootstrap.ts (law 2 and law 4); README.md (Approving, upgrade); CHANGELOG.md: an entry above 2.1.0 headed Unreleased. No artifact ID in any of them |
| ST-19 | Test the lifecycle, lint, readiness, context and ticket sources | done | tests/spec-lifecycle.test.ts, tests/spec-commands.test.ts, tests/spec-lint.test.ts, tests/spec-store.test.ts, tests/templates-roundtrip.test.ts, tests/local-tickets.test.ts, tests/tickets-commands.test.ts, tests/helpers/spec-project.ts: each refusal, a failed rename restored, a second run that completes, chains of replacements |
| ST-20 | Test the question, token, guard, hook and ADR guard | done | tests/approval.test.ts, tests/hooks.test.ts, tests/init.test.ts, tests/assets-approval-question.test.ts, tests/helpers/approval-project.ts: against the recorded AskUserQuestion payload |
| ST-21 | Test the migration and the upgrade | done | tests/spec-migrate.test.ts (new), tests/upgrade.test.ts: body byte for byte, second run changes nothing, docs/kodi-v1 untouched, unreadable document skipped and named |
| ST-22 | Test the board's statuses and document links | done | board/test/data.test.ts, board/test/components/ArtifactSheet.test.tsx, board/test/components/Documents.test.tsx, board/test/components/TicketSheet.test.tsx, tests/board-data.test.ts |

## 5. Technical Notes

- Carried over from the replaced documents, already built, so behaviour to preserve and proven by the existing regression tests, not new work. PRD-0018: FR-01, FR-02, FR-06 to FR-11, FR-13 to FR-15, NFR-01. PRD-0017: FR-03, FR-04, FR-06 to FR-11, FR-14 to FR-16, FR-18, FR-19, NFR-01
- Carried over, same rule. FDD-0023: FR-01, FR-03, FR-05, FR-11, FR-13 to FR-15, FR-17, NFR-01, NFR-03, NFR-04. FDD-0024: FR-04, FR-05, FR-07, FR-09 to FR-12, FR-15 to FR-17, FR-19 to FR-23, NFR-01, NFR-03, NFR-05. FDD-0025: FR-01, FR-02, FR-05 to FR-12, FR-14, FR-15, FR-24 to FR-26, NFR-01, NFR-02
- Contract: FDD-0023 process flows, BR-01 to BR-46, Data Requirements, User Interface and Error Handling; FDD-0024 for the question, token and guards
- Pattern: src/spec/lifecycle.ts for a transition and its refusal, src/approval.ts for the token, src/commands/upgrade.ts for a step and its report
- A skill may show only commands and flags the CLI has (tests/assets-cli-surface.test.ts), so the CLI and the skills change together here
- The sources are in assets/; .claude/ holds installed copies and is not edited. After the merge, the human runs kodi upgrade, which refreshes them and migrates this repository's own documents; review the migrated files in git
- Existing documents of this repository are good test material, copied into a temporary project, never changed in place
- Artifact IDs never go in code, comments, test names, shipped skills or the CHANGELOG (ADR-0004)

## 6. Diagrams

## 7. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
| 1 |  |  |  |
