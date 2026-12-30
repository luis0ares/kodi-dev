---
id: ADR-0009
slug: remote-mutations-are-dry-run-unless-yes
name: Remote mutations are dry-run unless --yes
artifact: adr
type: lightweight
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 20:46 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0004
superseded_by:
---

# Remote mutations are dry-run unless --yes

## Skeleton

1. **Context** — Board and PR mutations proxy `az`; mutating commands take `--yes`.
2. **Decision** — Remote mutations and slice git steps dry-run without `--yes`.
3. **Consequences** — Mistaken calls change nothing; every real mutation needs `--yes`.
4. **Diagrams** — What a mutating command does with and without `--yes`.
5. **Open Questions** — None.

## 1. Context

- Every board and pull request mutation proxies `az`; the provider is read from `.claude/kodi-dev.yaml` (`src/providers/index.ts`).
- Every mutating ticket command takes `--yes`: `create`, `amend`, `deps --add`, `start`, `subtask add`, `subtask set`, `subtask promote`, `hand-off` and `set-status` (`src/commands/tickets.ts`).
- Without `--yes`, the `azure` provider runs as a dry run (`src/providers/index.ts`, `dryRun: !opts.yes`).
- The git steps of `kodi tickets start`, the branch, the worktree and the push, follow the same rule (`src/commands/tickets.ts`, line 265).
- The `kodi pr` commands take `--yes` the same way (`src/commands/pr.ts`); the rest of their behaviour belongs to the "Pull requests" HLD.
- The CLI is the only path to the board and PRs (ADR-0002).

## 2. Decision

- We will make every remote mutation, on the board or on a pull request, a dry run unless `--yes` is passed.
- We will apply the same rule to the git steps of `kodi tickets start`: the slice branch, the worktree and the push.
- We will read the provider from `.claude/kodi-dev.yaml`, so the same command reaches the board the project is set to.

## 3. Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
| A mistaken call changes nothing on the board, on a pull request or on a branch. | positive |
| A dry run shows what the command would do before anything changes. | positive |
| Every real remote mutation needs `--yes` on the command line. | neutral |

## 4. Diagrams

### Other Diagrams

```mermaid
flowchart LR
    C[Mutating kodi tickets or kodi pr command] --> Y{--yes?}
    Y -- no --> D[Dry run: nothing changes on the board, the PR or the branch]
    Y -- yes --> R[Run through az, and git for start]
```

## 5. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
