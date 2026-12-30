---
id: FDD-0003
slug: kodi-dev-yaml-configuration
name: kodi-dev.yaml configuration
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
  - ADR-0005
superseded_by:
---

# kodi-dev.yaml configuration

## Skeleton

1. **Overview** — Every field of `.claude/kodi-dev.yaml`, who sets it, and when.
2. **Scope** — Init fields, artifact folders, hand-edited fields; not their consumers' behaviour.
3. **References** — HLD-0002, ADR-0002, ADR-0005, FDD-0002, FDD-0004.
4. **Actors** — Human, `kodi init`, `kodi upgrade`, every kodi command.
5. **Functional Requirements** — One file; init writes; folders asked; defaults; providers refused.
6. **Functional Decomposition** — Board fields, folder prompts, defaults, carry-over, provider check.
7. **Process Flows** — Init writes the file; a command reads it.
8. **Interfaces with Other Modules** — Provides configuration to every capability; consumes Azure DevOps.
9. **Business Rules** — When each field is set, defaulted, kept or refused.
10. **Data Requirements** — Every field, with type, when set, default and validation.
11. **User Interface** — N/A: a CLI; prompts are in Process Flows.
12. **Error Handling** — An unsupported provider is refused, pointing at `kodi init`.
13. **Non-Functional Requirements** — Folders in one place; defaults for missing kinds; nothing moved.
14. **Assumptions and Dependencies** — The human edits hand-set fields; init writes the rest.
15. **Diagrams** — Configuration components, and where each field comes from.
16. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | `.claude/kodi-dev.yaml`, the one file that holds everything kodi knows about a project: the fields `kodi init` writes, the artifact folders, and the fields the human sets by hand. |
| Purpose | Details the configuration topic of PRD-0003 to the level of fields, defaults, prompts and refusals. |

## 2. Scope

### In Scope

- Every field `kodi init` writes, with its meaning and the providers it is set for.
- The two artifact folders in `paths`: their defaults, their prompts and the `--path` flag.
- The hand-edited fields `worktreesDir` and `sourceBranch`, and their defaults.
- The refusal of a provider kodi does not drive.

### Out of Scope

- What `kodi tickets start` does with `worktreesDir` and `sourceBranch`: it belongs to the "Tickets and board providers" HLD.
- What each board provider does, and how the Azure DevOps fields are used: they belong to the "Tickets and board providers" HLD.
- The layout and numbering inside the `hld` folder: ADR-0005 decides them.
- What `kodi upgrade` changes in the file, and the 1.x move: FDD-0004 holds them.
- What `kodi init` installs beside the file: FDD-0002 holds it.

## 3. References

| Reference | Description |
|---|---|
| HLD-0002 | Project setup, upgrade and configuration: the capability this FDD belongs to. |
| ADR-0002 | The CLI is the only path to the board and PRs: the providers `local` and `azure`, and the refusal of any other. |
| ADR-0005 | One folder per HLD, global numbering: the layout inside the `hld` folder. |
| FDD-0002 | What `kodi init` installs, and its re-run. |
| FDD-0004 | `kodi upgrade`, which keeps the file and records `kodiVersion`. |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Human | user | Answers the board provider and the folder prompts of `kodi init`, and edits the hand-set fields. |
| `kodi init` | system | Writes `provider`, `kodiVersion`, `paths` and, on `azure`, the board fields. |
| `kodi upgrade` | system | Keeps the file as it is and records the new `kodiVersion` (FDD-0004). |
| Every kodi command | system | Reads the file: the provider, the folders and the board settings. |
| Azure DevOps | system | Holds the organization, projects, teams, boards, columns and branches `kodi init` discovers on `azure`. |

## 5. Functional Requirements

| ID | Requirement | Source |
|---|---|---|
| FR-01 | `.claude/kodi-dev.yaml` holds everything kodi knows about a project: some fields are written by `kodi init`, and the rest are set by hand and never prompted (`src/config.ts`, lines 89-155). | PRD-0003#FR-10 |
| FR-02 | `kodi init` always writes `provider`, `kodiVersion` and `paths` (`src/commands/init.ts`, lines 740-746). | PRD-0003#FR-02 |
| FR-03 | On the `azure` provider, `kodi init` also writes `organization`, `project`, `team`, `board`, `columnStates`, `repository`, `columns` and `prTarget` (`src/commands/init.ts`, lines 505-668). | PRD-0003#FR-02 |
| FR-04 | `kodi init` asks each artifact folder, one at a time, prefilled with what the project already uses or the default (`src/commands/init.ts`, lines 675-690). | PRD-0003#FR-11 |
| FR-05 | `--path <kind>=<folder>` answers one folder without a prompt (`src/commands/init.ts`, lines 693-706 and 772-777). | PRD-0003#FR-11 |
| FR-06 | `paths` is the only place the folders are defined: `CLAUDE.md` and the agents name none; the CLI, the hooks and the SessionStart context read them from it; the skills and agents write `<hld>/` for the folder configured there (`src/config.ts`, lines 21-26; `src/bootstrap.ts`, lines 38-44). | PRD-0003#FR-11 |
| FR-07 | A folder kind missing from `paths` takes its default (`src/config.ts`, lines 69-77). | PRD-0003#FR-12 |
| FR-08 | Changing a folder does not move what the old one already holds (`src/config.ts`, lines 69-77). | PRD-0003#FR-12 |
| FR-09 | `worktreesDir` and `sourceBranch` are set by hand and never prompted; a re-run of `kodi init` keeps them (`src/config.ts`, lines 126-140; `src/commands/init.ts`, lines 744-745). | PRD-0003#FR-10 |
| FR-10 | A `provider` other than `local` or `azure`, such as `github`, is refused with a message that points at `kodi init` (`src/config.ts`, lines 189-195; ADR-0002). | PRD-0003#FR-05 |
| FR-11 | `kodi upgrade` keeps the file as it is and records the new `kodiVersion` (`src/commands/upgrade.ts`, lines 250-260; FDD-0004). | PRD-0003#FR-18 |

## 6. Functional Decomposition

| Function | Description | Related requirements |
|---|---|---|
| Board fields | Writes `provider` and, on `azure`, the board fields discovered from Azure DevOps. | FR-02, FR-03 |
| Folder prompts | Asks each folder not given by `--path`, prefilled with the current value or the default. | FR-04, FR-05 |
| Folder defaults | Gives every kind missing from `paths` its default. | FR-06, FR-07, FR-08 |
| Carry-over | Keeps `worktreesDir` and `sourceBranch` across a re-run of init. | FR-09 |
| Provider check | Refuses a file whose provider kodi does not drive. | FR-10 |
| Version record | Writes the kodi version that last installed the project. | FR-02, FR-11 |

## 7. Process Flows

### Write the configuration at init

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Human | Runs `kodi init`, optionally with `--path <kind>=<folder>`. | The CLI asks the board provider. |
| 2 | Human | Picks `local` or `azure`. | On `azure`, the CLI discovers the organization, project, team, board, columns, repository and PR target branch, and asks the human to choose. |
| 3 | CLI | Asks each folder not given by `--path`, one at a time, prefilled. | The human keeps the prefilled folder or types another. |
| 4 | CLI | Writes `.claude/kodi-dev.yaml`. | The file holds the board fields, `kodiVersion`, `paths`, and the `worktreesDir` and `sourceBranch` already there. |

### Read the configuration

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Any kodi command | Reads `.claude/kodi-dev.yaml` of the project. | The provider, the folders and the board settings are known. |
| 2 | CLI | Checks the provider. | A provider other than `local` or `azure` refuses the command, pointing at `kodi init`. |
| 3 | CLI | Resolves `paths`. | A kind missing from the file takes its default. |

### Set a hand-edited field

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Human | Edits `worktreesDir` or `sourceBranch` in `.claude/kodi-dev.yaml`. | The field is set; no prompt ever asks it. |
| 2 | Human | Re-runs `kodi init` later. | The field stays as the human set it. |

## 8. Interfaces with Other Modules

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| Every kodi capability | provides | `provider`, `kodiVersion`, `paths` and the board settings |
| Spec engine (HLD-0003) | provides | `paths.hld`, the root of the HLD folders |
| SessionStart context (`src/bootstrap.ts`) | provides | `paths`, and `kodiVersion` for the version notice |
| Tickets and board providers | provides | The Azure DevOps fields, `worktreesDir` and `sourceBranch` |
| `kodi init` (FDD-0002) | consumes | The answers to the provider and folder prompts |
| Azure DevOps | consumes | The organization, projects, teams, boards, columns and branches discovered on `azure` |

## 9. Business Rules

| ID | Rule |
|---|---|
| BR-01 | `provider`, `kodiVersion` and `paths` are set for every project; the eight Azure DevOps fields only when `provider` is `azure`. |
| BR-02 | `kodi init` never prompts for `worktreesDir` or `sourceBranch`: the human sets them by editing the file. |
| BR-03 | A re-run of `kodi init` keeps `worktreesDir` and `sourceBranch` as they are (`src/commands/init.ts`, lines 744-745). |
| BR-04 | A re-run of `kodi init` is how a project changes its board provider (FDD-0002). |
| BR-05 | Each folder prompt is prefilled with what the project already uses, or else the default; a folder given with `--path` is not asked. |
| BR-06 | A folder kind missing from `paths` takes its default. |
| BR-07 | Changing a folder moves nothing: what the old folder holds stays where it is. |
| BR-08 | `paths` is the only place the folders are defined; `CLAUDE.md` and the agents name none. |
| BR-09 | A `provider` other than `local` or `azure` is refused, never read as another provider (`src/config.ts`, lines 173-195). |
| BR-10 | `kodiVersion` is the kodi version that last installed the project's harness, written by `kodi init` and `kodi upgrade`. |
| BR-11 | `worktreesDir` is relative to the project root. |

## 10. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| kodi-dev.yaml | `provider` | string | yes | `local` or `azure`; set by `kodi init` for every project; any other value is refused. |
| kodi-dev.yaml | `kodiVersion` | string | yes | The kodi version that last installed this project's harness; written by `kodi init` and `kodi upgrade`; absent on a project an older kodi set up. |
| kodi-dev.yaml | `paths` | map | yes | Where each kind of artifact is written; set by `kodi init` for every project; keys `design` and `hld`. |
| kodi-dev.yaml | `paths.design` | string | no | Folder of approved design artifacts: canvases, frames, HTML prototypes; default `docs/artifacts`. |
| kodi-dev.yaml | `paths.hld` | string | no | One folder per HLD, holding the HLD and its PRDs, FDDs, ADRs and tickets; default `docs/hld`. |
| kodi-dev.yaml | `organization` | string | no | Required when `provider` is `azure`. Azure DevOps organization URL. |
| kodi-dev.yaml | `project` | string | no | Required when `provider` is `azure`. Azure DevOps project name. |
| kodi-dev.yaml | `team` | string | no | Required when `provider` is `azure`. Azure team that owns the board. |
| kodi-dev.yaml | `board` | string | no | Required when `provider` is `azure`. Azure board name, such as `Issues`. |
| kodi-dev.yaml | `columnStates` | map | no | Required when `provider` is `azure`. Chosen column name to work-item state, discovered from the real board. |
| kodi-dev.yaml | `repository` | string | no | Required when `provider` is `azure`. Repository for pull requests, as a bare name. |
| kodi-dev.yaml | `columns` | map | no | Required when `provider` is `azure`. Status to column, with the keys `todo`, `inProgress`, `toReview` and `done`. |
| kodi-dev.yaml | `prTarget` | string | no | Required when `provider` is `azure`. Default target branch for `kodi pr create`, chosen from the remote's real branches. |
| kodi-dev.yaml | `worktreesDir` | string | no | Where `kodi tickets start --worktree` creates worktrees, relative to the project root; hand-edited; default `.claude/worktrees` (`src/config.ts`, line 148). |
| kodi-dev.yaml | `sourceBranch` | string | no | The branch `kodi tickets start` bases a new slice branch on; hand-edited; default the current active branch. |

- Example: a project on the `azure` provider, with both hand-edited fields set.

```yaml
provider: azure
kodiVersion: 2.0.0
paths:
  design: docs/artifacts
  hld: docs/hld
organization: https://dev.azure.com/acme
project: MyProject
team: MyProject Team
board: Issues
columns:
  todo: To Do
  inProgress: Doing
  toReview: To Review
  done: Done
columnStates:
  To Do: To Do
  Doing: Doing
  To Review: Doing
  Done: Done
repository: MyProject
prTarget: main
worktreesDir: .claude/worktrees # optional: this is the default anyway
sourceBranch: develop # optional: every new slice branches from develop
```

## 11. User Interface

- N/A: the configuration is a file, written through the prompts of a CLI with no screen; the prompts are in Process Flows.

## 12. Error Handling

| Condition | System response | Message |
|---|---|---|
| `provider` is neither `local` nor `azure`, such as `github` | Refuses the command, prints the reason on stderr and exits 1 (`src/config.ts`, lines 189-195; `src/index.ts`, lines 36-39). | ``provider "<provider>" is not supported: kodi drives local and azure. Run `kodi init` to switch this project.`` |

## 13. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Maintainability | The artifact folders are defined in one place, `paths`, so no other file has to change when a folder does (`src/config.ts`, lines 21-26). |
| NFR-02 | Usability | A folder kind missing from the file takes its default, so a hand-written file needs only what differs (`src/config.ts`, lines 69-77). |
| NFR-03 | Safety | Changing a folder moves no file, so an edit to `paths` never relocates existing artifacts. |
| NFR-04 | Reliability | A project set to a provider kodi no longer drives is refused, with the command that fixes it (`src/config.ts`, lines 189-195). |

## 14. Assumptions and Dependencies

### Assumptions

- The human sets `worktreesDir` and `sourceBranch` by editing the file; `kodi init` writes every other field.
- On `azure`, the human is logged in to Azure DevOps when running `kodi init`, so discovery can list the board.

### Dependencies

| Dependency | Owner |
|---|---|
| PRD-0003: setup, update and upgrade | kodi |
| ADR-0002: the CLI is the only path to the board and PRs | kodi |
| ADR-0005: one folder per HLD, global numbering, the CLI owns front matter | kodi |
| `kodi init` (FDD-0002) | kodi |
| Azure DevOps | External |

## 15. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for the kodi-dev.yaml configuration
    Container_Boundary(cfg, "Project configuration") {
        Component(config, "Configuration", "src/config.ts", "Fields, folder defaults, provider check")
        Component(wizard, "Init prompts", "src/commands/init.ts", "Board provider and folder prompts")
        Component(write, "Configuration write", "src/commands/init.ts", "Writes kodi-dev.yaml")
    }
    Component_Ext(azure, "Azure DevOps", "az", "Org, project, team, board, columns, branches")
    Component_Ext(cmds, "Every kodi command", "src/index.ts", "Reads the configuration")
    Rel(wizard, azure, "Discovers the board")
    Rel(wizard, write, "Passes the answers")
    Rel(write, config, "Writes through the field set")
    Rel(cmds, config, "Reads")
```

### Other Diagrams

```mermaid
flowchart LR
    A[kodi init prompts] --> P[provider]
    A --> F[paths.design, paths.hld]
    AZ[Azure DevOps discovery] --> B[organization, project, team, board, columns, columnStates, repository, prTarget]
    V[running kodi] --> K[kodiVersion]
    H[Human edits the file] --> W[worktreesDir, sourceBranch]
    P --> Y[.claude/kodi-dev.yaml]
    F --> Y
    B --> Y
    K --> Y
    W --> Y
```

## 16. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
