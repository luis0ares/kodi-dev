---
id: HLD-0006
slug: pull-requests
name: Pull requests
artifact: hld
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 21:16 (UTC-03:00)
open_questions: 0
---

# Pull requests

## Skeleton

1. **Overview** — `kodi pr`: validated template, work-item links, hand-off together.
2. **Background and Problem** — As built: template, commands, work-item linking, head branch, hand-off.
3. **Goals and Non-Goals** — Complete bodies, linked work items, PR carries hand-off; tickets out.
4. **Proposed Solution** — Template, create, edit, list, abandon, linking, branch check, hand-off.
5. **High-Level Architecture** — PR command and PR template; both existing.
6. **External Dependencies and Integrations** — Azure DevOps Repos, the `az` CLI, git, ticket providers.
7. **Key Decisions** — No new ADR; rests on ADR-0002, ADR-0003, ADR-0008, ADR-0009.
8. **Non-Functional Considerations** — Portable capped bodies; dry run unless `--yes`; clear refusals.
9. **Assumptions and Constraints** — `az` logged in; head branch pushed; sub tasks closed.
10. **Risks** — Unpushed branch, truncated body, orphan PR, half-done ticket.
11. **Derived Artifacts** — One PRD, one FDD.
12. **Diagrams** — Context, containers, and the `pr create` flow.
13. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The `kodi pr` commands: `create`, `edit`, `list` and `abandon`, every body rendered from a strict template validated in code, work items linked from `--issue`, and the ticket hand-off a pull request carries. |
| For whom | The agents that open a pull request at the end of a slice, and the human who reviews it. |
| Why | The CLI is the only thing that opens a pull request (ADR-0002); a pull request and its hand-off always go together, so no ticket reaches `To review` without one, and no pull request opens over a ticket with open work. |

## 2. Background and Problem

- This HLD details the capability "Pull requests" of HLD-0001: "The CLI opens pull requests; no agent does."
- Built: every pull request follows a strict template validated in code: summary, type of change, included changes as features, fixes and improvements, related issues and work items, testing (`unit`, `integration`, `e2e`, `manual`, `na`), and a checklist (`src/templates/pr.ts`, lines 4-69).
- Built: every section is always rendered and only notes is optional, so a created pull request never collapses to a bare summary (`src/templates/pr.ts`, lines 8-14 and 151).
- Built: bodies are portable and capped, so no provider truncates them; a body over the cap is refused before anything is sent (`src/templates/pr.ts`, lines 87-100; `src/commands/pr.ts`, line 425).
- Built: a draft that breaks the template is refused section by section, before anything is rendered (`src/commands/pr.ts`, lines 50-65).
- Built: `kodi pr create --source <branch>` opens a pull request from a draft given as `-t`, `-s` and the other template fields; `--ticket` names each ticket it hands off, `--link` each ticket that records the pull request and stays where it is, and `--without-ticket` marks a pull request that hands off nothing (`src/commands/pr.ts`, lines 381-448).
- Built: the target branch is `prTarget`, chosen at `kodi init`, unless overridden for one pull request; the repository is `repository` (`src/commands/pr.ts`, lines 409-417). Both fields are in FDD-0003.
- Built: `kodi pr edit <id>` re-renders the whole body from a fresh draft, so a ticket joins an open pull request without the pull request being recreated; its `--ticket` and `--link` work as those of `create` (`src/commands/pr.ts`, lines 450-502).
- Built: `kodi pr list` shows id, state, source branch, base branch and title; the base branch is the only way to confirm through kodi what a pull request targets when `prTarget` was overridden; `--json` gives the same rows machine-readably, as the `tickets` commands do (`src/commands/pr.ts`, lines 279-342 and 504-515).
- Built: `kodi pr abandon <id>` abandons a pull request (`src/commands/pr.ts`, lines 517-524).
- Built: `--issue` links a work item when it reads `123`, `#123` or `AB#123`, through `az repos pr create --work-items`; anything else stays plain text in the body (`src/commands/pr.ts`, lines 104-156).
- Built: `az repos pr update` cannot link work items, so `pr edit` reads the work items the pull request already links and links each newly referenced one by its own call (`src/commands/pr.ts`, lines 176-195 and 480-485).
- Built: a pull request's head branch has to exist on the remote; `pr create` checks it before anything is rendered and, when it is missing, refuses with the exact push command instead of the provider's unknown-ref error (`src/commands/pr.ts`, lines 83-102 and 418-420).
- Built: a pull request and its hand-off always go together, so `pr create` does both: once the pull request exists, each ticket it hands off records it and moves to `To review` (`src/commands/pr.ts`, lines 255-277 and 439-447).
- Built: the tickets a pull request hands off are those of `--ticket`, else the key a `slice/<key>` source branch carries; a pull request that names no ticket is refused unless `--without-ticket`, and `--ticket` with `--without-ticket` is refused as a contradiction (`src/commands/pr.ts`, lines 204-221).
- Built: a ticket with a sub task still open stops the pull request before it opens (`src/commands/pr.ts`, lines 233-253 and 421-422).
- Built: on the `azure` provider, `kodi pr create` is the ticket's close, where `kodi tickets hand-off` is the close on `local`, as HLD-0004 states.
- Built: the pull request is recorded on the ticket as `azure.pr` in its front matter, as FDD-0005 details for `tickets link-pr` and `hand-off --pr`; the work-item link itself comes from `--issue` on `kodi pr create`.
- Built: every pull request mutation proxies `az` and is a dry run unless `--yes`, as ADR-0009 decides (`src/commands/pr.ts`, lines 403, 430, 468, 484 and 520-523).

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | Every pull request body follows the template validated in code, with every section rendered and only notes optional. |
| G-02 | No pull request body is truncated by a provider. |
| G-03 | A referenced work item is linked to the pull request, on `create` and on `edit`. |
| G-04 | A pull request and its hand-off always go together: each ticket it hands off records it and moves to `To review`. |
| G-05 | No pull request opens over a ticket with an open sub task, or without a ticket unless `--without-ticket` says so. |
| G-06 | A missing head branch is refused with the exact command that fixes it. |
| G-07 | What a pull request targets can be confirmed through kodi. |

### Non-Goals

- The ticket transitions, `tickets link-pr`, `tickets hand-off --pr` and the hand-off rules are out: they belong to HLD-0004 and FDD-0005.
- The `prTarget` and `repository` fields are out: they are in FDD-0003.
- The Azure Boards mirroring of a ticket is out: it is in FDD-0006.
- Cutting and pushing the slice branch is out: `kodi tickets start --push` belongs to HLD-0004.
- Moving a ticket to `Done` is out: a pull request moves a ticket to `To review` only, and `Done` is the human's (ADR-0003).
- Ticking the checklist is out: it is rendered for the human reviewer.

## 4. Proposed Solution

| Capability | Description |
|---|---|
| Template | One strict template validated in code: summary, type of change, included changes, related issues and work items, testing, checklist, optional notes. |
| Portable bodies | Every body capped, so no provider truncates it; an over-cap body is refused. |
| Create | `kodi pr create --source <branch>` opens the pull request against `prTarget` or a per-PR target, then hands off its tickets. |
| Edit | `kodi pr edit <id>` re-renders the whole body from a fresh draft, links new work items, and hands off the tickets it names. |
| List | `kodi pr list` shows id, state, source and base branch, title; `--json` gives the same rows. |
| Abandon | `kodi pr abandon <id>` abandons a pull request. |
| Work-item linking | `--issue` reading `123`, `#123` or `AB#123` links the work item; anything else stays plain text. |
| Head-branch check | `pr create` refuses a head branch missing on the remote, with the exact push command. |
| Hand-off | `--ticket`, or the key of a `slice/<key>` source, hands off; `--link` records only; `--without-ticket` hands off nothing. |
| Sub-task check | A ticket with an open sub task stops the pull request before it opens. |
| Dry run | `create`, `edit` and `abandon` are dry runs unless `--yes`. |

## 5. High-Level Architecture

### Components

| Component | Responsibility | New or existing |
|---|---|---|
| `kodi pr` (`src/commands/pr.ts`) | The subcommands `create`, `edit`, `list`, `abandon`; draft parsing, work-item extraction and linking, the head-branch check, the ticket selection, the sub-task check, the hand-off | existing |
| PR template (`src/templates/pr.ts`) | The schema that is the template, the body cap, the rendering of every section | existing |

### Interactions

| From | To | What is exchanged |
|---|---|---|
| Agent | `kodi pr create` | The source branch, the template fields, `--issue`, `--ticket`, `--link` or `--without-ticket` |
| `kodi pr` | PR template | The draft to validate; the rendered body |
| `kodi pr create` | git | Whether the head branch exists on the remote |
| `kodi pr` | Ticket provider (HLD-0004) | The sub tasks of each ticket before; the pull request record and the move to `To review` after |
| `kodi pr` | Azure DevOps Repos through `az` | The pull request, its body, its work-item links, its listing, its abandonment |
| `kodi pr` | Project configuration (FDD-0003) | `prTarget` and `repository` |

## 6. External Dependencies and Integrations

| Dependency | Type (system / service / team) | Purpose |
|---|---|---|
| Azure DevOps Repos | service | Holds the pull requests and their work-item links |
| `az` CLI | system | `az repos pr create`, `update`, `list` and the work-item calls; its logged-in session gives the auth |
| git | system | Whether the head branch exists on the remote |
| Ticket providers (HLD-0004) | system | The sub tasks of each ticket, the pull request record and the move to `To review` |
| Project configuration (FDD-0003) | system | `prTarget` and `repository` |

## 7. Key Decisions

| Decision | Options | Needs ADR (yes / no) |
|---|---|---|
| The CLI is the only path to pull requests, and every pull request follows the template validated in code | rests on ADR-0002 | no |
| A pull request and its hand-off go together: `pr create` hands off the tickets it names and refuses a pull request that names none unless `--without-ticket` | rests on the transitions of HLD-0004; detailed in the FDD | no |
| The pull request is recorded on the ticket file | rests on ADR-0008 | no |
| Every pull request mutation is a dry run unless `--yes` | rests on ADR-0009 | no |
| A pull request moves a ticket to `To review`, never to `Done` | rests on ADR-0003 | no |

## 8. Non-Functional Considerations

| Category | Consideration |
|---|---|
| Portability | Bodies are capped so no provider truncates them; an over-cap body is refused before anything is sent. |
| Safety | `create`, `edit` and `abandon` are dry runs unless `--yes`, so a mistaken call changes nothing. |
| Integrity | A ticket reaches `To review` through a pull request only when every sub task is done or promoted; a pull request never opens without naming its tickets unless `--without-ticket`. |
| Usability | A missing head branch is refused with the exact push command; a broken draft is refused section by section. |
| Observability | `pr list` shows the base branch, so what a pull request targets is confirmed through kodi. |
| Security | Auth is inherited from the logged-in `az` CLI; agents are denied the raw pull request commands (ADR-0002). |

## 9. Assumptions and Constraints

### Assumptions

- The `az` CLI is installed and logged in.
- The head branch is pushed before `pr create`, by `kodi tickets start --push` or by hand.
- The work items to link are Azure DevOps work item ids.

### Constraints

| Constraint | Type |
|---|---|
| Every section of the template is required except notes. | technical |
| A pull request body never exceeds the cap. | technical |
| Only `123`, `#123` and `AB#123` link a work item; anything else stays plain text. | technical |
| `az repos pr update` cannot link work items, so `pr edit` links them by a separate call. | technical |
| A pull request's head branch must exist on the remote. | technical |
| A pull request that names no ticket is refused unless `--without-ticket`. | technical |
| A ticket with an open sub task stops the pull request before it opens. | technical |

## 10. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| The slice branch was never pushed and the pull request cannot open | Medium | Low | `pr create` refuses with the exact push command; `kodi tickets start --push` publishes the branch. |
| A provider truncates a long body | Low | Medium | Every body is capped, and an over-cap body is refused. |
| A pull request opens without handing off its ticket | Low | Medium | A pull request that names no ticket is refused unless `--without-ticket`. |
| A ticket reaches `To review` with work still open | Low | Medium | A ticket with an open sub task stops the pull request before it opens. |
| A work item stays unlinked after an edit | Low | Low | `pr edit` links each newly referenced work item by its own call. |

## 11. Derived Artifacts

| Artifact (prd / adr / fdd) | Type | Name | ID |
|---|---|---|---|
| prd | module | Pull requests with a validated template | PRD-0007 |
| fdd | module | PR template, work-item linking and hand-off | FDD-0008 |

## 12. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for pull requests
    Person(human, "Human", "Reviews the pull request")
    System_Ext(agent, "Agents", "Open a pull request at the end of a slice")
    System(pr, "Pull requests", "kodi pr")
    System_Ext(repos, "Azure DevOps Repos", "Holds the pull requests")
    System_Ext(tickets, "Ticket providers", "Sub tasks and hand-off")
    System_Ext(git, "git", "The remote head branch")
    Rel(agent, pr, "Runs kodi pr create")
    Rel(pr, repos, "Creates, edits, lists, abandons through az")
    Rel(pr, tickets, "Checks sub tasks, hands off")
    Rel(pr, git, "Checks the head branch")
    Rel(human, repos, "Reviews")
```

### C4: Container (Level 2)

```mermaid
C4Container
    title Container diagram for pull requests
    System_Ext(agent, "Agents", "Open pull requests")
    System_Boundary(pr, "Pull requests") {
        Container(cmd, "kodi pr", "src/commands/pr.ts", "create, edit, list, abandon; linking; hand-off")
        Container(tpl, "PR template", "src/templates/pr.ts", "Schema, cap, rendering")
    }
    System_Ext(repos, "Azure DevOps Repos", "Pull requests and work-item links")
    System_Ext(tickets, "Ticket providers", "Ticket files and statuses")
    Rel(agent, cmd, "Runs")
    Rel(cmd, tpl, "Validates and renders")
    Rel(cmd, repos, "Calls through az")
    Rel(cmd, tickets, "Records the PR, moves to To review")
```

### Other Diagrams

```mermaid
flowchart TD
    A[kodi pr create] --> B{Draft fits the template?}
    B -- no --> R1[Refuse, section by section]
    B -- yes --> C{Names a ticket, or --without-ticket?}
    C -- no --> R2[Refuse: pass --ticket or --without-ticket]
    C -- yes --> D{Head branch on the remote?}
    D -- no --> R3[Refuse with the exact push command]
    D -- yes --> E{Every sub task done or promoted?}
    E -- no --> R4[Refuse before the PR opens]
    E -- yes --> F{Body within the cap?}
    F -- no --> R5[Refuse]
    F -- yes --> G{--yes?}
    G -- no --> H[Dry run: print what would run]
    G -- yes --> I[Open the PR, link the work items]
    I --> J[Each ticket records the PR and moves to To review]
```

## 13. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
