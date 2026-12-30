---
id: HLD-0008
slug: agent-harness-and-orchestration
name: Agent harness and orchestration
artifact: hld
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 21:48 (UTC-03:00)
open_questions: 0
---

# Agent harness and orchestration

## Skeleton

1. **Overview** — Seven neutral sub-agents, driven by seven explicit slash commands.
2. **Background and Problem** — As built: harness, three laws, seven commands, enforcement, flow.
3. **Goals and Non-Goals** — Human runs each command; durable hand-offs; no nesting.
4. **Proposed Solution** — Session context, seven commands, role agents, enforcement split.
5. **High-Level Architecture** — Main-loop, skills, sub-agents, bootstrap, CLI, hooks; all existing.
6. **External Dependencies and Integrations** — Claude Code sub-agents and skills; the kodi CLI.
7. **Key Decisions** — Two new ADRs: role-based agents; enforce, instruct the rest.
8. **Non-Functional Considerations** — Resumable after /clear; bounded questions; no model pin.
9. **Assumptions and Constraints** — Session spawns agents; twenty questions; three HLDs per wave.
10. **Risks** — Instructed laws slip; parallel engineers collide; documents deleted early.
11. **Derived Artifacts** — One PRD, three FDDs, two ADRs.
12. **Diagrams** — Context, containers, and how the commands connect.
13. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The agent harness: the session's persona, laws and commands, seven phase commands shipped as skills, and a small, neutral team of seven sub-agents the session spawns. |
| For whom | The human who runs one command at a time in a Claude Code session, and the main-loop that grills them on the main thread. |
| Why | There is no auto-advancing pipeline and no message bus: short-lived sub-agents produce durable artifacts the next command reads, so a command can be re-run after a `/clear` or `/compact`. |

## 2. Background and Problem

- This HLD details the capability "Agent harness and orchestration" of HLD-0001: "A `SessionStart` bootstrap, phase skills and a neutral team of sub-agents, driven by explicit commands."
- Built: kodi ships seven sub-agents: `discover-investigator` and `discover-writer` (`assets/agents/discovery/`), `plan-investigator`, `plan-writer` and `tasks-writer` (`assets/agents/planning/`), `engineer` and `reviewer` (`assets/agents/build/`).
- Built: kodi ships one skill per command, `kodi-discover`, `kodi-reconciliate`, `kodi-plan`, `kodi-clarify`, `kodi-tasks`, `kodi-build` and `kodi-design`, plus `kodi-cli`, the index of how every artifact, ticket and PR goes through the CLI (`assets/skills/**`; `src/bootstrap.ts`, lines 103-105).
- Built: no command auto-advances. A human runs one command at a time, the main-loop grills them on the main thread, and short-lived sub-agents produce durable artifacts the next command reads (`src/bootstrap.ts`, lines 54-58 and 83).
- Built: every arrow of the flow is a file on disk or a ticket on the board, so a command can be re-run after a `/clear` or `/compact`: nothing lives only in a conversation (`src/bootstrap.ts`, lines 56-58).
- Built: every sub-agent is spawned by the session, one level deep. None has the `Agent` tool, so none can spawn another (the `tools:` line of every file in `assets/agents/**`).
- Built: every agent knows its role, not the project's stack. The stack lives in the project's thin `CLAUDE.md`, written during discovery, so the same `engineer` builds a FastAPI service or a Next.js app without being rewritten (`src/bootstrap.ts`, lines 104-105; `assets/agents/build/engineer.md`).
- Built: no agent pins a model. No file in `assets/agents/**` sets `model`, so every sub-agent inherits the session's model.
- Built: extra skills are installed apart from kodi, as HLD-0001 states.
- Built: the session context carries the persona, the laws and the commands; `session-start` injects it, as HLD-0005 describes (`src/bootstrap.ts`, lines 54-106).
- Built: where the artifact folders live is `paths` in `.claude/kodi-dev.yaml` (HLD-0002, FDD-0003); the layout inside the HLD folder is ADR-0005. Skills and agents write `<hld>/` and `<design>/` for those folders.
- Built: three laws are held by the session and its agents, not by code (`src/bootstrap.ts`, lines 62-72):
  - Ask, never assume: every genuine decision goes to the human: a conflict between the request and what the project has, scope, a deviation from a criterion, an artifact's type.
  - ADR is law: approved ADRs are followed; a change to one is a new ADR that supersedes it.
  - The owner's words are the anchor: copied verbatim into the HLD, never paraphrased.
- Built: the other laws are decided elsewhere: only a human approves (ADR-0003); everything starts from an HLD (ADR-0006); the CLI creates every artifact and owns its front matter (ADR-0005); code never references an artifact (ADR-0004); the full gate is never run (ADR-0011).
- Built, `/kodi-discover`: establishes the durable context every later command reads; the main-loop alone talks to the human. Three modes: greenfield, brownfield, and brownfield with migration when the archive folder for 1.x artifacts exists (`assets/skills/kodi-discover/SKILL.md`, lines 33-35).
- Built, `/kodi-discover`: on brownfield, `discover-investigator` runs before the grilling, read-only. It maps every project and its stack, the modules, the decisions the code took, the docs, the gates and conventions, and each old artifact with a proposed destination and type; tickets still open are listed as open work (`assets/agents/discovery/discover-investigator.md`).
- Built, `/kodi-discover`: two passes. First the HLDs: the CLI creates each, `discover-writer` fills them, the human approves. Then the PRDs, ADRs and FDDs: the CLI creates them, the writer fills them and returns the migration table, old path to new artifact (`assets/skills/kodi-discover/SKILL.md`; `assets/agents/discovery/discover-writer.md`).
- Built, `/kodi-discover`: greenfield writes a foundation HLD, the product PRD and one ADR per stack choice; brownfield adds one HLD per module with its as-built PRDs, FDDs and ADRs. The writer writes `CLAUDE.md` and `.claude/rules/` directly; they are not kodi artifacts. Nothing in the archive folder for 1.x artifacts is edited (`assets/skills/kodi-discover/SKILL.md`, lines 81-84).
- Built, `/kodi-reconciliate`: changes the format of documentation that already exists into the kodi 2 layout. Documents only: it never creates, migrates or touches a ticket, and it writes no `CLAUDE.md` and no rule (`assets/skills/kodi-reconciliate/SKILL.md`).
- Built, `/kodi-reconciliate`: it reads the archive folder for 1.x artifacts when it holds documents; otherwise it asks the human where the documentation lives and what each location holds. `discover-investigator` proposes, per old document, the HLD, kind, type and parent, or `left as history` (`assets/skills/kodi-reconciliate/SKILL.md`, lines 55-64).
- Built, `/kodi-reconciliate`: the grilling is not optional: the cut into HLDs, what is too big, what stays behind, what the code contradicts, types, the order. The result is several small HLDs, one per module or feature area, at most three per wave, each wave with what derives from its HLDs (`assets/skills/kodi-reconciliate/SKILL.md`, line 127).
- Built, `/kodi-reconciliate`: the human approves the plan with `Approve and run` or `Change it`; on approval the migration starts at once, wave by wave; the CLI creates, `discover-writer` fills, and each approval stays the human's (`assets/skills/kodi-reconciliate/SKILL.md`, lines 155-165).
- Built, `/kodi-reconciliate`: no new artifact names an old path, an old document number or an old requirement id; a reference becomes the new ID it maps to, and a grep after every writer pass sends any hit back to the writer (`assets/skills/kodi-reconciliate/SKILL.md`, lines 178-179).
- Built, `/kodi-reconciliate`: each wave ends with a checklist of the old documents it finished; the human's checked ones are deleted, the rest kept; nothing is deleted without it. The approved plan is kept in `.claude/kodi/reconcile-plan.md` while it runs, so a re-run resumes, and is deleted at the close (`assets/skills/kodi-reconciliate/SKILL.md`, lines 243-283 and 320-325).
- Built, `/kodi-plan <user story | HLD-ID>`: one HLD, then what derives from it. The story is copied verbatim; a list of small changes or follow-ups is one story, planned together in one HLD (`assets/skills/kodi-plan/SKILL.md`).
- Built, `/kodi-plan`: `plan-investigator` runs first, always: what the project has that the story touches, the approved artifacts that bind it, and the conflicts, findings that contradict what the owner asked. It never interviews or writes (`assets/agents/planning/plan-investigator.md`, line 8).
- Built, `/kodi-plan`: every conflict is settled with the human first; an approved ADR that forbids the story is such a conflict. Then at most twenty questions, one at a time, each with the quoted sentence that admits two readings, concrete options and a recommendation (`assets/skills/kodi-plan/SKILL.md`, lines 75-88).
- Built, `/kodi-plan`: the CLI creates the HLD and prints the ID that `/kodi-clarify` and `/kodi-tasks` take; `plan-writer` in HLD mode fills it; `kodi spec lint <ID> --fix` syncs the open-question count. It stops until the human approves the HLD (`assets/agents/planning/plan-writer.md`).
- Built, `/kodi-plan <HLD-ID>`: the CLI creates each PRD and ADR the Derived Artifacts table lists, and `plan-writer` in DERIVE mode fills them. An FDD is created when a PRD topic needs more detail than a PRD holds, after that PRD is approved. A clean artifact with no open question moves to `review`; approval is the human's, artifact by artifact (`assets/skills/kodi-plan/SKILL.md`).
- Built, `/kodi-clarify <HLD-ID>`: closes what planning left open, as many times as needed, and does not run without the HLD ID. `kodi spec ready <HLD-ID> --json` gives the chain; only `draft` and `review` artifacts are clarified, never an approved one (`assets/skills/kodi-clarify/SKILL.md`).
- Built, `/kodi-clarify`: `plan-writer` in CLARIFY mode scans the chain, open questions first, and returns at most twenty questions. The main-loop asks them one at a time; the writer writes each answer into its section and deletes the row from Open Questions; no obsolete text survives (`assets/agents/planning/plan-writer.md`, line 169; `assets/skills/kodi-clarify/SKILL.md`, line 60).
- Built, `/kodi-tasks <HLD-ID>`: refuses unless `kodi spec ready <HLD-ID>` passes. `tasks-writer` derives by rule, sub tasks first and tickets last: a separate ticket exists only when a sub task is not enough. Every `FR-NN`, `NFR-NN` and `US-NN` lands in a ticket, cited as `PRD-NNNN#FR-NN`; acceptance criteria are the requirement text verbatim plus the checks that replace the full gate, scoped to what the ticket changes. It writes one JSON draft per ticket and never runs `kodi` (`assets/agents/planning/tasks-writer.md`).
- Built, `/kodi-tasks`: the main-loop shows the ticket table, the requirement-to-ticket matrix (Uncovered, Orphan) and Owner's words not served. Only after the human approves the table does it run `kodi tickets create -f <draft>.json --hld <HLD-ID>` in dependency order; on Azure DevOps each sub task becomes a child work item. There is no full-gate verdict and no closing ticket for it (`assets/skills/kodi-tasks/SKILL.md`, lines 58-106).
- Built, `/kodi-build <ticket>`: one ticket, one branch, one PR in To review. The session orchestrates: it asks every question (the ticket, a complement, branch or worktree), reads `kodi spec context <key>`, and ends on a go-ahead, `Start` or `Change it`. Nothing moves before `Start`; then `kodi tickets start <key> --yes` (`assets/skills/kodi-build/SKILL.md`, lines 22-63).
- Built, `/kodi-build`: `engineer` develops the ticket sub task by sub task, with the tests. A sub task that depends on no other and touches different files gets a second `engineer` in the same message; two engineers never edit the same file. The orchestrator alone writes sub task status with `kodi tickets subtask set` (`assets/skills/kodi-build/SKILL.md`, lines 79-93).
- Built, `/kodi-build`: `reviewer` always runs, on the diff and the numbered criteria only. It runs the checks the criteria name first, then returns MET or NOT MET per criterion, security findings, the refactoring the ticket's code needs, and other defects. A `blocking` verdict goes back to `engineer`, two rounds at most; a security finding blocks like an unmet criterion (`assets/agents/build/reviewer.md`; `assets/skills/kodi-build/SKILL.md`, lines 99-121).
- Built, `/kodi-build`: the one thing `reviewer` edits is a comment that references a kodi artifact, in the files the diff touches: it removes the reference and keeps what the comment says about the code (`assets/agents/build/reviewer.md`, lines 96-109).
- Built, `/kodi-build`: every `DEVIATION:` line, the engineer's or the reviewer's, goes to the human before the close. The ticket moves to To review only when every sub task is `done` or promoted and every criterion is MET: `kodi pr create` opens the PR and hands the ticket off; on the local board, `kodi tickets hand-off`. It recommends no other command; leftovers are gathered in one HLD in `draft` (`assets/skills/kodi-build/SKILL.md`, lines 130-160).
- Built, `/kodi-design <user story>`: optional; nothing requires it and no other command recommends it. It runs in the session, with no sub-agent, because the artifact is iterated with the human and the drawing tools belong to the session (`assets/skills/kodi-design/SKILL.md`, lines 1-26).
- Built, `/kodi-design`: at most twenty questions; one artboard or section per screen and state; the snapshot is saved under `<design>/<slug>/`, with a row in the design folder's index file. An approved artifact for a story is the source of truth for everything visible: `plan-writer` describes what it shows and the build builds it. The gallery that shows it is HLD-0007 (`assets/skills/kodi-design/SKILL.md`, lines 54-121).
- Built: what can be checked deterministically is enforced by the CLI or a hook, and placed: document approval, deprecation by replacement, the creation gate, approval over open questions or lint errors, and the front matter in FDD-0001; Done as the human's sign-off, no ticket before the chain is approved, dependencies before start, and To review needs every sub task in FDD-0005; a PR and its hand-off go together in FDD-0008; green checks every turn, forced pushes only on slice branches, no edit to an approved ADR, and formatting in PRD-0006 and ADR-0010.
- Built: no nesting is enforced here: no sub-agent has the `Agent` tool (`assets/agents/**`). Two laws stay judgement: code never references an artifact (ADR-0004; the `reviewer` removes what it finds), and the full gate is never run (ADR-0011; `kodi gate --full` stays for a human, by hand).
- Built: the everyday flow: `kodi init` once per project; then, in a session, `/kodi-discover`; `/kodi-plan <story>`; `/kodi-clarify <HLD-ID>`; the human approves the HLD with `KODI_HUMAN=1 kodi spec set-status <HLD-ID> approved --human`; `/kodi-plan <HLD-ID>`; the human approves each derived artifact the same way; `/kodi-tasks <HLD-ID>`; `/kodi-build <ticket>`; the human moves the ticket with `KODI_HUMAN=1 kodi tickets set-status <key> Done --human` (`src/bootstrap.ts`, lines 81-101; `src/human.ts`).

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | The human runs every command; no command advances to the next by itself. |
| G-02 | Every hand-off is a file on disk or a ticket on the board, so a command can be re-run after a `/clear` or `/compact`. |
| G-03 | Only the main-loop talks to the human, and every genuine decision goes to the human. |
| G-04 | One neutral team of sub-agents serves any stack and inherits the session's model. |
| G-05 | No sub-agent spawns another: the session spawns every agent, one level deep. |
| G-06 | A law that can be checked deterministically is enforced by the CLI or a hook; only the rest is instructed. |
| G-07 | Every ticket is reviewed, always, before it moves to To review. |
| G-08 | Questions are bounded: at most twenty per run of `/kodi-plan`, `/kodi-clarify` and `/kodi-design`. |

### Non-Goals

- No auto-advancing pipeline and no message bus.
- Agents carry no project stack; extra skills are installed apart from kodi (HLD-0001).
- No agent pins a model.
- `/kodi-reconciliate` never creates, migrates or touches a ticket, and writes no `CLAUDE.md` and no rule.
- `/kodi-design` is never required, and no other command recommends it.
- The gallery that shows design artifacts is out: HLD-0007.
- The mechanisms that enforce the CLI's and hooks' laws are out: FDD-0001, FDD-0005, FDD-0008, PRD-0006 and ADR-0010 hold them.
- Installing the agents and skills and wiring the hooks into a project is out: HLD-0002.

## 4. Proposed Solution

| Capability | Description |
|---|---|
| Session context | The persona, the laws and the commands, present in every session. |
| `/kodi-discover` | The durable context: thin `CLAUDE.md`, rules, HLDs first, then what derives; migration on a 1.x project. |
| `/kodi-reconciliate` | Existing documentation into several small HLDs and what derives, in waves the human approves; documents only. |
| `/kodi-plan` | One HLD from a verbatim story, conflicts settled first; after its approval, its PRDs, ADRs and FDDs. |
| `/kodi-clarify` | Closes the open questions of one HLD's chain, twenty at most per run. |
| `/kodi-tasks` | As few tickets as the work allows, each with sub tasks, approved as a table, then created on the board. |
| `/kodi-build` | One ticket built sub task by sub task, always reviewed, handed off in To review. |
| `/kodi-design` | Optional: a visual artifact iterated with the human and approved before the plan. |
| Neutral sub-agents | Seven role-based agents, spawned by the session one level deep, inheriting the session's model. |
| Enforcement split | Deterministic laws enforced by the CLI and hooks; the rest instructed to the session and its agents. |

## 5. High-Level Architecture

### Components

| Component | Responsibility | New or existing |
|---|---|---|
| Main-loop (the session) | Talks to the human, grills on the main thread, runs `kodi`, spawns every sub-agent, writes sub task status | existing |
| Session bootstrap (`src/bootstrap.ts`) | The persona, laws and commands of every session | existing |
| Phase skills (`assets/skills/kodi-*/SKILL.md`) | One per command: the steps the main-loop follows | existing |
| `kodi-cli` skill (`assets/skills/kodi-cli/`) | The index of how every artifact, ticket and PR goes through the CLI | existing |
| Discovery agents (`assets/agents/discovery/`) | `discover-investigator` maps, read-only; `discover-writer` fills artifacts, `CLAUDE.md` and rules | existing |
| Planning agents (`assets/agents/planning/`) | `plan-investigator` maps and finds conflicts; `plan-writer` fills HLDs and what derives, and clarifies; `tasks-writer` drafts tickets as JSON | existing |
| Build agents (`assets/agents/build/`) | `engineer` builds sub tasks with tests; `reviewer` checks the diff against the criteria | existing |
| kodi CLI | Creates artifacts and tickets, checks readiness, opens PRs, enforces the deterministic laws (HLD-0003 to HLD-0006) | existing |
| Hooks | Inject the session context and enforce the hook laws (HLD-0005) | existing |

### Interactions

| From | To | What is exchanged |
|---|---|---|
| Human | Main-loop | One command, answers to the grilling, the go-ahead |
| Main-loop | Sub-agent | One brief per spawn |
| Sub-agent | Main-loop | A map, conflicts, a migration table, questions, ticket drafts, or a verdict |
| Main-loop | kodi CLI | Artifact creation, readiness checks, ticket creation and start, sub task status, PR creation |
| Writer sub-agents | Artifacts | The body of an artifact the CLI created |
| Next command | Artifacts and board | The durable output of the previous command |
| Human | kodi CLI | Approvals and Done, with `--human` and `KODI_HUMAN=1` |

## 6. External Dependencies and Integrations

| Dependency | Type (system / service / team) | Purpose |
|---|---|---|
| Claude Code sub-agents | system | Run each agent with its own tools list, spawned by the session |
| Claude Code skills | system | Hold the steps of each command |
| Claude Code session drawing tools | system | Draw the `/kodi-design` artifact |
| kodi CLI | system | The only path to artifacts, tickets and PRs (ADR-0002) |
| Ticket board | service | Holds the tickets `/kodi-tasks` creates and `/kodi-build` moves; reached only through the CLI |

## 7. Key Decisions

| Decision | Options | Needs ADR (yes / no) |
|---|---|---|
| A small, neutral team of role-based sub-agents, spawned by the session one level deep: none has the `Agent` tool, none pins a model, the stack lives in the thin `CLAUDE.md` | role-based agents spawned by the session; stack-specific agents; agents that spawn agents | yes |
| Enforce in the CLI and hooks every law that can be checked deterministically; instruct only the rest | enforce what is deterministic, instruct the rest; instruct every law | yes |
| Explicit commands run by the human, with no auto-advancing pipeline and no message bus | rests on HLD-0001 | no |
| Only a human approves | rests on ADR-0003 | no |
| Everything starts from an HLD | rests on ADR-0006 | no |
| The CLI creates every artifact and owns its front matter | rests on ADR-0005 | no |
| Code never references an artifact | rests on ADR-0004 | no |
| The full gate is never run in the flow | rests on ADR-0011 | no |
| Hooks are kodi subcommands; guards fail closed | rests on ADR-0010 | no |

## 8. Non-Functional Considerations

| Category | Consideration |
|---|---|
| Availability | Every hand-off is a file on disk or a ticket on the board; a command can be re-run after a `/clear` or `/compact`. |
| Availability | A reconciliation keeps its approved plan in `.claude/kodi/reconcile-plan.md` while it runs, so a re-run resumes where it stopped. |
| Usability | At most twenty questions per run of `/kodi-plan`, `/kodi-clarify` and `/kodi-design`, one at a time, each with options and a recommendation. |
| Usability | At most three HLDs per reconciliation wave. |
| Portability | The same agents serve any stack; every sub-agent inherits the session's model. |
| Security | A security finding by the `reviewer` blocks the ticket like an unmet criterion. |
| Security | No sub-agent can spawn another: none has the `Agent` tool. |
| Reliability | Two engineers never edit the same file; a blocking review goes back to `engineer` two rounds at most. |

## 9. Assumptions and Constraints

### Assumptions

- The project's thin `CLAUDE.md` names the stack and the gate the agents work with.
- Claude Code gives each sub-agent only the tools its file lists.
- The drawing tools `/kodi-design` uses belong to the session.

### Constraints

| Constraint | Type |
|---|---|
| The session spawns every sub-agent; no sub-agent has the `Agent` tool. | technical |
| No agent file sets a model. | technical |
| At most twenty questions per run of `/kodi-plan`, `/kodi-clarify` and `/kodi-design`. | technical |
| At most three HLDs per reconciliation wave. | technical |
| Two review rounds at most per ticket. | technical |
| Two engineers never edit the same file. | technical |
| Only the main-loop writes sub task status. | technical |
| A reconciliation deletes an old document only when the human checks it on the wave's checklist. | technical |

## 10. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| An agent assumes instead of asking, and a genuine decision is never put to the human | Medium | Medium | The main-loop grills before any writing, conflicts are settled first, and every `DEVIATION:` line goes to the human before the close. |
| Code references an artifact | Medium | Low | The `reviewer` removes the reference in every file the diff touches (ADR-0004). |
| Two parallel engineers collide on a file | Low | Medium | A second `engineer` runs only for a sub task that depends on no other and touches different files. |
| A ticket still blocks after review | Medium | Medium | Two rounds at most; then it comes to the human. |
| A reconciliation deletes an old document still needed | Low | High | Nothing is deleted without the wave's checklist, and the human checks each document. |
| A sub-agent spawns another | Low | Medium | No sub-agent has the `Agent` tool. |

## 11. Derived Artifacts

| Artifact (prd / adr / fdd) | Type | Name | ID |
|---|---|---|---|
| prd | module | Commands, laws and flow | PRD-0009 |
| fdd | feature | Discover and reconciliate | FDD-0010 |
| fdd | feature | Planning chain: plan, clarify, tasks | FDD-0011 |
| fdd | feature | Build orchestration | FDD-0012 |
| adr | full | Neutral role-based sub-agents, spawned one level deep | ADR-0013 |
| adr | lightweight | Enforce in the CLI and hooks, instruct only the rest | ADR-0014 |

## 12. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for the agent harness
    Person(human, "Human", "Runs one command at a time, approves")
    System(harness, "Agent harness", "Session context, phase skills, seven sub-agents")
    System_Ext(claude, "Claude Code", "Session, sub-agents, skills")
    System_Ext(cli, "kodi CLI", "Artifacts, tickets, PRs")
    System_Ext(board, "Ticket board", "Holds the tickets")
    Rel(human, harness, "Runs commands, answers questions")
    Rel(claude, harness, "Hosts")
    Rel(harness, cli, "Calls")
    Rel(human, cli, "Approves with --human")
    Rel(cli, board, "Proxies")
```

### C4: Container (Level 2)

```mermaid
C4Container
    title Container diagram for the agent harness
    Person(human, "Human", "Drives the phases")
    System_Boundary(harness, "Agent harness") {
        Container(main, "Main-loop", "Claude Code session", "Grills, runs kodi, spawns sub-agents")
        Container(skills, "Phase skills", "assets/skills", "One per command")
        Container(disc, "Discovery agents", "assets/agents/discovery", "Investigator, writer")
        Container(plan, "Planning agents", "assets/agents/planning", "Investigator, plan writer, tasks writer")
        Container(build, "Build agents", "assets/agents/build", "Engineer, reviewer")
        ContainerDb(artifacts, "Artifacts", "Files in the HLD folders", "HLDs, PRDs, FDDs, ADRs, tickets")
    }
    System_Ext(cli, "kodi CLI", "Creates, checks, enforces")
    Rel(human, main, "Commands and answers")
    Rel(main, skills, "Follows")
    Rel(main, disc, "Spawns")
    Rel(main, plan, "Spawns")
    Rel(main, build, "Spawns")
    Rel(disc, artifacts, "Fills")
    Rel(plan, artifacts, "Fills")
    Rel(main, cli, "Calls")
    Rel(cli, artifacts, "Creates and lints")
```

### Other Diagrams

```mermaid
flowchart TD
    D["/kodi-discover"] --> D1["CLAUDE.md, rules, HLDs"]
    D1 --> D2["PRDs, ADRs, FDDs"]
    D2 -->|human approves each| P["/kodi-plan story"]
    R["/kodi-reconciliate"] --> R1["Old documents as small HLDs and what derives, in waves"]
    P --> P1["Discovery, conflicts settled, HLD in draft"]
    P1 --> C["/kodi-clarify HLD-ID"]
    C --> C1["Open questions closed"]
    C1 -->|human approves the HLD| P2["/kodi-plan HLD-ID"]
    P2 --> P3["PRDs, ADRs, FDDs, draft to review"]
    C1 -.-> P3
    P3 -->|human approves each| T["/kodi-tasks HLD-ID"]
    T --> T1["Tickets with sub tasks in the HLD folder"]
    T1 -->|human approves the table| B["/kodi-build ticket"]
    B --> B1["engineer, reviewer, PR in To review"]
    B1 -->|human moves it to Done| E["Done"]
```

## 13. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
