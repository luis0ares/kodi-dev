---
id: FDD-0016
slug: planning-chain-plan-clarify-tasks
name: "Planning chain: plan, clarify, tasks"
artifact: fdd
type: feature
status: superseded
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 23:53 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0013
  - PRD-0010
related_adrs:
  - ADR-0015
  - ADR-0005
  - ADR-0016
  - ADR-0011
  - ADR-0013
superseded_by: FDD-0025
supersedes:
  - FDD-0011
---

# Planning chain: plan, clarify, tasks

## Skeleton

1. **Overview** — Plan one HLD, clarify its chain, derive the tickets.
2. **Scope** — The three commands' steps; not lifecycle, ticket, gate internals.
3. **References** — HLD-0008, PRD-0013, cited ADRs, FDD-0013, FDD-0014, FDD-0015, FDD-0007.
4. **Actors** — Human, main-loop, plan-investigator, plan-writer, tasks-writer, kodi CLI.
5. **Functional Requirements** — Verbatim story, conflicts, questions, HLD, approval question, derive, clarify, tickets.
6. **Use Cases** — Plan a story; clarify a chain; create the tickets.
7. **Business Rules** — HLD alone first; twenty questions; approval by question; sub tasks.
8. **Data Requirements** — Story, conflicts, chain, approval question, ticket drafts, table, matrix.
9. **User Interface** — Claude Code session: one question at a time; approval questions.
10. **Error Handling** — Not-ready chain, missing HLD ID, approved artifact, refused approval.
11. **Non-Functional Requirements** — Twenty questions per run; no full gate; clarify re-runs.
12. **Assumptions and Dependencies** — Owner's words verbatim; kodi CLI, agents and approved ADRs.
13. **Diagrams** — Planning chain components; the flow from story to board.
14. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The steps of `/kodi-plan`, which turns a user story into one HLD and then what derives from it; `/kodi-clarify`, which closes what the planning left open; and `/kodi-tasks`, which turns an approved planning into tickets on the board. Each approval is the human's answer to the mandatory approval question; the main-loop runs the command. |
| Purpose | Details the `/kodi-plan`, `/kodi-clarify` and `/kodi-tasks` capabilities of PRD-0013 to the level of steps, rules and outcomes; replaces FDD-0011. |

## 2. Scope

### In Scope

- `/kodi-plan <user story | HLD-ID>`: the verbatim story, `plan-investigator`, the conflicts, the questions, the HLD, and the PRDs, ADRs and FDDs after its approval.
- The approval question the main-loop asks for each artifact, the order it applies approvals in, and the Change it loop.
- `/kodi-clarify <HLD-ID>`: the chain it reads, `plan-writer` in CLARIFY mode, the questions and where the answers go.
- `/kodi-tasks <HLD-ID>`: the readiness check, `tasks-writer`, the ticket table and matrix, and the creation of the tickets.

### Out of Scope

- The approval question's fixed format, the approval token and the guards: FDD-0013 holds them.
- The creation gate, the status moves and the readiness check inside the CLI: FDD-0014 holds them.
- The ticket file, its statuses, its sub tasks and the board: FDD-0015 holds them.
- How a scoped check runs: FDD-0007 holds it.
- Building a ticket: FDD-0012 holds it.
- `/kodi-design`: PRD-0013 holds it; no FDD details it.

## 3. References

| Reference | Description |
|---|---|
| HLD-0008 | The agent harness these three commands belong to. |
| ADR-0015 | Only a human approves, by answering the mandatory approval question; the main-loop runs the command on Approve. |
| ADR-0005 | The CLI creates every artifact and owns its front matter. |
| ADR-0016 | Everything derives from an approved HLD: no PRD, ADR or FDD before it, and no ticket before the chain is approved. |
| ADR-0011 | The full gate is never run in the flow; the scoped checks in each ticket replace it. |
| ADR-0013 | Neutral role-based sub-agents, spawned by the session one level deep. |
| PRD-0010 | The approval question, its options, the dependency order and the Change it loop. |
| FDD-0013 | The approval question's format, the approval token and the guards. |
| FDD-0014 | The creation gate, the status moves, and `kodi spec ready`. |
| FDD-0015 | The ticket lifecycle, the sub tasks, and ticket creation. |
| FDD-0007 | The `kodi-gate` block and the scoped checks. |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Human | user | Types the story, settles the conflicts, answers the questions, answers each artifact's approval question, and approves the ticket table. |
| Main-loop | system | The session: asks every question, including the approval questions, runs `kodi` and the approval commands on Approve, spawns the sub-agents, shows the ticket table, and creates the tickets. |
| `plan-investigator` | system | Maps what the project has that the story touches, the approved artifacts that bind it, and the conflicts; never interviews or writes. |
| `plan-writer` | system | Fills the HLD (HLD mode), the PRDs, ADRs and FDDs (DERIVE mode), and finds and writes the clarifications (CLARIFY mode); revises an artifact the human sent back with Change it. |
| `tasks-writer` | system | Derives the tickets and their sub tasks as JSON drafts; never runs `kodi`. |
| kodi CLI | system | Creates artifacts, lints them, moves them, reports the chain with `kodi spec ready`, and creates the tickets; refuses an approval without a valid approval token. |

## 5. Functional Requirements

| ID | Requirement | Source |
|---|---|---|
| FR-01 | `/kodi-plan` copies the user story typed after the command verbatim (`assets/skills/kodi-plan/SKILL.md`, lines 31-35). | PRD-0013#FR-03 |
| FR-02 | A list of small changes or follow-ups is one story: they are planned together, in one HLD (`assets/skills/kodi-plan/SKILL.md`, lines 39-40). | PRD-0013#FR-19 |
| FR-03 | `plan-investigator` runs first, always. It reports what the project already has that the story touches, the approved artifacts that bind it, and the conflicts: findings that contradict what the owner asked. It investigates; it never interviews or writes (`assets/skills/kodi-plan/SKILL.md`, lines 42-52; `assets/agents/planning/plan-investigator.md`, lines 8 and 41). | PRD-0013#FR-10 |
| FR-04 | Every conflict is settled with the human before anything else. An approved ADR that forbids the story is a conflict of this kind (`assets/skills/kodi-plan/SKILL.md`, lines 54-64). | PRD-0013#FR-02 |
| FR-05 | The main-loop asks at most twenty questions, one at a time, each with the quoted sentence that admits two readings, concrete options, and a recommendation (`assets/skills/kodi-plan/SKILL.md`, lines 75-89). | PRD-0013#NFR-01 |
| FR-06 | The CLI creates the HLD with `kodi spec new hld` and prints its ID, which is the ID `/kodi-clarify` and `/kodi-tasks` take (`assets/skills/kodi-plan/SKILL.md`, lines 91-101). | PRD-0013#FR-10 |
| FR-07 | `plan-writer` in HLD mode fills the HLD; `kodi spec lint <ID> --fix` syncs the open-question count (`assets/skills/kodi-plan/SKILL.md`, lines 103-122; `assets/agents/planning/plan-writer.md`, line 79). | PRD-0013#FR-10 |
| FR-08 | `/kodi-plan` stops there until the human approves the HLD: the main-loop asks the HLD's approval question and, on `Approve`, runs `kodi spec set-status <HLD-ID> approved`; on `Change it`, `plan-writer` revises the HLD, which stays `draft`, and the question is asked again; open questions block approval (`assets/skills/kodi-plan/SKILL.md`, lines 127-138; PRD-0010). | PRD-0013#FR-10 |
| FR-09 | `/kodi-plan <HLD-ID>` continues a planning: with the HLD approved, the CLI creates each PRD and ADR the HLD's Derived Artifacts table lists, and `plan-writer` in DERIVE mode fills them (`assets/skills/kodi-plan/SKILL.md`, lines 28-29 and 140-160). | PRD-0013#FR-10 |
| FR-10 | An FDD is created when a PRD topic needs more detail than a PRD holds, after that PRD is approved (`assets/skills/kodi-plan/SKILL.md`, lines 162-166). | PRD-0013#FR-10 |
| FR-11 | A clean artifact with no open question moves to `review`; approval is the human's, artifact by artifact, by answering its approval question (FR-24, FR-25) (`assets/skills/kodi-plan/SKILL.md`, lines 169-178). | PRD-0013#FR-10 |
| FR-12 | `/kodi-clarify` closes what the planning left open, as many times as needed, and does not run without the HLD ID (`assets/skills/kodi-clarify/SKILL.md`, lines 17-29). | PRD-0013#FR-11 |
| FR-13 | `kodi spec ready <HLD-ID> --json` gives the chain: the HLD and every artifact that derives from it, with status and open questions. Only `draft` and `review` artifacts are clarified; an approved one is never edited here (`assets/skills/kodi-clarify/SKILL.md`, lines 31-49). | PRD-0013#FR-11 |
| FR-14 | `plan-writer` in CLARIFY mode scans the chain, open questions first, and returns at most twenty questions (`assets/skills/kodi-clarify/SKILL.md`, lines 51-63; `assets/agents/planning/plan-writer.md`, lines 161-172). | PRD-0013#FR-11 |
| FR-15 | The main-loop asks the questions one at a time and sends the answers back; the writer writes each answer into the section it belongs to and deletes its row from Open Questions; no obsolete text survives (`assets/skills/kodi-clarify/SKILL.md`, lines 65-85; `assets/agents/planning/plan-writer.md`, lines 174-179). | PRD-0013#FR-11 |
| FR-16 | `/kodi-tasks` refuses unless `kodi spec ready <HLD-ID>` passes: the HLD and everything derived from it `approved`, no open question, nothing `deprecated` (`assets/skills/kodi-tasks/SKILL.md`, lines 20-38). | PRD-0013#FR-12 |
| FR-17 | `tasks-writer` derives by rule, sub tasks first and tickets last: a step of the work is a sub task, and a separate ticket exists only when a sub task is not enough (`assets/agents/planning/tasks-writer.md`, lines 27-42). | PRD-0013#FR-12 |
| FR-18 | Every `FR-NN`, `NFR-NN` and `US-NN` lands in a ticket, cited as `PRD-NNNN#FR-NN` (`assets/agents/planning/tasks-writer.md`, lines 53-55). | PRD-0013#FR-12 |
| FR-19 | Acceptance criteria are the requirement text verbatim, plus the checks that replace the full gate, scoped to what the ticket changes: the regression tests, the linter, the leak checks and any other gate the project defines (`assets/agents/planning/tasks-writer.md`, lines 56-68). | PRD-0013#FR-12 |
| FR-20 | `tasks-writer` writes one JSON draft per ticket and never runs `kodi` (`assets/agents/planning/tasks-writer.md`, lines 29-30). | PRD-0013#FR-12 |
| FR-21 | The main-loop shows the ticket table, the requirement-to-ticket matrix with its Uncovered and Orphan lists, and Owner's words not served (`assets/skills/kodi-tasks/SKILL.md`, lines 56-58 and 79-84). | PRD-0013#FR-12 |
| FR-22 | Only after the human approves the table does the main-loop run `kodi tickets create -f <draft>.json --hld <HLD-ID>`, in dependency order; with Azure DevOps, each sub task becomes a child work item (`assets/skills/kodi-tasks/SKILL.md`, lines 86-106). | PRD-0013#FR-12 |
| FR-23 | There is no full-gate verdict and no closing ticket for it (`assets/skills/kodi-tasks/SKILL.md`, lines 117-123; ADR-0011). | PRD-0013#FR-12 |
| FR-24 | The main-loop asks one approval question per artifact in review, up to four per call, in the format of FDD-0013, and applies the `Approve` answers in dependency order: ADRs, then PRDs, then FDDs. | PRD-0010#FR-07, PRD-0010#FR-09 |
| FR-25 | `Change it` on a PRD, FDD or ADR: the main-loop asks what to change, moves it `review → draft`, `plan-writer` revises it, the main-loop moves it back to `review` and asks the question again; `Not now` stops with the status unchanged. | PRD-0010#FR-10, PRD-0010#FR-13 |
| FR-26 | At the start of `/kodi-plan`, before `plan-investigator` runs, the main-loop checks git `user.name` and `user.email`; if either is unset it stops the planning and asks the human to set them with `git config`, then the planning resumes. | PRD-0010#FR-25 |

## 6. Use Cases

### UC-01: Plan a story

- **Actor:** Human
- **Preconditions:** The project's durable context exists (FDD-0010).
- **Postconditions:** One approved HLD, and the PRDs, ADRs and FDDs that derive from it, each approved by the human's answer to its approval question.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Runs `/kodi-plan <user story>`. | The main-loop copies the story verbatim and spawns `plan-investigator`. |
| 2 | Settles each conflict the investigator found. | The main-loop records each ruling verbatim. |
| 3 | Answers at most twenty questions, one at a time. | The main-loop records each answer verbatim. |
| 4 | — | The CLI creates the HLD and prints its ID; `plan-writer` in HLD mode fills it; `kodi spec lint <ID> --fix` syncs the open-question count. |
| 5 | Answers `Approve` to the HLD's approval question. | The main-loop runs `kodi spec set-status <HLD-ID> approved`; `/kodi-plan` stops until this approval. |
| 6 | Runs `/kodi-plan <HLD-ID>`. | The CLI creates each PRD and ADR the Derived Artifacts table lists; `plan-writer` in DERIVE mode fills them. |
| 7 | — | Each clean artifact with no open question moves to `review`. |
| 8 | Answers `Approve` to each artifact's approval question. | The main-loop runs the approvals in dependency order (ADRs, PRDs, FDDs); an FDD a PRD topic needs is created once that PRD is approved, and filled the same way. |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-01 | exception | 2 | An approved ADR forbids the story | It is a conflict; the human settles it before anything else. |
| AF-02 | exception | 5 | The HLD has an open question | Approval is blocked; the human runs `/kodi-clarify <HLD-ID>` (UC-02). |
| AF-03 | alternative | 1 | The story is a list of small changes or follow-ups | It is one story, planned in one HLD. |
| AF-08 | alternative | 5 | The human answers `Change it` | The main-loop asks what to change; `plan-writer` revises the HLD, which stays `draft`; the question is asked again. |
| AF-09 | alternative | 8 | The human answers `Change it` on a PRD, FDD or ADR | `review → draft`, `plan-writer` revises it, back to `review`, the question is asked again. |
| AF-10 | alternative | 5 | The human answers `Not now` | The main-loop stops; the HLD stays `draft`. |
| AF-11 | exception | 5 | The CLI refuses the approval: approval token missing, expired, or content changed | The main-loop asks the approval question again. |
| AF-12 | alternative | 8 | The human answers `Not now` | The main-loop stops; the artifact stays in `review`. |
| AF-13 | exception | 8 | The CLI refuses the approval: approval token missing, expired, or content changed | The main-loop asks the approval question again. |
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
| AF-05 | exception | 2 | The doubt is about an `approved` artifact | It is not edited here. |

### UC-03: Create the tickets

- **Actor:** Human
- **Preconditions:** The HLD and everything derived from it are `approved`, with no open question and nothing `deprecated`.
- **Postconditions:** The tickets, each with sub tasks, are on the board.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Runs `/kodi-tasks <HLD-ID>`. | The main-loop runs `kodi spec ready <HLD-ID>`; it must pass. |
| 2 | — | `tasks-writer` writes one JSON draft per ticket. |
| 3 | — | The main-loop shows the ticket table, the requirement-to-ticket matrix (Uncovered, Orphan) and Owner's words not served. |
| 4 | Approves the table. | The main-loop runs `kodi tickets create -f <draft>.json --hld <HLD-ID>` for each draft, in dependency order. |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-06 | exception | 1 | `kodi spec ready` fails | `/kodi-tasks` refuses; no ticket is created. |
| AF-07 | alternative | 4 | The board is Azure DevOps | Each sub task becomes a child work item. |

## 7. Business Rules

| ID | Rule |
|---|---|
| BR-01 | The owner's words are copied verbatim and never paraphrased (PRD-0013#FR-03). |
| BR-02 | The HLD comes first and alone: no PRD, ADR or FDD is created before the human approves it (ADR-0016; `assets/skills/kodi-plan/SKILL.md`, lines 24-26). |
| BR-03 | An FDD is created only after the PRD it derives from is approved (FDD-0014). |
| BR-04 | Nothing proceeds while a conflict is open; an approved ADR that forbids the story is a conflict (PRD-0013#FR-02). |
| BR-05 | At most twenty questions per run of `/kodi-plan` and of `/kodi-clarify` (PRD-0013#NFR-01). |
| BR-06 | Open questions block approval (FDD-0014). |
| BR-07 | Approval is the human's, artifact by artifact: the main-loop asks the mandatory approval question and runs the approval command only on `Approve` (ADR-0015). |
| BR-08 | `/kodi-clarify` edits only `draft` and `review` artifacts, never an approved one. |
| BR-09 | No ticket is created before `kodi spec ready <HLD-ID>` passes (ADR-0016; FDD-0014). |
| BR-10 | Sub tasks first, tickets last: a separate ticket exists only when a sub task is not enough. |
| BR-11 | Every `FR-NN`, `NFR-NN` and `US-NN` lands in a ticket; its acceptance criterion is the requirement text verbatim. |
| BR-12 | No ticket asks for the full gate; the scoped checks in its acceptance criteria replace it (ADR-0011). |
| BR-13 | The tickets are created only after the human approves the table, in dependency order. |
| BR-14 | Approvals given in one step are applied in dependency order: ADRs, then PRDs, then FDDs (PRD-0010#FR-09). |
| BR-15 | The approval question is never skipped, and the ticket table approval does not use it (PRD-0010). |
| BR-16 | No planning starts while git `user.name` or `user.email` is unset, so every approval can record its approver (FDD-0013). |

## 8. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| User story | Text | string | yes | The text typed after `/kodi-plan`, verbatim. |
| Investigator report | Conflicts | list | yes | Each finding that contradicts what the owner asked. |
| Question | Quoted sentence, options, recommendation | text | yes | At most twenty per run, asked one at a time. |
| Approval question | Marker, ID, action, summary, options | text | yes | The fixed format of FDD-0013; one per artifact, up to four per call. |
| Chain | Artifacts | list | yes | From `kodi spec ready <HLD-ID> --json`: the HLD and every artifact that derives from it, with status and open questions. |
| Ticket draft | File | JSON | yes | One per ticket, written by `tasks-writer`; the CLI creates the ticket from it. |
| Ticket table | Rows | table | yes | One row per ticket, with its sub tasks. |
| Coverage matrix | Requirement to ticket | table | yes | Every `FR-NN`, `NFR-NN` and `US-NN` and the tickets that cover it. |
| Coverage matrix | Uncovered | list | yes | Requirements no ticket covers. |
| Coverage matrix | Orphan | list | yes | Tickets that cover no requirement. |
| Owner's words not served | Sentences | list | yes | Sentences of the owner's story no ticket serves. |

## 9. User Interface

| Screen | Element | Behavior |
|---|---|---|
| Claude Code session | Conflict | One per question: the owner's sentence and the finding, quoted, with the options and the recommended one first (`assets/skills/kodi-plan/SKILL.md`, lines 56-59). |
| Claude Code session | Question | One at a time: the quoted sentence that admits two readings, concrete options, the recommended answer first; at most twenty per run. |
| Claude Code session | Ticket table | The table, the requirement-to-ticket matrix and Owner's words not served, shown in the terminal for the human to approve. |
| Claude Code session | Approval question | One per artifact, after the sections the skill displays, in the fixed format of FDD-0013: ID, title, status, open questions, path; options `Approve`, `Change it`, `Not now (Recommended)`; on `Approve` the main-loop runs `kodi spec set-status <ID> approved`. |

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
| A doubt about an `approved` artifact | `/kodi-clarify` does not edit it. | That the artifact is approved. |
| `kodi spec ready <HLD-ID>` fails | `/kodi-tasks` refuses and creates no ticket. | What the check lists. |
| The CLI refuses an approval for a missing, expired or mismatched approval token | The main-loop asks the approval question again. | The CLI's refusal (FDD-0013), then the question. |
| git `user.name` or `user.email` unset when `/kodi-plan` starts | The planning stops before `plan-investigator`; it resumes once both are set. | Which of the two is unset, and the `git config` commands that set them. |

## 11. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Usability | `/kodi-plan` and `/kodi-clarify` ask at most twenty questions per run, one at a time (PRD-0013#NFR-01). |
| NFR-02 | Availability | `/kodi-clarify` runs as many times as needed; each run reads the chain from disk (PRD-0013#NFR-02). |
| NFR-03 | Performance | No ticket asks for the full gate; its scoped checks stand in for it (ADR-0011). |
| NFR-04 | Traceability | Every requirement lands in a ticket, cited as `PRD-NNNN#FR-NN`, and the matrix shows any Uncovered requirement or Orphan ticket. |

## 12. Assumptions and Dependencies

### Assumptions

- The human types the story after `/kodi-plan`, and its words are the anchor.
- The project's thin `CLAUDE.md` names the gate the scoped checks come from.
- The approval hooks are wired in the project (`kodi init`, `kodi upgrade`).

### Dependencies

| Dependency | Owner |
|---|---|
| PRD-0013: the commands, laws and flow | kodi |
| PRD-0010: approval by a mandatory question | kodi |
| HLD-0008: the agent harness | kodi |
| ADR-0015, ADR-0005, ADR-0016, ADR-0011, ADR-0013 | kodi |
| FDD-0013: the approval question, token and guards | kodi |
| FDD-0014: the document lifecycle and `kodi spec ready` | kodi |
| FDD-0015: the ticket lifecycle and ticket creation | kodi |
| FDD-0007: the scoped checks | kodi |
| kodi CLI: `kodi spec new`, `kodi spec lint`, `kodi spec set-status`, `kodi spec ready`, `kodi tickets create` | kodi |
| Claude Code sessions, sub-agents and skills | External |

## 13. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for the planning chain
    Container_Boundary(harness, "Agent harness") {
        Component(main, "Main-loop", "Claude Code session", "Asks, approval questions, runs kodi, shows the table")
        Component(skills, "Skills", "kodi-plan, kodi-clarify, kodi-tasks", "The steps of each command")
        Component(pinv, "plan-investigator", "Sub-agent", "What exists, what binds, conflicts")
        Component(pwri, "plan-writer", "Sub-agent", "HLD, DERIVE and CLARIFY modes")
        Component(twri, "tasks-writer", "Sub-agent", "One JSON draft per ticket")
    }
    Component_Ext(cli, "kodi CLI", "kodi spec, kodi tickets", "Creates artifacts and tickets, checks readiness and approval tokens")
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
    B -->|every conflict settled| C["At most twenty questions"]
    C --> D["CLI creates the HLD; plan-writer fills it"]
    D -->|open questions| E["/kodi-clarify HLD-ID"]
    E --> D
    D -->|human answers Approve; main-loop runs the approval| F["/kodi-plan HLD-ID: PRDs, ADRs, then FDDs"]
    F -->|human answers Approve on each; applied ADRs, PRDs, FDDs| G["/kodi-tasks HLD-ID: kodi spec ready passes"]
    G --> H["tasks-writer: JSON drafts, table, matrix"]
    H -->|human approves the table| I["kodi tickets create, in dependency order"]
```

## 14. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
