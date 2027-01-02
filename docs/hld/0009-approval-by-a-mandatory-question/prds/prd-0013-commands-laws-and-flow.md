---
id: PRD-0013
slug: commands-laws-and-flow
name: Commands, laws and flow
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
  - ADR-0004
  - ADR-0005
  - ADR-0016
  - ADR-0011
  - ADR-0013
  - ADR-0017
superseded_by: PRD-0017
supersedes:
  - PRD-0009
---

# Commands, laws and flow

## Skeleton

1. **Overview** — Seven commands, three session laws, the flow, question bounds.
2. **Problem Statement** — N/A: no problem recorded beyond HLD-0008's stated reason.
3. **Goals and Non-Goals** — Human runs each command; durable hand-offs; step detail out.
4. **Users and Use Cases** — Human, main-loop, sub-agents, and the next command.
5. **Module Capabilities** — Seven commands, three laws, the seven-step flow, everyday flow.
6. **Module Boundaries and Interfaces** — Owns commands, three laws, flow; cites ADRs for the rest.
7. **Requirements** — Laws, commands and flow as present-tense facts.
8. **Success Metrics** — N/A: no metric is recorded.
9. **Dependencies** — Claude Code, kodi CLI; HLD-0001, PRD-0010, cited ADRs, PRD-0006, HLD-0007.
10. **Assumptions and Constraints** — Thin CLAUDE.md names the stack; twenty questions per run.
11. **Risks** — An agent assumes, paraphrases the owner, or ignores an ADR.
12. **Milestones** — N/A: the module is built.
13. **Diagrams** — System context and the seven-step flow.
14. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The seven slash commands of the agent harness as capabilities (what each grills, which sub-agents it spawns, what it outputs), the three laws the session and its agents hold, the flow that connects the commands, and the bounds on questions. |
| For whom | The human who runs one command at a time in a Claude Code session, and the main-loop that grills them on the main thread. |
| Why now | Replaces PRD-0009 (HLD-0009): the human now approves by answering a mandatory question and the session runs the command (PRD-0010); the rest of the module is as built (kodi-dev 2.0.0). |

## 2. Problem Statement

- **Problem:** N/A: no problem is recorded beyond the reason HLD-0008 gives: there is no auto-advancing pipeline and no message bus, so short-lived sub-agents produce durable artifacts the next command reads, and a command can be re-run after a `/clear` or `/compact`.
- **Who is affected:** the human who runs the commands, and the main-loop and sub-agents that serve them.
- **Impact of not solving it:** N/A: the module is built; no impact is recorded.

### Evidence

| Evidence | Source (data, research, feedback) |
|---|---|
| Every hand-off between commands is a file on disk or a ticket on the board | HLD-0008 |
| PRD-0009 FR-18 names the approval path this replacement rewrites | HLD-0009 §2 |

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | The human runs every command, one at a time; no command advances to the next by itself. |
| G-02 | Every hand-off between commands is a file on disk or a ticket on the board. |
| G-03 | Only the main-loop talks to the human, and every genuine decision goes to the human. |
| G-04 | Each command states what it grills, which sub-agents it spawns and what it outputs. |
| G-05 | Questions are bounded: at most twenty per run of `/kodi-plan`, `/kodi-clarify` and `/kodi-design`. |
| G-06 | A piece of work reaches the board only through the steps of the flow, each moving on only when its condition holds. |

### Non-Goals

- No auto-advancing pipeline and no message bus.
- The step-by-step detail of each command is out: the three FDDs of the harness hold it (Discover and reconciliate; Planning chain: plan, clarify, tasks, replaced under HLD-0009; Build orchestration).
- The shape of the sub-agent team is out: ADR-0013 holds it.
- Which laws are enforced by the CLI and hooks, and which are instructed, is out: ADR-0017 holds it.
- The mechanisms that enforce the CLI's and hooks' laws are out: the FDDs "Approval question, token and guards", "Document lifecycle" and "Ticket lifecycle, slice branches and listings" of HLD-0009, FDD-0008, PRD-0006 and ADR-0010 hold them.
- The approval question itself (its format, options and approval token) is out: PRD-0010 holds it.
- Installing the agents and skills and wiring the hooks into a project is out: HLD-0002.
- The gallery that shows design artifacts is out: HLD-0007.
- `/kodi-design` is never required, and no other command recommends it.

## 4. Users and Use Cases

| User / Persona | Need | Use case |
|---|---|---|
| Human | Drive the work one step at a time | Runs one command, answers the grilling, gives the go-ahead, and answers the approval questions the session asks. |
| Main-loop (the session) | Know what each command does | Follows the command's skill, grills the human on the main thread, asks the approval question and runs the approval command on Approve, runs `kodi`, and spawns the sub-agents the command names. |
| Sub-agent | Do one short-lived job | Receives one brief, returns a map, conflicts, a migration table, questions, ticket drafts or a verdict, or fills an artifact the CLI created. |
| Next command | Pick up where the last one stopped | Reads the files and tickets the previous command left, after a `/clear` or `/compact` if need be. |

## 5. Module Capabilities

| Capability | Description | Priority |
|---|---|---|
| `/kodi-discover` | Grills topic by topic; spawns `discover-investigator` and `discover-writer`; outputs a thin `CLAUDE.md`, rules, the HLDs first, then the PRDs, ADRs and FDDs that derive. | Must |
| `/kodi-reconciliate` | Grills topic by topic, then the plan; spawns `discover-investigator` and `discover-writer`; outputs old documents as several small HLDs and what derives from them, in waves; never tickets. | Must |
| `/kodi-plan <story \| HLD-ID>` | Grills twenty questions at most; spawns `plan-investigator` and `plan-writer`; outputs one HLD, then, after its approval, its PRDs, ADRs and FDDs. | Must |
| `/kodi-clarify <HLD-ID>` | Grills twenty questions at most; spawns `plan-writer`; writes the answers into their sections and removes their rows from Open Questions. | Must |
| `/kodi-tasks <HLD-ID>` | The human approves the ticket table; spawns `tasks-writer`; outputs as few tickets as the work allows, each with sub tasks, on the board. | Must |
| `/kodi-build <ticket>` | Asks every question, then a go-ahead; spawns `engineer` and `reviewer`; outputs the ticket built sub task by sub task, reviewed, and a PR in To review. | Must |
| `/kodi-design <user story>` | Optional; grills twenty questions at most; no sub-agent; outputs an approved visual artifact in the design folder, indexed in the design folder's index file. | Could |
| Session laws | Ask, never assume; ADR is law; the owner's words are the anchor. | Must |
| Seven-step flow | From a story to a reviewed PR, each step moving on only when its condition holds. | Must |
| Everyday flow | `kodi init` once per project, then the commands and the human's answers to the approval questions in order. | Must |

## 6. Module Boundaries and Interfaces

### Responsibilities

- Owns what each of the seven commands grills, which sub-agents it spawns and what it outputs.
- Owns three laws: ask, never assume; ADR is law; the owner's words are the anchor.
- Owns the seven-step flow, the everyday flow and the bound of twenty questions per run.
- Does not own the other laws, which it cites: only a human approves, by answering the mandatory approval question, and the session runs the command (ADR-0015); everything starts from an HLD (ADR-0016); the CLI creates every artifact and owns its front matter (ADR-0005); code never references an artifact (ADR-0004); the full gate is never run (ADR-0011).
- Does not own the shape of the sub-agent team (ADR-0013) or the split between enforced and instructed laws (ADR-0017).
- Does not own the step-by-step detail of each command: the three FDDs of the harness do.

### Interfaces

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| Human | consumes | One command at a time, the answers to the grilling, the go-ahead, the answers to the approval questions |
| Human | provides | Questions with options and a recommendation, and the mandatory approval questions (PRD-0010) |
| Session context (PRD-0006) | consumes | The persona, the laws and the commands, injected at the start of each session |
| Sub-agents | consumes | Maps, conflicts, migration tables, questions, ticket drafts, verdicts, and filled artifacts |
| kodi CLI | consumes | Artifact creation, readiness checks, approvals on the human's Approve, ticket creation and start, sub task status, PR creation |
| Artifacts and ticket board | provides | The durable output each command leaves for the next |
| Gallery (HLD-0007) | provides | The approved design artifacts it shows |

## 7. Requirements

### Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | Ask, never assume: every genuine decision goes to the human: a conflict between the request and what the project has, scope, a deviation from a criterion, an artifact's type (`src/bootstrap.ts`, lines 62-64). | Must |
| FR-02 | ADR is law: approved ADRs are followed, and a change to one is a new ADR that supersedes it (`src/bootstrap.ts`, lines 70-71). | Must |
| FR-03 | The owner's words are the anchor: they are copied verbatim into the HLD, never paraphrased (`src/bootstrap.ts`, line 72). | Must |
| FR-04 | No command auto-advances: the human runs each command, one at a time (`src/bootstrap.ts`, line 83). | Must |
| FR-05 | The main-loop alone talks to the human and grills on the main thread; sub-agents investigate or write and never interview (`assets/skills/kodi-discover/SKILL.md`, lines 19-20; `assets/skills/kodi-plan/SKILL.md`, line 18). | Must |
| FR-06 | `/kodi-discover` grills topic by topic, spawns `discover-investigator` and `discover-writer`, and outputs a thin `CLAUDE.md`, rules, the HLDs first, then the PRDs, ADRs and FDDs that derive from them (`assets/skills/kodi-discover/SKILL.md`). | Must |
| FR-07 | `/kodi-discover` sets a new project up with a foundation HLD, the product PRD and one ADR per stack choice, and, on a project upgraded from kodi 1.x, migrates its old artifacts to the kodi 2 layout (`assets/skills/kodi-discover/SKILL.md`, lines 29-35; `src/bootstrap.ts`, lines 85-86). | Must |
| FR-08 | `/kodi-reconciliate` grills topic by topic, then the plan, spawns `discover-investigator` and `discover-writer`, and outputs old documents as several small HLDs and what derives from them, in waves the human approves before anything is created (`assets/skills/kodi-reconciliate/SKILL.md`; `src/bootstrap.ts`, lines 87-89). | Must |
| FR-09 | `/kodi-reconciliate` only changes the format of documentation that already exists, from the archive folder for 1.x artifacts or wherever the human says the project's documents are; it never creates, migrates or touches a ticket, and it writes no `CLAUDE.md` and no rule (`assets/skills/kodi-reconciliate/SKILL.md`). | Must |
| FR-10 | `/kodi-plan <story \| HLD-ID>` grills twenty questions at most, spawns `plan-investigator` and `plan-writer`, and outputs one HLD; after the human approves it, the PRDs, ADRs and FDDs that derive from it (`assets/skills/kodi-plan/SKILL.md`). | Must |
| FR-11 | `/kodi-clarify <HLD-ID>` grills twenty questions at most, spawns `plan-writer`, writes each answer into its section and removes its row from Open Questions (`assets/skills/kodi-clarify/SKILL.md`). | Must |
| FR-12 | `/kodi-tasks <HLD-ID>` spawns `tasks-writer` and outputs as few tickets as the work allows, each with sub tasks; it creates them on the board only after the human approves the ticket table (`assets/skills/kodi-tasks/SKILL.md`). | Must |
| FR-13 | `/kodi-build <ticket>` asks every question, ends on a go-ahead, spawns `engineer` and `reviewer`, and outputs the ticket built sub task by sub task, reviewed, with a PR in To review; the `reviewer` always runs (`assets/skills/kodi-build/SKILL.md`). | Must |
| FR-14 | `/kodi-design <user story>` is optional: nothing requires it and no other command recommends it (`assets/skills/kodi-design/SKILL.md`, line 20; `assets/skills/kodi-plan/SKILL.md`, line 68). | Could |
| FR-15 | `/kodi-design` runs in the session with no sub-agent, because the artifact is iterated with the human and the drawing tools belong to the session; it grills twenty questions at most and saves an approved visual artifact in the design folder, with a row in the design folder's index file (`assets/skills/kodi-design/SKILL.md`). | Could |
| FR-16 | An approved design artifact for a story is the source of truth for everything visible: `plan-writer` describes what it shows and the build builds it (`assets/skills/kodi-design/SKILL.md`). | Should |
| FR-17 | A piece of work moves through seven steps, each moving on only when its condition holds: (1) `/kodi-plan`, `plan-investigator` maps what the project has for the story, until every conflict with the request is settled; (2) `/kodi-plan`, at most twenty questions, the CLI creates the HLD and `plan-writer` fills it, until the HLD is filled; (3) `/kodi-clarify <HLD>` closes the open questions, twenty at most per run, until none is left; (4) the human approves the HLD; (5) `/kodi-plan <HLD>`, the CLI creates the PRDs and ADRs, and FDDs where a PRD topic needs more detail, and `plan-writer` fills them, until every one is approved; (6) `/kodi-tasks <HLD>`, `tasks-writer` derives as few tickets as the work allows, each with sub tasks, until the human approves the table; (7) `/kodi-build <ticket>`, the session orchestrates, `engineer` builds the sub tasks and `reviewer` always checks, until every sub task and criterion is met (`assets/skills/kodi-plan/SKILL.md`; `assets/skills/kodi-clarify/SKILL.md`; `assets/skills/kodi-tasks/SKILL.md`; `assets/skills/kodi-build/SKILL.md`). | Must |
| FR-18 | The everyday flow is: `kodi init` once per project; then, in a Claude Code session, `/kodi-discover`; `/kodi-plan <story>`; `/kodi-clarify <HLD-ID>`; the human answers Approve to the HLD's approval question and the session runs `kodi spec set-status <HLD-ID> approved`; `/kodi-plan <HLD-ID>`; the human approves each derived artifact the same way; `/kodi-tasks <HLD-ID>`; `/kodi-build <ticket>`; the human answers Approve to the ticket's Done question and the session runs `kodi tickets set-status <key> Done` (`src/bootstrap.ts`, lines 81-101; PRD-0010). | Must |
| FR-19 | A small change or a follow-up is planned like anything else: they are gathered in one HLD (`src/bootstrap.ts`, line 101; `assets/skills/kodi-plan/SKILL.md`). | Must |

### Non-Functional Requirements

| ID | Category | Requirement | Priority |
|---|---|---|---|
| NFR-01 | Usability | `/kodi-plan`, `/kodi-clarify` and `/kodi-design` ask at most twenty questions per run, one at a time (`assets/skills/kodi-plan/SKILL.md`, lines 75-88; `assets/skills/kodi-clarify/SKILL.md`, lines 60-69 and 119; `assets/skills/kodi-design/SKILL.md`, lines 54-69). | Must |
| NFR-02 | Availability | Every arrow of the flow is a file on disk or a ticket on the board, so a command can be re-run after a `/clear` or `/compact`: nothing lives only in a conversation (`src/bootstrap.ts`, lines 56-58). | Must |
| NFR-03 | Portability | Every agent knows its role, not the project's stack; the stack lives in the thin `CLAUDE.md`, and extra skills are installed apart from kodi (ADR-0013; HLD-0001). | Must |
| NFR-04 | Portability | No agent pins a model: every sub-agent inherits the session's model (ADR-0013; `assets/agents/**`). | Must |
| NFR-05 | Security | No sub-agent spawns another: the session spawns every agent, one level deep (ADR-0013; the `tools:` line of every file in `assets/agents/**`). | Must |

## 8. Success Metrics

- N/A: no success metric is recorded; this PRD records the module as built, and PRD-0010 carries the metrics of the approval change.

## 9. Dependencies

| Dependency | Type | Owner | Status |
|---|---|---|---|
| Claude Code sessions, sub-agents and skills | system | External | In use |
| kodi CLI | system | kodi | In use |
| HLD-0001: the foundation capability this module details | artifact | kodi | Exists |
| PRD-0010: approval by a mandatory question | artifact | kodi | Draft |
| ADR-0015, ADR-0004, ADR-0005, ADR-0016, ADR-0011: the laws this PRD cites | artifact | kodi | Exists or draft |
| ADR-0013: neutral role-based sub-agents, spawned one level deep | artifact | kodi | Exists |
| ADR-0017: enforce in the CLI and hooks, instruct only the rest | artifact | kodi | Draft |
| PRD-0006: the session context injected at the start of each session | artifact | kodi | Exists |
| HLD-0007: the gallery that shows design artifacts | artifact | kodi | Exists |

## 10. Assumptions and Constraints

### Assumptions

- The project's thin `CLAUDE.md` names the stack and the gate the agents work with.
- The human runs the commands in the order of the flow.
- The drawing tools `/kodi-design` uses belong to the session.

### Constraints

| Constraint | Type |
|---|---|
| At most twenty questions per run of `/kodi-plan`, `/kodi-clarify` and `/kodi-design`. | technical |
| No command advances to the next by itself. | technical |
| `/kodi-clarify` and `/kodi-tasks` do not run without an HLD ID. | technical |
| `/kodi-reconciliate` never touches a ticket and writes no `CLAUDE.md` and no rule. | technical |
| `/kodi-design` spawns no sub-agent. | technical |

## 11. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| An agent assumes instead of asking, and a genuine decision never reaches the human | Medium | Medium | The main-loop grills before any writing, every conflict is settled first, and every `DEVIATION:` line goes to the human before the close. |
| The owner's words are paraphrased and drift from what was asked | Low | Medium | The story is copied verbatim into the HLD, and `/kodi-tasks` shows the owner's words no ticket serves. |
| A story contradicts an approved ADR | Medium | Medium | `plan-investigator` lists the approved artifacts that bind the story; an approved ADR that forbids it is a conflict settled with the human first. |

## 12. Milestones

- N/A: the module is built; the approval change ships with the milestones of PRD-0010.

## 13. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for the commands, laws and flow
    Person(human, "Human", "Runs one command at a time, answers the approval questions")
    System(harness, "Commands, laws and flow", "Seven commands, three session laws")
    System_Ext(agents, "Sub-agents", "Spawned by the session, one level deep")
    System_Ext(cli, "kodi CLI", "Artifacts, tickets, PRs")
    System_Ext(board, "Artifacts and ticket board", "The durable output of each command")
    Rel(human, harness, "Runs commands, answers questions and approval questions")
    Rel(harness, agents, "Spawns")
    Rel(harness, cli, "Calls; runs the approval on Approve")
    Rel(cli, board, "Creates and moves")
```

### Other Diagrams

```mermaid
flowchart TD
    S1["1. /kodi-plan story: plan-investigator maps"] -->|every conflict settled| S2["2. /kodi-plan: questions, HLD created and filled"]
    S2 -->|HLD filled| S3["3. /kodi-clarify HLD-ID"]
    S3 -->|open questions = 0| S4["4. The human approves the HLD by answering the question"]
    S4 -->|HLD approved| S5["5. /kodi-plan HLD-ID: PRDs, ADRs, FDDs"]
    S5 -->|every one approved| S6["6. /kodi-tasks HLD-ID"]
    S6 -->|the human approves the table| S7["7. /kodi-build ticket"]
    S7 -->|every sub task and criterion met| E["PR in To review"]
```

## 14. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
