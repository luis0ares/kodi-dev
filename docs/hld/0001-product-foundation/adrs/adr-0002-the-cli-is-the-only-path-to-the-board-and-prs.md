---
id: ADR-0002
slug: the-cli-is-the-only-path-to-the-board-and-prs
name: The CLI is the only path to the board and PRs
artifact: adr
type: full
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 19:22 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0001
superseded_by:
---

# The CLI is the only path to the board and PRs

## Skeleton

1. **Context and Problem Statement** — Board and PR mutations; raw commands denied to agents.
2. **Decision Drivers** — One validating layer; template-checked PRs; setup stays human.
3. **Considered Options** — CLI as sole proxy, or agents call tools directly.
4. **Decision Outcome** — CLI as sole proxy, written into permissions by init.
5. **Pros and Cons of the Options** — Validation guaranteed versus bypassable by any agent.
6. **More Information** — Code that enforces it; related decisions.
7. **Diagrams** — Agents reach board and PR host only through kodi.
8. **Open Questions** — None.

## 1. Context and Problem Statement

- kodi runs inside a Claude Code session: the human drives the phases, the agents do the work, and the CLI proxies the ticket board and pull requests.
- Every board and PR mutation proxies `az`. It is dry-run unless `--yes` is passed (`src/providers/index.ts`); that default is a decision of its own.
- The provider is read from `.claude/kodi-dev.yaml`. The supported providers are `local` and `azure`; any other is refused (`src/config.ts`, lines 177-192).
- Every PR follows a strict template validated in code: summary, type of change, included changes, related issues or work items, testing, and a checklist. Every section is always rendered; only notes is optional. Bodies are portable and capped so no provider truncates them (`src/templates/pr.ts`).
- `kodi init` writes permissions into the project's `settings.json` (`src/commands/init.ts`, lines 142-185).
- Those permissions deny `az repos pr` and `az boards`, directly and through `rtk`.
- They deny `kodi init` and `kodi upgrade`, directly and through `rtk`.
- They allow `kodi:*` and `rtk kodi:*`. Deny rules override allow, so every other kodi command runs without a prompt.
- **Question to answer:** How do agents reach the ticket board and pull requests?

## 2. Decision Drivers

- Every board and PR mutation goes through one validating layer, which proxies `az` with a validated template (`src/commands/init.ts`, lines 157-161).
- Every PR body follows the template validated in code (`src/templates/pr.ts`).
- The `rtk` proxy cannot slip a board or PR mutation past a direct deny (`src/commands/init.ts`, lines 142-146).
- An agent cannot re-run `kodi init` or `kodi upgrade`: both rewrite the permissions config, and `kodi upgrade` also rewrites the binary (`src/commands/init.ts`, lines 162-170).

## 3. Considered Options

| # | Option | Summary |
|---|---|---|
| 1 | The CLI as the sole proxy | Agents run `kodi` for every board and PR operation; the raw board and PR commands are denied to them. |
| 2 | Agents call the board and PR tools directly | Agents run `az` or `gh` themselves to read and write tickets and open PRs. |

## 4. Decision Outcome

- **Chosen option:** The CLI as the sole proxy
- **Justification:** Only this option sends every board and PR mutation through the validating layer and the PR template, and it keeps the one-time setup out of an agent's reach.

### Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
| Every board and PR mutation passes through the CLI's validation and its dry-run default. | positive |
| Every PR an agent opens follows the template validated in code. | positive |
| Every kodi command except `kodi init` and `kodi upgrade` runs without a permission prompt. | neutral |
| `gh` is not denied: kodi does not drive a GitHub board, and the earlier `gh pr`, `gh issue` and `gh project` deny rules are dropped on re-init (`src/commands/init.ts`, lines 172-176). | neutral |

### Confirmation

- `kodi init` writes the deny list and the allow list into the project's `settings.json` (`src/commands/init.ts`, `PERMISSION_DENY` and `PERMISSION_ALLOW`, lines 167-185).

## 5. Pros and Cons of the Options

### The CLI as the sole proxy

| Argument | Type (good / neutral / bad) |
|---|---|
| Every mutation goes through one validating layer. | good |
| Every PR body follows the template validated in code. | good |
| A board or PR operation needs a kodi command for it. | neutral |

### Agents call the board and PR tools directly

| Argument | Type (good / neutral / bad) |
|---|---|
| A mutation can bypass the validating layer. | bad |
| A PR body can skip the template. | bad |

## 6. More Information

| Reference | Type (related artifact / evidence / link) | Description |
|---|---|---|
| HLD-0001 | related artifact | The CLI is the only path to the board and pull requests (Key Decisions, Risks). |
| ADR-0003 | related artifact | Only a human approves; the human-only steps run through the same CLI. |
| `src/commands/init.ts`, lines 142-185 | evidence | The deny and allow lists `kodi init` writes. |
| `src/providers/index.ts` | evidence | Remote mutations are dry-run unless `--yes`. |
| `src/config.ts`, lines 177-192 | evidence | Providers other than `local` and `azure` are refused. |
| `src/templates/pr.ts` | evidence | The PR template, validated in code, and the body cap. |

- **Revisit when:** 

## 7. Diagrams

### C4: Level Affected by the Decision

```mermaid
C4Container
    title Container diagram for kodi.dev: the path to the board and pull requests
    Person(human, "Human", "Drives the phases")
    System_Boundary(kodi, "kodi.dev") {
        Container(harness, "Agent harness", "SessionStart bootstrap, skills, sub-agents", "Runs the phases in the session")
        Container(cli, "kodi CLI", "npm package kodi-dev", "Validates and proxies board and PR operations")
    }
    System_Ext(board, "Ticket board", "Provider local or azure")
    System_Ext(prhost, "Pull request host", "Azure DevOps")
    Rel(human, harness, "Runs commands")
    Rel(harness, cli, "Calls kodi; raw az repos pr and az boards denied")
    Rel(cli, board, "Proxies the board; remote mutations dry-run unless --yes")
    Rel(cli, prhost, "Proxies az repos pr with the validated template")
```

## 8. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
