---
id: ADR-0020
slug: sub-task-worktrees-squashed-into-the-ticket-branch
name: Sub task worktrees squashed into the ticket branch
artifact: adr
type: full
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2027-01-01 12:58 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2027-01-01 13:17 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0011
superseded_by:
---

# Sub task worktrees squashed into the ticket branch

## Skeleton

1. **Context and Problem Statement** — Parallel sub tasks cannot share one checkout safely.
2. **Decision Drivers** — Isolation, one branch per ticket, judged entry, clean history.
3. **Considered Options** — Squashed worktree, all commits, shared checkout, branch and PR.
4. **Decision Outcome** — One worktree per sub task, one squash commit each.
5. **Pros and Cons of the Options** — One block per option, same order.
6. **More Information** — HLD-0011, PRD-0015, PRD-0016, ADR-0009, ADR-0013, ADR-0019.
7. **Diagrams** — Ticket branch and sub task worktrees; path of one.
8. **Open Questions** — None.

## 1. Context and Problem Statement

- Owner's words, verbatim: "cada sub tarefa executa em seu próprio worktree e esse worktree é removido assim que ele retorna para a worktree ou branch do ticket principal" (HLD-0011).
- Today two engineers of one ticket share one checkout, and only when their sub tasks touch different files.
- kodi cuts one branch or worktree per ticket; it has no merge, no removal and no preparation of a new worktree, and `.env` is linked by hand.
- One ticket has one branch and one pull request (PRD-0016#FR-17).
- Git cannot hold a branch nested under `slice/<key>`.
- kodi finds the project root upward from the current directory, so a worktree cut from inside another would nest.
- The git steps of a ticket are a dry run unless `--yes` (ADR-0009).
- **Question to answer:** How do sub tasks built at the same time stay apart, and how does each one enter the ticket branch?

## 2. Decision Drivers

- Engineers working at once never touch each other's files.
- Nothing enters the ticket branch before the `judge` approves it.
- One ticket keeps one branch and one pull request.
- The history of the ticket branch shows one step per sub task.
- No stack is assumed when a worktree is prepared.

## 3. Considered Options

| # | Option | Summary |
|---|---|---|
| 1 | A worktree per sub task, one squash commit each | Each sub task has its own worktree and a temporary local branch, and enters the ticket branch as a single commit once approved. |
| 2 | A worktree per sub task, every commit kept | The same, but the temporary branch is merged with all its commits. |
| 3 | A shared checkout | All engineers work in the ticket's checkout. |
| 4 | A branch and a pull request per sub task | Each sub task is pushed and reviewed on the remote. |

## 4. Decision Outcome

- **Chosen option:** A worktree per sub task, one squash commit each
- **Justification:** It isolates engineers that work at once, gives the `judge` one clear point to check before the ticket branch changes, and keeps one branch and one pull request per ticket with a history of one commit per sub task.
- **Decision points:**
  - We will cut a worktree and a temporary local branch for each sub task, from the ticket branch as it stands when the sub task starts.
  - We will give the temporary branch a name of its own, never nested under `slice/<key>`, and never push it.
  - We will never place a sub task worktree inside another worktree.
  - We will prepare the worktree with the commands and linked files the project sets in `kodi-dev.yaml`; without that configuration, kodi only links `.env`.
  - We will merge a sub task only after the `judge` approves it, as one squash commit on the ticket branch.
  - We will have the session alone order the merges, in the ticket checkout.
  - We will resolve a conflict in the sub task's own worktree: its `engineer` brings the ticket branch in and resolves it, and the `judge` checks again.
  - We will remove the worktree and the temporary branch once the sub task is on the ticket branch.
  - We will fix what a final review blocks the same way: a new worktree that enters as one more commit.
  - We will reuse or remove the worktrees and temporary branches a crash left behind when the build resumes.
  - We will keep the git steps of a sub task a dry run unless `--yes` (ADR-0009).

### Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
| Engineers of one ticket work at once without touching each other's files. | positive |
| The ticket branch only ever holds sub tasks the `judge` approved, or the human accepted. | positive |
| The ticket branch reads as one commit per sub task, and a sub task can be reverted alone. | positive |
| The commits an engineer made along the way are lost after the merge. | negative |
| Each worktree costs disk space and preparation time. | negative |
| Two parallel sub tasks can still conflict when the second one is merged. | negative |
| The pull request still leaves from the ticket branch. | neutral |

### Confirmation

- Tests cut, prepare, merge and remove a sub task worktree, and find one new commit on the ticket branch and no branch or worktree left.
- Tests run from the ticket checkout and from a ticket worktree, and no sub task worktree is nested.
- Tests make two sub tasks conflict, and the ticket branch stays unchanged until the conflict is resolved.
- Without `--yes`, no worktree, branch or commit is created.

## 5. Pros and Cons of the Options

### A worktree per sub task, one squash commit each

| Argument | Type (good / neutral / bad) |
|---|---|
| Full isolation between engineers. | good |
| One commit per sub task, easy to read and to revert. | good |
| One point where the `judge` decides. | good |
| A worktree must be prepared for each sub task. | bad |
| Intermediate commits are not kept. | neutral |

### A worktree per sub task, every commit kept

| Argument | Type (good / neutral / bad) |
|---|---|
| Full isolation between engineers. | good |
| The whole history of each sub task is kept. | neutral |
| Attempts and returned work fill the ticket's history. | bad |

### A shared checkout

| Argument | Type (good / neutral / bad) |
|---|---|
| No worktree to prepare. | good |
| Engineers overwrite each other, and a check sees the unfinished work of the others. | bad |
| Nothing separates approved work from work in progress. | bad |

### A branch and a pull request per sub task

| Argument | Type (good / neutral / bad) |
|---|---|
| Each sub task is reviewed on the remote. | neutral |
| Breaks one ticket, one branch, one pull request. | bad |
| Each sub task waits on the remote and on a human before the next one starts. | bad |

## 6. More Information

| Reference | Type (related artifact / evidence / link) | Description |
|---|---|---|
| HLD-0011 | related artifact | The source of this decision. |
| PRD-0015 | related artifact | The parallel build that uses the worktrees. |
| PRD-0016 | related artifact | One ticket, one slice branch. |
| ADR-0009 | related artifact | Remote changes and the git steps of a ticket are a dry run unless `--yes`. |
| ADR-0013 | related artifact | The session spawns every agent, one level deep. |
| ADR-0019 | related artifact | Task memory, shared by every worktree of the ticket. |

- **Revisit when:** preparing worktrees costs more time than parallel work saves, or a ticket must be split over several pull requests.

## 7. Diagrams

### C4: Level Affected by the Decision

```mermaid
C4Container
    title Container diagram for sub task worktrees
    System_Boundary(kodi, "kodi") {
        Container(session, "Session", "/kodi-build", "Orders worktrees and merges, in the ticket checkout")
        Container(eng, "engineer", "Sub-agent", "Builds one sub task in its worktree")
        Container(judge, "judge", "Sub-agent", "Approves before the merge")
        Container(cli, "kodi CLI", "Node.js", "Cuts, prepares, merges and removes worktrees")
        ContainerDb(config, "kodi-dev.yaml", "YAML", "Commands and linked files of a new worktree")
    }
    System_Ext(git, "Git repository", "Ticket branch, temporary branches, worktrees")
    Rel(session, cli, "Calls")
    Rel(session, eng, "Spawns in a worktree")
    Rel(session, judge, "Asks to check")
    Rel(cli, config, "Reads")
    Rel(cli, git, "Cuts, merges, removes")
```

### Other Diagrams

```mermaid
flowchart LR
    A[Sub task ready] --> B[Worktree and temporary branch cut from the ticket branch]
    B --> C[Worktree prepared]
    C --> D[engineer builds]
    D --> E{judge}
    E -- returned --> D
    E -- approved --> F{Conflict?}
    F -- yes --> G[engineer brings the ticket branch in and resolves]
    G --> E
    F -- no --> H[One squash commit on the ticket branch]
    H --> I[Worktree and temporary branch removed]
```

## 8. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
