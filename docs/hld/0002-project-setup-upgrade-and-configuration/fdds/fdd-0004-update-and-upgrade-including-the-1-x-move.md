---
id: FDD-0004
slug: update-and-upgrade-including-the-1-x-move
name: Update and upgrade, including the 1.x move
artifact: fdd
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 20:19 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0003
related_adrs:
  - ADR-0001
  - ADR-0002
  - ADR-0007
superseded_by:
---

# Update and upgrade, including the 1.x move

## Skeleton

1. **Overview** — Daily self-update, `kodi update`, `kodi upgrade`, the 1.x move.
2. **Scope** — Keeping kodi and a project current; not install paths.
3. **References** — HLD-0002, ADR-0001, ADR-0002, ADR-0007, FDD-0002, FDD-0003.
4. **Actors** — Human, every kodi command, npm registry, npm CLI, session.
5. **Functional Requirements** — Daily check, forced update, upgrade, 1.x move, version notice.
6. **Functional Decomposition** — One function per step, traced to requirements.
7. **Process Flows** — Daily check, forced update, upgrade, 1.x move.
8. **Interfaces with Other Modules** — Consumes npm and init's reinstall; provides the version notice.
9. **Business Rules** — When each update runs, and what an upgrade keeps.
10. **Data Requirements** — Options, environment variables, recorded version, 1.x folder kinds.
11. **User Interface** — N/A: a CLI; outcomes are in Error Handling.
12. **Error Handling** — Unreachable registry, failed install, newer project; each exits non-zero.
13. **Non-Functional Requirements** — Daily check capped at 1.5s; update waits 10s.
14. **Assumptions and Dependencies** — npm reachable; the human runs upgrade; ADR-0007 decides.
15. **Diagrams** — Update components, and the path of `kodi upgrade`.
16. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | How kodi stays current and brings a project to it: the daily self-update every command runs, the forced `kodi update`, `kodi upgrade`, the move of a 1.x project to the 2.x layout, and the SessionStart version notice. |
| Purpose | Details the self-update, upgrade, 1.x-move and version-notice topics of PRD-0003 to the level of rules, flows and refusals. |

## 2. Scope

### In Scope

- The daily check and self-install every kodi command runs, and its opt-outs.
- `kodi update` and `kodi update --force`.
- `kodi upgrade` and `kodi upgrade --no-self-update`: the self-update, the re-run with the new binary, the baseline reinstall and the version record.
- The flow of the 1.x move, as ADR-0007 decides it.
- The version notice in the SessionStart context.

### Out of Scope

- The decision to drop 1.x compatibility: ADR-0007 holds it.
- How kodi is distributed and first installed: ADR-0001 decides it.
- What the baseline reinstall copies, keeps and removes: FDD-0002 holds it.
- The fields of `.claude/kodi-dev.yaml`: FDD-0003 holds them.
- The migration of the archived 1.x artifacts into HLD folders: `/kodi-discover` does it.
- The SessionStart hook itself: it belongs to the "Gate and hooks" HLD.

## 3. References

| Reference | Description |
|---|---|
| HLD-0002 | Project setup, upgrade and configuration: the capability this FDD belongs to. |
| ADR-0001 | Distributed as the `kodi-dev` npm package: the package the self-update installs. |
| ADR-0002 | The CLI is the only path to the board and PRs: `kodi upgrade` is denied to agents. |
| ADR-0007 | No 1.x compatibility: the rules of the 1.x move. |
| FDD-0002 | The baseline reinstall and retired-asset removal `kodi upgrade` runs. |
| FDD-0003 | `.claude/kodi-dev.yaml`, which `kodi upgrade` keeps, and `kodiVersion`. |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Human | user | Runs `kodi update` and `kodi upgrade`, then `/kodi-discover` after a 1.x move. |
| Every kodi command | system | Runs the daily check after its own work. |
| npm registry | system | Publishes the latest `kodi-dev` version. |
| npm CLI | system | Installs `kodi-dev@latest` globally. |
| Session | system | Receives the version notice in the SessionStart context. |
| Agent | user | Is denied `kodi upgrade`. |

## 5. Functional Requirements

| ID | Requirement | Source |
|---|---|---|
| FR-01 | Every kodi command checks, at most once a day, whether a newer `kodi-dev` is published on npm, after its own work (`src/index.ts`, lines 34-44; `src/update-check.ts`, lines 114-144). | PRD-0003#FR-13 |
| FR-02 | When a newer version is published, the daily check installs it directly with `npm install -g kodi-dev@latest`, rather than telling the human to (`src/update-check.ts`, lines 84-87 and 134). | PRD-0003#FR-13 |
| FR-03 | `KODI_NO_AUTO_UPDATE=1` turns the daily check off, and CI skips it (`src/index.ts`, lines 41-43). | PRD-0003#FR-14 |
| FR-04 | `kodi update` forces the self-update now, ignoring the daily cache, `KODI_NO_AUTO_UPDATE` and CI (`src/commands/update.ts`, lines 4-17; `src/update-check.ts`, lines 163-182). | PRD-0003#FR-15 |
| FR-05 | `kodi update --force` reinstalls even when kodi is already on the latest version (`src/update-check.ts`, lines 178-181). | PRD-0003#FR-15 |
| FR-06 | `kodi update` exits non-zero when an update was wanted but could not be installed: registry unreachable, no npm, permissions (`src/commands/update.ts`, lines 19-26 and 41-45). | PRD-0003#FR-16 |
| FR-07 | `kodi upgrade` installs the latest kodi first, as `kodi update` does, and when the binary changed re-runs itself with the new one, since only the new one carries the new agents and skills (`src/commands/upgrade.ts`, lines 294-303). | PRD-0003#FR-17 |
| FR-08 | `kodi upgrade --no-self-update` upgrades the project only, to the kodi already installed (`src/commands/upgrade.ts`, lines 290 and 294). | PRD-0003#FR-17 |
| FR-09 | `kodi upgrade` reinstalls everything kodi ships into the project, agents, skills, hooks and permissions, and removes retired assets, through the install `kodi init` runs (`src/commands/upgrade.ts`, lines 256-259; FDD-0002). | PRD-0003#FR-18 |
| FR-10 | `kodi upgrade` keeps `.claude/kodi-dev.yaml` as it is and records the new `kodiVersion` (`src/commands/upgrade.ts`, lines 250-260). | PRD-0003#FR-18 |
| FR-11 | A project with no `kodiVersion` goes through `kodi init` again, its current answers used as defaults (`src/commands/upgrade.ts`, lines 238-246). | PRD-0003#FR-19 |
| FR-12 | A project set up by a newer kodi than the installed one is refused (`src/commands/upgrade.ts`, lines 222-229). | PRD-0003#FR-20 |
| FR-13 | `kodi upgrade`, like `kodi init`, is denied to agents (`src/commands/init.ts`, lines 167-171; ADR-0002). | PRD-0003#NFR-04 |
| FR-14 | From 1.x to 2.x, `kodi upgrade` also moves the project to the 2.x layout, before the reinstall, with no compatibility with the 1.x layout (`src/commands/upgrade.ts`, lines 230-237; ADR-0007). | PRD-0003#FR-21 |
| FR-15 | A project is a 1.x project when it records a 1.x `kodiVersion`, or records none and still has a 1.x artifact folder, in its configuration or on disk (`src/commands/upgrade.ts`, lines 53-64; ADR-0007). | PRD-0003#FR-21 |
| FR-16 | Every 1.x artifact folder, `prd`, `plan`, `adr`, `tickets`, `autopilot`, `security` and `diagrams`, wherever `paths` put it, moves into the archive folder for 1.x artifacts, one sub-folder per kind, merged into it when it exists; a file whose name is taken there keeps both (`src/commands/upgrade.ts`, lines 90-105 and 162-186; ADR-0007). | PRD-0003#FR-21 |
| FR-17 | The 1.x move runs even with tickets still open: they move with the rest, and the report says how many (`src/commands/upgrade.ts`, lines 107-112 and 180-184). | PRD-0003#FR-21 |
| FR-18 | After the 1.x move, `paths` keeps only `design` and `hld`, and numbering restarts at `0001` for every kind: nothing in the archive folder counts (`src/commands/upgrade.ts`, lines 194-204; ADR-0007). | PRD-0003#FR-21 |
| FR-19 | The 1.x move rewrites nothing inside a moved file, so old links stay broken, and touches nothing on Azure DevOps Boards (`src/commands/upgrade.ts`, lines 156-161). | PRD-0003#FR-21 |
| FR-20 | `kodi add` is gone: the 1.x move removes `.claude/kodi/packs.yaml` and the `kodi-pack` blocks of `CLAUDE.md`, and lists the skills kodi does not ship for the human to judge (`src/commands/upgrade.ts`, lines 114-154). | PRD-0003#FR-21 |
| FR-21 | The 1.x move ends by strongly recommending `/kodi-discover`, which migrates the old artifacts into HLD folders (`src/commands/upgrade.ts`, lines 265-275). | PRD-0003#FR-22 |
| FR-22 | When the installed kodi differs from the project's `kodiVersion`, the SessionStart context says so, so the session can point the human at `kodi upgrade` (`src/bootstrap.ts`, lines 27-37). | PRD-0003#FR-23 |

## 6. Functional Decomposition

| Function | Description | Related requirements |
|---|---|---|
| Daily check | Once a day, after a command, looks up the latest `kodi-dev` and installs it when newer; off with `KODI_NO_AUTO_UPDATE=1` or on CI. | FR-01, FR-02, FR-03 |
| Forced update | Looks up the latest `kodi-dev` now and installs it, or reinstalls it with `--force`; reports a failure with a non-zero exit. | FR-04, FR-05, FR-06 |
| Self-update and re-run | Runs the forced update at the start of `kodi upgrade`, and re-runs the upgrade with the new binary when it changed. | FR-07, FR-08 |
| Version gate | Refuses a newer project, sends a project with no `kodiVersion` through init, and detects a 1.x project. | FR-11, FR-12, FR-15 |
| 1.x move | Moves the 1.x folders into the archive folder, resets `paths`, removes the skill packs, and recommends `/kodi-discover`. | FR-14, FR-16, FR-17, FR-18, FR-19, FR-20, FR-21 |
| Baseline reinstall | Reinstalls the kodi baseline through init's install, and records the new `kodiVersion`. | FR-09, FR-10 |
| Version notice | Compares the installed kodi with the project's `kodiVersion` in the SessionStart context. | FR-22 |

## 7. Process Flows

### Daily check

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Any kodi command | Finishes its own work. | The CLI runs the daily check, unless `KODI_NO_AUTO_UPDATE=1` or CI. |
| 2 | CLI | Checks when it last looked. | Within the last 24 hours, it stops. |
| 3 | CLI | Asks the npm registry for the latest `kodi-dev`, for at most 1.5 seconds. | No answer in time: it gives up. |
| 4 | CLI | Compares the latest version with the installed one. | When newer, it runs `npm install -g kodi-dev@latest`. |

### Forced update

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Human | Runs `kodi update`, or `kodi update --force`. | The CLI asks the npm registry now, waiting up to 10 seconds, whatever the daily cache, `KODI_NO_AUTO_UPDATE` or CI say. |
| 2 | CLI | Gets no answer. | Exits non-zero. |
| 3 | CLI | Finds a newer version, or `--force` was given. | Runs `npm install -g kodi-dev@latest`. |
| 4 | CLI | Finds kodi already current, without `--force`. | Installs nothing. |
| 5 | CLI | The install fails. | Exits non-zero. |

### Upgrade a project

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Human | Runs `kodi upgrade`. | The CLI installs the latest kodi first, as `kodi update` does; `--no-self-update` skips this step. |
| 2 | CLI | Finds the binary changed. | Re-runs `kodi upgrade` with the new binary, without the self-update. |
| 3 | CLI | Reads the project's `kodiVersion`. | Newer than the installed kodi: refused. |
| 4 | CLI | Finds a 1.x project. | Runs the 1.x move first. |
| 5 | CLI | Finds no `kodiVersion`. | Runs `kodi init` again, its current answers used as defaults. |
| 6 | CLI | Otherwise reinstalls the baseline. | Agents, skills, hooks and permissions reinstalled, retired assets removed, `.claude/kodi-dev.yaml` kept, the new `kodiVersion` recorded. |

### Move a 1.x project

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | CLI | Moves each 1.x artifact folder into the archive folder for 1.x artifacts, one sub-folder per kind. | A sub-folder that exists is merged into; a file whose name is taken keeps both. |
| 2 | CLI | Counts the tickets still open among those moved. | The report says how many files moved and how many tickets are still open. |
| 3 | CLI | Removes `.claude/kodi/packs.yaml` and the `kodi-pack` blocks of `CLAUDE.md`. | The skills kodi does not ship are listed for the human to judge. |
| 4 | CLI | Keeps only `design` and `hld` in `paths`. | Numbering restarts at `0001` for every kind. |
| 5 | CLI | Continues the upgrade. | The baseline is reinstalled, or init runs again when no `kodiVersion` is recorded; the new `kodiVersion` is recorded. |
| 6 | CLI | Ends the report. | It strongly recommends `/kodi-discover`. |
| 7 | Human | Runs `/kodi-discover`. | The old artifacts are migrated into HLD folders. |

## 8. Interfaces with Other Modules

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| npm registry | consumes | The latest published `kodi-dev` version |
| npm CLI | consumes | The global install `npm install -g kodi-dev@latest` |
| Init baseline (FDD-0002) | consumes | The baseline reinstall, the retired-asset removal, and a full init when `kodiVersion` is missing |
| kodi-dev.yaml configuration (FDD-0003) | consumes | `kodiVersion`, `paths` and the board settings, kept by the upgrade |
| Session (SessionStart context) | provides | The notice that the installed kodi differs from the project's `kodiVersion` |
| Spec engine (HLD-0003) | provides | A project whose `paths` holds only `design` and `hld`, with the archive folder never read or numbered |
| `/kodi-discover` | provides | The archived 1.x artifacts, to migrate into HLD folders |

## 9. Business Rules

| ID | Rule |
|---|---|
| BR-01 | The daily check runs at most once every 24 hours, whichever command triggers it (`src/update-check.ts`, lines 13 and 125-127). |
| BR-02 | The daily check is never on the critical path: it runs after the command's own work and gives up after 1.5 seconds (`src/index.ts`, lines 40-44; `src/update-check.ts`, line 55). |
| BR-03 | Asking for the update is the opt-in: `kodi update` ignores the daily cache, `KODI_NO_AUTO_UPDATE` and CI. |
| BR-04 | `kodi update` installs only when a newer version is published, unless `--force` is given (`src/update-check.ts`, lines 178-181). |
| BR-05 | `kodi upgrade` self-updates unless `--no-self-update` is given, and re-runs itself only when the binary changed (`src/commands/upgrade.ts`, lines 294-303). |
| BR-06 | `kodi upgrade` checks in this order: a newer project is refused; a 1.x project is moved; a project with no `kodiVersion` goes through init again; any other project gets the baseline reinstall (`src/commands/upgrade.ts`, lines 221-262). |
| BR-07 | `kodi upgrade` changes nothing in `.claude/kodi-dev.yaml` but `kodiVersion`, and, after a 1.x move, `paths`. |
| BR-08 | `kodi upgrade` and `kodi init` are denied to agents, directly and through `rtk` (ADR-0002). |
| BR-09 | A 1.x project is upgraded with `kodi upgrade`, not `kodi init`; there is no compatibility with the 1.x layout (ADR-0007). |
| BR-10 | A 1.x folder outside the project, or already inside the archive folder, is not moved (`src/commands/upgrade.ts`, lines 172-178; ADR-0007). |
| BR-11 | Open 1.x tickets move with the rest; nothing reads them from then on (ADR-0007). |
| BR-12 | The archive folder for 1.x artifacts is history: nothing in it is read, numbered or written (ADR-0007). |
| BR-13 | The 1.x move rewrites nothing inside a moved file and touches nothing on Azure DevOps Boards (ADR-0007). |
| BR-14 | The SessionStart notice appears whenever the installed kodi and the project's `kodiVersion` differ (`src/bootstrap.ts`, lines 27-30). |

## 10. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| Option | `kodi update --force` | flag | no | Reinstalls even when kodi is current. |
| Option | `kodi upgrade --no-self-update` | flag | no | Skips npm; upgrades the project to the kodi already installed. |
| Environment | `KODI_NO_AUTO_UPDATE` | string | no | `1` turns the daily check off; `kodi update` ignores it. |
| Environment | `CI` | string | no | Set by CI: the daily check is skipped; `kodi update` ignores it (`src/index.ts`, line 42). |
| Daily check | time of the last check | timestamp | no | One npm lookup per 24 hours (`src/update-check.ts`, line 13). |
| npm package | `kodi-dev@latest` | string | yes | Installed with `npm install -g` (ADR-0001). |
| kodi-dev.yaml | `kodiVersion` | string | no | Recorded by `kodi upgrade`; missing sends the project through init; newer than the installed kodi refuses; a 1.x version triggers the move; any difference from the installed kodi raises the SessionStart notice. |
| kodi-dev.yaml | `paths` | map | yes | After a 1.x move, only `design` and `hld`. |
| 1.x artifact folder | kind | string | no | One of `prd`, `plan`, `adr`, `tickets`, `autopilot`, `security`, `diagrams`, wherever `paths` put it (`src/config.ts`, lines 41-62). |
| Archive folder for 1.x artifacts | one sub-folder per kind | directory | no | History: never read, numbered or written (ADR-0007). |

## 11. User Interface

- N/A: update and upgrade are CLI commands with no screen; their refusals and failures are in Error Handling.

## 12. Error Handling

| Condition | System response | Message |
|---|---|---|
| `kodi update` cannot reach the npm registry | Prints the reason on stderr and exits 1 (`src/commands/update.ts`, lines 19-26). | ``kodi: could not read the latest version from the npm registry — check your connection and try again, or run `npm install -g kodi-dev@latest`.`` |
| `kodi update` cannot install the newer version: no npm, permissions | Prints the reason on stderr and exits 1 (`src/commands/update.ts`, lines 41-45). | ``kodi: update to <version> failed — run `npm install -g kodi-dev@latest` to update manually.`` |
| The project was set up by a newer kodi than the installed one | Refuses the upgrade, changes nothing, and exits 1 (`src/commands/upgrade.ts`, lines 222-229 and 332-336). | `kodi upgrade: this project was set up by kodi <project version>, newer than the installed <installed version>. Update kodi first (kodi update).` |
| An agent runs `kodi upgrade`, directly or through `rtk` | Claude Code refuses the command under the deny rule `kodi init` wrote (`src/commands/init.ts`, lines 167-171; ADR-0002). | Claude Code's permission refusal; kodi prints nothing. |

## 13. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Performance | The daily check gives up after 1.5 seconds and is never on the critical path (`src/update-check.ts`, line 55; `src/index.ts`, lines 40-44). |
| NFR-02 | Availability | `kodi update` waits up to 10 seconds for the registry (`src/update-check.ts`, line 57). |
| NFR-03 | Security | Agents are denied `kodi upgrade`, directly and through `rtk`, because it rewrites the configuration, the permission rules and the binary (ADR-0002). |
| NFR-04 | Compatibility | A project set up by a newer kodi is refused, so an older harness never replaces a newer one (`src/commands/upgrade.ts`, lines 206-229). |
| NFR-05 | Usability | `kodi update` and `kodi upgrade` state why they failed, and exit non-zero. |

## 14. Assumptions and Dependencies

### Assumptions

- The npm registry and the npm CLI are reachable when an update is wanted.
- The human, not an agent, runs `kodi upgrade`.
- The `kodi` on the PATH is the one `npm install -g` installs, so the re-run reaches the new binary.

### Dependencies

| Dependency | Owner |
|---|---|
| PRD-0003: setup, update and upgrade | kodi |
| ADR-0001: distributed as the `kodi-dev` npm package | kodi |
| ADR-0002: the CLI is the only path to the board and PRs | kodi |
| ADR-0007: no 1.x compatibility | kodi |
| Init baseline (FDD-0002) | kodi |
| kodi-dev.yaml configuration (FDD-0003) | kodi |
| npm registry and npm CLI | External |

## 15. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for update and upgrade
    Container_Boundary(upd, "Update and upgrade") {
        Component(entry, "Command entry", "src/index.ts", "Runs the daily check after each command")
        Component(check, "Update check", "src/update-check.ts", "Daily check and forced update")
        Component(update, "kodi update", "src/commands/update.ts", "Forced self-update")
        Component(upgrade, "kodi upgrade", "src/commands/upgrade.ts", "Self-update, version gate, reinstall")
        Component(move, "1.x move", "src/commands/upgrade.ts", "Archive folders, reset paths, drop packs")
        Component(boot, "Bootstrap", "src/bootstrap.ts", "Version notice")
    }
    Component_Ext(npm, "npm registry and CLI", "npm", "Publishes and installs kodi-dev")
    Component_Ext(init, "Init install", "src/commands/init.ts", "Baseline reinstall")
    Rel(entry, check, "Daily check")
    Rel(update, check, "Forced update")
    Rel(upgrade, check, "Forced update first")
    Rel(check, npm, "Looks up and installs")
    Rel(upgrade, move, "On a 1.x project")
    Rel(upgrade, init, "Reinstalls the baseline")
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
    F -- newer than installed --> H[Refused]
    F -- 1.x --> I[Move the 1.x folders into the archive folder, keep design and hld]
    I --> F2{kodiVersion recorded?}
    F -- missing --> G[kodi init again, current answers as defaults]
    F2 -- no --> G
    F2 -- yes --> J
    F -- 2.x --> J[Reinstall the baseline, record kodiVersion]
    G --> K
    J --> K[Recommend /kodi-discover after a 1.x move]
```

## 16. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
