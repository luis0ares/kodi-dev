---
id: HLD-0002
slug: project-setup-upgrade-and-configuration
name: Project setup, upgrade and configuration
artifact: hld
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 19:29 (UTC-03:00)
open_questions: 0
---

# Project setup, upgrade and configuration

## Skeleton

1. **Overview** — `kodi init`, `kodi update`, `kodi upgrade` and `kodi-dev.yaml`.
2. **Background and Problem** — As built: init, config, self-update, upgrade, 1.x move.
3. **Goals and Non-Goals** — One-command setup, safe re-run, current kodi; no 1.x compatibility.
4. **Proposed Solution** — Init, baseline reinstall, configuration, self-update, upgrade, 1.x move.
5. **High-Level Architecture** — Init, config, update check, update, upgrade, bootstrap notice; all existing.
6. **External Dependencies and Integrations** — npm registry, Claude Code settings, git, Azure DevOps.
7. **Key Decisions** — No 1.x compatibility; the rest follow existing ADRs.
8. **Non-Functional Considerations** — Update never blocks; re-run idempotent; agents cannot run init.
9. **Assumptions and Constraints** — npm reachable for updates; human runs init and upgrade.
10. **Risks** — Local edits to shipped assets lost; 1.x links break.
11. **Derived Artifacts** — One PRD, three FDDs, one ADR.
12. **Diagrams** — Context, containers, and the upgrade flow.
13. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The capability that installs kodi into a project, keeps kodi current, and holds the project's configuration in `.claude/kodi-dev.yaml`. |
| For whom | The human who sets up, re-runs or upgrades kodi in a project. |
| Why | Every other capability of HLD-0001 reads what `kodi init` installs and writes; a project must reach the current kodi with one command. |

## 2. Background and Problem

- This HLD details the capability "Project setup, upgrade and configuration" of HLD-0001: "Installs the thin harness into a project and holds its configuration."
- Built: `kodi init` is required once per project, before any other command (`src/commands/init.ts`).
- Built: `kodi init` records the kodi version, asks where the two artifact folders go, configures the board provider and writes `.claude/kodi-dev.yaml` (`src/commands/init.ts`, `src/config.ts`).
- Built: `kodi init` installs the commands `/kodi-discover`, `/kodi-reconciliate`, `/kodi-plan`, `/kodi-clarify`, `/kodi-tasks`, `/kodi-build` and the optional `/kodi-design`, the `kodi-cli` skill, the sub-agents and the two folders (`src/commands/init.ts`).
- Built: `kodi init` wires five hooks, each a `kodi hook <name>` subcommand, into `.claude/settings.json` (`src/commands/init.ts`). Their behaviour belongs to the "Gate and hooks" HLD.
- Built: the board provider is chosen at init and changed by re-running init (`src/commands/init.ts`, `src/config.ts`). Provider behaviour belongs to the "Tickets and board providers" HLD.
- Built: every run of `kodi init` reinstalls the kodi baseline: the packaged agents, skills and rules are copied over the installed ones, and local edits to them are replaced (`src/commands/init.ts`).
- Built: every run re-asserts kodi's block of `.claude/settings.json`, the hooks and the permission rules, and restores anything deleted or edited away (`src/commands/init.ts`).
- Built: anything kodi does not ship survives a re-run: the project's own agents, skills, hooks, permission rules and env vars (`src/commands/init.ts`).
- Built: assets a previous kodi shipped and the current one retired are removed on re-run. In 2.0.0 they are the skills `kodi-followup`, `kodi-autopilot`, `kodi-security`, `kodi-refactor` and the hook `guard-gate` (`src/commands/init.ts`, line 85 and `RETIRED_ASSETS`).
- Built: agents are denied `kodi init` and `kodi upgrade`, directly and through the `rtk` proxy (`src/commands/init.ts`, lines 167-171).
- Built: `kodi-dev.yaml` always holds `provider`, `kodiVersion` and `paths`; on `azure` it also holds `organization`, `project`, `team`, `board`, `columnStates`, `repository`, `columns` and `prTarget` (`src/config.ts`).
- Built: `paths` holds the folders `design` (default `docs/artifacts`) and `hld` (default `docs/hld`); init asks each one, prefilled with what the project uses or the default, and `--path <kind>=<folder>` answers one without a prompt (`src/commands/init.ts`, `src/config.ts`).
- Built: `paths` is the only place the folders are defined; a kind missing from it takes its default; changing a folder does not move what the old one holds (`src/config.ts`). The folder layout inside `hld` belongs to HLD-0003.
- Built: `worktreesDir` (default `.claude/worktrees`) and `sourceBranch` (default the current branch) are set by hand, never prompted, and carried over by a re-run of init (`src/config.ts`, lines 131-140; `src/commands/init.ts`, lines 721-745).
- Built: every command checks at most once every 24 hours, within 1.5 seconds, whether a newer `kodi-dev` is on npm, and installs it with `npm install -g kodi-dev@latest`; `KODI_NO_AUTO_UPDATE=1` opts out and CI is skipped (`src/update-check.ts`, lines 13 and 55).
- Built: `kodi update` forces the self-update, ignoring the daily cache, `KODI_NO_AUTO_UPDATE` and CI; it waits up to 10 seconds; `--force` reinstalls even when current; it exits non-zero when a wanted update could not be installed (`src/commands/update.ts`, `src/update-check.ts`, line 57).
- Built: `kodi upgrade` installs the latest kodi first and, when the binary changed, re-runs itself with the new one; `--no-self-update` upgrades the project only (`src/commands/upgrade.ts`).
- Built: `kodi upgrade` reinstalls the baseline, removes retired assets, keeps `kodi-dev.yaml` as it is and records the new `kodiVersion` (`src/commands/upgrade.ts`).
- Built: a project with no `kodiVersion` goes through init again, its current answers offered as defaults; a project set up by a newer kodi than the installed one is refused (`src/commands/upgrade.ts`, lines 222-244).
- Built: from 1.x to 2.x, `kodi upgrade` moves every 1.x artifact folder (`prd`, `plan`, `adr`, `tickets`, `autopilot`, `security`, `diagrams`, wherever `paths` put them) into the archive folder for 1.x artifacts, one sub-folder per kind, merged when it exists; a file whose name is taken keeps both (`src/commands/upgrade.ts`, lines 48 and 171-183).
- Built: the 1.x move runs even with tickets still open, and the report says how many moved (`src/commands/upgrade.ts`).
- Built: after the 1.x move, `paths` keeps only `design` and `hld`, numbering restarts at `0001` for every kind, and nothing in the archive folder is read or numbered (`src/commands/upgrade.ts`, line 270).
- Built: the 1.x move rewrites nothing inside a moved file and touches nothing on Azure DevOps Boards (`src/commands/upgrade.ts`).
- Built: the 1.x move removes `.claude/kodi/packs.yaml` and the `kodi-pack` blocks of `CLAUDE.md`, because `kodi add` is gone, and lists the skills kodi does not ship for the human to judge (`src/commands/upgrade.ts`).
- Built: the 1.x move ends by strongly recommending `/kodi-discover` (`src/commands/upgrade.ts`).
- Built: when the installed kodi differs from the project's `kodiVersion`, the SessionStart context says so and points at `kodi upgrade` (`src/bootstrap.ts`, line 30).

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

- No compatibility with the 1.x layout: a 1.x project is moved, not read.
- No rewrite of a moved 1.x file, and no change on Azure DevOps Boards during the move.
- No prompt for `worktreesDir` or `sourceBranch`: they are hand-edited.
- Hook behaviour is out: it belongs to the "Gate and hooks" HLD.
- Provider behaviour is out: it belongs to the "Tickets and board providers" HLD.
- The folder layout and numbering inside `hld` are out: they belong to HLD-0003.

## 4. Proposed Solution

| Capability | Description |
|---|---|
| Project init | Records the kodi version, asks the artifact folders, configures the board provider, installs commands, skill, sub-agents, folders and hooks, and writes `kodi-dev.yaml`. |
| Baseline reinstall | Every run copies the shipped agents, skills and rules over the installed ones and re-asserts kodi's settings block; what kodi does not ship survives. |
| Retired assets | Removes the agents, skills and hooks a previous kodi shipped and the current one retired. |
| Configuration | `kodi-dev.yaml`: fields set by init, and the hand-edited `worktreesDir` and `sourceBranch`. |
| Daily self-update | At most once a day, capped at 1.5 seconds, installs a newer `kodi-dev` from npm; opt-out by env var; skipped on CI. |
| Forced update | `kodi update` installs the latest kodi now, and reports a failure with a non-zero exit. |
| Project upgrade | `kodi upgrade` self-updates, reinstalls the baseline, keeps the configuration and records the new version. |
| 1.x move | On a 1.x project, `kodi upgrade` moves every old artifact folder into the archive folder for 1.x artifacts, resets `paths` and numbering, removes the pack mechanism, and recommends `/kodi-discover`. |
| Version notice | The SessionStart context says when the installed kodi differs from the project's version. |

## 5. High-Level Architecture

### Components

| Component | Responsibility | New or existing |
|---|---|---|
| `kodi init` (`src/commands/init.ts`) | Installs the baseline, settings block and permissions; removes retired assets; writes the configuration | existing |
| Configuration (`src/config.ts`) | Reads and validates `kodi-dev.yaml`; the providers `local` and `azure` | existing |
| Update check (`src/update-check.ts`) | The daily check and the self-install from npm | existing |
| `kodi update` (`src/commands/update.ts`) | The forced self-update | existing |
| `kodi upgrade` (`src/commands/upgrade.ts`) | Self-update, re-exec, baseline reinstall, version record, the 1.x move | existing |
| Bootstrap (`src/bootstrap.ts`) | The version notice in the SessionStart context | existing |

### Interactions

| From | To | What is exchanged |
|---|---|---|
| Human | `kodi init` | Answers: artifact folders, board provider and its settings |
| `kodi init` | Project `.claude/` | Agents, skills, rules, commands, settings block, `kodi-dev.yaml` |
| Every `kodi` command | Update check | At most one npm lookup a day |
| Update check | npm registry | Latest `kodi-dev` version; global install |
| Human | `kodi upgrade` | The upgrade request, with or without self-update |
| `kodi upgrade` | `kodi init` | The baseline reinstall, or a full init when `kodiVersion` is missing |
| `kodi upgrade` | Project tree | The 1.x artifact folders moved into the archive folder |
| Bootstrap | Session | The version-mismatch notice |

## 6. External Dependencies and Integrations

| Dependency | Type (system / service / team) | Purpose |
|---|---|---|
| npm registry | service | Source of the latest `kodi-dev` for the self-update |
| npm CLI | system | Installs `kodi-dev` globally |
| Claude Code `.claude/settings.json` | system | Holds the hooks and permission rules init asserts |
| git | system | `git config` and the remote's branches read during init |
| Azure DevOps | service | The board settings init discovers when the provider is `azure` |

## 7. Key Decisions

| Decision | Options | Needs ADR (yes / no) |
|---|---|---|
| No compatibility with the 1.x layout: `kodi upgrade` moves every 1.x artifact folder into the archive folder for 1.x artifacts, nothing there is read or numbered, and numbering restarts at `0001` | move and restart; read the 1.x layout | yes |
| Distribution and self-install through npm | rests on ADR-0001 | no |
| Agents are denied `kodi init`, `kodi upgrade` and the raw board and PR commands | rests on ADR-0002 | no |

## 8. Non-Functional Considerations

| Category | Consideration |
|---|---|
| Performance | The daily update check runs at most once every 24 hours and gives up after 1.5 seconds; it is never on the critical path. |
| Availability | `kodi update` waits up to 10 seconds and exits non-zero when a wanted update could not be installed. |
| Reliability | `kodi init` is safe to re-run: it restores kodi's baseline and settings block and leaves the project's own assets untouched. |
| Security | Agents are denied `kodi init` and `kodi upgrade`, directly and through `rtk`, because both rewrite the configuration and the permission rules. |
| Security | The hooks live in `.claude/settings.json`, so everyone who opens the repository in Claude Code runs them, under Claude Code's workspace-trust rules. |
| Compatibility | A project set up by a newer kodi than the installed one is refused. |

## 9. Assumptions and Constraints

### Assumptions

- The npm registry and the npm CLI are reachable when an update is wanted.
- The human, not an agent, runs `kodi init` and `kodi upgrade`.

### Constraints

| Constraint | Type |
|---|---|
| `kodi init` runs before any other command in a project. | technical |
| `kodi init` and `kodi upgrade` are denied to agents. | technical |
| A local edit to a shipped agent, skill or rule is replaced on the next init or upgrade. | technical |
| `KODI_NO_AUTO_UPDATE=1` and CI disable the daily check; `kodi update` ignores both. | technical |
| A 1.x project is upgraded with `kodi upgrade`, not `kodi init`. | technical |

## 10. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| A local edit to a shipped agent, skill or rule is lost on re-run | Medium | Low | The project's own agents and skills, kept apart from the shipped ones, survive every re-run. |
| Links inside moved 1.x files stay broken | High | Low | The moved files are history; `/kodi-discover` migrates their content into HLD folders. |
| An agent re-runs init and overwrites the configuration | Low | High | `kodi init` and `kodi upgrade` are in the permission deny list, direct and through `rtk`. |
| The daily self-install fails silently | Low | Medium | `kodi update` forces it and exits non-zero on failure; the SessionStart notice reports a version mismatch. |

## 11. Derived Artifacts

| Artifact (prd / adr / fdd) | Type | Name | ID |
|---|---|---|---|
| prd | module | Setup, update and upgrade | PRD-0003 |
| fdd | module | Init baseline and retired assets | FDD-0002 |
| fdd | module | kodi-dev.yaml configuration | FDD-0003 |
| fdd | module | Update and upgrade, including the 1.x move | FDD-0004 |
| adr | lightweight | No 1.x compatibility | ADR-0007 |

## 12. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for project setup, upgrade and configuration
    Person(human, "Human", "Sets up and upgrades kodi in a project")
    System(setup, "Setup, upgrade and configuration", "kodi init, update, upgrade, kodi-dev.yaml")
    System_Ext(npm, "npm registry", "Publishes kodi-dev")
    System_Ext(claude, "Claude Code", "Reads .claude/settings.json")
    System_Ext(azure, "Azure DevOps", "Board settings for the azure provider")
    Rel(human, setup, "Runs init and upgrade")
    Rel(setup, npm, "Checks and installs the latest kodi-dev")
    Rel(setup, claude, "Writes the hooks and permissions")
    Rel(setup, azure, "Discovers the board columns")
```

### C4: Container (Level 2)

```mermaid
C4Container
    title Container diagram for project setup, upgrade and configuration
    Person(human, "Human", "Runs the commands")
    System_Boundary(setup, "Setup, upgrade and configuration") {
        Container(init, "kodi init", "src/commands/init.ts", "Baseline, settings, retired assets")
        Container(upgrade, "kodi upgrade", "src/commands/upgrade.ts", "Self-update, reinstall, 1.x move")
        Container(update, "kodi update and update check", "src/commands/update.ts, src/update-check.ts", "Self-update")
        Container(boot, "Bootstrap", "src/bootstrap.ts", "Version notice")
        ContainerDb(config, "kodi-dev.yaml", "src/config.ts", "Project configuration")
    }
    System_Ext(npm, "npm registry", "Publishes kodi-dev")
    Rel(human, init, "Runs")
    Rel(human, upgrade, "Runs")
    Rel(init, config, "Writes")
    Rel(upgrade, update, "Self-updates through")
    Rel(upgrade, init, "Reinstalls the baseline through")
    Rel(update, npm, "Checks and installs")
    Rel(boot, config, "Reads kodiVersion")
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
    F -- 1.x --> I[Move 1.x folders into the archive folder, reset paths and numbering]
    I --> J[Reinstall the baseline, record kodiVersion]
    F -- 2.x --> J
    J --> K[Recommend /kodi-discover after a 1.x move]
```

## 13. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
