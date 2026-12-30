---
id: PRD-0007
slug: pull-requests-with-a-validated-template
name: Pull requests with a validated template
artifact: prd
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 21:26 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0006
related_adrs:
  - ADR-0002
  - ADR-0003
  - ADR-0008
  - ADR-0009
superseded_by:
---

# Pull requests with a validated template

## Skeleton

1. **Overview** — `kodi pr`: template, four commands, work-item links, hand-off.
2. **Problem Statement** — Bare, truncated or unlinked PRs; tickets handed off without PRs.
3. **Goals and Non-Goals** — Complete bodies, linked work items, PR with hand-off; tickets out.
4. **Users and Use Cases** — Agents open, edit, list, abandon PRs; human reviews.
5. **Module Capabilities** — Template, create, edit, list, abandon, linking, hand-off, refusals.
6. **Module Boundaries and Interfaces** — Owns PR commands and template; consumes az, git, tickets.
7. **Requirements** — The template, commands, linking and refusals as present-tense facts.
8. **Success Metrics** — N/A: no metric is recorded.
9. **Dependencies** — Azure DevOps Repos, `az`, git, ticket providers; ADRs, FDDs.
10. **Assumptions and Constraints** — `az` logged in; head branch pushed; sub tasks closed.
11. **Risks** — Unpushed branch, truncated body, orphan PR, half-done ticket.
12. **Milestones** — N/A: the module is built.
13. **Diagrams** — System context and the `pr create` flow.
14. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The `kodi pr` commands `create`, `edit`, `list` and `abandon`; every body rendered from one strict template validated in code; work items linked from `--issue`; and the ticket hand-off a pull request carries. |
| For whom | The agents that open a pull request at the end of a slice, and the human who reviews it. |
| Why now | The module is built (kodi-dev 2.0.0); this PRD states what it offers, for whom and why. |

## 2. Problem Statement

- **Problem:** A pull request body can collapse to a bare summary or be truncated by a provider; a pull request can open without handing off its ticket, or over a ticket with work still open; a missing head branch surfaces as the provider's unknown-ref error; and a target overridden for one pull request cannot otherwise be confirmed through kodi.
- **Who is affected:** The agents that open pull requests, and the human who reviews them and signs off the tickets.
- **Impact of not solving it:** The reviewer gets incomplete bodies, a ticket reaches `To review` without its pull request or with open sub tasks, and an agent is stopped by an error that does not say how to fix it.

### Evidence

| Evidence | Source (data, research, feedback) |
|---|---|
| Every section is always rendered, only notes is optional, so a created pull request never collapses to a bare summary | `src/templates/pr.ts`, lines 8-14 and 151 |
| Bodies are capped so no provider truncates them; an over-cap body is refused before anything is sent | `src/templates/pr.ts`, lines 87-100; `src/commands/pr.ts`, line 425 |
| A missing head branch is refused with the exact push command instead of the provider's unknown-ref error | `src/commands/pr.ts`, lines 83-102 and 418-420 |
| `pr list` shows the base branch, the only way to confirm through kodi what a pull request targets when `prTarget` is overridden | `src/commands/pr.ts`, lines 279-342 and 504-515 |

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
- The `prTarget` field is out: it is in FDD-0003.
- Cutting and pushing the slice branch is out: `kodi tickets start --push` belongs to HLD-0004.
- Moving a ticket to `Done` is out: a pull request moves a ticket to `To review` only, and `Done` is the human's (ADR-0003).
- Ticking the checklist is out: it is rendered for the human reviewer.
- The template's field rules, the parsing of `--issue`, the `az` calls, the re-render and linking of `edit`, and the hand-off steps in detail are out: the FDD "PR template, work-item linking and hand-off" of HLD-0006 holds them.

## 4. Users and Use Cases

| User / Persona | Need | Use case |
|---|---|---|
| Agent | Open the pull request of a slice and hand off its ticket | `kodi pr create --source slice/<key>` opens it, then the ticket records it and moves to `To review`. |
| Agent | Open one pull request for several tickets | `kodi pr create --ticket <key> --ticket <key> --link <key>` hands off the first two and records the pull request on the third. |
| Agent | Open a pull request that hands off nothing | `kodi pr create --without-ticket`. |
| Agent | Add a ticket or a work item to an open pull request | `kodi pr edit <id> --issue <id> --ticket <key>` re-renders the body, links the work item and hands the ticket off. |
| Agent or human | See open pull requests and what each targets | `kodi pr list`, or `kodi pr list --json`. |
| Agent or human | Drop a pull request | `kodi pr abandon <id>`. |
| Human | Review a complete pull request | Reads a body where every section of the template is present. |

## 5. Module Capabilities

| Capability | Description | Priority |
|---|---|---|
| Template | One strict template validated in code: summary, type of change, included changes, related issues and work items, testing, checklist, optional notes. | Must |
| Portable bodies | Every body is capped, so no provider truncates it; an over-cap body is refused. | Must |
| Create | `kodi pr create --source <branch>` opens the pull request, then hands off its tickets. | Must |
| Edit | `kodi pr edit <id>` re-renders the whole body from a fresh draft, links new work items and hands off the tickets it names. | Must |
| List | `kodi pr list` shows id, state, source and base branch, and title; `--json` gives the same rows. | Must |
| Abandon | `kodi pr abandon <id>` abandons a pull request. | Must |
| Work-item linking | `--issue` reading `123`, `#123` or `AB#123` links the work item; anything else stays plain text. | Must |
| Hand-off | A pull request and its hand-off go together: each ticket it names records it and moves to `To review`. | Must |
| Refusals | No ticket without `--without-ticket`; a ticket with an open sub task; a head branch missing on the remote, with the push command. | Must |

## 6. Module Boundaries and Interfaces

### Responsibilities

- Owns the `kodi pr` commands and the template every pull request body follows.
- Owns the linking of work items from `--issue`, on `create` and on `edit`.
- Owns the hand-off a pull request carries: which tickets it hands off, and the refusals before it opens.
- Does not own the ticket transitions or the ticket file: HLD-0004 and FDD-0005 do.
- Does not own the `prTarget` field: FDD-0003 does.

### Interfaces

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| Agents | consumes | The source branch, the template fields, `--issue`, `--ticket`, `--link` or `--without-ticket` |
| Azure DevOps Repos, through `az` | provides | The pull request, its body, its work-item links, its listing, its abandonment |
| git | consumes | Whether the head branch exists on the remote |
| Ticket providers (HLD-0004) | consumes | The sub tasks of each ticket, before the pull request opens |
| Ticket providers (HLD-0004) | provides | The pull request recorded on each ticket, and the move to `To review` |
| Project configuration (FDD-0003) | consumes | `prTarget` |
| Human reviewer | provides | A pull request whose body carries every section of the template |

## 7. Requirements

### Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | Every pull request follows one strict template validated in code: summary, type of change, included changes as features, fixes and improvements, related issues and work items, testing (`unit`, `integration`, `e2e`, `manual`, `na`), and a checklist (`src/templates/pr.ts`, lines 4-69). | Must |
| FR-02 | Every section is always rendered and only notes is optional, so a created pull request never collapses to a bare summary (`src/templates/pr.ts`, lines 8-14 and 151). | Must |
| FR-03 | A draft that breaks the template is refused before anything is rendered (`src/commands/pr.ts`, lines 50-65). | Must |
| FR-04 | `kodi pr create --source <branch>` opens a pull request from a draft given as `-t`, `-s` and the other template fields (`src/commands/pr.ts`, lines 381-448). | Must |
| FR-05 | The target branch is `prTarget` unless it is overridden for one pull request (`src/commands/pr.ts`, lines 409-417; FDD-0003). | Must |
| FR-06 | `kodi pr edit <id>` re-renders the whole body from a fresh draft and links each work item it now references that the pull request does not link yet, so a ticket joins an open pull request without the pull request being recreated (`src/commands/pr.ts`, lines 176-195 and 450-502). | Must |
| FR-07 | The `--ticket` and `--link` of `kodi pr edit` hand off the same way as those of `create` (`src/commands/pr.ts`, lines 450-502). | Must |
| FR-08 | `kodi pr list` shows each pull request's id, state, source branch, base branch and title; `--json` gives the same rows machine-readably, as the `tickets` commands do (`src/commands/pr.ts`, lines 279-342 and 504-515). | Must |
| FR-09 | `kodi pr abandon <id>` abandons a pull request (`src/commands/pr.ts`, lines 517-524). | Must |
| FR-10 | `--issue` links a work item when it reads `123`, `#123` or `AB#123`; anything else is kept as plain text in the body (`src/commands/pr.ts`, lines 104-156). | Must |
| FR-11 | A pull request and its hand-off always go together: once the pull request exists, each ticket it hands off records it and moves to `To review` (`src/commands/pr.ts`, lines 255-277 and 439-447). | Must |
| FR-12 | The tickets a pull request hands off are those of `--ticket`, else the key a `slice/<key>` source branch carries; a ticket named by `--link` records the pull request and stays where it is (`src/commands/pr.ts`, lines 204-221 and 381-448). | Must |
| FR-13 | A pull request that names no ticket, with no `--ticket` and no `slice/<key>` source, is refused unless `--without-ticket` (`src/commands/pr.ts`, lines 204-221). | Must |
| FR-14 | A ticket with a sub task still open stops the pull request before it opens (`src/commands/pr.ts`, lines 233-253 and 421-422). | Must |
| FR-15 | A head branch missing on the remote is refused with the exact push command, instead of the provider's unknown-ref error (`src/commands/pr.ts`, lines 83-102 and 418-420). | Must |
| FR-16 | The pull request is recorded on the ticket as `azure.pr` in its front matter; the work-item link itself comes from `--issue` on `kodi pr create` (ADR-0008; FDD-0005). | Must |
| FR-17 | On the `azure` provider, `kodi pr create` is the ticket's close, where `kodi tickets hand-off` is the close on `local` (HLD-0004). | Must |

### Non-Functional Requirements

| ID | Category | Requirement | Priority |
|---|---|---|---|
| NFR-01 | Portability | Bodies are portable and capped, so no provider truncates them; an over-cap body is refused before anything is sent (`src/templates/pr.ts`, lines 87-100; `src/commands/pr.ts`, line 425). | Must |
| NFR-02 | Safety | `create`, `edit` and `abandon` are dry runs unless `--yes`, so a mistaken call changes nothing (`src/commands/pr.ts`, lines 403, 430, 468, 484 and 520-523; ADR-0009). | Must |
| NFR-03 | Integrity | A ticket reaches `To review` through a pull request only when every sub task is done or promoted (`src/commands/pr.ts`, lines 233-253). | Must |
| NFR-04 | Usability | A missing head branch is refused with the exact push command that fixes it (`src/commands/pr.ts`, lines 83-102). | Must |
| NFR-05 | Observability | `pr list` shows the base branch, so what a pull request targets is confirmed through kodi (`src/commands/pr.ts`, lines 279-342). | Must |
| NFR-06 | Security | The CLI is the only thing that opens a pull request; agents are denied the raw pull request commands (ADR-0002). | Must |

## 8. Success Metrics

- N/A: no success metric is recorded; this PRD records the module as built.

## 9. Dependencies

| Dependency | Type | Owner | Status |
|---|---|---|---|
| Azure DevOps Repos | service | External | In use |
| `az` CLI, logged in | system | External | In use |
| git | system | External | In use |
| HLD-0004: tickets and board providers | artifact | kodi | Exists |
| FDD-0003: the `prTarget` field | artifact | kodi | Exists |
| FDD-0005: the ticket hand-off and `azure.pr` | artifact | kodi | Exists |
| ADR-0002: the CLI is the only path to the board and PRs | artifact | kodi | Exists |
| ADR-0003: only a human approves | artifact | kodi | Exists |
| ADR-0008: a ticket is a file; its status lives with the provider | artifact | kodi | Exists |
| ADR-0009: remote mutations are dry run unless `--yes` | artifact | kodi | Exists |

## 10. Assumptions and Constraints

### Assumptions

- The `az` CLI is installed and logged in.
- The head branch is pushed before `pr create`, by `kodi tickets start --push` or by a manual `git push`.
- The work items to link are Azure DevOps work item ids.

### Constraints

| Constraint | Type |
|---|---|
| Every section of the template is required except notes. | technical |
| A pull request body never exceeds the cap. | technical |
| Only `123`, `#123` and `AB#123` link a work item; anything else stays plain text. | technical |
| A pull request's head branch must exist on the remote. | technical |
| A pull request that names no ticket is refused unless `--without-ticket`. | technical |
| A ticket with an open sub task stops the pull request before it opens. | technical |

## 11. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| The slice branch was never pushed and the pull request cannot open | Medium | Low | `pr create` refuses with the exact push command; `kodi tickets start --push` publishes the branch. |
| A provider truncates a long body | Low | Medium | Every body is capped, and an over-cap body is refused. |
| A pull request opens without handing off its ticket | Low | Medium | A pull request that names no ticket is refused unless `--without-ticket`. |
| A ticket reaches `To review` with work still open | Low | Medium | A ticket with an open sub task stops the pull request before it opens. |
| A work item stays unlinked after an edit | Low | Low | `pr edit` links each work item it now references that the pull request does not link yet. |

## 12. Milestones

- N/A: the module is built; no milestone is recorded.

## 13. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for pull requests with a validated template
    Person(human, "Human", "Reviews the pull request")
    System_Ext(agent, "Agents", "Open a pull request at the end of a slice")
    System(pr, "Pull requests", "kodi pr create, edit, list, abandon")
    System_Ext(repos, "Azure DevOps Repos", "Holds the pull requests and work-item links")
    System_Ext(tickets, "Ticket providers", "Sub tasks and hand-off")
    System_Ext(git, "git", "The remote head branch")
    Rel(agent, pr, "Runs kodi pr")
    Rel(pr, repos, "Creates, edits, lists, abandons through az")
    Rel(pr, tickets, "Checks sub tasks, hands off")
    Rel(pr, git, "Checks the head branch")
    Rel(human, repos, "Reviews")
```

### Other Diagrams

```mermaid
flowchart TD
    A[kodi pr create] --> B{Draft fits the template?}
    B -- no --> R1[Refuse before rendering]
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

## 14. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
