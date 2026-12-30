---
id: PRD-0003
slug: setup-update-and-upgrade
name: Setup, update and upgrade
artifact: prd
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 19:48 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0002
related_adrs:
  - ADR-0001
  - ADR-0002
  - ADR-0007
superseded_by:
---

# Setup, update and upgrade

## Skeleton

1. **Overview** — Install kodi, keep it current, hold the project configuration.
2. **Problem Statement** — N/A: no problem recorded beyond HLD-0002's stated reason.
3. **Goals and Non-Goals** — One-command setup, safe re-run, current kodi; no 1.x compatibility.
4. **Users and Use Cases** — The human sets up and upgrades; every command self-updates.
5. **Module Capabilities** — Init, baseline reinstall, configuration, self-update, upgrade, 1.x move.
6. **Module Boundaries and Interfaces** — Owns setup and configuration; consumes npm, git, Azure DevOps.
7. **Requirements** — Setup, update and upgrade as present-tense facts.
8. **Success Metrics** — N/A: no metric is recorded.
9. **Dependencies** — npm, git, Claude Code, Azure DevOps; ADR-0001, ADR-0002, ADR-0007.
10. **Assumptions and Constraints** — npm reachable; the human runs init and upgrade.
11. **Risks** — Local edits to shipped assets lost; 1.x links break.
12. **Milestones** — N/A: the module is built.
13. **Diagrams** — System context and the path of `kodi upgrade`.
14. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The setup capability: `kodi init` installs kodi into a project, `kodi update` and the daily check keep kodi current, `kodi upgrade` brings a project to the installed kodi, and `.claude/kodi-dev.yaml` holds the project's configuration. |
| For whom | The human who sets up, re-runs or upgrades kodi in a project. |
| Why now | The module is built (kodi-dev 2.0.0); this PRD states what it offers, for whom and why. |

## 2. Problem Statement

- N/A: no problem is recorded beyond the reason HLD-0002 gives: every other capability of HLD-0001 reads what `kodi init` installs and writes, and a project must reach the current kodi with one command.

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | One command, `kodi init`, installs kodi into any project. |
| G-02 | Re-running `kodi init` is safe: it restores the kodi baseline and leaves everything kodi does not ship untouched. |
| G-03 | A project ends with exactly the current roster of agents, skills and hooks. |
| G-04 | Everything kodi knows about a project lives in one file, `.claude/kodi-dev.yaml`. |
| G-05 | The installed kodi stays current without the human asking, and never on the critical path. |
| G-06 | One command, `kodi upgrade`, brings a project to the installed kodi, including a 1.x project. |

### Non-Goals

- No compatibility with the 1.x layout: a 1.x project is moved, not read (ADR-0007).
- How kodi is distributed and installed is out: ADR-0001 decides it.
- Field-level detail is out: the FDDs "Init baseline and retired assets", "kodi-dev.yaml configuration" and "Update and upgrade, including the 1.x move" of HLD-0002 hold it.
- No prompt for `worktreesDir` or `sourceBranch`: they are hand-edited.
- Hook behaviour is out: it belongs to the "Gate and hooks" HLD.
- Provider behaviour is out: it belongs to the "Tickets and board providers" HLD.
- The folder layout and numbering inside the `hld` folder are out: they belong to HLD-0003.

## 4. Users and Use Cases

| User / Persona | Need | Use case |
|---|---|---|
| Human | Install kodi into a project | Runs `kodi init` once, before any other command; answers the artifact folders and the board provider. |
| Human | Restore kodi's baseline, or change the board provider | Re-runs `kodi init`. |
| Human | Get the latest kodi now | Runs `kodi update`, or `kodi update --force` to reinstall even when current. |
| Human | Bring a project to the installed kodi | Runs `kodi upgrade`, or `kodi upgrade --no-self-update` to skip npm. |
| Human | Move a 1.x project to the 2.x layout | Runs `kodi upgrade`, then `/kodi-discover` as it recommends. |
| Human | Set a field init never asks | Edits `worktreesDir` or `sourceBranch` in `.claude/kodi-dev.yaml` by hand. |
| Every `kodi` command | Keep kodi current without blocking the human | Checks npm at most once a day and installs a newer `kodi-dev`. |
| Session | Know the project is behind the installed kodi | Gets a SessionStart notice that points at `kodi upgrade`. |

## 5. Module Capabilities

| Capability | Description | Priority |
|---|---|---|
| Project init | `kodi init` records the kodi version, asks the artifact folders, configures the board provider, installs commands, skill, sub-agents, folders and hooks, and writes `.claude/kodi-dev.yaml`. | Must |
| Baseline reinstall | Every run of `kodi init` copies the shipped agents, skills and rules over the installed ones and re-asserts kodi's block of `.claude/settings.json`; what kodi does not ship survives. | Must |
| Retired assets | A re-run removes the agents, skills and hooks a previous kodi shipped and the current one retired. | Must |
| Configuration | `.claude/kodi-dev.yaml` holds fields set by init and fields set by hand. | Must |
| Daily self-update | Every command checks npm at most once a day and installs a newer `kodi-dev`; an env var opts out; CI is skipped. | Must |
| Forced update | `kodi update` installs the latest kodi now and reports a failure with a non-zero exit. | Must |
| Project upgrade | `kodi upgrade` self-updates, reinstalls the baseline, keeps the configuration and records the new version. | Must |
| 1.x move | On a 1.x project, `kodi upgrade` moves the project to the 2.x layout (ADR-0007). | Must |
| Version notice | The SessionStart context says when the installed kodi differs from the project's version. | Must |

## 6. Module Boundaries and Interfaces

### Responsibilities

- Owns what `kodi init` and `kodi upgrade` install into a project: commands, skill, sub-agents, rules, folders, hooks and kodi's block of `.claude/settings.json`.
- Owns `.claude/kodi-dev.yaml`, the one place a project's configuration and its artifact folders are defined.
- Owns the self-update of the installed kodi.
- Does not own hook behaviour: the "Gate and hooks" HLD does.
- Does not own provider behaviour: the "Tickets and board providers" HLD does.
- Does not own the layout inside the `hld` folder: HLD-0003 does.

### Interfaces

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| Human | consumes | Answers: artifact folders, board provider and its settings; the upgrade request |
| npm registry | consumes | The latest `kodi-dev` version; the global install |
| git | consumes | `git config` and the remote's branches, read during init |
| Azure DevOps | consumes | The board settings init discovers when the provider is `azure` |
| Claude Code `.claude/settings.json` | provides | The hooks and permission rules kodi asserts |
| Every other kodi capability | provides | `.claude/kodi-dev.yaml`: provider, kodi version, artifact folders and board settings |
| Session | provides | The version-mismatch notice in the SessionStart context |

## 7. Requirements

### Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | `kodi init` is required once per project, before any other command (`src/commands/init.ts`). | Must |
| FR-02 | `kodi init` records the kodi version, asks where the two artifact folders go, configures the board provider and writes `.claude/kodi-dev.yaml` (`src/commands/init.ts`, `src/config.ts`). | Must |
| FR-03 | `kodi init` installs the commands `/kodi-discover`, `/kodi-reconciliate`, `/kodi-plan`, `/kodi-clarify`, `/kodi-tasks`, `/kodi-build` and the optional `/kodi-design`, the `kodi-cli` skill, the sub-agents and the two folders (`src/commands/init.ts`). | Must |
| FR-04 | `kodi init` wires five hooks, each a `kodi hook <name>` subcommand, into `.claude/settings.json` (`src/commands/init.ts`). | Must |
| FR-05 | `kodi init` is safe to re-run, and re-running it is how a project changes its board provider (`src/commands/init.ts`). | Must |
| FR-06 | Every run of `kodi init` reinstalls the kodi baseline: the packaged agents, skills and rules are copied over the installed ones, and local edits to them are replaced (`src/commands/init.ts`). | Must |
| FR-07 | Every run of `kodi init` re-asserts kodi's block of `.claude/settings.json`, the hooks and the permission rules, and restores anything deleted or edited away (`src/commands/init.ts`). | Must |
| FR-08 | Everything kodi does not ship survives a re-run: the project's own agents, skills, hooks, permission rules and env vars (`src/commands/init.ts`). | Must |
| FR-09 | A re-run removes the agents, skills and hooks a previous kodi shipped and the current one retired, so the project ends with exactly the current roster (`src/commands/init.ts`). | Must |
| FR-10 | `.claude/kodi-dev.yaml` holds everything kodi knows about a project: some fields are written by `kodi init`, and the rest are set by hand and never prompted (`src/config.ts`). | Must |
| FR-11 | The configuration is the only place the artifact folders are defined; `kodi init` asks each one, prefilled with what the project uses or the default, and `--path <kind>=<folder>` answers one without a prompt (`src/commands/init.ts`, `src/config.ts`). | Must |
| FR-12 | A folder kind missing from the configuration takes its default, and changing a folder does not move what the old one holds (`src/config.ts`). | Must |
| FR-13 | Every command checks at most once a day whether a newer `kodi-dev` is published on npm, and installs it with `npm install -g kodi-dev@latest` (`src/update-check.ts`, line 13). | Must |
| FR-14 | `KODI_NO_AUTO_UPDATE=1` turns the daily check off, and CI skips it (`src/update-check.ts`). | Must |
| FR-15 | `kodi update` forces the self-update now, ignoring the daily cache, `KODI_NO_AUTO_UPDATE` and CI; `--force` reinstalls even when kodi is current (`src/commands/update.ts`, `src/update-check.ts`). | Must |
| FR-16 | `kodi update` exits non-zero when an update was wanted but could not be installed (`src/commands/update.ts`). | Must |
| FR-17 | `kodi upgrade` installs the latest kodi first and, when the binary changed, re-runs itself with the new one; `--no-self-update` upgrades the project only, to the kodi already installed (`src/commands/upgrade.ts`). | Must |
| FR-18 | `kodi upgrade` reinstalls everything kodi ships into the project, removes retired assets, keeps `.claude/kodi-dev.yaml` as it is and records the new `kodiVersion` (`src/commands/upgrade.ts`). | Must |
| FR-19 | A project with no `kodiVersion` goes through `kodi init` again, its current answers offered as defaults (`src/commands/upgrade.ts`). | Must |
| FR-20 | A project set up by a newer kodi than the installed one is refused (`src/commands/upgrade.ts`). | Must |
| FR-21 | From 1.x to 2.x, `kodi upgrade` moves the project to the 2.x layout, with no compatibility with the 1.x layout (`src/commands/upgrade.ts`; ADR-0007). | Must |
| FR-22 | The 1.x move ends by strongly recommending `/kodi-discover`, which migrates the old artifacts into HLD folders (`src/commands/upgrade.ts`). | Must |
| FR-23 | When the installed kodi differs from the project's `kodiVersion`, the SessionStart context says so and points at `kodi upgrade` (`src/bootstrap.ts`, line 30). | Must |

### Non-Functional Requirements

| ID | Category | Requirement | Priority |
|---|---|---|---|
| NFR-01 | Performance | The daily check gives up after 1.5 seconds and is never on the critical path (`src/update-check.ts`, line 55). | Must |
| NFR-02 | Availability | `kodi update` waits up to 10 seconds for the registry (`src/update-check.ts`, line 57). | Must |
| NFR-03 | Reliability | Re-running `kodi init` restores kodi's baseline and settings block and leaves the project's own assets untouched (`src/commands/init.ts`). | Must |
| NFR-04 | Security | Agents are denied `kodi init` and `kodi upgrade`, directly and through the `rtk` proxy (`src/commands/init.ts`, lines 167-171; ADR-0002). | Must |

## 8. Success Metrics

- N/A: no success metric is recorded; this PRD records the module as built.

## 9. Dependencies

| Dependency | Type | Owner | Status |
|---|---|---|---|
| npm registry and npm CLI | service | External | In use |
| git | system | External | In use |
| Claude Code `.claude/settings.json` | system | External | In use |
| Azure DevOps | service | External | In use |
| ADR-0001: distributed as the `kodi-dev` npm package | artifact | kodi | Exists |
| ADR-0002: the CLI is the only path to the board and PRs | artifact | kodi | Exists |
| ADR-0007: no 1.x compatibility | artifact | kodi | Exists |

## 10. Assumptions and Constraints

### Assumptions

- The npm registry and the npm CLI are reachable when an update is wanted.
- The human, not an agent, runs `kodi init` and `kodi upgrade`.

### Constraints

| Constraint | Type |
|---|---|
| `kodi init` runs before any other command in a project. | technical |
| `kodi init` and `kodi upgrade` are denied to agents. | technical |
| A local edit to a shipped agent, skill or rule is replaced on the next init or upgrade. | technical |
| `KODI_NO_AUTO_UPDATE=1` and CI turn the daily check off; `kodi update` ignores both. | technical |
| A 1.x project is upgraded with `kodi upgrade`, not `kodi init`. | technical |

## 11. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| A local edit to a shipped agent, skill or rule is lost on re-run | Medium | Low | The project's own agents and skills, kept apart from the shipped ones, survive every re-run. |
| Links inside moved 1.x files stay broken | High | Low | The moved files are history; `/kodi-discover` migrates their content into HLD folders. |
| An agent re-runs init and overwrites the configuration | Low | High | `kodi init` and `kodi upgrade` are denied to agents, directly and through `rtk`. |
| The daily self-install fails silently | Low | Medium | `kodi update` forces it and exits non-zero on failure; the SessionStart notice reports a version mismatch. |

## 12. Milestones

- N/A: the module is built; no milestone is recorded.

## 13. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for setup, update and upgrade
    Person(human, "Human", "Sets up, updates and upgrades kodi in a project")
    System(setup, "Setup, update and upgrade", "kodi init, kodi update, kodi upgrade, kodi-dev.yaml")
    System_Ext(npm, "npm registry", "Publishes kodi-dev")
    System_Ext(claude, "Claude Code", "Reads .claude/settings.json")
    System_Ext(git, "git", "git config and remote branches")
    System_Ext(azure, "Azure DevOps", "Board settings for the azure provider")
    Rel(human, setup, "Runs init, update and upgrade")
    Rel(setup, npm, "Checks and installs the latest kodi-dev")
    Rel(setup, claude, "Writes the hooks and permissions")
    Rel(setup, git, "Reads git config and the remote's branches")
    Rel(setup, azure, "Discovers the board")
```

### Other Diagrams

```mermaid
flowchart TD
    A[kodi upgrade] --> B{--no-self-update?}
    B -- no --> C[Install the latest kodi]
    C --> D{Binary changed?}
    D -- yes --> E[Re-run with the new binary]
    D -- no --> F
    E --> F
    B -- yes --> F{Project kodiVersion}
    F -- missing --> G[kodi init again, current answers as defaults]
    F -- newer than installed --> H[Refused]
    F -- 1.x --> I[Move to the 2.x layout]
    I --> J[Reinstall the baseline, record kodiVersion]
    F -- 2.x --> J
    J --> K[Recommend /kodi-discover after a 1.x move]
```

## 14. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
