---
id: FDD-0002
slug: init-baseline-and-retired-assets
name: Init baseline and retired assets
artifact: fdd
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 20:19 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0003
related_adrs:
  - ADR-0002
  - ADR-0007
superseded_by:
---

# Init baseline and retired assets

## Skeleton

1. **Overview** — What `kodi init` installs, and what a re-run restores.
2. **Scope** — Baseline, settings block, retired assets; not hook behaviour.
3. **References** — HLD-0002, ADR-0002, ADR-0007, FDD-0003, FDD-0004.
4. **Actors** — Human, agent, Claude Code, the packaged assets.
5. **Functional Requirements** — Install, wire hooks, re-run, reinstall, re-assert, keep, remove retired.
6. **Functional Decomposition** — One function per install step, traced to requirements.
7. **Process Flows** — First run, and a re-run over an installed project.
8. **Interfaces with Other Modules** — Provides hooks and permissions; consumes the packaged assets.
9. **Business Rules** — What a run replaces, what it keeps, what it removes.
10. **Data Requirements** — Installed paths, hook wiring, permission rules, retired assets.
11. **User Interface** — N/A: a CLI; outcomes are in Error Handling.
12. **Error Handling** — An agent's run is refused by Claude Code.
13. **Non-Functional Requirements** — Idempotent re-run; agents denied; hooks under workspace trust.
14. **Assumptions and Dependencies** — Human runs init; Claude Code reads `.claude/settings.json`.
15. **Diagrams** — Init components, and what a run does to each asset.
16. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | What `kodi init` installs into a project, how every run restores the kodi baseline and kodi's block of `.claude/settings.json`, what a run keeps, and which retired assets it removes. |
| Purpose | Details the init, baseline-reinstall and retired-asset topics of PRD-0003 to the level of rules, flows and installed paths. |

## 2. Scope

### In Scope

- The commands, the `kodi-cli` skill, the sub-agents and the two artifact folders `kodi init` installs.
- The five hooks `kodi init` wires, by name and event.
- The permission rules `kodi init` writes into `.claude/settings.json`.
- The reinstall of the packaged agents, skills and rules on every run.
- What a re-run keeps: everything kodi does not ship.
- The retired agents, skills and hooks a re-run removes.

### Out of Scope

- What each hook does: it belongs to the "Gate and hooks" HLD.
- The fields of `.claude/kodi-dev.yaml` and the folder prompts: FDD-0003 holds them.
- The board provider wizard and what each provider does: they belong to the "Tickets and board providers" HLD.
- `kodi upgrade` and the move of a 1.x project: FDD-0004 holds them.
- How kodi is distributed and installed: ADR-0001 decides it.

## 3. References

| Reference | Description |
|---|---|
| HLD-0002 | Project setup, upgrade and configuration: the capability this FDD belongs to. |
| ADR-0002 | The CLI is the only path to the board and PRs: the deny and allow rules `kodi init` writes. |
| ADR-0007 | No 1.x compatibility: a 1.x project goes through `kodi upgrade`, not `kodi init`. |
| FDD-0003 | The fields `kodi init` writes into `.claude/kodi-dev.yaml`, and the folder prompts. |
| FDD-0004 | `kodi upgrade`, which reinstalls the same baseline. |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Human | user | Runs `kodi init` once per project, and re-runs it to restore the baseline or change the board provider. |
| Agent | user | Is denied `kodi init` by the permission rules `kodi init` writes. |
| Claude Code | system | Reads `.claude/settings.json`: runs the hooks under its workspace-trust rules and enforces the permission rules. |
| Packaged assets | system | The agents, skills and rules shipped inside the installed kodi (`src/commands/init.ts`, lines 256-259). |

## 5. Functional Requirements

| ID | Requirement | Source |
|---|---|---|
| FR-01 | `kodi init` is required once per project, before any other command (`src/commands/init.ts`). | PRD-0003#FR-01 |
| FR-02 | `kodi init` installs the commands `/kodi-discover`, `/kodi-reconciliate`, `/kodi-plan`, `/kodi-clarify`, `/kodi-tasks`, `/kodi-build` and the optional `/kodi-design`, and the `kodi-cli` skill, into `.claude/skills/` (`src/commands/init.ts`, line 440). | PRD-0003#FR-03 |
| FR-03 | `kodi init` installs the sub-agents into `.claude/agents/`, one file each, in one flat folder (`src/commands/init.ts`, lines 299-319 and 441). | PRD-0003#FR-03 |
| FR-04 | `kodi init` creates the two artifact folders `paths` names, `design` and `hld` (`src/commands/init.ts`, lines 446-447; FDD-0003). | PRD-0003#FR-03 |
| FR-05 | `kodi init` wires five hooks into `.claude/settings.json`, each a `kodi hook <name>` subcommand: `session-start`, `stop-gate`, `guard-push`, `guard-adr` and `format` (`src/commands/init.ts`, lines 63-82). | PRD-0003#FR-04 |
| FR-06 | `kodi init` writes `.claude/kodi-dev.yaml`, recording the kodi version that ran (`src/commands/init.ts`, lines 740-755; FDD-0003). | PRD-0003#FR-02 |
| FR-07 | `kodi init` is safe to re-run, and re-running it is how a project changes its board provider (`src/commands/init.ts`, lines 405-414). | PRD-0003#FR-05 |
| FR-08 | Every run copies the packaged agents, skills and rules over the installed ones, so the project picks up those of the current kodi, and a local edit to one of them is replaced (`src/commands/init.ts`, lines 261-274 and 439-442). | PRD-0003#FR-06 |
| FR-09 | Every run re-asserts kodi's block of `.claude/settings.json`, the hooks and the permission rules, and restores anything deleted or edited away (`src/commands/init.ts`, lines 126-140 and 202-215). | PRD-0003#FR-07 |
| FR-10 | Everything kodi does not ship survives a run untouched: the project's own agents, skills, hooks, permission rules and env vars (`src/commands/init.ts`, lines 104-106, 191-194, 239-254 and 405-414). | PRD-0003#FR-08 |
| FR-11 | Every run removes the agents, skills and hooks a previous kodi shipped and the current one retired; in 2.0.0 they are the skills `kodi-followup`, `kodi-autopilot`, `kodi-security` and `kodi-refactor`, and the hook `guard-gate` (`src/commands/init.ts`, line 85 and lines 328-397). | PRD-0003#FR-09 |
| FR-12 | A project set up by kodi 1.x is brought over with `kodi upgrade`, not `kodi init` (FDD-0004; ADR-0007). | PRD-0003#FR-21 |

## 6. Functional Decomposition

| Function | Description | Related requirements |
|---|---|---|
| Settings merge | Unwires the retired hooks, re-asserts kodi's five hooks and its permission rules, and keeps every hook and rule kodi does not ship. | FR-05, FR-09, FR-10, FR-11 |
| Asset install | Copies the packaged skills, agents and rules over the installed ones. | FR-02, FR-03, FR-08 |
| Retired-asset prune | Deletes every retired asset still installed. | FR-11 |
| Folder scaffold | Creates the `design` and `hld` folders `paths` names. | FR-04 |
| Configuration write | Writes `.claude/kodi-dev.yaml` with the version that ran. | FR-06, FR-07 |

## 7. Process Flows

### First run in a project

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Human | Runs `kodi init`. | The CLI asks the board provider and the artifact folders (FDD-0003). |
| 2 | CLI | Writes kodi's block into `.claude/settings.json`. | The five hooks and the permission rules are in place. |
| 3 | CLI | Copies the packaged skills, agents and rules into `.claude/`. | The commands, the `kodi-cli` skill and the sub-agents are installed. |
| 4 | CLI | Creates the `design` and `hld` folders. | Both folders exist. |
| 5 | CLI | Writes `.claude/kodi-dev.yaml`. | The project records its provider, its folders and the kodi version that ran. |

### Re-run over an installed project

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Human | Re-runs `kodi init`, to restore the baseline or to choose another board provider. | The CLI asks the provider and the folders again (FDD-0003). |
| 2 | CLI | Re-asserts kodi's hooks and permission rules in `.claude/settings.json`. | A kodi hook or rule deleted or edited away is back; the project's own hooks, rules and env vars are untouched. |
| 3 | CLI | Copies the packaged skills, agents and rules over the installed ones. | A local edit to a shipped asset is replaced; the project's own agents and skills are untouched. |
| 4 | CLI | Removes the retired agents, skills and hooks still present. | The project holds exactly the current roster. |
| 5 | CLI | Writes `.claude/kodi-dev.yaml`. | The configuration records the new answers and the kodi version that ran. |

## 8. Interfaces with Other Modules

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| Packaged assets of the installed kodi | consumes | The agents, skills and rules copied into `.claude/` (`src/commands/init.ts`, lines 256-259) |
| Claude Code `.claude/settings.json` | provides | The five hook wirings and kodi's deny and allow rules |
| Gate and hooks | provides | The wiring of each hook as `kodi hook <name>`; what each hook does is theirs |
| kodi-dev.yaml configuration (FDD-0003) | consumes | `paths`, the folders to create |
| kodi-dev.yaml configuration (FDD-0003) | provides | The provider, the folders and `kodiVersion` written at the end of a run |
| `kodi upgrade` (FDD-0004) | provides | The baseline reinstall and the retired-asset removal |

## 9. Business Rules

| ID | Rule |
|---|---|
| BR-01 | A shipped agent, skill or rule always takes the packaged content; a local edit to it is replaced on the next run (`src/commands/init.ts`, lines 261-274). |
| BR-02 | After a run, each of kodi's five hooks is wired; a hook of any other command is kept (`src/commands/init.ts`, lines 94-109). |
| BR-03 | After a run, kodi's deny and allow rules are all present; a rule kodi does not ship is kept (`src/commands/init.ts`, lines 187-194). |
| BR-04 | Deny rules override allow rules, so every kodi command runs without a permission prompt except `kodi init` and `kodi upgrade` (`src/commands/init.ts`, lines 177-185; ADR-0002). |
| BR-05 | An env var kodi does not ship is left untouched (`src/commands/init.ts`, lines 239-254). |
| BR-06 | Only assets kodi itself installed are listed as retired, so nothing the project wrote is removed (`src/commands/init.ts`, lines 321-328). |
| BR-07 | The retired hook `kodi hook guard-gate` is unwired from every event on every run (`src/commands/init.ts`, lines 85 and 126-137). |
| BR-08 | After a run, the project holds exactly the current roster: every shipped agent, skill and hook present, every retired one absent. |
| BR-09 | The hooks live in `.claude/settings.json`, so they are the repository's: everyone who opens the repository in Claude Code runs them, under Claude Code's workspace-trust rules for settings-file hooks. |
| BR-10 | A 1.x project is upgraded with `kodi upgrade`, not `kodi init` (ADR-0007). |

## 10. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| Installed asset | `.claude/skills/<name>/` | directory | yes | One per packaged skill: the seven commands and `kodi-cli`. |
| Installed asset | `.claude/agents/<name>.md` | file | yes | One per packaged sub-agent, in one flat folder. |
| Installed asset | `.claude/rules/<name>.md` | file | no | One per packaged rule. |
| Artifact folder | `paths.design`, `paths.hld` | directory | yes | Created when missing; the folders are defined in FDD-0003. |
| Hook wiring | `kodi hook session-start` | command hook | yes | Event `SessionStart`. |
| Hook wiring | `kodi hook stop-gate` | command hook | yes | Event `Stop`. |
| Hook wiring | `kodi hook guard-push` | command hook | yes | Event `PreToolUse`, tool `Bash`. |
| Hook wiring | `kodi hook guard-adr` | command hook | yes | Event `PreToolUse`, edit and write tools. |
| Hook wiring | `kodi hook format` | command hook | yes | Event `PostToolUse`, edit and write tools. |
| Permission rule | `permissions.deny` | list of strings | yes | Holds `Bash(az repos pr:*)`, `Bash(az boards:*)`, `Bash(kodi init:*)` and `Bash(kodi upgrade:*)`, each also in its `rtk` form, such as `Bash(rtk kodi init:*)` (`src/commands/init.ts`, lines 147-171). |
| Permission rule | `permissions.allow` | list of strings | yes | Holds `Read(.claude/agents/**)`, `Read(.claude/skills/**)`, `Bash(kodi:*)` and `Bash(rtk kodi:*)` (`src/commands/init.ts`, lines 177-185). |
| Retired asset | `.claude/skills/kodi-followup`, `.claude/skills/kodi-autopilot`, `.claude/skills/kodi-security`, `.claude/skills/kodi-refactor` | directory | no | Removed on every run when present (`src/commands/init.ts`, lines 379-384). |
| Retired asset | `kodi hook guard-gate` | command hook | no | Unwired on every run when present (`src/commands/init.ts`, line 85). |

## 11. User Interface

- N/A: `kodi init` is a CLI with no screen; its prompts are in FDD-0003, and its refusal is in Error Handling.

## 12. Error Handling

| Condition | System response | Message |
|---|---|---|
| An agent runs `kodi init`, directly or through `rtk` | Claude Code refuses the command under the deny rule `kodi init` wrote; nothing runs (`src/commands/init.ts`, lines 167-171; ADR-0002). | Claude Code's permission refusal; kodi prints nothing. |

## 13. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Reliability | Re-running `kodi init` restores kodi's baseline and settings block, and leaves the project's own assets untouched (`src/commands/init.ts`, lines 405-414). |
| NFR-02 | Security | Agents are denied `kodi init` and `kodi upgrade`, directly and through the `rtk` proxy, because both rewrite the permission rules (`src/commands/init.ts`, lines 167-171; ADR-0002). |
| NFR-03 | Security | The hooks run under Claude Code's workspace-trust rules for settings-file hooks; the human reviews them like any other code they run. |
| NFR-04 | Integrity | A run leaves exactly the current roster of agents, skills and hooks, with no retired one beside them (`src/commands/init.ts`, lines 321-397). |

## 14. Assumptions and Dependencies

### Assumptions

- The human, not an agent, runs `kodi init`.
- Claude Code reads the hooks and the permission rules from `.claude/settings.json`, and applies its workspace-trust rules to settings-file hooks.
- The project keeps its own agents and skills under names apart from the shipped ones, so a run does not replace them.

### Dependencies

| Dependency | Owner |
|---|---|
| PRD-0003: setup, update and upgrade | kodi |
| ADR-0002: the CLI is the only path to the board and PRs | kodi |
| ADR-0007: no 1.x compatibility | kodi |
| kodi-dev.yaml configuration (FDD-0003): `paths` | kodi |
| Claude Code `.claude/settings.json` | External |

## 15. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for kodi init
    Container_Boundary(init, "kodi init") {
        Component(cmd, "Init command", "src/commands/init.ts", "Reads the flags, runs init")
        Component(settings, "Settings merge", "src/commands/init.ts", "Hooks and permission rules")
        Component(assets, "Asset install", "src/commands/init.ts", "Copies skills, agents, rules")
        Component(prune, "Retired-asset prune", "src/commands/init.ts", "Removes retired assets")
        Component(write, "Configuration write", "src/commands/init.ts", "Writes kodi-dev.yaml")
    }
    Component_Ext(pkg, "Packaged assets", "kodi-dev", "Agents, skills, rules")
    Component_Ext(claude, "Claude Code", ".claude/settings.json", "Runs hooks, enforces permissions")
    Rel(cmd, settings, "Calls")
    Rel(cmd, assets, "Calls")
    Rel(cmd, prune, "Calls")
    Rel(cmd, write, "Calls")
    Rel(assets, pkg, "Copies from")
    Rel(settings, claude, "Writes")
```

### Other Diagrams

```mermaid
flowchart TD
    A[kodi init run] --> B{Asset}
    B -- shipped by the current kodi --> C[Copied over the installed copy]
    B -- shipped before, retired now --> D[Removed]
    B -- not shipped by kodi --> E[Left untouched]
    A --> F{settings.json entry}
    F -- kodi hook or rule --> G[Re-asserted]
    F -- retired kodi hook --> H[Unwired]
    F -- project's own hook, rule or env var --> I[Kept]
```

## 16. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
