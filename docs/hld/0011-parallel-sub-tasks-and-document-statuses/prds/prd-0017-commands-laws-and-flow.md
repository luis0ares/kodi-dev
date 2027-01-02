---
id: PRD-0017
slug: commands-laws-and-flow
name: Commands, laws and flow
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
  - ADR-0004
  - ADR-0005
  - ADR-0022
  - ADR-0011
  - ADR-0013
  - ADR-0017
  - ADR-0019
  - ADR-0020
superseded_by:
supersedes:
  - PRD-0013
---

# Commands, laws and flow

## Skeleton

1. **Overview** — Seven commands, three session laws, the flow, question bounds.
2. **Problem Statement** — Builds stop for small doubts; corrections need whole replacements.
3. **Goals and Non-Goals** — Human runs each command; judge decides small doubts only.
4. **Users and Use Cases** — Human, main-loop, sub-agents, and the next command.
5. **Module Capabilities** — Seven commands, three laws, the seven-step flow, everyday flow.
6. **Module Boundaries and Interfaces** — Owns commands, three laws, flow; cites ADRs for the rest.
7. **Requirements** — Laws and their one exception, commands, flow, the team.
8. **Success Metrics** — Critical questions reach the human; small ones do not.
9. **Dependencies** — Claude Code, kodi CLI; PRD-0010, PRD-0015, PRD-0018, cited ADRs.
10. **Assumptions and Constraints** — Thin CLAUDE.md names the stack; twenty questions per run.
11. **Risks** — Assumptions, paraphrase, ignored ADRs, a misjudged critical doubt.
12. **Milestones** — Specifications, then laws and judge with the parallel build.
13. **Diagrams** — System context and the seven-step flow.
14. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The seven slash commands of the agent harness as capabilities (what each grills, which sub-agents it spawns, what it outputs), the three laws the session and its agents hold, the flow that connects the commands, and the bounds on questions. |
| For whom | The human who runs one command at a time in a Claude Code session, and the main-loop that grills them on the main thread. |
| Why now | Replaces PRD-0013 (HLD-0011): during a build a `judge` decides the doubts that are not critical, `judge` takes the place of `reviewer`, sub tasks are mandatory and built in parallel, and an approved document can be corrected as well as replaced. The rest of the module stays. |

## 2. Problem Statement

- **Problem:** Every doubt of a build goes to the human, even one the project's documents answer, and the laws know only one way to change an approved decision: replace the whole document.
- **Who is affected:** The human who runs the commands, and the main-loop and sub-agents that serve them.
- **Impact of not solving it:** Engineers working in parallel would stop the human at every small doubt, and small corrections would keep costing a whole replacement.

### Evidence

| Evidence | Source (data, research, feedback) |
|---|---|
| "Durante a execução da sub tarefa o agente não deverá fazer nenhuma pergunta não crítica e que não possa ser respondida pelos artefatos do projeto, o judge existirá justamente para garantir a qualidade" | Owner's story, HLD-0011 |
| "quero também um novo status de amended, um artefato que corrige um existente sem substituí-lo" | Owner's story, HLD-0011 |
| Every hand-off between commands is a file on disk or a ticket on the board | HLD-0008 |
| PRD-0013 FR-01 sends every genuine decision to the human, and FR-02 changes an ADR only by replacing it | HLD-0011 §7 |

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | The human runs every command, one at a time; no command advances to the next by itself. |
| G-02 | Every hand-off between commands is a file on disk or a ticket on the board. |
| G-03 | Only the main-loop talks to the human, and every genuine decision goes to the human; the one exception is a non-critical doubt during a build, which the `judge` decides. |
| G-04 | Each command states what it grills, which sub-agents it spawns and what it outputs. |
| G-05 | Questions are bounded: at most twenty per run of `/kodi-plan`, `/kodi-clarify` and `/kodi-design`. |
| G-06 | A piece of work reaches the board only through the steps of the flow, each moving on only when its condition holds. |

### Non-Goals

- No auto-advancing pipeline and no message bus.
- The step-by-step detail of each command is out: the three FDDs of the harness hold it (Discover and reconciliate; Planning chain: plan, clarify, tasks; Build orchestration).
- How sub tasks are scheduled, judged, returned and merged, and task memory, are out: PRD-0015 holds them.
- The shape of the sub-agent team is out: ADR-0013 holds it.
- Which laws are enforced by the CLI and hooks, and which are instructed, is out: ADR-0017 holds it.
- The mechanisms that enforce the CLI's and hooks' laws are out: the FDDs "Approval question, token and guards", "Document lifecycle" and "Ticket lifecycle, slice branches and listings", FDD-0008, PRD-0006 and ADR-0010 hold them.
- The approval question itself (its format, options and approval token) is out: PRD-0010 and ADR-0021 hold it.
- What each document status means, and how a document is replaced, corrected or deprecated, is out: PRD-0018 holds it.
- How agents and skills are installed and hooks are wired into a project is out: HLD-0002 holds it; this PRD says only which agents the team has.
- The gallery that shows design artifacts is out: HLD-0007.
- `/kodi-design` is never required, and no other command recommends it.

## 4. Users and Use Cases

| User / Persona | Need | Use case |
|---|---|---|
| Human | Drive the work one step at a time | Runs one command, answers the grilling, gives the go-ahead, and answers the approval questions the session asks. |
| Human | Not be stopped for small doubts | Is asked during a build only what is critical, or what the `judge` could not settle. |
| Main-loop (the session) | Know what each command does | Follows the command's skill, grills the human on the main thread, asks the approval question and runs the approval command on Approve, runs `kodi`, and spawns the sub-agents the command names. |
| Sub-agent | Do one short-lived job | Receives one brief, returns a map, conflicts, a migration table, questions, ticket drafts or a verdict, or fills an artifact the CLI created. |
| `judge` | Know what it may decide | Answers a doubt that is not on the critical list; sends the rest to the human through the session. |
| Next command | Pick up where the last one stopped | Reads the files and tickets the previous command left, after a `/clear` or `/compact` if need be. |

## 5. Module Capabilities

| Capability | Description | Priority |
|---|---|---|
| `/kodi-discover` | Grills topic by topic; spawns `discover-investigator` and `discover-writer`; outputs a thin `CLAUDE.md`, rules, the HLDs first, then the PRDs, ADRs and FDDs that derive. | Must |
| `/kodi-reconciliate` | Grills topic by topic, then the plan; spawns `discover-investigator` and `discover-writer`; outputs old documents as several small HLDs and what derives from them, in waves; never tickets. | Must |
| `/kodi-plan <story \| HLD-ID>` | Grills twenty questions at most; spawns `plan-investigator` and `plan-writer`; outputs one HLD, then, after its approval, its PRDs, ADRs and FDDs. | Must |
| `/kodi-clarify <HLD-ID>` | Grills twenty questions at most; spawns `plan-writer`; writes the answers into their sections and removes their rows from Open Questions. | Must |
| `/kodi-tasks <HLD-ID>` | The human approves the ticket table; spawns `tasks-writer`; outputs as few tickets as the work allows, each with at least one sub task and the dependencies between them, on the board. | Must |
| `/kodi-build <ticket>` | Asks every question, then a go-ahead; spawns an `engineer` per sub task and a `judge`; outputs the ticket built in parallel where its sub tasks allow, judged, and a PR in To review. | Must |
| `/kodi-design <user story>` | Optional; grills twenty questions at most; no sub-agent; outputs an approved visual artifact in the design folder, indexed in the design folder's index file. | Could |
| Session laws | Ask, never assume; ADR is law; the owner's words are the anchor. | Must |
| The `judge`'s exception | During a build, the `judge` decides doubts that are not critical; the critical list always reaches the human. | Must |
| Seven-step flow | From a story to a judged PR, each step moving on only when its condition holds. | Must |
| Everyday flow | `kodi init` once per project, then the commands and the human's answers to the approval questions in order. | Must |

## 6. Module Boundaries and Interfaces

### Responsibilities

- Owns what each of the seven commands grills, which sub-agents it spawns and what it outputs.
- Owns three laws: ask, never assume, with its one exception; ADR is law; the owner's words are the anchor.
- Owns the list of what is critical and always reaches the human.
- Owns the seven-step flow, the everyday flow and the bound of twenty questions per run.
- Does not own the other laws, which it cites: only a human approves or deprecates, by answering the mandatory approval question, and the session runs the command (ADR-0021); everything starts from an HLD (ADR-0022); the CLI creates every artifact and owns its front matter (ADR-0005); code never references an artifact (ADR-0004); the full gate is never run (ADR-0011).
- Does not own the shape of the sub-agent team (ADR-0013) or the split between enforced and instructed laws (ADR-0017).
- Does not own the step-by-step detail of each command: the three FDDs of the harness do.
- Does not own the parallel build: PRD-0015 does.

### Interfaces

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| Human | consumes | One command at a time, the answers to the grilling, the go-ahead, the rulings on critical questions, the answers to the approval questions |
| Human | provides | Questions with options and a recommendation, and the mandatory approval questions (PRD-0010) |
| Session context (PRD-0006) | consumes | The persona, the laws and the commands, injected at the start of each session |
| Sub-agents | consumes | Maps, conflicts, migration tables, questions, ticket drafts, verdicts, and filled artifacts |
| Parallel build (PRD-0015) | provides | Who decides a doubt, and what is critical |
| kodi CLI | consumes | Artifact creation, readiness checks, approvals on the human's Approve, ticket creation and start, sub task status, PR creation |
| Artifacts and ticket board | provides | The durable output each command leaves for the next |
| Gallery (HLD-0007) | provides | The approved design artifacts it shows |

## 7. Requirements

### Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | Ask, never assume: every genuine decision goes to the human: a conflict between the request and what the project has, scope, a deviation from a criterion, an artifact's type. The only exception is FR-20. | Must |
| FR-02 | ADR is law: ADRs in force, `approved` or `amended`, are followed together with their corrections. An approved ADR is never edited: it changes through a new ADR that replaces it or corrects it, or it is deprecated by the human (PRD-0018). | Must |
| FR-03 | The owner's words are the anchor: they are copied verbatim into the HLD, never paraphrased. | Must |
| FR-04 | No command auto-advances: the human runs each command, one at a time. | Must |
| FR-05 | The main-loop alone talks to the human and grills on the main thread; sub-agents investigate, write, build or judge and never interview. | Must |
| FR-06 | `/kodi-discover` grills topic by topic, spawns `discover-investigator` and `discover-writer`, and outputs a thin `CLAUDE.md`, rules, the HLDs first, then the PRDs, ADRs and FDDs that derive from them. | Must |
| FR-07 | `/kodi-discover` sets a new project up with a foundation HLD, the product PRD and one ADR per stack choice, and, on a project upgraded from kodi 1.x, migrates its old artifacts to the kodi 2 layout. | Must |
| FR-08 | `/kodi-reconciliate` grills topic by topic, then the plan, spawns `discover-investigator` and `discover-writer`, and outputs old documents as several small HLDs and what derives from them, in waves the human approves before anything is created. | Must |
| FR-09 | `/kodi-reconciliate` only changes the format of documentation that already exists, from the archive folder for 1.x artifacts or wherever the human says the project's documents are; it never creates, migrates or touches a ticket, and it writes no `CLAUDE.md` and no rule. | Must |
| FR-10 | `/kodi-plan <story \| HLD-ID>` grills twenty questions at most, spawns `plan-investigator` and `plan-writer`, and outputs one HLD; after the human approves it, the PRDs, ADRs and FDDs that derive from it. | Must |
| FR-11 | `/kodi-clarify <HLD-ID>` grills twenty questions at most, spawns `plan-writer`, writes each answer into its section and removes its row from Open Questions. | Must |
| FR-12 | `/kodi-tasks <HLD-ID>` spawns `tasks-writer` and outputs as few tickets as the work allows, each with at least one sub task and the dependencies between them; it alone decides what is a sub task and what is a ticket of its own; it creates them on the board only after the human approves the ticket table. | Must |
| FR-13 | `/kodi-build <ticket>` asks every question, ends on a go-ahead, spawns an `engineer` per sub task and a `judge`, and outputs the ticket built and judged, with a PR in To review; the final review by a fresh `judge` always runs (PRD-0015). | Must |
| FR-14 | `/kodi-design <user story>` is optional: nothing requires it and no other command recommends it. | Could |
| FR-15 | `/kodi-design` runs in the session with no sub-agent, because the artifact is iterated with the human and the drawing tools belong to the session; it grills twenty questions at most and saves an approved visual artifact in the design folder, with a row in the design folder's index file. | Could |
| FR-16 | An approved design artifact for a story is the source of truth for everything visible: `plan-writer` describes what it shows and the build builds it. | Should |
| FR-17 | A piece of work moves through seven steps, each moving on only when its condition holds: (1) `/kodi-plan`, `plan-investigator` maps what the project has for the story, until every conflict with the request is settled; (2) `/kodi-plan`, at most twenty questions, the CLI creates the HLD and `plan-writer` fills it, until the HLD is filled; (3) `/kodi-clarify <HLD>` closes the open questions, twenty at most per run, until none is left; (4) the human approves the HLD; (5) `/kodi-plan <HLD>`, the CLI creates the PRDs and ADRs, and FDDs where a PRD topic needs more detail, and `plan-writer` fills them, until every one is approved; (6) `/kodi-tasks <HLD>`, `tasks-writer` derives as few tickets as the work allows, each with sub tasks and their dependencies, until the human approves the table; (7) `/kodi-build <ticket>`, the session orchestrates, engineers build the sub tasks, in parallel where they can, and the `judge` always checks, until every sub task and criterion is met. | Must |
| FR-18 | The everyday flow is: `kodi init` once per project; then, in a Claude Code session, `/kodi-discover`; `/kodi-plan <story>`; `/kodi-clarify <HLD-ID>`; the human answers Approve to the HLD's approval question and the session runs `kodi spec set-status <HLD-ID> approved`; `/kodi-plan <HLD-ID>`; the human approves each derived artifact the same way; `/kodi-tasks <HLD-ID>`; `/kodi-build <ticket>`; the human answers Approve to the ticket's Done question and the session runs `kodi tickets set-status <key> Done` (PRD-0010). | Must |
| FR-19 | A small change or a follow-up is planned like anything else: they are gathered in one HLD. | Must |
| FR-20 | During a build, the `judge` decides a doubt that is not critical and that the project's artifacts do not answer; the human is not asked. | Must |
| FR-21 | A doubt is critical, and always goes to the human, when it would contradict an ADR, change scope or an acceptance criterion, bring a security or data-loss risk, or take an irreversible action. | Must |
| FR-22 | The build team is `engineer` and `judge`: `judge` replaces `reviewer`; after `kodi init` or `kodi upgrade`, a project has `judge` and no longer has `reviewer`. | Must |
| FR-23 | An agent may propose to replace, correct or deprecate a document; none of them takes effect without the human's answer to the approval question (ADR-0021). | Must |

### Non-Functional Requirements

| ID | Category | Requirement | Priority |
|---|---|---|---|
| NFR-01 | Usability | `/kodi-plan`, `/kodi-clarify` and `/kodi-design` ask at most twenty questions per run, one at a time. | Must |
| NFR-02 | Availability | Every arrow of the flow is a file on disk or a ticket on the board, so a command can be re-run after a `/clear` or `/compact`: nothing lives only in a conversation. What the agents of one build share is kept in task memory (ADR-0019). | Must |
| NFR-03 | Portability | Every agent knows its role, not the project's stack; the stack lives in the thin `CLAUDE.md`, and extra skills are installed apart from kodi (ADR-0013; HLD-0001). | Must |
| NFR-04 | Portability | No agent pins a model: every sub-agent inherits the session's model (ADR-0013). | Must |
| NFR-05 | Security | No sub-agent spawns another: the session spawns every agent, one level deep (ADR-0013). | Must |

## 8. Success Metrics

| Metric | Baseline | Target | How it is measured |
|---|---|---|---|
| Critical doubts decided without the human | N/A: no `judge` exists | 0 | Decisions kept in task memory, checked by the final review |
| Non-critical doubts asked to the human during a build | Not measured | 0 | Build record of each ticket |

## 9. Dependencies

| Dependency | Type | Owner | Status |
|---|---|---|---|
| Claude Code sessions, sub-agents and skills | system | External | In use |
| kodi CLI | system | kodi | In use |
| HLD-0001: the foundation capability this module details | artifact | kodi | Exists |
| PRD-0006: the session context injected at the start of each session | artifact | kodi | Exists |
| PRD-0010: approval by a mandatory question | artifact | kodi | Exists |
| PRD-0015: parallel sub task builds | artifact | kodi | Draft |
| PRD-0018: documents: kinds, types and statuses | artifact | kodi | Draft |
| ADR-0021, ADR-0022: the laws on approval and on the order of artifacts | artifact | kodi | Draft |
| ADR-0004, ADR-0005, ADR-0011: the other laws this PRD cites | artifact | kodi | Exists |
| ADR-0013: neutral role-based sub-agents, spawned one level deep | artifact | kodi | Exists |
| ADR-0017: enforce in the CLI and hooks, instruct only the rest | artifact | kodi | Exists |
| ADR-0019, ADR-0020: task memory and sub task worktrees | artifact | kodi | Draft |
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
| Every sub-agent is spawned by the session, one level deep (ADR-0013). | technical |

## 11. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| An agent assumes instead of asking, and a genuine decision never reaches the human | Medium | Medium | The main-loop grills before any writing, every conflict is settled first, and every `DEVIATION:` line goes to the human before the close. |
| The `judge` decides a doubt that was critical | Medium | High | The critical list is fixed (FR-21); decisions stay in task memory; a fresh `judge` does the final review. |
| The owner's words are paraphrased and drift from what was asked | Low | Medium | The story is copied verbatim into the HLD, and `/kodi-tasks` shows the owner's words no ticket serves. |
| A story contradicts an approved ADR | Medium | Medium | `plan-investigator` lists the artifacts in force that bind the story; an ADR that forbids it is a conflict settled with the human first. |
| An agent follows an amended ADR and misses its correction | Medium | High | The context names the corrections beside the document (PRD-0018#FR-19). |

## 12. Milestones

| Milestone | Deliverable | Target date |
|---|---|---|
| Specifications approved | This PRD and the FDDs "Planning chain: plan, clarify, tasks" and "Build orchestration" | No date set in HLD-0011 |
| Laws and team | The `judge`'s exception, the critical list, `judge` in place of `reviewer`; ships with the parallel build of PRD-0015 | No date set in HLD-0011 |

## 13. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for the commands, laws and flow
    Person(human, "Human", "Runs one command at a time, rules on what is critical, answers the approval questions")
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
    S5 -->|every one approved| S6["6. /kodi-tasks HLD-ID: tickets, sub tasks, dependencies"]
    S6 -->|the human approves the table| S7["7. /kodi-build ticket: engineers in parallel, judge checks"]
    S7 -->|every sub task and criterion met| E["PR in To review"]
```

## 14. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
