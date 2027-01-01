---
id: FDD-0021
slug: sub-task-worktrees-and-their-configuration
name: Sub task worktrees and their configuration
artifact: fdd
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2027-01-01 13:18 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2027-01-01 13:43 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0015
related_adrs:
  - ADR-0020
  - ADR-0009
  - ADR-0008
superseded_by:
---

# Sub task worktrees and their configuration

## Skeleton

1. **Overview** — Cut, prepare, merge and remove one worktree per sub task.
2. **Scope** — Worktree commands, configuration keys, scoped check base; not scheduling.
3. **References** — PRD-0015, ADR-0020, ADR-0009, ADR-0008, neighbouring FDDs.
4. **Actors** — Session, engineer, judge, maintainer, git.
5. **Functional Requirements** — Add, prepare, merge, remove, list, configure, check.
6. **Functional Decomposition** — One function per command, plus configuration and guards.
7. **Process Flows** — Cut, merge, conflict, final review fix, resume.
8. **Interfaces with Other Modules** — Git, configuration, ticket model, gate, build.
9. **Business Rules** — Names, places, what each command needs and keeps.
10. **Data Requirements** — Configuration keys, work references, listing, commit trailer.
11. **User Interface** — Terminal output only; no screen.
12. **Error Handling** — Every refusal, and what stays untouched.
13. **Non-Functional Requirements** — Dry run, no stack assumed, nothing lost.
14. **Assumptions and Dependencies** — Versioned configuration; git; neighbouring modules.
15. **Diagrams** — Components, and the life of a worktree.
16. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | `kodi tickets worktree`, the command that cuts, prepares, merges, lists and removes the worktree and temporary branch of each sub task, and the `kodi-dev.yaml` keys that configure them and the number of engineers. |
| Purpose | Details PRD-0015 FR-10 to FR-16, and the configuration of FR-03, to the level of commands, names, keys, refusals and recovery. |

## 2. Scope

### In Scope

- `kodi tickets worktree add`, `merge`, `remove` and `list`.
- The names and places of temporary branches and worktrees.
- The preparation of a new worktree, a sub task's or the ticket's own: linked files and commands.
- The `kodi-dev.yaml` keys `engineers`, `worktreeLinks` and `worktreeCommands`.
- What `kodi gate --scoped` measures against inside a sub task worktree.
- The worktree of a final review fix, and of an old ticket with no sub task.
- What a crash, a conflict and a failed preparation leave, and how each is recovered.

### Out of Scope

- When a sub task starts, who judges it, returns and the final review: FDD-0019 holds them.
- Sub task dependencies, readiness and status: FDD-0022 holds them.
- The ticket branch `slice/<key>`, and when `start` cuts the ticket's own worktree: FDD-0022 holds them.
- Task memory: FDD-0020 holds it.
- How a scoped check picks and runs its tests, and the queue: FDD-0007 holds them.
- The other `kodi-dev.yaml` fields: FDD-0003 holds them.

## 3. References

| Reference | Description |
|---|---|
| HLD-0011 | The parallel build this module belongs to. |
| PRD-0015 | FR-03, FR-10 to FR-16, FR-28, NFR-02, NFR-07, NFR-09, NFR-10. |
| ADR-0020 | Sub task worktrees squashed into the ticket branch. |
| ADR-0009 | The git steps of a ticket are a dry run unless `--yes`. |
| ADR-0008 | On `local`, the status lives in the versioned ticket file. |
| FDD-0003 | The `kodi-dev.yaml` fields this FDD adds to, `worktreesDir` among them. |
| FDD-0007 | The scoped check and its queue. |
| FDD-0019 | The build that calls these commands. |
| FDD-0022 | The ticket branch, the sub task table and readiness. |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Session | system | The only caller of `add`, `merge` and `remove`, from the ticket checkout. |
| `engineer` | system | Works and commits inside one sub task worktree; resolves its conflicts there. |
| `judge` | system | Names the commit it approved, which is the one that is merged. |
| Maintainer of a project | user | Sets the configuration keys by editing `.claude/kodi-dev.yaml`. |
| git | system | Holds the worktrees, the temporary branches and the squash commits. |

## 5. Functional Requirements

| ID | Requirement | Source |
|---|---|---|
| FR-01 | `kodi tickets worktree add <key> <ref> --yes` cuts a temporary branch from the tip of `slice/<key>` and a worktree on it, prepares the worktree, and prints its absolute path and branch. | PRD-0015#FR-10 |
| FR-02 | `<ref>` names the piece of work: `ST-NN` for a sub task, `FIX-NN` for a final review fix, `WHOLE` for an old ticket with no sub task. | PRD-0015#FR-05, PRD-0015#FR-10, PRD-0015#FR-26 |
| FR-03 | `add` refuses a sub task whose dependencies are not settled. | PRD-0015#FR-04 |
| FR-04 | Preparation links each path of `worktreeLinks` from the main checkout, then runs each command of `worktreeCommands` in order; with neither key set, only `.env` is linked. | PRD-0015#FR-11 |
| FR-05 | When a link or a command fails, `add` stops there, prints which one and its output, and exits 1; the worktree stays, marked as not prepared. | PRD-0015#FR-12 |
| FR-06 | `add` on a piece of work that already has a worktree or a temporary branch reuses it: it restores a missing folder and prepares again only when preparation never finished. | PRD-0015#FR-16 |
| FR-07 | `kodi tickets worktree merge <key> <ref> --commit <sha> --yes` puts the work on the ticket branch as one squash commit; `<sha>` is the commit the `judge` approved or the human accepted, and must be the tip of the temporary branch. | PRD-0015#FR-13 |
| FR-08 | After the commit, `merge` removes the worktree and the temporary branch. | PRD-0015#FR-14 |
| FR-09 | On a conflict, `merge` changes nothing in the ticket checkout, lists the files in conflict and exits 1. | PRD-0015#FR-15 |
| FR-10 | `merge` repeated on work already on the ticket branch makes no second commit: it only removes what is left. | PRD-0015#FR-16, PRD-0015#NFR-02 |
| FR-11 | `kodi tickets worktree remove <key> <ref> --yes` removes a worktree and its temporary branch; it refuses while they hold work that is not on the ticket branch, unless `--discard`. | PRD-0015#FR-16 |
| FR-12 | `kodi tickets worktree list <key>` shows each piece of work that has a worktree, a temporary branch or a commit on the ticket branch, with its state; `--json` prints the same as JSON. | PRD-0015#FR-16 |
| FR-13 | `engineers` in `kodi-dev.yaml` sets how many engineers work at once, 3 when it is absent. | PRD-0015#FR-02, PRD-0015#FR-03 |
| FR-14 | In a sub task worktree, `kodi gate --scoped` measures what changed against `slice/<key>`; everywhere else it measures as FDD-0007 states. | PRD-0015#NFR-07 |
| FR-15 | In a sub task worktree, every `kodi tickets` command that writes is refused. | PRD-0015#FR-28 |
| FR-16 | Without `--yes`, `add`, `merge` and `remove` print what they would do and change nothing. | PRD-0015#NFR-10 |
| FR-17 | The three keys are set by hand and never prompted; a re-run of `kodi init` and `kodi upgrade` keep them. | PRD-0015#FR-03, PRD-0015#FR-11 |
| FR-18 | `kodi tickets start --worktree` prepares the ticket's own worktree with the same links and commands, before the ticket moves (FDD-0022). | PRD-0015#FR-11 |

## 6. Functional Decomposition

| Function | Description | Related requirements |
|---|---|---|
| Cut | Creates or reuses the temporary branch and the worktree. | FR-01, FR-02, FR-03, FR-06 |
| Prepare | Links files and runs commands; marks the worktree as prepared; serves `add` and `start --worktree`. | FR-04, FR-05, FR-18 |
| Merge | Checks the commit, looks for conflicts apart, makes the squash commit, removes. | FR-07, FR-08, FR-09, FR-10 |
| Remove | Removes leftovers, and refuses to lose work. | FR-11 |
| List | Tells the state of each piece of work, for a build that resumes. | FR-12 |
| Configuration | Reads and validates the three keys. | FR-13, FR-17 |
| Check base | Gives the scoped check the ticket branch as its base. | FR-14 |
| Guards | Refuses ticket writes from a sub task worktree; dry run without `--yes`. | FR-15, FR-16 |

## 7. Process Flows

### Cut and prepare a sub task worktree

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Session | Runs `kodi tickets worktree add TASK-0012 ST-02 --yes` in the ticket checkout. | The CLI checks the checkout, the ticket, the reference and its dependencies. |
| 2 | CLI | Creates `subtask/task-0012-st-02` from the tip of `slice/task-0012`. | A local branch, never pushed. |
| 3 | CLI | Adds the worktree `<main root>/<worktreesDir>/subtask-task-0012-st-02`. | A worktree beside the others, never inside one of them. |
| 4 | CLI | Links each path of `worktreeLinks`. | Each link points to the file of the main checkout. |
| 5 | CLI | Runs each command of `worktreeCommands` at the project root inside the worktree. | The output is shown; the first that fails stops the preparation. |
| 6 | CLI | Marks the worktree as prepared. | Prints its path and branch; the session can hand it to an `engineer`. |

### Merge an approved sub task

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Session | Runs `kodi tickets worktree merge TASK-0012 ST-02 --commit <sha> --yes` in the ticket checkout. | The CLI checks that the tip is `<sha>` and that nothing is left uncommitted. |
| 2 | CLI | Tries the merge apart from the checkout. | A conflict ends here, with the ticket checkout unchanged. |
| 3 | CLI | Makes one commit on `slice/<key>` with everything the sub task changed. | The message names the sub task and carries the trailer of BR-12. |
| 4 | CLI | Removes the worktree and the temporary branch. | Nothing of the sub task is left but its commit. |
| 5 | Session | Marks the sub task `done` (FDD-0022). | The sub tasks that depend on it can become ready. |

### Resolve a conflict

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | CLI | Refuses the merge and lists the files in conflict. | The session wakes the sub task's own `engineer` (FDD-0019). |
| 2 | `engineer` | Runs `git merge slice/<key>` in its worktree, resolves, checks and commits. | The temporary branch holds the ticket branch and a new tip. |
| 3 | `judge` | Checks the sub task again. | A new approved commit. |
| 4 | Session | Runs `merge` again with that commit. | One squash commit enters the ticket branch. |

### Fix what the final review blocked

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Session | Runs `kodi tickets worktree add TASK-0012 FIX-01 --yes`. | A worktree cut from the ticket branch, which now holds every sub task. |
| 2 | `engineer` | Fixes and commits there. | A new tip. |
| 3 | Session | Runs `merge` with the tip the `engineer` handed back. | One more commit; a fresh `judge` reviews the ticket (FDD-0019). |

### Recover after a crash

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Session | Runs `kodi tickets worktree list <key>`. | The state of each piece of work. |
| 2 | Session | On `merged`: runs `merge` again when something is left, then marks the sub task `done`. | No second commit; leftovers removed. |
| 3 | Session | On `open`, `unprepared` or `detached`: runs `add` again. | The worktree is reused with its work, restored or prepared again. |
| 4 | Session | On a sub task `in progress` that the list does not show: runs `add`. | A new worktree; the sub task starts again. |

## 8. Interfaces with Other Modules

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| Build orchestration (FDD-0019) | provides | The worktree to work in, the merge, the conflict, the state after a crash |
| Ticket lifecycle (FDD-0022) | consumes | The ticket, its sub tasks, which dependencies are settled, the branch `slice/<key>` |
| Project configuration (FDD-0003) | consumes | `worktreesDir` and the three keys of this FDD |
| Ticket lifecycle (FDD-0022) | provides | The preparation of the ticket's own worktree |
| Scoped check (FDD-0007) | provides | The ticket branch as the base to measure against |
| git | consumes | Branches, worktrees, squash commits |

## 9. Business Rules

| ID | Rule |
|---|---|
| BR-01 | The temporary branch is `subtask/<key>-<ref>`, all in lower case: `subtask/task-0012-st-02`, `subtask/task-0012-fix-01`, `subtask/task-0012-whole`. It is never nested under `slice/<key>`, which git cannot hold. |
| BR-02 | The worktree folder is `<worktreesDir>/subtask-<key>-<ref>`, in lower case, relative to the project root of the main checkout, whatever checkout the command runs in; so it is never inside the worktree of a ticket or of another sub task. |
| BR-03 | When the project root is a folder inside the repository, the same folder is the project root inside the worktree. |
| BR-04 | `add`, `merge` and `remove` run only where `slice/<key>` is checked out; `list` runs anywhere in the repository. |
| BR-05 | `add` needs a ticket in `In progress`, or in `To review` when the human sent it back with an open sub task. |
| BR-06 | `WHOLE` is accepted only for a ticket with no sub task; `FIX-NN` only when every sub task is settled. The fixes of a ticket are numbered from the last one on the ticket branch. |
| BR-07 | A key that is absent takes its default on its own: setting `worktreeCommands` alone still links `.env`; an empty `worktreeLinks` links nothing. |
| BR-08 | The default `.env` is skipped when the main checkout has none; a path the project listed itself and that does not exist fails the preparation. |
| BR-09 | A path that already exists in the worktree is never replaced by a link. |
| BR-10 | A linked path never enters the ticket branch: it does not count as uncommitted work, and a merge whose commits contain it is refused. |
| BR-11 | A merge needs every change of the sub task committed, and no uncommitted change in the ticket checkout other than the ticket file itself, which `merge` leaves as it is and out of the commit. |
| BR-12 | The squash commit's subject is `<key> <ref>: <sub task text>`, and its trailer `Kodi-Subtask: <key>/<ref> <sha>` names the merged commit; the trailer is how a later run knows the work is on the ticket branch. |
| BR-13 | A sub task whose commits change the ticket file is refused at the merge: only the session writes it, in the ticket checkout. |
| BR-14 | When the ticket branch moved since the `judge` checked but there is no conflict, the merge goes on; the final review covers the whole. |
| BR-15 | If the commit fails, for example on a commit hook of the project, the ticket checkout goes back to what it was, its ticket file included. |
| BR-16 | If the removal after the commit fails, the commit stands and the CLI says what is left. |
| BR-17 | `--discard` deletes work for good, so the session uses it only on the human's word. |
| BR-18 | A temporary branch is never pushed. |
| BR-19 | The mark that a worktree is prepared is kept in git's own folder for that worktree, and goes with it. |
| BR-20 | The ticket's own worktree is prepared by the rules of a sub task's (BR-03, BR-07 to BR-09, BR-19); a ticket started in place, without `--worktree`, is not prepared. |
| BR-21 | A linked path in the ticket's own worktree does not count as an uncommitted change at a merge. |

## 10. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| kodi-dev.yaml | `engineers` | integer | no | 1 or more; default 3. |
| kodi-dev.yaml | `worktreeLinks` | list of strings | no | Files or folders, relative to the project root, never outside it; default `[.env]`. |
| kodi-dev.yaml | `worktreeCommands` | list of strings | no | Commands, none empty, run in order by the shell; default none. |
| Piece of work | `<ref>` | string | yes | `ST-NN` in the ticket's table, `FIX-NN`, or `WHOLE`. |
| `merge` | `--commit` | string | yes | The full or short ID of the tip of the temporary branch. |
| `remove` | `--discard` | flag | no | Accepts losing work that is not on the ticket branch. |
| `add`, `merge`, `remove` | `--yes` | flag | no | Without it, a dry run. |
| Listing | `ref` | string | yes | As `<ref>`. |
| Listing | `state` | enum | yes | `unprepared`: cut, preparation not finished; `open`: prepared, not on the ticket branch; `detached`: a temporary branch with no folder; `merged`: on the ticket branch. |
| Listing | `branch` | string | no | The temporary branch, when it still exists. |
| Listing | `path` | string | no | The absolute path of the worktree, when it still exists. |
| Listing | `tip` | string | no | The last commit of the temporary branch. |
| Listing | `uncommitted` | boolean | no | Whether the worktree has work not committed. |
| Squash commit | `Kodi-Subtask` trailer | string | yes | `<key>/<ref> <sha>`. |

- Example: two engineers, two linked files and one command.

```yaml
engineers: 2
worktreeLinks:
  - .env
  - config/local.json
worktreeCommands:
  - npm ci
```

## 11. User Interface

| Screen | Element | Behavior |
|---|---|---|
| Terminal | `worktree add` | Prints each link and command as it runs, then the path and the branch. |
| Terminal | `worktree merge` | Prints the new commit and what was removed, or the files in conflict. |
| Terminal | `worktree list` | One line per piece of work: reference, state, branch, path. |

### Design References

| Reference | Link |
|---|---|
| None | N/A: a CLI with no mockup. |

## 12. Error Handling

| Condition | System response | Message |
|---|---|---|
| Any refusal | Prints the reason on stderr and exits 1. | The reason, as in the rows below. |
| `slice/<key>` is not checked out here | Refuses `add`, `merge` and `remove`. | `run this in the checkout of slice/<key>: <path>`, or `slice/<key> does not exist: start <key> first` |
| The ticket is `Pending` or `Done` | Refuses `add`. | `<key> is <status>: a sub task worktree needs a started ticket` |
| The reference is unknown | Refuses. | `<key> has no sub task <ref>` |
| `WHOLE` on a ticket with sub tasks | Refuses `add`. | `<key> has sub tasks: name one of them` |
| `FIX-NN` with a sub task not settled | Refuses `add`. | `<key> still has open sub tasks: <ST-NN> (<status>)` |
| A dependency is not settled | Refuses `add`. | `<ST-NN> cannot start: it depends on <ST-NN> (<status>), and each must be done first` |
| The work is already on the ticket branch | Refuses `add`. | `<ref> is already on slice/<key> (<sha>)` |
| The folder exists and is not this worktree | Refuses `add`; touches nothing in it. | `<path> exists and is not the worktree of <ref>: move it away` |
| A listed path does not exist | Stops the preparation; keeps the worktree as `unprepared`. | `cannot prepare <ref>: worktreeLinks names <path>, which does not exist in <main root>` |
| A command fails | Stops the preparation; keeps the worktree as `unprepared`. | `cannot prepare <ref>: "<command>" exited <code>`, after its output |
| The same failures in the ticket's own worktree | `start` stops and the ticket is not moved (FDD-0022). | The two messages above, with `<key>` in place of `<ref>` |
| A configuration key is not valid | Refuses the command that needs it. | `kodi-dev.yaml: engineers must be a whole number, 1 or more`, or `kodi-dev.yaml: worktreeLinks: <path> is outside the project` |
| There is no worktree or branch to merge | Refuses `merge`. | `<ref> has nothing to merge` |
| The worktree has uncommitted work | Refuses `merge`. | `<ref> has uncommitted changes in <path>: commit them and have them checked` |
| The tip is not `--commit` | Refuses `merge`. | `<ref> moved after it was approved: <sha> was approved, <sha> is the tip` |
| The ticket checkout has other uncommitted changes | Refuses `merge`. | `slice/<key> has uncommitted changes: <files>` |
| The commits change the ticket file | Refuses `merge`. | `<ref> changes the ticket file: only the session writes it` |
| The commits contain a linked path | Refuses `merge`. | `<ref> commits <path>, which is linked into the worktree: take it out` |
| A conflict | Refuses `merge`; the ticket checkout is unchanged. | `<ref> conflicts with slice/<key>:` then one file per line |
| The commit fails | Puts the ticket checkout back. | `<ref> was not merged: <reason>` |
| The removal after the commit fails | Keeps the commit; exits 0. | `<ref> is on slice/<key>, but <path> could not be removed: <reason>` |
| `remove` with work not on the ticket branch | Refuses. | `<ref> has work that is not on slice/<key>: merge it, or pass --discard to lose it` |
| A `kodi tickets` write in a sub task worktree | Refuses. | `this is a sub task worktree: only the session writes the ticket, in the checkout of slice/<key>` |
| The ticket branch is missing when a scoped check runs | Refuses the check. | `slice/<key> does not exist: nothing to measure <branch> against` |

## 13. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Safety | Without `--yes`, no branch, worktree or commit is created or removed (ADR-0009). |
| NFR-02 | Reliability | Every command can be run again after a crash at any step, with the same end result. |
| NFR-03 | Integrity | No command loses work that is not on the ticket branch unless `--discard` is given. |
| NFR-04 | Portability | kodi runs no install or build command of its own in a new worktree: only what the project configured. |
| NFR-05 | Performance | The scoped check of a sub task never includes what was already merged; checks stay in the one queue of the repository. |
| NFR-06 | Security | A linked file such as `.env` never reaches a commit of the ticket branch. |

## 14. Assumptions and Dependencies

### Assumptions

- `.claude/kodi-dev.yaml` is versioned, so every worktree has its own project root.
- `worktreesDir` is ignored by git, or the project accepts seeing it as untracked.
- The commands of `worktreeCommands` can run at the same time in different worktrees.

### Dependencies

| Dependency | Owner |
|---|---|
| PRD-0015: parallel sub task builds | kodi |
| ADR-0020, ADR-0009, ADR-0008 | kodi |
| FDD-0003: kodi-dev.yaml configuration | kodi |
| FDD-0007: the scoped check and its queue | kodi |
| FDD-0022: ticket lifecycle, slice branches and listings | kodi |
| git | External |

## 15. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for sub task worktrees
    Container_Boundary(cli, "kodi CLI") {
        Component(cmd, "Worktree command", "kodi tickets worktree", "add, merge, remove, list")
        Component(prep, "Preparation", "TypeScript", "Links files and runs commands")
        Component(gitc, "Git steps", "src/git.ts", "Branches, worktrees, squash commits")
        Component(config, "Configuration", "src/config.ts", "engineers, worktreeLinks, worktreeCommands")
        Component(gate, "Scoped check", "src/gate.ts", "Measures against the ticket branch")
        Component(model, "Ticket model", "src/providers/base.ts", "Sub tasks and their dependencies")
    }
    System_Ext(git, "Git repository", "Ticket branch, temporary branches, worktrees")
    Rel(cmd, model, "Checks the sub task")
    Rel(cmd, gitc, "Cuts, merges, removes")
    Rel(cmd, prep, "Prepares a new worktree")
    Rel(prep, config, "Reads links and commands")
    Rel(gitc, git, "Runs")
    Rel(gate, gitc, "Asks for the base")
```

### Other Diagrams

```mermaid
stateDiagram-v2
    [*] --> unprepared: add cuts branch and worktree
    unprepared --> open: links and commands succeed
    unprepared --> unprepared: a link or a command fails, add runs again
    open --> open: conflict, engineer brings the ticket branch in
    open --> detached: folder lost
    detached --> unprepared: add restores the folder
    open --> merged: merge, one squash commit
    merged --> [*]: worktree and branch removed
    open --> [*]: remove --discard, on the human's word
```

## 16. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
