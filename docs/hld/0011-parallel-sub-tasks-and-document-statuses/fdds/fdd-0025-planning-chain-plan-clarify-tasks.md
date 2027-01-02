---
id: FDD-0025
slug: planning-chain-plan-clarify-tasks
name: "Planning chain: plan, clarify, tasks"
artifact: fdd
type: feature
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2027-01-01 13:18 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2027-01-01 13:44 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0017
  - PRD-0010
  - PRD-0015
related_adrs:
  - ADR-0021
  - ADR-0005
  - ADR-0022
  - ADR-0011
  - ADR-0013
superseded_by:
supersedes:
  - FDD-0016
---

# Planning chain: plan, clarify, tasks

## Skeleton

1. **Overview** — Plan one HLD, clarify its chain, derive the tickets.
2. **Scope** — The three commands' steps; not lifecycle, ticket, build internals.
3. **References** — HLD-0011, PRD-0017, PRD-0015, cited ADRs, FDD-0022, FDD-0023, FDD-0024.
4. **Actors** — Human, main-loop, plan-investigator, plan-writer, tasks-writer, kodi CLI.
5. **Functional Requirements** — Story, conflicts, HLD, approvals, corrections, clarify, tickets, dependencies.
6. **Use Cases** — Plan a story; clarify; create tickets; change a document.
7. **Business Rules** — HLD first; twenty questions; foundation first; sub tasks mandatory.
8. **Data Requirements** — Story, conflicts, chain, approval question, drafts, dependencies, matrix.
9. **User Interface** — Claude Code session: one question at a time; ticket table.
10. **Error Handling** — Not-ready chain, missing ID, refused approval, wrong split.
11. **Non-Functional Requirements** — Twenty questions per run; no full gate; clarify re-runs.
12. **Assumptions and Dependencies** — Owner's words verbatim; kodi CLI, agents and approved ADRs.
13. **Diagrams** — Planning chain components; the flow from story to board.
14. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The steps of `/kodi-plan`, which turns a user story into one HLD and then what derives from it, replacing, correcting or deprecating existing documents when the human decides so; `/kodi-clarify`, which closes what the planning left open; and `/kodi-tasks`, which turns an approved planning into tickets on the board, each split into sub tasks with their dependencies. Each approval is the human's answer to the mandatory approval question; the main-loop runs the command. |
| Purpose | Details the `/kodi-plan`, `/kodi-clarify` and `/kodi-tasks` capabilities of PRD-0017, and how the sub tasks PRD-0015 builds in parallel are planned, to the level of steps, rules and outcomes. Replaces FDD-0016. |

## 2. Scope

### In Scope

- `/kodi-plan <user story | HLD-ID>`: the verbatim story, `plan-investigator`, the conflicts, the questions, the HLD, and the PRDs, ADRs and FDDs after its approval.
- When a planning replaces, corrects or deprecates a document in force, and the steps it takes for it.
- The approval question the main-loop asks for each artifact, the order it applies approvals in, and the Change it loop.
- `/kodi-clarify <HLD-ID>`: the chain it reads, `plan-writer` in CLARIFY mode, the questions and where the answers go.
- `/kodi-tasks <HLD-ID>`: the readiness check, `tasks-writer`, the split into tickets and sub tasks, the foundation, the dependencies between sub tasks, the ticket table and matrix, and the creation of the tickets.

### Out of Scope

- The approval question's fixed format, the approval token and the guards: FDD-0024 holds them.
- The creation gate, the status moves, the commands that replace, correct and deprecate, and the readiness check inside the CLI: FDD-0023 holds them.
- The ticket file, the "Depends on" column and its validation, sub task readiness and the board: FDD-0022 holds them.
- How a scoped check runs: FDD-0007 holds it.
- Building a ticket, and what the `judge` checks in a foundation: FDD-0019 holds it.
- `/kodi-design`: PRD-0017 holds it; no FDD details it.

## 3. References

| Reference | Description |
|---|---|
| HLD-0011 | Parallel sub tasks and document statuses: the source of what changes here. |
| HLD-0008 | The agent harness these three commands belong to. |
| PRD-0017 | The commands, laws and flow this FDD details. |
| PRD-0010 | The approval question, its options, the dependency order and the Change it loop. |
| PRD-0015 | The parallel build, and what planning must prepare for it: foundation, stubs and dependencies. |
| ADR-0021 | Only a human approves or deprecates, by answering the mandatory approval question; the main-loop runs the command on Approve. |
| ADR-0005 | The CLI creates every artifact and owns its front matter. |
| ADR-0022 | Everything derives from an approved HLD: no PRD, ADR or FDD before it, and no ticket before the chain is in force. |
| ADR-0011 | The full gate is never run in the flow; the scoped checks in each ticket replace it. |
| ADR-0013 | Neutral role-based sub-agents, spawned by the session one level deep. |
| FDD-0024 | The approval question's format, the approval token and the guards. |
| FDD-0023 | The creation gate, the status moves, `kodi spec supersede`, `amend` and `deprecate`, and `kodi spec ready`. |
| FDD-0022 | The ticket lifecycle, the sub tasks and their dependencies, and ticket creation. |
| FDD-0019 | The build that runs the sub tasks planned here. |
| FDD-0007 | The `kodi-gate` block and the scoped checks. |
| FDD-0016 | The version this FDD replaces. |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Human | user | Types the story, settles the conflicts, answers the questions, answers each artifact's approval question, and approves the ticket table. |
| Main-loop | system | The session: asks every question, including the approval questions, runs `kodi` and the approval commands on Approve, spawns the sub-agents, checks and shows the ticket table, and creates the tickets. |
| `plan-investigator` | system | Maps what the project has that the story touches, the artifacts in force that bind it with their corrections, and the conflicts; never interviews or writes. |
| `plan-writer` | system | Fills the HLD (HLD mode), the PRDs, ADRs and FDDs (DERIVE mode), and finds and writes the clarifications (CLARIFY mode); revises an artifact the human sent back with Change it. |
| `tasks-writer` | system | Derives the tickets, their sub tasks and the dependencies between them as JSON drafts; never runs `kodi`. |
| kodi CLI | system | Creates artifacts, lints them, links replacements and corrections, moves them, reports the chain with `kodi spec ready`, and creates the tickets; refuses an approval or a deprecation without a valid approval token. |

## 5. Functional Requirements

| ID | Requirement | Source |
|---|---|---|
| FR-01 | `/kodi-plan` copies the user story typed after the command verbatim. | PRD-0017#FR-03 |
| FR-02 | A list of small changes or follow-ups is one story: they are planned together, in one HLD. | PRD-0017#FR-19 |
| FR-03 | `plan-investigator` runs first, always. It reports what the project already has that the story touches, the artifacts in force that bind it, each `amended` one together with its corrections, and the conflicts: findings that contradict what the owner asked. It investigates; it never interviews or writes. | PRD-0017#FR-10 |
| FR-04 | Every conflict is settled with the human before anything else. An ADR in force that forbids the story is a conflict of this kind. | PRD-0017#FR-02 |
| FR-05 | The main-loop asks at most twenty questions, one at a time, each with the quoted sentence that admits two readings, concrete options, and a recommendation. | PRD-0017#NFR-01 |
| FR-06 | The CLI creates the HLD with `kodi spec new hld` and prints its ID, which is the ID `/kodi-clarify` and `/kodi-tasks` take. | PRD-0017#FR-10 |
| FR-07 | `plan-writer` in HLD mode fills the HLD; `kodi spec lint <ID> --fix` syncs the open-question count. | PRD-0017#FR-10 |
| FR-08 | `/kodi-plan` stops there until the human approves the HLD: the main-loop asks the HLD's approval question and, on `Approve`, runs `kodi spec set-status <HLD-ID> approved`; on `Change it`, `plan-writer` revises the HLD, which stays `draft`, and the question is asked again; open questions block approval. | PRD-0017#FR-10 |
| FR-09 | `/kodi-plan <HLD-ID>` continues a planning: with the HLD approved, the CLI creates each PRD and ADR the HLD's Derived Artifacts table lists, and `plan-writer` in DERIVE mode fills them. | PRD-0017#FR-10 |
| FR-10 | An FDD is created when a PRD topic needs more detail than a PRD holds, after that PRD is approved. | PRD-0017#FR-10 |
| FR-11 | A clean artifact with no open question moves to `review`; approval is the human's, artifact by artifact, by answering its approval question (FR-24, FR-25). | PRD-0017#FR-10 |
| FR-12 | `/kodi-clarify` closes what the planning left open, as many times as needed, and does not run without the HLD ID. | PRD-0017#FR-11 |
| FR-13 | `kodi spec ready <HLD-ID> --json` gives the chain: the HLD and every artifact that derives from it, with status and open questions. Only `draft` and `review` artifacts are clarified; one in any other status is never edited here. | PRD-0017#FR-11 |
| FR-14 | `plan-writer` in CLARIFY mode scans the chain, open questions first, and returns at most twenty questions. | PRD-0017#FR-11 |
| FR-15 | The main-loop asks the questions one at a time and sends the answers back; the writer writes each answer into the section it belongs to and deletes its row from Open Questions; no obsolete text survives. | PRD-0017#FR-11 |
| FR-16 | `/kodi-tasks` refuses unless `kodi spec ready <HLD-ID>` passes: the HLD `approved`, everything derived from it in force with no open question, and superseded and deprecated artifacts left out as FDD-0023 states. | PRD-0017#FR-12 |
| FR-17 | `tasks-writer` derives by rule, sub tasks first and tickets last: a step of the work is a sub task, and a separate ticket exists only when a sub task is not enough. | PRD-0017#FR-12 |
| FR-18 | Every `FR-NN`, `NFR-NN` and `US-NN` of the PRDs and FDDs in force of the chain lands in a ticket, cited as `PRD-NNNN#FR-NN`. | PRD-0017#FR-12 |
| FR-19 | Acceptance criteria are the requirement text verbatim, plus the checks that replace the full gate, scoped to what the ticket changes: the regression tests, the linter, the leak checks and any other gate the project defines. | PRD-0017#FR-12 |
| FR-20 | `tasks-writer` writes one JSON draft per ticket and never runs `kodi`. | PRD-0017#FR-12 |
| FR-21 | The main-loop shows the ticket table, the requirement-to-ticket matrix with its Uncovered and Orphan lists, and Owner's words not served. | PRD-0017#FR-12 |
| FR-22 | Only after the human approves the table does the main-loop run `kodi tickets create -f <draft>.json --hld <HLD-ID>`, in dependency order; with Azure DevOps, each sub task becomes a child work item. | PRD-0017#FR-12 |
| FR-23 | There is no full-gate verdict and no closing ticket for it (ADR-0011). | PRD-0017#FR-12 |
| FR-24 | The main-loop asks one approval question per artifact in review, up to four per call, in the format of FDD-0024, and applies the `Approve` answers in dependency order: ADRs, then PRDs, then FDDs. | PRD-0010#FR-07, PRD-0010#FR-09 |
| FR-25 | `Change it` on a PRD, FDD or ADR: the main-loop asks what to change, moves it `review → draft`, `plan-writer` revises it, the main-loop moves it back to `review` and asks the question again; `Not now` stops with the status unchanged. | PRD-0010#FR-10, PRD-0010#FR-13 |
| FR-26 | At the start of `/kodi-plan`, before `plan-investigator` runs, the main-loop checks git `user.name` and `user.email`; if either is unset it stops the planning and asks the human to set them with `git config`, then the planning resumes. | PRD-0010#FR-25 |
| FR-27 | When a story changes a document in force, the main-loop offers the human what to do with it: correct it with a new document of the same kind, replace it, or, when it is no longer true and nothing takes its place, deprecate it; the human chooses, and the HLD records the choice in its Key Decisions. | PRD-0017#FR-23 |
| FR-28 | Once the new document exists, the main-loop names it with `kodi spec supersede <old> --by <new>` or `kodi spec amend <corrected> --by <correction>`, before its approval question is asked; the question names what the new document replaces or corrects (FDD-0024). | PRD-0017#FR-02 |
| FR-29 | A deprecation the human chose is asked with its own approval question, which shows the reason, after the HLD that records it is approved; on `Approve` the main-loop runs `kodi spec deprecate <ID> --reason "<text>"`, then shows the documents still in force that derive from it and asks the human about each, one by one (FDD-0023#FR-45). | PRD-0017#FR-23 |
| FR-30 | `tasks-writer` gives every ticket at least one sub task, and every sub task the list of the sub tasks it depends on, empty when it depends on none. | PRD-0017#FR-12 |
| FR-31 | `/kodi-tasks` alone decides what is a sub task and what is a ticket of its own; work too big for one ticket becomes several tickets with dependencies between them, here and not during the build. | PRD-0017#FR-12 |
| FR-32 | When two or more sub tasks need the same contract or common file, `ST-01` is the foundation: stubs, contracts and common files such as indexes and routes; each sub task that needs it depends on it. | PRD-0015#FR-06 |
| FR-33 | The notes of a foundation name, for each stub it leaves, the sub task of the same ticket that fills it, and the notes of that sub task say so too; no other sub task plans a stub. | PRD-0015#FR-07 |
| FR-34 | Two sub tasks that touch the same region of the code get a dependency between them, unless what they share is in the foundation. | PRD-0015#FR-08 |
| FR-35 | A draft cites only documents a new ticket may cite: never a `superseded` or a `deprecated` one (FDD-0023#BR-38); when it cites an `amended` one, its criteria follow the corrections. | PRD-0017#FR-02 |
| FR-36 | The main-loop checks the drafts before the human sees them, returns a defect to `tasks-writer` once with the exact gap, and shows the corrected result (BR-25). | PRD-0017#FR-12 |

## 6. Use Cases

### UC-01: Plan a story

- **Actor:** Human
- **Preconditions:** The project's durable context exists (FDD-0010).
- **Postconditions:** One approved HLD, and the PRDs, ADRs and FDDs that derive from it, each approved by the human's answer to its approval question.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Runs `/kodi-plan <user story>`. | The main-loop copies the story verbatim and spawns `plan-investigator`. |
| 2 | Settles each conflict the investigator found. | The main-loop records each ruling verbatim, and for a document in force that the story changes, whether it is corrected, replaced or deprecated (UC-04). |
| 3 | Answers at most twenty questions, one at a time. | The main-loop records each answer verbatim. |
| 4 | — | The CLI creates the HLD and prints its ID; `plan-writer` in HLD mode fills it; `kodi spec lint <ID> --fix` syncs the open-question count. |
| 5 | Answers `Approve` to the HLD's approval question. | The main-loop runs `kodi spec set-status <HLD-ID> approved`; `/kodi-plan` stops until this approval. |
| 6 | Runs `/kodi-plan <HLD-ID>`. | The CLI creates each PRD and ADR the Derived Artifacts table lists; `plan-writer` in DERIVE mode fills them; the main-loop names the document each one replaces or corrects. |
| 7 | — | Each clean artifact with no open question moves to `review`. |
| 8 | Answers `Approve` to each artifact's approval question. | The main-loop runs the approvals in dependency order (ADRs, PRDs, FDDs); an FDD a PRD topic needs is created once that PRD is approved, and filled the same way. |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-01 | exception | 2 | An ADR in force forbids the story | It is a conflict; the human settles it before anything else. |
| AF-02 | exception | 5 | The HLD has an open question | Approval is blocked; the human runs `/kodi-clarify <HLD-ID>` (UC-02). |
| AF-03 | alternative | 1 | The story is a list of small changes or follow-ups | It is one story, planned in one HLD. |
| AF-08 | alternative | 5 | The human answers `Change it` | The main-loop asks what to change; `plan-writer` revises the HLD, which stays `draft`; the question is asked again. |
| AF-09 | alternative | 8 | The human answers `Change it` on a PRD, FDD or ADR | `review → draft`, `plan-writer` revises it, back to `review`, the question is asked again. |
| AF-10 | alternative | 5 | The human answers `Not now` | The main-loop stops; the HLD stays `draft`. |
| AF-11 | exception | 5 | The CLI refuses the approval: approval token missing, expired, or content changed | The main-loop asks the approval question again. |
| AF-12 | alternative | 8 | The human answers `Not now` | The main-loop stops; the artifact stays in `review`. |
| AF-13 | exception | 8 | The CLI refuses the approval: approval token missing, expired, or the content, what is replaced or corrected, or the corrections taken along changed | The main-loop asks the approval question again. |
| AF-14 | exception | 1 | git `user.name` or `user.email` is not set | The main-loop stops the planning before `plan-investigator` runs and asks the human to set them with `git config`; once set, the planning resumes from step 1. |

### UC-02: Clarify a chain

- **Actor:** Human
- **Preconditions:** An HLD exists; it or an artifact that derives from it has an open question.
- **Postconditions:** Each answer is written into its section, and its row is gone from Open Questions.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Runs `/kodi-clarify <HLD-ID>`. | The main-loop runs `kodi spec ready <HLD-ID> --json` for the chain. |
| 2 | — | `plan-writer` in CLARIFY mode scans the `draft` and `review` artifacts, open questions first, and returns at most twenty questions. |
| 3 | Answers the questions, one at a time. | The main-loop sends the answers back to the writer. |
| 4 | — | The writer writes each answer into its section and deletes its row from Open Questions. |
| 5 | Runs it again while questions remain. | The next run picks up what is left. |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-04 | exception | 1 | No HLD ID is given | `/kodi-clarify` does not run. |
| AF-05 | exception | 2 | The doubt is about an artifact in force | It is not edited here; a change to it is planned (UC-04). |

### UC-03: Create the tickets

- **Actor:** Human
- **Preconditions:** `kodi spec ready <HLD-ID>` passes: the HLD is `approved` and everything derived from it that was not superseded or deprecated is in force, with no open question.
- **Postconditions:** The tickets, each with sub tasks and their dependencies, are on the board.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Runs `/kodi-tasks <HLD-ID>`. | The main-loop runs `kodi spec ready <HLD-ID>`; it must pass. |
| 2 | — | `tasks-writer` reads the artifacts in force with their corrections, and splits the work into sub tasks, then into as few tickets as that allows. |
| 3 | — | For each ticket, it plans the foundation when sub tasks share contracts, gives each sub task what it depends on, and writes one JSON draft. |
| 4 | — | The main-loop checks the drafts, then shows the ticket table with the sub tasks and their dependencies, the requirement-to-ticket matrix (Uncovered, Orphan) and Owner's words not served. |
| 5 | Approves the table. | The main-loop runs `kodi tickets create -f <draft>.json --hld <HLD-ID>` for each draft, in dependency order. |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-06 | exception | 1 | `kodi spec ready` fails | `/kodi-tasks` refuses; no ticket is created. |
| AF-07 | alternative | 5 | The board is Azure DevOps | Each sub task becomes a child work item, and each dependency a link between two of them (FDD-0022). |
| AF-15 | alternative | 3 | The ticket has a single sub task, or its sub tasks share nothing | No foundation is planned. |
| AF-16 | alternative | 3 | One sub task needs its own criteria and can be reviewed and merged alone | It becomes a ticket of its own, and the table says why. |
| AF-17 | exception | 4 | A draft has a defect (BR-25) | It goes back to `tasks-writer` once, with the exact gap. |
| AF-18 | alternative | 5 | The human names rows to change: merge two tickets, split one, move a sub task, change a dependency | `tasks-writer` corrects the drafts, and the table is shown again. |
| AF-19 | exception | 5 | The CLI refuses a draft: a cycle, a sub task without its dependencies, or a cited document that left force | No ticket is created from it; the draft goes back to `tasks-writer` with the CLI's refusal, and the corrected table is shown again. |

### UC-04: Replace, correct or deprecate a document

- **Actor:** Human
- **Preconditions:** The story changes a PRD, FDD or ADR in force, or the human says that one is no longer true.
- **Postconditions:** The document is `superseded`, `amended` or `deprecated`, each by the human's answer to an approval question.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Reads the conflict: the owner's sentence and the sentence of the document in force. | The main-loop offers to correct it, to replace it or to deprecate it, with what each leaves in force and a recommendation. |
| 2 | Chooses. | The ruling is recorded verbatim and goes to the HLD's Key Decisions; a replacement or a correction is a row of its Derived Artifacts. |
| 3 | Approves the HLD. | The CLI creates the new document, of the same kind; `plan-writer` fills it; a correction holds only what it corrects, and `N/A` with the reason elsewhere. |
| 4 | — | The main-loop runs `kodi spec supersede` or `kodi spec amend` to name it. |
| 5 | Answers `Approve` to its approval question, which names the document it replaces or corrects and lists the corrections a replacement takes along. | The main-loop runs the approval; the old document becomes `superseded` or `amended`. |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-20 | alternative | 2 | The human chooses to deprecate | No new document is created; after the HLD is approved, the main-loop asks the `deprecate` question with the reason and, on `Approve`, runs `kodi spec deprecate`; the human then decides about each document still in force that derives from it. |
| AF-21 | alternative | 2 | The human keeps the document as it is | The story gives way, and the ruling is recorded. |
| AF-22 | exception | 5 | A correction a replacement takes along still holds | The human answers `Change it`; `plan-writer` brings that correction into the replacement, and the question is asked again. |
| AF-23 | alternative | 5 | The human answers `Not now` | The old document stays in force; its replacement or correction stays in `review`, still named. |

## 7. Business Rules

| ID | Rule |
|---|---|
| BR-01 | The owner's words are copied verbatim and never paraphrased (PRD-0017#FR-03). |
| BR-02 | The HLD comes first and alone: no PRD, ADR or FDD is created before the human approves it (ADR-0022). |
| BR-03 | An FDD is created only after the PRD it derives from is in force (FDD-0023). |
| BR-04 | Nothing proceeds while a conflict is open; an ADR in force that forbids the story is a conflict (PRD-0017#FR-02). |
| BR-05 | At most twenty questions per run of `/kodi-plan` and of `/kodi-clarify` (PRD-0017#NFR-01). |
| BR-06 | Open questions block approval (FDD-0023). |
| BR-07 | Approval is the human's, artifact by artifact: the main-loop asks the mandatory approval question and runs the approval command only on `Approve` (ADR-0021). |
| BR-08 | `/kodi-clarify` edits only `draft` and `review` artifacts, never one that is or was in force. |
| BR-09 | No ticket is created before `kodi spec ready <HLD-ID>` passes (ADR-0022; FDD-0023). |
| BR-10 | Sub tasks first, tickets last: a separate ticket exists only when a sub task is not enough. |
| BR-11 | Every `FR-NN`, `NFR-NN` and `US-NN` of the PRDs and FDDs in force lands in a ticket; its acceptance criterion is the requirement text verbatim. |
| BR-12 | No ticket asks for the full gate; the scoped checks in its acceptance criteria replace it (ADR-0011). |
| BR-13 | The tickets are created only after the human approves the table, in dependency order. |
| BR-14 | Approvals given in one step are applied in dependency order: ADRs, then PRDs, then FDDs (PRD-0010#FR-09). |
| BR-15 | The approval question is never skipped, and the ticket table approval does not use it (PRD-0010). |
| BR-16 | No planning starts while git `user.name` or `user.email` is unset, so every approval can record its approver (FDD-0024). |
| BR-17 | A document is corrected when the rest of it still holds and the change is small; it is replaced when its reader could no longer follow it with a correction beside it. The main-loop recommends; the human decides. |
| BR-18 | An approved document is never edited into another: its text changes only through a replacement or a correction (PRD-0017#FR-02). |
| BR-19 | A requirement of an `amended` document that a correction changes is taken from the correction, and cited from it. |
| BR-20 | A ticket has at least one sub task; each does one thing with one outcome, with the exact paths in its notes. |
| BR-21 | The foundation is `ST-01`, and a ticket has at most one. A ticket with a single sub task has none (PRD-0015#FR-06). |
| BR-22 | The foundation holds only what two or more sub tasks need; what one sub task needs stays in that sub task. |
| BR-23 | A dependency exists only when one sub task needs what another leaves on the ticket branch, or when both touch the same region of the code; any other order is not written, so the rest can run in parallel. |
| BR-24 | `parallel:` is not written in the notes: what can run in parallel comes from the dependencies (FDD-0022). |
| BR-25 | These are defects of a draft: an Uncovered requirement or an Orphan ticket; a sentence of the owner no ticket serves; no sub task; a sub task without its list of dependencies, or a cycle; sub tasks that share a contract with no foundation; a stub with no sub task that fills it; two sub tasks on the same region with no dependency; a cited document that left force; a criterion for the full gate, or none for the scoped checks; a chain of small tickets that could be sub tasks. |
| BR-26 | Something the artifacts in force leave undecided stops `/kodi-tasks` with the artifact and section named; no ticket is created over it. |

## 8. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| User story | Text | string | yes | The text typed after `/kodi-plan`, verbatim. |
| Investigator report | Conflicts | list | yes | Each finding that contradicts what the owner asked. |
| Investigator report | Documents in force | list | yes | ID, status and, for an `amended` one, its corrections. |
| Ruling on a document | Choice and reason | text | no | Correct, replace, deprecate or keep; a deprecation has a reason of one line. |
| Question | Quoted sentence, options, recommendation | text | yes | At most twenty per run, asked one at a time. |
| Approval question | Marker, ID, action, summary, replaces, corrects, reason, corrections taken along, options | text | yes | The fixed format of FDD-0024; one per artifact, up to four per call. |
| Chain | Artifacts | list | yes | From `kodi spec ready <HLD-ID> --json`: the HLD and every artifact that derives from it, with status, open questions and, when it is left out, why. |
| Ticket draft | File | JSON | yes | One per ticket, written by `tasks-writer`; the CLI creates the ticket from it. |
| Ticket draft | `dependsOn` of each sub task | list of IDs | yes | Sub tasks of the same ticket; an empty list when it depends on none; no cycle (FDD-0022). |
| Ticket draft | Notes of a sub task | text | yes | Exact paths; for a foundation, each stub and the sub task that fills it; for that sub task, the stub it fills. |
| Ticket table | Rows | table | yes | One row per ticket, with its sub tasks, what each depends on, and why it is a ticket. |
| Coverage matrix | Requirement to ticket | table | yes | Every `FR-NN`, `NFR-NN` and `US-NN` of the documents in force and the tickets that cover it. |
| Coverage matrix | Uncovered | list | yes | Requirements no ticket covers. |
| Coverage matrix | Orphan | list | yes | Tickets that cover no requirement. |
| Owner's words not served | Sentences | list | yes | Sentences of the owner's story no ticket serves. |

## 9. User Interface

| Screen | Element | Behavior |
|---|---|---|
| Claude Code session | Conflict | One per question: the owner's sentence and the finding, quoted, with the options and the recommended one first. |
| Claude Code session | Change to a document in force | A conflict whose options are to correct, replace, deprecate or keep the document, each with what stays in force and which corrections leave with it. |
| Claude Code session | Question | One at a time: the quoted sentence that admits two readings, concrete options, the recommended answer first; at most twenty per run. |
| Claude Code session | Ticket table | The table, the requirement-to-ticket matrix and Owner's words not served, shown in the terminal for the human to approve. |
| Claude Code session | Sub tasks of each ticket | Under its row: ID, sub task and what it depends on, or `none`; the foundation is marked, and the sub tasks that can start together are named. |
| Claude Code session | Approval question | One per artifact, after the sections the skill displays, in the fixed format of FDD-0024: ID, title, status, open questions, path and, when they apply, what it replaces, what it corrects, the reason and the corrections taken along; options `Approve`, `Change it`, `Not now (Recommended)`; on `Approve` the main-loop runs `kodi spec set-status <ID> approved`, or `kodi spec deprecate` for a deprecation. |

### Design References

| Reference | Link |
|---|---|
| None | N/A: the interaction is text in a terminal session, with no mockup. |

## 10. Error Handling

| Condition | System response | Message |
|---|---|---|
| A conflict is open | Nothing proceeds until the human settles it. | The owner's sentence and the finding, quoted, with the options. |
| The HLD has an open question | Approval is blocked. | The open questions, and `/kodi-clarify <HLD-ID>`. |
| `/kodi-plan <HLD-ID>` while the HLD is not approved | No PRD, ADR or FDD is created. | The HLD's approval question. |
| `/kodi-clarify` without an HLD ID | It does not run. | That it takes the ID `/kodi-plan` printed. |
| A doubt about an artifact in force | `/kodi-clarify` does not edit it. | That the artifact is in force, and that `/kodi-plan` corrects or replaces it. |
| `kodi spec ready <HLD-ID>` fails | `/kodi-tasks` refuses and creates no ticket. | What the check lists, and for each: `/kodi-plan <HLD-ID>` for one in `draft` or `review`, `/kodi-clarify <HLD-ID>` for an open question. |
| The CLI refuses an approval for a missing, expired or mismatched approval token | The main-loop asks the approval question again. | The CLI's refusal (FDD-0024), then the question. |
| The approval-question guard refuses a question whose target, reason or corrections are wrong | The main-loop corrects the question and asks it again; the human saw nothing. | The guard's refusal (FDD-0024), not shown as a question. |
| The CLI refuses to take a document out of force because something waits for approval on it | The main-loop shows what waits, and the human approves it or has it cancelled. | The CLI's refusal (FDD-0023). |
| A draft has a defect | It goes back to `tasks-writer` once; a defect that stays is shown to the human with the table. | The defect of BR-25, with the ticket and the sub task. |
| The artifacts in force leave something undecided | `/kodi-tasks` stops and creates no ticket. | The artifact and the section to complete. |
| git `user.name` or `user.email` unset when `/kodi-plan` starts | The planning stops before `plan-investigator`; it resumes once both are set. | Which of the two is unset, and the `git config` commands that set them. |

## 11. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Usability | `/kodi-plan` and `/kodi-clarify` ask at most twenty questions per run, one at a time (PRD-0017#NFR-01). |
| NFR-02 | Availability | `/kodi-clarify` runs as many times as needed; each run reads the chain from disk (PRD-0017#NFR-02). |
| NFR-03 | Performance | No ticket asks for the full gate; its scoped checks stand in for it (ADR-0011). |
| NFR-04 | Traceability | Every requirement in force lands in a ticket, cited as `PRD-NNNN#FR-NN`, and the matrix shows any Uncovered requirement or Orphan ticket. |
| NFR-05 | Performance | A dependency between sub tasks is written only when BR-23 asks for it, so the build can run the others at the same time. |

## 12. Assumptions and Dependencies

### Assumptions

- The human types the story after `/kodi-plan`, and its words are the anchor.
- The project's thin `CLAUDE.md` names the gate the scoped checks come from.
- The approval hooks are wired in the project (`kodi init`, `kodi upgrade`).
- The paths `tasks-writer` finds in the code are enough to tell which sub tasks touch the same region.

### Dependencies

| Dependency | Owner |
|---|---|
| PRD-0017: the commands, laws and flow | kodi |
| PRD-0010: approval by a mandatory question | kodi |
| PRD-0015: parallel sub task builds | kodi |
| HLD-0008: the agent harness | kodi |
| ADR-0021, ADR-0005, ADR-0022, ADR-0011, ADR-0013 | kodi |
| FDD-0024: the approval question, token and guards | kodi |
| FDD-0023: the document lifecycle and `kodi spec ready` | kodi |
| FDD-0022: the ticket lifecycle, sub task dependencies and ticket creation | kodi |
| FDD-0007: the scoped checks | kodi |
| kodi CLI: `kodi spec new`, `lint`, `set-status`, `supersede`, `amend`, `deprecate`, `get`, `ready`, and `kodi tickets create` | kodi |
| Claude Code sessions, sub-agents and skills | External |

## 13. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for the planning chain
    Container_Boundary(harness, "Agent harness") {
        Component(main, "Main-loop", "Claude Code session", "Asks, approval questions, runs kodi, checks and shows the table")
        Component(skills, "Skills", "kodi-plan, kodi-clarify, kodi-tasks", "The steps of each command")
        Component(pinv, "plan-investigator", "Sub-agent", "What exists, what binds, corrections, conflicts")
        Component(pwri, "plan-writer", "Sub-agent", "HLD, DERIVE and CLARIFY modes")
        Component(twri, "tasks-writer", "Sub-agent", "One JSON draft per ticket, sub tasks and dependencies")
    }
    Component_Ext(cli, "kodi CLI", "kodi spec, kodi tickets", "Creates and links artifacts, creates tickets, checks readiness and approval tokens")
    Rel(main, skills, "Follows")
    Rel(main, pinv, "Spawns")
    Rel(main, pwri, "Spawns")
    Rel(main, twri, "Spawns")
    Rel(main, cli, "Calls")
```

### Other Diagrams

```mermaid
flowchart TD
    A["/kodi-plan story"] --> B["plan-investigator: what exists, conflicts"]
    B -->|every conflict settled; correct, replace, deprecate or keep| C["At most twenty questions"]
    C --> D["CLI creates the HLD; plan-writer fills it"]
    D -->|open questions| E["/kodi-clarify HLD-ID"]
    E --> D
    D -->|human answers Approve; main-loop runs the approval| F["/kodi-plan HLD-ID: PRDs, ADRs, then FDDs; replacements and corrections named"]
    F -->|human answers Approve on each; applied ADRs, PRDs, FDDs| G["/kodi-tasks HLD-ID: kodi spec ready passes"]
    G --> H["tasks-writer: sub tasks, foundation, dependencies, JSON drafts"]
    H --> J["main-loop checks the drafts; table and matrix"]
    J -->|defect, once| H
    J -->|human approves the table| I["kodi tickets create, in dependency order"]
```

## 14. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
