---
id: ADR-0013
slug: neutral-role-based-sub-agents-spawned-one-level-deep
name: Neutral role-based sub-agents, spawned one level deep
artifact: adr
type: full
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 21:55 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0008
superseded_by:
---

# Neutral role-based sub-agents, spawned one level deep

## Skeleton

1. **Context and Problem Statement** — Seven role agents, explicit commands, durable artifacts, one level deep.
2. **Decision Drivers** — Human runs each command; resumable after /clear; any stack.
3. **Considered Options** — Role-based one level deep; pipeline; bus; stack-specific; nesting agents.
4. **Decision Outcome** — Role-based sub-agents, spawned by the session, no model pin.
5. **Pros and Cons of the Options** — Chosen durable; others auto-advance, lose durability, bind stacks, or nest.
6. **More Information** — HLD-0008, PRD-0009, HLD-0001, ADR-0014; agent files as evidence.
7. **Diagrams** — The session spawns every agent; no agent spawns another.
8. **Open Questions** — None.

## 1. Context and Problem Statement

- kodi ships a small, neutral team of seven sub-agents: `discover-investigator` and `discover-writer` (`assets/agents/discovery/`), `plan-investigator`, `plan-writer` and `tasks-writer` (`assets/agents/planning/`), `engineer` and `reviewer` (`assets/agents/build/`).
- The team is driven through explicit commands. A human runs one command at a time; no command auto-advances (`src/bootstrap.ts`, line 83).
- The main-loop grills the human on the main thread; sub-agents investigate or write and never interview (`assets/skills/kodi-discover/SKILL.md`, lines 19-20; `assets/skills/kodi-plan/SKILL.md`, line 18).
- Short-lived sub-agents produce durable artifacts the next command reads; work is coordinated through the HLD folders and the ticket board, so every command can be re-run after a `/clear` (`src/bootstrap.ts`, lines 56-58).
- Every sub-agent is spawned by the session, one level deep: none has the `Agent` tool, so none can spawn another (the `tools:` line of every file in `assets/agents/**`).
- Every agent knows its role, not the project's stack. The stack lives in the project's thin `CLAUDE.md`, written during discovery (`assets/agents/build/engineer.md`, lines 30-31 and 39; `src/bootstrap.ts`, lines 104-105).
- Extra skills are installed apart from kodi (HLD-0001).
- No agent pins a model: no file in `assets/agents/**` sets `model`, so every sub-agent inherits the session's model.
- **Question to answer:** How is the agent team shaped, and how are its agents spawned and coordinated?

## 2. Decision Drivers

- A human runs one command at a time, and the main-loop alone grills them on the main thread (`src/bootstrap.ts`, line 83; `assets/skills/kodi-discover/SKILL.md`, line 19).
- A command can be re-run after a `/clear` or `/compact`, because nothing lives only in a conversation (`src/bootstrap.ts`, lines 56-58).
- The same `engineer` builds a FastAPI service or a Next.js app without being rewritten (`assets/agents/build/engineer.md`, lines 30-31).

## 3. Considered Options

| # | Option | Summary |
|---|---|---|
| 1 | Neutral role-based sub-agents, spawned by the session one level deep | Explicit commands run by the human; the main-loop grills on the main thread; short-lived sub-agents, each knowing only its role, produce durable artifacts the next command reads; none has the `Agent` tool; none pins a model. |
| 2 | An auto-advancing pipeline | Each command advances to the next by itself. |
| 3 | A message bus | Agents exchange messages with each other. |
| 4 | Stack-specific agents | Each agent carries a project's stack. |
| 5 | Agents that spawn agents | A sub-agent spawns other sub-agents. |

## 4. Decision Outcome

- **Chosen option:** Neutral role-based sub-agents, spawned by the session one level deep
- **Justification:** The human runs one command at a time and the main-loop alone grills them; every hand-off is a durable artifact, so a command can be re-run after a `/clear` or `/compact`; and one team, knowing its roles and not the stack, serves any project without being rewritten.

### Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
| A command can be re-run after a `/clear` or `/compact`: nothing lives only in a conversation. | positive |
| The same agents serve any stack without being rewritten. | positive |
| No sub-agent can spawn another: none has the `Agent` tool. | positive |
| Every sub-agent inherits the session's model. | neutral |
| The human runs each command; nothing advances by itself. | neutral |
| The project's thin `CLAUDE.md` must name the stack the agents work with. | neutral |

### Confirmation

- No file in `assets/agents/**` lists `Agent` in its `tools:` line: `engineer` has Read, Write, Edit, Grep, Glob, Bash, Skill; `reviewer` has Read, Grep, Glob, Bash, Edit; `discover-investigator` and `plan-investigator` have Read, Grep, Glob, Bash; `discover-writer` has Read, Edit, Write, Grep, Glob; `plan-writer` has Read, Edit, Grep, Glob; `tasks-writer` has Read, Write, Grep, Glob.
- No file in `assets/agents/**` has a `model:` line.
- `engineer` takes the language, framework and conventions from `CLAUDE.md` and `.claude/rules/` (`assets/agents/build/engineer.md`, lines 30-31).

## 5. Pros and Cons of the Options

### Neutral role-based sub-agents, spawned by the session one level deep

| Argument | Type (good / neutral / bad) |
|---|---|
| Every hand-off is a file on disk or a ticket on the board the next command reads. | good |
| A command can be re-run after a `/clear` or `/compact`. | good |
| The same agents serve any stack without being rewritten. | good |
| No sub-agent can spawn another. | good |
| The human runs each command, one at a time. | neutral |

### An auto-advancing pipeline

| Argument | Type (good / neutral / bad) |
|---|---|
| A command would advance to the next without the human running it. | bad |

### A message bus

| Argument | Type (good / neutral / bad) |
|---|---|
| Hand-offs would not be durable artifacts the next command reads after a `/clear` or `/compact`. | bad |

### Stack-specific agents

| Argument | Type (good / neutral / bad) |
|---|---|
| Agents would know a stack, not only their role; with the stack in the thin `CLAUDE.md`, one team serves any stack without being rewritten. | bad |

### Agents that spawn agents

| Argument | Type (good / neutral / bad) |
|---|---|
| Spawning would no longer stay one level deep: every sub-agent is spawned by the session, and none has the tool to spawn another. | bad |

## 6. More Information

| Reference | Type (related artifact / evidence / link) | Description |
|---|---|---|
| HLD-0008 | related artifact | Agent harness and orchestration, where this decision is listed |
| PRD-0009 | related artifact | The commands, laws and flow that drive the team |
| HLD-0001 | related artifact | Explicit commands; extra skills installed apart from kodi |
| ADR-0014 | related artifact | No nesting is one of the laws enforced, not instructed |
| `assets/agents/**` | evidence | The seven agents, their `tools:` lines, and no `model:` line |
| `src/bootstrap.ts` | evidence | No command auto-advances; work coordinated through the HLD folders and the board |

- **Revisit when:** 

## 7. Diagrams

### C4: Level Affected by the Decision

```mermaid
C4Container
    title Container diagram for neutral role-based sub-agents
    Person(human, "Human", "Runs one command at a time")
    System_Boundary(harness, "Agent harness") {
        Container(main, "Main-loop", "Claude Code session", "Grills, runs kodi, spawns every sub-agent")
        Container(agents, "Seven sub-agents", "assets/agents", "Role only; no Agent tool; no model pin")
        ContainerDb(artifacts, "Artifacts and board", "HLD folders, ticket board", "Durable hand-offs")
    }
    System_Ext(claudemd, "Thin CLAUDE.md", "The project's stack")
    Rel(human, main, "Runs a command, answers")
    Rel(main, agents, "Spawns, one level deep")
    Rel(agents, artifacts, "Produce")
    Rel(agents, claudemd, "Read the stack")
    Rel(main, artifacts, "Next command reads")
```

### Other Diagrams

```mermaid
flowchart LR
    H[Human] -->|one command| M[Main-loop]
    M -->|spawns| A1[discover-investigator, discover-writer]
    M -->|spawns| A2[plan-investigator, plan-writer, tasks-writer]
    M -->|spawns| A3[engineer, reviewer]
    A1 --> F[Files on disk, tickets on the board]
    A2 --> F
    A3 --> F
    F -->|read by| N[The next command]
```

## 8. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
