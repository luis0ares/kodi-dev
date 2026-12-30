---
id: FDD-0010
slug: discover-and-reconciliate
name: Discover and reconciliate
artifact: fdd
type: feature
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 22:03 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0009
related_adrs:
  - ADR-0003
  - ADR-0005
  - ADR-0006
  - ADR-0013
  - ADR-0014
superseded_by:
---

# Discover and reconciliate

## Skeleton

1. **Overview** — Discover sets up context; reconciliate reformats existing documents.
2. **Scope** — Both commands' steps; not CLI internals, upgrade, or tickets.
3. **References** — HLD-0008, PRD-0009, five ADRs, FDD-0001, FDD-0004.
4. **Actors** — Human, main-loop, discover-investigator, discover-writer, kodi CLI.
5. **Functional Requirements** — Modes, investigator, grilling, two passes, waves, trace check, deletion.
6. **Use Cases** — Discover a project; reconcile existing documents in waves.
7. **Business Rules** — HLD first, human approves, no trace, no tickets, checklist.
8. **Data Requirements** — Investigator map, migration table, reconciliation plan file.
9. **User Interface** — Claude Code session: one question at a time, recommended first.
10. **Error Handling** — Trace hits, open questions, unapproved HLDs, unchecked documents, resume.
11. **Non-Functional Requirements** — Resumable plan, three HLDs per wave, nothing deleted unchecked.
12. **Assumptions and Dependencies** — Answers recorded verbatim; depends on kodi CLI and agents.
13. **Diagrams** — Components of both commands; the reconciliation wave flow.
14. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The steps of `/kodi-discover`, which establishes the durable context every later command reads in the kodi 2 layout, and of `/kodi-reconciliate`, which changes the format of documentation that already exists into that layout. |
| Purpose | Details the `/kodi-discover` and `/kodi-reconciliate` capabilities of PRD-0009 to the level of steps, rules and outcomes. |

## 2. Scope

### In Scope

- The three modes of `/kodi-discover`, its investigator, its grilling and its two writer passes.
- What `/kodi-discover` writes: a thin `CLAUDE.md`, rules, the foundation HLD, the product PRD, founding ADRs, module HLDs with what derives from them, and the migration of the archive folder for 1.x artifacts.
- How `/kodi-reconciliate` finds the old documents, maps them, grills the human, plans the waves, runs them, keeps the new artifacts free of old references, and deletes old documents.
- The working state of a reconciliation and its resume.

### Out of Scope

- How the CLI creates, lints and moves an artifact: FDD-0001 holds it.
- How `kodi upgrade` moves a 1.x project into the archive folder for 1.x artifacts: FDD-0004 holds it.
- Tickets: `/kodi-reconciliate` never touches one, and `/kodi-discover` only reports the old ones still open; creating tickets is FDD-0011.
- The shape of the sub-agent team: ADR-0013 decides it.
- What each command grills, spawns and outputs at capability level: PRD-0009 holds it.

## 3. References

| Reference | Description |
|---|---|
| HLD-0008 | The agent harness these two commands belong to. |
| ADR-0003 | Only a human approves; the main-loop gives the commands and never runs one. |
| ADR-0005 | The CLI creates every artifact and owns its front matter; the writer only fills the body. |
| ADR-0006 | Everything derives from an approved HLD, which is why both commands write the HLDs first. |
| ADR-0013 | Neutral role-based sub-agents, spawned by the session one level deep. |
| ADR-0014 | Which laws the CLI and hooks enforce, and which are instructed. |
| FDD-0001 | The creation gate, the status moves, and the open questions that block approval. |
| FDD-0004 | The upgrade that leaves a 1.x project's artifacts in the archive folder for 1.x artifacts. |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Human | user | Runs the command, answers the grilling, approves the reconciliation plan, approves each artifact, and checks which old documents to delete. |
| Main-loop | system | The session: the only one that talks to the human; runs `kodi`, spawns the sub-agents, runs the trace check, deletes the checked documents. |
| `discover-investigator` | system | Maps the tree and the old documents, read-only, and proposes where each old document goes. |
| `discover-writer` | system | Fills the artifacts the CLI created; on `/kodi-discover` also writes `CLAUDE.md` and the rules; returns the migration table. |
| kodi CLI | system | Creates each artifact with `kodi spec new`, lints it, and checks its status. |

## 5. Functional Requirements

| ID | Requirement | Source |
|---|---|---|
| FR-01 | The main-loop is the only one that talks to the human; sub-agents investigate or write and never interview (`assets/skills/kodi-discover/SKILL.md`, lines 19-20; `assets/skills/kodi-reconciliate/SKILL.md`, lines 20-21). | PRD-0009#FR-05 |
| FR-02 | `/kodi-discover` establishes the durable context every later command reads, in the kodi 2 layout (`assets/skills/kodi-discover/SKILL.md`, lines 3-10). | PRD-0009#FR-06 |
| FR-03 | `/kodi-discover` has three modes: greenfield, when nothing exists yet; brownfield, when code exists; and brownfield with migration, when the archive folder for 1.x artifacts exists, which is what `kodi upgrade` left of a 1.x project (`assets/skills/kodi-discover/SKILL.md`, lines 29-35). | PRD-0009#FR-07 |
| FR-04 | On brownfield, `discover-investigator` runs before the grilling, read-only. It maps every project and its stack, the modules, the decisions the code already took, the docs, the gates and the conventions (`assets/skills/kodi-discover/SKILL.md`, lines 39-45; `assets/agents/discovery/discover-investigator.md`, lines 29 and 36-58). | PRD-0009#FR-06 |
| FR-05 | When the archive folder for 1.x artifacts exists, `discover-investigator` lists every old artifact with a proposed destination and type in the new layout, and lists the tickets that were still open as open work (`assets/agents/discovery/discover-investigator.md`, lines 60-73). | PRD-0009#FR-07 |
| FR-06 | First pass: the CLI creates each HLD with `kodi spec new hld`, `discover-writer` fills them, and the human approves them; the command stops until the HLDs are approved (`assets/skills/kodi-discover/SKILL.md`, lines 91-103). | PRD-0009#FR-06 |
| FR-07 | Second pass, with the HLDs approved: the CLI creates the PRDs, ADRs and FDDs, `discover-writer` fills them and returns the migration table, old path to new artifact (`assets/skills/kodi-discover/SKILL.md`, lines 105-115). | PRD-0009#FR-06 |
| FR-08 | On greenfield, `/kodi-discover` writes a foundation HLD, the PRD of type `product`, and one ADR per stack or infrastructure choice (`assets/skills/kodi-discover/SKILL.md`, lines 81-82). | PRD-0009#FR-07 |
| FR-09 | On brownfield, `/kodi-discover` adds one HLD per module, with its as-built PRDs, FDDs and ADRs (`assets/skills/kodi-discover/SKILL.md`, lines 8-11 and 84-86). | PRD-0009#FR-07 |
| FR-10 | `discover-writer` writes `CLAUDE.md` and `.claude/rules/` directly, because they are not kodi artifacts (`assets/skills/kodi-discover/SKILL.md`, lines 94-95; `assets/agents/discovery/discover-writer.md`, lines 43-45). | PRD-0009#FR-06 |
| FR-11 | `/kodi-discover` never edits anything in the archive folder for 1.x artifacts (`assets/skills/kodi-discover/SKILL.md`, line 153; `assets/agents/discovery/discover-writer.md`, line 46). | PRD-0009#FR-07 |
| FR-12 | `/kodi-reconciliate` changes the format of documentation that already exists into the kodi 2 layout (`assets/skills/kodi-reconciliate/SKILL.md`, lines 26-28). | PRD-0009#FR-09 |
| FR-13 | `/kodi-reconciliate` works on documents only: it never creates, migrates or touches a ticket, and it writes no `CLAUDE.md` and no rule (`assets/skills/kodi-reconciliate/SKILL.md`, lines 30-34). | PRD-0009#FR-09 |
| FR-14 | `/kodi-reconciliate` takes the archive folder for 1.x artifacts as its source when that folder holds documents; otherwise it asks the human where the project's documentation lives and what each location holds (`assets/skills/kodi-reconciliate/SKILL.md`, lines 49-72). | PRD-0009#FR-09 |
| FR-15 | `discover-investigator` maps the old documents against the code and proposes, for each one, the HLD, the kind, the type and the parent it should become, or `left as history` (`assets/skills/kodi-reconciliate/SKILL.md`, lines 77-90; `assets/agents/discovery/discover-investigator.md`, lines 75-94). | PRD-0009#FR-08 |
| FR-16 | The grilling of `/kodi-reconciliate` is not optional. It covers the cut into HLDs, what is too big, what stays behind, what the code contradicts, the types, and the order (`assets/skills/kodi-reconciliate/SKILL.md`, lines 94-116). | PRD-0009#FR-08 |
| FR-17 | The plan cuts the old documents into several small HLDs, one per module or feature area, at most three per wave, each wave with the PRDs, ADRs and FDDs that derive from its HLDs (`assets/skills/kodi-reconciliate/SKILL.md`, lines 118-131). | PRD-0009#FR-08 |
| FR-18 | The human approves the plan with `Approve and run` or `Change it`. On approval, the migration starts at once, wave by wave (`assets/skills/kodi-reconciliate/SKILL.md`, lines 133-166). | PRD-0009#FR-08 |
| FR-19 | In each wave, the CLI creates each artifact and `discover-writer` fills it; each approval stays the human's (`assets/skills/kodi-reconciliate/SKILL.md`, lines 187-236). | PRD-0009#FR-08 |
| FR-20 | No new artifact names an old path, an old document number or an old requirement id; a reference becomes the new ID it maps to (`assets/skills/kodi-reconciliate/SKILL.md`, lines 36-43). | PRD-0009#FR-09 |
| FR-21 | After every writer pass, a grep of the files it filled sends any hit back to the writer (`assets/skills/kodi-reconciliate/SKILL.md`, lines 172-185). | PRD-0009#FR-08 |
| FR-22 | Each wave ends with a checklist of the old documents it finished migrating: the documents the human checks are deleted, and the rest are kept (`assets/skills/kodi-reconciliate/SKILL.md`, lines 238-279). | PRD-0009#FR-08 |
| FR-23 | The approved plan is kept in `.claude/kodi/reconcile-plan.md` while the reconciliation runs, so a re-run resumes where it stopped; the file is deleted at the close (`assets/skills/kodi-reconciliate/SKILL.md`, lines 159-166, 320 and 323-339). | PRD-0009#FR-08 |

## 6. Use Cases

### UC-01: Discover a project

- **Actor:** Human
- **Preconditions:** `kodi init` has run in the project (PRD-0009#FR-18).
- **Postconditions:** A thin `CLAUDE.md`, the rules, the approved HLDs, and the PRDs, ADRs and FDDs that derive from them exist; each approval is the human's.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Runs `/kodi-discover`. | The main-loop proposes the mode: greenfield, brownfield, or brownfield with migration. |
| 2 | Confirms the mode. | On brownfield, the main-loop spawns `discover-investigator`, which returns the map. |
| 3 | Answers the grilling, one question at a time. | The main-loop records each answer verbatim. |
| 4 | — | The CLI creates each HLD; `discover-writer` fills them and writes `CLAUDE.md` and the rules. |
| 5 | Approves each HLD with the command the main-loop gives. | The command stops until the HLDs are approved. |
| 6 | — | The CLI creates the PRDs, ADRs and FDDs; `discover-writer` fills them. |
| 7 | Approves each derived artifact with the command the main-loop gives. | The durable context is in place for `/kodi-plan`. |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-01 | alternative | 2 | Greenfield | No investigator runs; the grilling starts from zero. |
| AF-02 | alternative | 2 | The archive folder for 1.x artifacts exists | The map lists every old artifact with a proposed destination and type, and the old tickets still open as open work. |
| AF-03 | alternative | 6 | Migration | `discover-writer` returns the migration table, old path to new artifact. |
| AF-04 | exception | 5 | An HLD has an open question | Approval is blocked until it is settled (FDD-0001). |

### UC-02: Reconcile existing documents in waves

- **Actor:** Human
- **Preconditions:** The project has documentation in an older format: in the archive folder for 1.x artifacts, or where the human says.
- **Postconditions:** The old documents exist as several small HLDs and what derives from them; the old documents the human checked are deleted; `.claude/kodi/reconcile-plan.md` is gone.

**Main flow**

| Step | Actor action | System response |
|---|---|---|
| 1 | Runs `/kodi-reconciliate`. | The main-loop looks for documents in the archive folder for 1.x artifacts. |
| 2 | — | The main-loop spawns `discover-investigator`, which maps the old documents against the code and proposes where each goes. |
| 3 | Answers the grilling, one question at a time. | The main-loop records each answer verbatim. |
| 4 | — | The main-loop shows the plan, in waves of at most three HLDs, before anything is created. |
| 5 | Picks `Approve and run`. | The plan is written to `.claude/kodi/reconcile-plan.md` and wave 1 starts at once. |
| 6 | — | For each HLD of the wave, the CLI creates it and `discover-writer` fills it; the trace check runs. |
| 7 | Approves each HLD. | The CLI creates the PRDs and ADRs, then the FDDs once their PRDs are approved; `discover-writer` fills them; the trace check runs. |
| 8 | Checks, on the wave's checklist, the old documents to delete. | The checked documents are deleted; the rest are kept. The next wave starts. |
| 9 | — | After the last wave, `.claude/kodi/reconcile-plan.md` is deleted. |

**Alternative and exception flows**

| ID | Type (alternative / exception) | At step | Condition | What happens |
|---|---|---|---|---|
| AF-05 | alternative | 1 | The archive folder for 1.x artifacts holds no document | The main-loop asks the human where the project's documentation lives and what each location holds. |
| AF-06 | alternative | 1 | `.claude/kodi/reconcile-plan.md` exists | The reconciliation resumes where it stopped. |
| AF-07 | alternative | 5 | The human picks `Change it` | The plan is changed and shown again; nothing is created. |
| AF-08 | exception | 6 | The trace check finds a reference to an old document | The hit goes back to the writer. |
| AF-09 | alternative | 8 | The human checks no document | Nothing is deleted. |

## 7. Business Rules

| ID | Rule |
|---|---|
| BR-01 | Everything derives from an HLD: both commands write the HLDs first, then, once the human approves them, the PRDs, ADRs and FDDs (ADR-0006; `assets/skills/kodi-discover/SKILL.md`, lines 25-27). |
| BR-02 | The CLI creates every artifact; `discover-writer` fills only its body (ADR-0005; `assets/agents/discovery/discover-writer.md`, lines 38-42). |
| BR-03 | Only the human approves; the main-loop gives the commands and never runs one (ADR-0003). |
| BR-04 | An FDD is created only after the PRD it derives from is approved (FDD-0001). |
| BR-05 | `CLAUDE.md` and `.claude/rules/` are not kodi artifacts: `/kodi-discover` writes them, and `/kodi-reconciliate` never does. |
| BR-06 | `/kodi-discover` never edits anything in the archive folder for 1.x artifacts. |
| BR-07 | `/kodi-reconciliate` never creates, migrates or touches a ticket. |
| BR-08 | A reconciliation plan has one HLD per module or feature area, and at most three HLDs per wave. |
| BR-09 | No new artifact names an old path, an old document number or an old requirement id; a reference becomes the new ID it maps to. |
| BR-10 | Nothing is created before the human picks `Approve and run`; on approval the migration starts at once. |
| BR-11 | An old document is deleted only when the human checks it on the checklist that ends its wave; an unchecked document is kept. |

## 8. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| Investigator map | Projects | table | yes | Every project in the repository, with its stack. |
| Investigator map | Modules | table | yes | One row per module; each becomes a candidate HLD. |
| Investigator map | Decisions taken | table | yes | One row per decision the code already took, with the file that proves it. |
| Investigator map | Docs, gates and conventions | table | yes | What the tree shows. |
| Investigator map | Old documents | table | no | Only when there are old documents: for each, the proposed HLD, kind, type and parent, or `left as history`. |
| Investigator map | Open work | list | no | `/kodi-discover` only: the old tickets still open; they are reported, not recreated. |
| Migration table | Old path | string | yes | The path of one old document. |
| Migration table | New artifact | ID | yes | The new artifact's ID, or `left as history`. |
| Reconciliation plan | File | file | yes | `.claude/kodi/reconcile-plan.md`; exists only while a reconciliation runs. |
| Reconciliation plan | Waves | list | yes | Each wave holds at most three HLDs, with the PRDs, ADRs and FDDs that derive from them. |
| Wave checklist | Old documents | list | yes | The old documents the wave finished migrating; a checked one is deleted, an unchecked one is kept. |

## 9. User Interface

| Screen | Element | Behavior |
|---|---|---|
| Claude Code session | Grilling question | One question at a time: the decision, why it came up, concrete options, the recommended answer first (`assets/skills/kodi-discover/SKILL.md`, lines 47-51; `assets/skills/kodi-reconciliate/SKILL.md`, lines 94-100). |
| Claude Code session | Reconciliation plan | Shown whole in the terminal before anything is created, then `Approve and run` or `Change it`. |
| Claude Code session | Wave checklist | One option per old document the wave finished; a checked document is deleted, an unchecked one is kept. |
| Claude Code session | Approval commands | The main-loop gives the human `KODI_HUMAN=1 kodi spec set-status <ID> approved --human` for each artifact and never runs it. |

### Design References

| Reference | Link |
|---|---|
| None | N/A: the interaction is text in a terminal session, with no mockup. |

## 10. Error Handling

| Condition | System response | Message |
|---|---|---|
| The trace check finds a reference to an old document | The hit goes back to `discover-writer`; the check runs again. | The hit, with the file and line. |
| An HLD or a derived artifact has an open question | Approval is blocked until the question is settled (FDD-0001). | The open questions, and `/kodi-clarify <HLD-ID>`. |
| The HLDs are not approved yet | No PRD, ADR or FDD is created from them; the command waits. | The approval commands for the human. |
| The archive folder for 1.x artifacts holds no document | `/kodi-reconciliate` asks where the documentation lives. | The question, with the candidate locations as options. |
| An old document is left unchecked on a wave's checklist | It is kept. | The list of documents deleted and documents kept. |
| A reconciliation stopped before its close | A re-run reads `.claude/kodi/reconcile-plan.md` and resumes where it stopped. | Where it stopped. |

## 11. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Availability | A reconciliation keeps its approved plan in `.claude/kodi/reconcile-plan.md` while it runs, so a re-run after a `/clear` resumes where it stopped (PRD-0009#NFR-02). |
| NFR-02 | Usability | A reconciliation wave holds at most three HLDs, so the human reviews a few documents at a time. |
| NFR-03 | Integrity | No old document is deleted without the wave's checklist and the human's check. |
| NFR-04 | Security | `discover-investigator` is read-only: its tools are `Read`, `Grep`, `Glob` and `Bash`, and it runs only read-only commands (`assets/agents/discovery/discover-investigator.md`, lines 29 and 101-103). |

## 12. Assumptions and Dependencies

### Assumptions

- The main-loop records the human's answers verbatim and hands them to the writer.
- On a project upgraded from 1.x, `kodi upgrade` left the old artifacts in the archive folder for 1.x artifacts (FDD-0004).

### Dependencies

| Dependency | Owner |
|---|---|
| PRD-0009: the commands, laws and flow | kodi |
| HLD-0008: the agent harness | kodi |
| ADR-0003, ADR-0005, ADR-0006, ADR-0013, ADR-0014 | kodi |
| FDD-0001: the document lifecycle | kodi |
| FDD-0004: the upgrade that fills the archive folder for 1.x artifacts | kodi |
| kodi CLI: `kodi spec new`, `kodi spec lint`, `kodi spec list` | kodi |
| Claude Code sessions, sub-agents and skills | External |

## 13. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for discover and reconciliate
    Container_Boundary(harness, "Agent harness") {
        Component(main, "Main-loop", "Claude Code session", "Grills, runs kodi, runs the trace check")
        Component(skills, "Skills", "kodi-discover, kodi-reconciliate", "The steps of each command")
        Component(inv, "discover-investigator", "Sub-agent", "Maps the tree and old documents, read-only")
        Component(wri, "discover-writer", "Sub-agent", "Fills artifacts, CLAUDE.md and rules")
        Component(plan, "Reconciliation plan", ".claude/kodi/reconcile-plan.md", "Working state of a reconciliation")
    }
    Component_Ext(cli, "kodi CLI", "kodi spec", "Creates and lints artifacts")
    Rel(main, skills, "Follows")
    Rel(main, inv, "Spawns")
    Rel(main, wri, "Spawns")
    Rel(main, plan, "Writes, resumes, deletes")
    Rel(main, cli, "Calls")
```

### Other Diagrams

```mermaid
flowchart TD
    A["/kodi-reconciliate"] --> B["Find old documents, or ask where they live"]
    B --> C["discover-investigator maps and proposes"]
    C --> D["Grilling"]
    D --> E["Plan in waves, at most three HLDs each"]
    E -->|Change it| E
    E -->|Approve and run| F["Wave: HLDs created and filled, trace check"]
    F -->|human approves HLDs| G["PRDs, ADRs, then FDDs, trace check"]
    G --> H["Checklist: checked old documents deleted"]
    H -->|more waves| F
    H -->|last wave| I["Plan file deleted"]
```

## 14. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
