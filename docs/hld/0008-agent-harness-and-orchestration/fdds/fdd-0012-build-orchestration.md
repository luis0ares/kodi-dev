---
id: FDD-0012
slug: build-orchestration
name: Build orchestration
artifact: fdd
type: feature
status: deprecated
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 22:03 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0009
related_adrs:
  - ADR-0003
  - ADR-0004
  - ADR-0011
  - ADR-0013
  - ADR-0014
superseded_by: FDD-0019
---

# Build orchestration

## Skeleton

1. **Overview** — One ticket, one branch, one PR in To review.
2. **Scope** — Build steps; not ticket lifecycle, gate or PR internals.
3. **References** — HLD-0008, PRD-0009, cited ADRs, FDD-0005, FDD-0007, FDD-0008.
4. **Actors** — Human, orchestrator session, engineer, reviewer, kodi CLI.
5. **Functional Requirements** — Go-ahead, start, engineers, status, review rounds, deviations, hand-off.
6. **Use Cases** — Build one ticket from go-ahead to To review.
7. **Business Rules** — Nothing before Start; reviewer always; two rounds; human rules deviations.
8. **Data Requirements** — Reviewer verdict, criterion outcomes, findings, deviation lines.
9. **User Interface** — Claude Code session: questions, then Start or Change it.
10. **Error Handling** — Blocking verdict, still blocking after two rounds, deviation, security.
11. **Non-Functional Requirements** — Security blocks; engineers never share a file; no full gate.
12. **Assumptions and Dependencies** — Stack in CLAUDE.md; kodi CLI, agents, approved ADRs.
13. **Diagrams** — Build components; the build and review loop.
14. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The steps of `/kodi-build <ticket>`: the session orchestrates one ticket from its questions and go-ahead, through `engineer` and `reviewer`, to a PR in To review. |
| Purpose | Details the `/kodi-build` capability of PRD-0009 to the level of steps, rules and outcomes: one ticket, one branch, one PR in To review. |

## 2. Scope

### In Scope

- The questions, the reading of the ticket's context, and the go-ahead.
- Starting the ticket, `engineer` and a second `engineer` for a parallel sub task, and sub task status.
- `reviewer`: what it receives, the checks it runs first, its verdict, the review rounds, and the comments it edits.
- Deviations, the move to To review, and the PR with its hand-off.
- What the command recommends at the end, and where leftovers go.

### Out of Scope

- Ticket statuses, sub task statuses, the slice branch, and Done as the human's sign-off: FDD-0005 holds them.
- How a scoped check runs: FDD-0007 holds it.
- The PR template, work item linking, and the hand-off inside `kodi pr create`: FDD-0008 holds them.
- Deriving the tickets: FDD-0011 holds it.

## 3. References

| Reference | Description |
|---|---|
| HLD-0008 | The agent harness this command belongs to. |
| ADR-0003 | Only a human approves; Done is the human's. |
| ADR-0004 | Code never references an artifact; `reviewer` removes the references it finds. |
| ADR-0011 | The full gate is never run in the flow. |
| ADR-0013 | Neutral role-based sub-agents, spawned by the session one level deep. |
| ADR-0014 | Which laws the CLI and hooks enforce, and which are instructed, such as the artifact references in code. |
| FDD-0005 | Ticket start, sub task status, the move to To review, and Done. |
| FDD-0007 | The `kodi-gate` block and the scoped checks the criteria name. |
| FDD-0008 | The PR and the hand-off that go together. |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Human | user | Answers the questions, gives the go-ahead, rules on each deviation, and later moves the ticket to Done. |
| Orchestrator | system | The session: asks every question, runs `kodi` and git, spawns `engineer` and `reviewer`, and alone writes sub task status. |
| `engineer` | system | Develops the ticket sub task by sub task, with the tests. |
| `reviewer` | system | Checks the diff against the numbered criteria, runs the checks they name first, and edits only comments that reference a kodi artifact. |
| kodi CLI | system | `kodi spec context`, `kodi tickets start`, `kodi tickets subtask set`, `kodi pr create`, `kodi tickets hand-off`. |

## 5. Functional Requirements

| ID | Requirement | Source |
|---|---|---|
| FR-01 | The session is the orchestrator. It asks every question: the ticket, a complement, branch or worktree (`assets/skills/kodi-build/SKILL.md`, lines 17-32). | PRD-0009#FR-13 |
| FR-02 | The orchestrator reads `kodi spec context <key>`: the ticket whole, plus only what it cites of other artifacts (`assets/skills/kodi-build/SKILL.md`, lines 42-46). | PRD-0009#FR-13 |
| FR-03 | The questions end on a go-ahead, `Start` or `Change it`; nothing moves before `Start`; then the orchestrator runs `kodi tickets start <key> --yes` (`assets/skills/kodi-build/SKILL.md`, lines 48-64). | PRD-0009#FR-13 |
| FR-04 | `engineer` develops the ticket, sub task by sub task, with the tests (`assets/skills/kodi-build/SKILL.md`, lines 66-77; `assets/agents/build/engineer.md`, lines 5 and 56). | PRD-0009#FR-13 |
| FR-05 | A sub task that depends on no other and touches different files gets a second `engineer`, in the same message; two engineers never edit the same file (`assets/skills/kodi-build/SKILL.md`, lines 79-86). | PRD-0009#FR-13 |
| FR-06 | The orchestrator alone writes sub task status, with `kodi tickets subtask set` (`assets/skills/kodi-build/SKILL.md`, lines 88-93; `assets/agents/build/engineer.md`, line 73). | PRD-0009#FR-13 |
| FR-07 | `reviewer` always runs, on the diff, the working directory and the numbered criteria, and nothing else (`assets/skills/kodi-build/SKILL.md`, lines 99-112; `assets/agents/build/reviewer.md`, lines 29-37). | PRD-0009#FR-13 |
| FR-08 | `reviewer` runs the regression tests and the other checks the criteria name first, then returns MET or NOT MET per criterion, security findings, the refactoring the ticket's code needs, and other defects (`assets/agents/build/reviewer.md`, lines 48-95). | PRD-0009#FR-13 |
| FR-09 | A `blocking` verdict goes back to `engineer`; two rounds at most. A ticket still blocking after two rounds comes to the human (`assets/skills/kodi-build/SKILL.md`, lines 113-116). | PRD-0009#FR-13 |
| FR-10 | A security finding blocks like any unmet criterion, and is fixed in this ticket (`assets/skills/kodi-build/SKILL.md`, lines 120-121; `assets/agents/build/reviewer.md`, line 78). | PRD-0009#FR-13 |
| FR-11 | The one thing `reviewer` edits is a comment that references a kodi artifact, in the files the diff touches: it removes the reference and keeps what the comment says about the code (`assets/agents/build/reviewer.md`, lines 38-42 and 96-120; ADR-0004). | PRD-0009#FR-13 |
| FR-12 | Every `DEVIATION:` line, the engineer's or the reviewer's, goes to the human before the close (`assets/skills/kodi-build/SKILL.md`, lines 130-134). | PRD-0009#FR-01 |
| FR-13 | The ticket moves to To review only when every sub task is `done` or promoted and every criterion is MET (`assets/skills/kodi-build/SKILL.md`, lines 136-139). | PRD-0009#FR-13 |
| FR-14 | `kodi pr create` opens the PR and hands the ticket off; on the local board, `kodi tickets hand-off` hands it off (`assets/skills/kodi-build/SKILL.md`, lines 141-148). | PRD-0009#FR-13 |
| FR-15 | `/kodi-build` recommends no other command. It lists what was left out of the ticket and suggests gathering those leftovers in one HLD in `draft` (`assets/skills/kodi-build/SKILL.md`, lines 157-160). | PRD-0009#FR-04 |

## 6. Use Cases

### UC-01: Build one ticket

- **Actor:** Human
- **Preconditions:** The ticket is on the board, created by `/kodi-tasks` (FDD-0011).
- **Postconditions:** The ticket is built sub task by sub task, reviewed, and in To review with its PR, or handed off on the local board.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Runs `/kodi-build <ticket>`. | The orchestrator asks which ticket, any complement, and branch or worktree. |
| 2 | Answers each question. | The orchestrator reads `kodi spec context <key>` and asks for the go-ahead. |
| 3 | Picks `Start`. | The orchestrator runs `kodi tickets start <key> --yes`. |
| 4 | — | `engineer` develops the sub tasks with the tests; a second `engineer` takes an independent sub task; the orchestrator writes each sub task status. |
| 5 | — | With every sub task `done` or promoted, `reviewer` runs the checks the criteria name, then returns its verdict. |
| 6 | Rules on each `DEVIATION:` line. | The ruling is recorded before the close. |
| 7 | — | With every criterion MET, `kodi pr create` opens the PR and hands the ticket off; the ticket is in To review. |
| 8 | Later moves the ticket to Done (FDD-0005). | — |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-01 | alternative | 3 | The human picks `Change it` | The questions start again; nothing on the board or in git moves. |
| AF-02 | exception | 5 | The verdict is `blocking` | It goes back to `engineer`, then `reviewer` runs again; two rounds at most. |
| AF-03 | exception | 5 | Still `blocking` after two rounds | The ticket comes to the human. |
| AF-04 | exception | 5 | A security finding | It blocks like an unmet criterion and is fixed in this ticket. |
| AF-05 | alternative | 7 | The board is local | `kodi tickets hand-off` hands the ticket off, with no PR. |

## 7. Business Rules

| ID | Rule |
|---|---|
| BR-01 | Nothing on the board or in git moves before the human picks `Start`. |
| BR-02 | Two engineers never edit the same file; a second `engineer` runs only for a sub task that depends on no other and touches different files. |
| BR-03 | Only the orchestrator writes sub task status. |
| BR-04 | `reviewer` always runs, for every ticket, and sees only the diff, the working directory and the numbered criteria. |
| BR-05 | A `blocking` verdict goes back to `engineer`, two rounds at most. |
| BR-06 | A security finding blocks like any unmet criterion. |
| BR-07 | `reviewer` edits nothing but comments that reference a kodi artifact, in the files the diff touches (ADR-0004; ADR-0014). |
| BR-08 | Every `DEVIATION:` line goes to the human before the close. |
| BR-09 | The ticket moves to To review only when every sub task is `done` or promoted and every criterion is MET (FDD-0005). |
| BR-10 | The PR and the hand-off go together (FDD-0008). |
| BR-11 | The full gate is never run; the checks the criteria name stand in for it (ADR-0011). |
| BR-12 | Done is the human's (ADR-0003; FDD-0005). |

## 8. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| Go-ahead | Choice | enum | yes | `Start` or `Change it`. |
| Sub task | Status | enum | yes | Written only by the orchestrator; the ticket moves on when each is `done` or promoted (FDD-0005). |
| Reviewer verdict | Criterion outcome | enum | yes | `MET` or `NOT MET`, one per numbered criterion. |
| Reviewer verdict | Security findings | list | yes | Any open finding blocks. |
| Reviewer verdict | Refactoring | list | yes | Only the refactoring the ticket's code needs. |
| Reviewer verdict | Other defects | list | yes | Defects the diff introduces. |
| Reviewer verdict | Verdict | enum | yes | `pass` or `blocking` (`assets/agents/build/reviewer.md`, lines 141-145). |
| Deviation | `DEVIATION:` line | string | no | From `engineer` or `reviewer`: the criterion and what was built instead (`assets/agents/build/reviewer.md`, lines 66-69). |

## 9. User Interface

| Screen | Element | Behavior |
|---|---|---|
| Claude Code session | Questions | One at a time, in order: the ticket, a complement, branch or worktree (`assets/skills/kodi-build/SKILL.md`, lines 22-32). |
| Claude Code session | Go-ahead | `Start` or `Change it`, with a summary of the ticket, its criteria and sub tasks, the parallel sub tasks, the branch or worktree, and the close. |
| Claude Code session | Deviation | Each `DEVIATION:` line goes to the human as a question before the close. |
| Claude Code session | Report | The outcome per criterion, every deviation and its ruling, and the PR. |

### Design References

| Reference | Link |
|---|---|
| None | N/A: the interaction is text in a terminal session, with no mockup. |

## 10. Error Handling

| Condition | System response | Message |
|---|---|---|
| The human picks `Change it` | The questions start again; nothing moves. | The first question again. |
| `reviewer` returns `blocking` | The verdict goes back to `engineer`; `reviewer` runs again on a fresh diff. | The reviewer's output, verbatim, to `engineer`. |
| Still `blocking` after two rounds | The ticket comes to the human. | The failing output and the orchestrator's diagnosis. |
| A security finding | It blocks like an unmet criterion; it is fixed in this ticket. | The finding, with its file and line. |
| A `DEVIATION:` line | It goes to the human before the close. | The criterion, what was built, and the evidence. |
| A sub task open or a criterion NOT MET | The ticket does not move to To review. | What is still open. |

## 11. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Security | A security finding by `reviewer` blocks the ticket like an unmet criterion. |
| NFR-02 | Reliability | Two engineers never edit the same file. |
| NFR-03 | Integrity | `reviewer` sees only the diff, the working directory and the numbered criteria, not the reasoning behind the code (`assets/skills/kodi-build/SKILL.md`, lines 110-112). |
| NFR-04 | Performance | The full gate is never run; the checks the criteria name run through `kodi gate --scoped` (ADR-0011; FDD-0007). |

## 12. Assumptions and Dependencies

### Assumptions

- The project's thin `CLAUDE.md` names the stack and the gate `engineer` and `reviewer` work with.
- The ticket's acceptance criteria name the checks that stand in for the full gate (FDD-0011).

### Dependencies

| Dependency | Owner |
|---|---|
| PRD-0009: the commands, laws and flow | kodi |
| HLD-0008: the agent harness | kodi |
| ADR-0003, ADR-0004, ADR-0011, ADR-0013, ADR-0014 | kodi |
| FDD-0005: the ticket lifecycle | kodi |
| FDD-0007: the scoped checks | kodi |
| FDD-0008: the PR and the hand-off | kodi |
| kodi CLI: `kodi spec context`, `kodi tickets start`, `kodi tickets subtask set`, `kodi pr create`, `kodi tickets hand-off` | kodi |
| Claude Code sessions and sub-agents | External |

## 13. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for the build orchestration
    Container_Boundary(harness, "Agent harness") {
        Component(orch, "Orchestrator", "Claude Code session", "Asks, starts, writes sub task status, closes")
        Component(skill, "Skill", "kodi-build", "The steps of the command")
        Component(eng, "engineer", "Sub-agent", "Builds sub tasks with tests")
        Component(rev, "reviewer", "Sub-agent", "Checks the diff against the criteria")
    }
    Component_Ext(cli, "kodi CLI", "kodi spec, kodi tickets, kodi pr", "Context, start, sub task status, PR and hand-off")
    Rel(orch, skill, "Follows")
    Rel(orch, eng, "Spawns, one or two")
    Rel(orch, rev, "Spawns, always")
    Rel(orch, cli, "Calls")
```

### Other Diagrams

```mermaid
flowchart TD
    A["/kodi-build ticket"] --> B["Questions: ticket, complement, branch or worktree"]
    B --> C["kodi spec context"]
    C --> D["Go-ahead"]
    D -->|Change it| B
    D -->|Start| E["kodi tickets start"]
    E --> F["engineer, and a second for an independent sub task"]
    F --> G["reviewer: checks first, then verdict"]
    G -->|blocking, round 1 or 2| F
    G -->|blocking after two rounds| H["To the human"]
    G -->|pass| I["Deviations to the human"]
    I --> J["kodi pr create, or kodi tickets hand-off"]
    J --> K["To review"]
```

## 14. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
