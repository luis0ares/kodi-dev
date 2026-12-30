---
id: FDD-0008
slug: pr-template-work-item-linking-and-hand-off
name: PR template, work-item linking and hand-off
artifact: fdd
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 21:35 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0007
related_adrs:
  - ADR-0002
  - ADR-0003
  - ADR-0008
  - ADR-0009
superseded_by:
---

# PR template, work-item linking and hand-off

## Skeleton

1. **Overview** — Template, create, edit, list, abandon, work-item links, hand-off.
2. **Scope** — PR commands and template; ticket transitions and fields out.
3. **References** — HLD-0006, FDD-0003, FDD-0005, FDD-0006, ADR-0002, ADR-0003, ADR-0008, ADR-0009.
4. **Actors** — Agent, human reviewer, Azure DevOps Repos, git, ticket provider.
5. **Functional Requirements** — Template, cap, commands, linking, ticket selection, refusals, hand-off.
6. **Functional Decomposition** — One function per concern, traced to requirements.
7. **Process Flows** — Create, edit, list, abandon.
8. **Interfaces with Other Modules** — Consumes git, tickets, configuration; provides PRs and hand-offs.
9. **Business Rules** — Required sections, cap, work-item forms, ticket selection, check order.
10. **Data Requirements** — The PR draft, the command options, the listing row.
11. **User Interface** — N/A: a CLI; refusals are in Error Handling.
12. **Error Handling** — Every refusal names its reason and exits non-zero.
13. **Non-Functional Requirements** — Capped bodies, dry run, integrity, clear refusals, visible target.
14. **Assumptions and Dependencies** — `az` logged in; work items are Azure DevOps ids.
15. **Diagrams** — Components, and the `pr create` sequence of checks.
16. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The `kodi pr` commands `create`, `edit`, `list` and `abandon`; the template every body is rendered from, and its checks; the linking of work items from `--issue`; the choice of the tickets a pull request hands off; and the refusals before it opens. |
| Purpose | Details the template, work-item linking, edit and hand-off topics of PRD-0007 to the level of rules, flows, fields and refusals. |

## 2. Scope

### In Scope

- The template: its sections, what each requires, how each renders, and the cap on the body.
- The refusal of a draft that breaks the template, section by section, before anything is rendered.
- `kodi pr create`: the source branch, the target branch, the template fields, `--issue`, `--ticket`, `--link` and `--without-ticket`.
- `kodi pr edit`: the re-render of the whole body, the linking of new work items, `--ticket` and `--link`.
- `kodi pr list`, with `--json`, and `kodi pr abandon`.
- `--issue`: which entries link a work item, and how.
- The tickets a pull request hands off, and the checks before it opens: a named ticket, the head branch on the remote, the sub tasks.
- What `--yes` changes on each command.

### Out of Scope

- The ticket transitions, `kodi tickets link-pr`, `kodi tickets hand-off --pr` and the `azure.pr` field itself: FDD-0005 holds them.
- The `prTarget` and `repository` fields: FDD-0003 holds them.
- The Azure Boards mirroring of a ticket: FDD-0006 holds it.
- Cutting and pushing the slice branch: `kodi tickets start --push`, in FDD-0005.
- Moving a ticket to `Done`: a pull request moves a ticket to `To review` only, and `Done` is the human's (ADR-0003).
- Ticking the checklist: the human reviewer does it on the pull request.

## 3. References

| Reference | Description |
|---|---|
| HLD-0006 | The pull requests module this design belongs to. |
| FDD-0003 | The `kodi-dev.yaml` fields `prTarget` and `repository`. |
| FDD-0005 | The ticket transitions, the slice branch, and the `azure.pr` record a hand-off writes. |
| FDD-0006 | The Azure Boards mirroring of a ticket. |
| ADR-0002 | The CLI is the only path to the board and PRs. |
| ADR-0003 | Only a human approves: a pull request never moves a ticket to `Done`. |
| ADR-0008 | A ticket is a file; its status lives with the provider. |
| ADR-0009 | Remote mutations are dry-run unless `--yes`. |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Agent | user | Opens, edits, lists and abandons pull requests, and names the tickets each one hands off. |
| Human reviewer | user | Reads the body, and ticks the checklist on the pull request. |
| Azure DevOps Repos, through `az` | system | Holds the pull request, its body and its work-item links. |
| git | system | Says whether the head branch exists on the remote. |
| Ticket provider | system | Gives each ticket's sub tasks; records the pull request on the ticket and moves it to `To review` (FDD-0005). |

## 5. Functional Requirements

| ID | Requirement | Source |
|---|---|---|
| FR-01 | Every body follows one template: summary, type of change, included changes as features, fixes and improvements, related issues and work items, testing (`unit`, `integration`, `e2e`, `manual`, `na`), optional notes, and a checklist (`src/templates/pr.ts`, lines 52-69 and 115-171). | PRD-0007#FR-01 |
| FR-02 | Every section is always rendered and only notes is optional, so a created pull request never collapses to a bare summary; the checklist is rendered blank for the human (`src/templates/pr.ts`, lines 102-106 and 151-163). | PRD-0007#FR-02 |
| FR-03 | A draft that breaks the template is refused before anything is rendered, with one line per section at fault (`src/commands/pr.ts`, lines 50-65; `src/templates/pr.ts`, lines 17-69). | PRD-0007#FR-03 |
| FR-04 | Every body is capped, so no provider truncates it; an over-cap body is refused before anything is sent, on `create` and on `edit` (`src/templates/pr.ts`, lines 87-100; `src/commands/pr.ts`, lines 423-425 and 475-476). | PRD-0007#NFR-01 |
| FR-05 | `kodi pr create --source <branch>` opens a pull request from a draft given as `-t`, `-s` and the other template fields (`src/commands/pr.ts`, lines 344-374 and 381-448). | PRD-0007#FR-04 |
| FR-06 | The target branch is `prTarget` unless `--target` overrides it for one pull request (`src/commands/pr.ts`, lines 384 and 409-417; FDD-0003). | PRD-0007#FR-05 |
| FR-07 | `--issue` links a work item when it reads `123`, `#123` or `AB#123`, through `az repos pr create --work-items` (`src/commands/pr.ts`, lines 104-118 and 149-153). | PRD-0007#FR-10 |
| FR-08 | Any other `--issue` entry is kept as plain text in the body (`src/commands/pr.ts`, lines 111-118; `src/templates/pr.ts`, lines 137-138). | PRD-0007#FR-10 |
| FR-09 | `kodi pr edit <id>` re-renders the whole body and the title from a fresh draft, validated as on `create` (`src/commands/pr.ts`, lines 450-479). | PRD-0007#FR-06 |
| FR-10 | `az repos pr update` cannot link work items, so `kodi pr edit` reads the work items the pull request already links and links each newly referenced one by its own call (`src/commands/pr.ts`, lines 176-195 and 480-485). | PRD-0007#FR-06 |
| FR-11 | The `--ticket` and `--link` of `kodi pr edit` hand off the same way as those of `create`, so a ticket joins an open pull request without the pull request being recreated (`src/commands/pr.ts`, lines 456-467, 472-474 and 495-501). | PRD-0007#FR-07 |
| FR-12 | `kodi pr list` shows one line per pull request: id, state, `source → target` with the base branch, and title (`src/commands/pr.ts`, lines 279-342 and 504-515). | PRD-0007#FR-08 |
| FR-13 | `kodi pr list --json` gives the same rows machine-readably, as the `tickets` commands do (`src/commands/pr.ts`, lines 508 and 513). | PRD-0007#FR-08 |
| FR-14 | `kodi pr abandon <id>` abandons a pull request (`src/commands/pr.ts`, lines 517-524). | PRD-0007#FR-09 |
| FR-15 | The tickets a pull request hands off are those of `--ticket`, else the key a `slice/<key>` source branch carries (`src/commands/pr.ts`, lines 197-221 and 407). | PRD-0007#FR-12 |
| FR-16 | A ticket named by `--link` records the pull request and stays where it is (`src/commands/pr.ts`, lines 396-401 and 255-277). | PRD-0007#FR-12 |
| FR-17 | A pull request that names no ticket, with no `--ticket` and no `slice/<key>` source, is refused unless `--without-ticket` (`src/commands/pr.ts`, lines 209-221). | PRD-0007#FR-13 |
| FR-18 | A ticket with a sub task still open stops the pull request before it opens (`src/commands/pr.ts`, lines 233-253 and 421-422). | PRD-0007#FR-14 |
| FR-19 | A head branch missing on the remote is refused with the exact push command, instead of the provider's unknown-ref error (`src/commands/pr.ts`, lines 83-102 and 418-420). | PRD-0007#FR-15 |
| FR-20 | Once the pull request exists, each ticket it hands off records it as `azure.pr` and moves to `To review` (`src/commands/pr.ts`, lines 255-277 and 439-447; FDD-0005). | PRD-0007#FR-11 |
| FR-21 | `create`, `edit` and `abandon` are dry runs unless `--yes`; the dry run of `create` and `edit` prints the hand-off that would follow (`src/commands/pr.ts`, lines 430-437, 484-492 and 523; ADR-0009). | PRD-0007#NFR-02 |

## 6. Functional Decomposition

| Function | Description | Related requirements |
|---|---|---|
| Draft and template | Reads the template fields into a draft, validates it whole, and renders every section. | FR-01, FR-02, FR-03 |
| Body cap | Measures the rendered body, and refuses one over the cap. | FR-04 |
| Create | Opens the pull request on the target branch with the rendered body. | FR-05, FR-06 |
| Work-item linking | Extracts the work-item ids from `--issue`; links them on `create`, and the new ones on `edit`. | FR-07, FR-08, FR-10 |
| Edit | Re-renders the whole body and title of an open pull request. | FR-09, FR-11 |
| Listing and abandon | Lists pull requests with their base branch; abandons one. | FR-12, FR-13, FR-14 |
| Ticket selection | Chooses the tickets handed off and those only linked; refuses a pull request that names none. | FR-15, FR-16, FR-17 |
| Pre-open checks | The head branch on the remote; every sub task done or promoted. | FR-18, FR-19 |
| Hand-off | Records the pull request on each ticket, and moves each handed-off one to `To review`. | FR-20 |
| Dry run | Prints what would run, and the hand-off that would follow, without `--yes`. | FR-21 |

## 7. Process Flows

### Create a pull request

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Agent | Runs `kodi pr create --source <branch> -t "<title>" -s "<summary>"` with the other template fields, `--issue`, `--ticket`, `--link` or `--without-ticket`, and `--yes`. | The CLI reads the draft. |
| 2 | CLI | Validates the draft against the template. | Refused, one line per section at fault, before anything is rendered. |
| 3 | CLI | Chooses the tickets: `--ticket`, else the key of a `slice/<key>` source; `--link` adds tickets that are only linked. | Refused when no ticket is named and `--without-ticket` is absent. |
| 4 | CLI | Takes the target: `--target`, else `prTarget`. | The base branch. |
| 5 | CLI | Checks that the head branch exists on the remote. | Refused with the exact push command when it does not. |
| 6 | CLI | Checks that every sub task of each handed-off ticket is done or promoted. | Refused, naming each open sub task, before the pull request opens. |
| 7 | CLI | Renders the body and checks it against the cap. | Refused when it is over the cap. |
| 8 | CLI | Without `--yes`, prints the `az repos pr create` call and the hand-off that would follow. | Nothing is created; no ticket moves. |
| 9 | CLI | With `--yes`, runs `az repos pr create`, with `--work-items` for each linked id. | The pull request exists, its work items linked. |
| 10 | CLI | Records the pull request on each ticket, and moves each handed-off ticket to `To review`. | Prints `<key> → To review (PR <id>)` per handed-off ticket and `<key> ↔ <id>` per linked one. |

### Edit an open pull request

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Agent | Runs `kodi pr edit <id>` with every template field, `--issue`, `--ticket` or `--link`, and `--yes`. | The CLI reads a fresh draft. |
| 2 | CLI | Validates the draft against the template. | Refused, section by section, as on `create`. |
| 3 | CLI | Checks the sub tasks of each ticket `--ticket` names. | Refused, naming each open sub task. |
| 4 | CLI | Renders the body and checks it against the cap. | Refused when it is over the cap. |
| 5 | CLI | Reads the work items the pull request already links, with `az repos pr work-item list`. | The ids already linked. |
| 6 | CLI | Runs `az repos pr update` with the new title and body, then `az repos pr work-item add` for each referenced id not linked yet. | Without `--yes`, both calls are printed only. |
| 7 | CLI | Records the pull request on each ticket, and moves each `--ticket` to `To review`. | The ticket joins the open pull request without it being recreated. |

### List and abandon

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Agent or human | Runs `kodi pr list`. | One line per pull request: id, state, `source → target`, title; `No open pull requests.` when there is none. |
| 2 | Agent | Runs `kodi pr list --json`. | The same rows, as JSON. |
| 3 | Agent | Runs `kodi pr abandon <id> --yes`. | The pull request is abandoned; without `--yes`, the call is printed only. |

## 8. Interfaces with Other Modules

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| Agents | consumes | The source branch, the template fields, `--issue`, `--ticket`, `--link`, `--without-ticket` and `--yes` |
| Azure DevOps Repos, through `az` | provides | `az repos pr create`, `update`, `list`, `work-item list` and `work-item add` (`src/commands/pr.ts`, lines 125-195, 311-313 and 523) |
| git | consumes | Whether the head branch exists on the remote (`src/commands/pr.ts`, line 96) |
| Ticket providers (FDD-0005) | consumes | Each ticket's sub tasks, before the pull request opens |
| Ticket providers (FDD-0005) | provides | The pull request, recorded as `azure.pr`, and the move to `To review` |
| Project configuration (FDD-0003) | consumes | `prTarget` and `repository` |
| Human reviewer | provides | A body with every section of the template and a blank checklist |

## 9. Business Rules

| ID | Rule |
|---|---|
| BR-01 | Every section of the template is required except notes (`src/templates/pr.ts`, lines 52-69; `src/commands/pr.ts`, lines 59-60). |
| BR-02 | The title has at least 3 characters, and the summary is not empty (`src/templates/pr.ts`, lines 53-54). |
| BR-03 | Type of change and testing each need at least one box ticked; testing offers `unit`, `integration`, `e2e`, `manual` and `na` (`src/templates/pr.ts`, lines 17-50). |
| BR-04 | Related issues and work items need at least one entry; `N/A` is the entry when there is none (`src/templates/pr.ts`, lines 60-64). |
| BR-05 | Features, fixes and improvements may be empty; an empty one renders `- n/a`, so no section is dropped (`src/templates/pr.ts`, lines 102-106 and 132-135). |
| BR-06 | Notes renders only when given; the checklist always renders, every box blank, for the human reviewer (`src/templates/pr.ts`, lines 151-163). |
| BR-07 | The cap is measured on the rendered Markdown body, on `create` and on `edit`, before anything is sent (`src/templates/pr.ts`, lines 87-100; `src/commands/pr.ts`, lines 423-425 and 475-476). |
| BR-08 | An `--issue` entry links a work item when it reads `123`, `#123` or `AB#123`; anything else is kept as plain text in the body (`src/commands/pr.ts`, line 114; `src/templates/pr.ts`, lines 137-138). |
| BR-09 | The tickets a pull request hands off are those of `--ticket`; without `--ticket`, the key a `slice/<key>` source carries; with `--without-ticket`, none (`src/commands/pr.ts`, lines 204-221). |
| BR-10 | A ticket named by `--link` records the pull request and keeps its status (`src/commands/pr.ts`, lines 272-275). |
| BR-11 | A ticket is handed off only when every sub task is done or promoted; one open sub task stops the pull request before it opens (`src/commands/pr.ts`, lines 233-253). |
| BR-12 | On `create`, the checks run in this order: the draft, the tickets, the target, the head branch, the sub tasks, the cap; they run on the dry run as well, so a dry run predicts the real run (`src/commands/pr.ts`, lines 404-425). |
| BR-13 | The hand-off runs only once the pull request exists; the pull request recorded is the id `az` answers (`src/commands/pr.ts`, lines 430-447). |
| BR-14 | `kodi pr edit` links only the work items its draft references that the pull request does not link yet (`src/commands/pr.ts`, lines 189-195 and 480-485). |
| BR-15 | A pull request moves a ticket to `To review`, never to `Done` (`src/commands/pr.ts`, line 269; ADR-0003). |
| BR-16 | `kodi pr list` shows the base branch beside the head branch, so what a pull request targets is confirmed through kodi when `--target` overrode `prTarget` (`src/commands/pr.ts`, lines 327-342). |

## 10. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| PR draft | title, `-t` | string | yes | At least 3 characters (`src/templates/pr.ts`, line 53). |
| PR draft | summary, `-s` | string | yes | Not empty (`src/templates/pr.ts`, line 54). |
| PR draft | type of change, `--type`, repeatable | checkbox group | yes | At least one box ticked (`src/templates/pr.ts`, lines 23-34). |
| PR draft | features, fixes, improvements: `--feature`, `--fix`, `--improvement`, repeatable | list of strings | no | Each entry not empty; an empty list renders `- n/a` (`src/templates/pr.ts`, lines 57-59 and 104-106). |
| PR draft | related issues and work items, `--issue`, repeatable | list of strings | yes | At least one entry; `N/A` when there is none (`src/templates/pr.ts`, lines 62-64). |
| PR draft | testing, `--testing`, repeatable | checkbox group | yes | At least one of `unit`, `integration`, `e2e`, `manual`, `na` (`src/templates/pr.ts`, lines 36-50; `src/commands/pr.ts`, line 48). |
| PR draft | notes, `--notes` | string | no | Rendered only when given (`src/templates/pr.ts`, line 151). |
| `kodi pr create` | `--source` | branch name | yes | Must exist on the remote (`src/commands/pr.ts`, lines 383 and 418-420). |
| `kodi pr create` | `--target` | branch name | no | Defaults to `prTarget` (`src/commands/pr.ts`, lines 384 and 411-412; FDD-0003). |
| `kodi pr create`, `kodi pr edit` | `--ticket`, repeatable | list of ticket keys | no | On `create`, defaults to the key of a `slice/<key>` source; each ticket's sub tasks done or promoted (`src/commands/pr.ts`, lines 389-395 and 456-461). |
| `kodi pr create`, `kodi pr edit` | `--link`, repeatable | list of ticket keys | no | Records the pull request only (`src/commands/pr.ts`, lines 396-401 and 462-467). |
| `kodi pr create` | `--without-ticket` | flag | no | Needed when no ticket is named (`src/commands/pr.ts`, lines 402 and 217-220). |
| `kodi pr create`, `edit`, `abandon` | `--yes` | flag | no | Without it, a dry run (`src/commands/pr.ts`, lines 403, 468 and 520). |
| `kodi pr list` | `--json` | flag | no | The same rows, as JSON (`src/commands/pr.ts`, lines 508 and 513). |
| Listing row | id, state, source, target, title | strings | yes | Branches shown without `refs/heads/` (`src/commands/pr.ts`, lines 279-325). |

## 11. User Interface

- N/A: the `kodi pr` commands are a CLI with no screen; the body they render is in Business Rules, and their refusals are in Error Handling.

## 12. Error Handling

| Condition | System response | Message |
|---|---|---|
| Any refusal | Prints the reason on stderr and exits 1 (`src/index.ts`, lines 34-39). In the messages below, an upper-case word stands for the value the CLI prints in its place: SOURCE the source branch, REMOTE the remote, KEY a ticket key, SUBTASK a sub task id, STATUS its status, VALUE the value given, LENGTH the body's length, CAP the cap, COMMAND the `az` call, SECTION and ISSUE the section at fault and what is wrong with it. | The reason, as in the rows below. |
| The draft breaks the template | Refuses before anything is rendered, one line per issue (`src/commands/pr.ts`, lines 50-65). | `PR draft does not satisfy the required template:` then `- SECTION: ISSUE` per issue, then `Every section except Notes is required.` |
| The title is too short | Refuses, within the draft refusal. | `title must be at least 3 characters` |
| The summary is empty | Refuses, within the draft refusal. | `summary is required` |
| No type of change is ticked | Refuses, within the draft refusal. | `Type of Change: select at least one`, then the values it accepts |
| No related issue or work item | Refuses, within the draft refusal. | `Related Issues / Work Items: add at least one entry (use "N/A" if none)` |
| No testing box is ticked | Refuses, within the draft refusal. | `Testing: select at least one (unit/integration/e2e/manual/na)` |
| An unknown `--testing` value | Refuses (`src/commands/pr.ts`, lines 32-45). | `--testing: unknown value "VALUE" (allowed: unit, integration, e2e, manual, na)` |
| No ticket is named | Refuses `create`, before the remote is checked. | `kodi pr create: "SOURCE" names no ticket. Pass --ticket KEY (repeatable) for each ticket this PR hands off, or --without-ticket for a PR that hands off none.` |
| The head branch is missing on the remote | Refuses, on the dry run as well. | `branch "SOURCE" does not exist on REMOTE — a PR's head branch must be pushed first.` then `git push -u REMOTE SOURCE` then ``or cut the branch with `kodi tickets start KEY --push --yes`, which publishes it for you.`` |
| A named ticket does not exist | Refuses. | `kodi pr: ticket KEY not found.` |
| A ticket has an open sub task | Refuses before the pull request opens. | `kodi pr: KEY cannot be handed off: SUBTASK (STATUS) — every sub task must be done or promoted.` |
| The body is over the cap | Refuses before anything is sent. | `PR body is LENGTH chars; the limit is CAP. Shorten the summary/notes or trim bullets, then retry.` |
| A call without `--yes` | Prints the `az` call and changes nothing (`src/exec.ts`, lines 61-64). | `[dry-run] COMMAND` then `(re-run with --yes to execute)`; on `create` and `edit`, then `then hand off: KEY → To review, KEY ↔ PR` |

## 13. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Portability | Every body is capped, so no provider truncates it; an over-cap body is refused before anything is sent (`src/templates/pr.ts`, lines 87-100). |
| NFR-02 | Safety | `create`, `edit` and `abandon` change nothing without `--yes` (`src/commands/pr.ts`, lines 430, 484-485 and 523; ADR-0009). |
| NFR-03 | Integrity | A ticket reaches `To review` through a pull request only when every sub task is done or promoted (`src/commands/pr.ts`, lines 233-253). |
| NFR-04 | Integrity | A pull request opens only when it names its tickets, unless `--without-ticket` says it hands off none (`src/commands/pr.ts`, lines 204-221). |
| NFR-05 | Usability | A missing head branch is refused with the exact push command, and a broken draft is refused section by section (`src/commands/pr.ts`, lines 50-65 and 83-102). |
| NFR-06 | Observability | `kodi pr list` shows the base branch, so what a pull request targets is confirmed through kodi (`src/commands/pr.ts`, lines 279-342). |
| NFR-07 | Security | The CLI is the only thing that opens a pull request; agents are denied the raw pull request commands (ADR-0002). |

## 14. Assumptions and Dependencies

### Assumptions

- The `az` CLI is installed and logged in; its session gives the auth.
- The head branch is pushed before `kodi pr create`, by `kodi tickets start --push` or by a `git push`.
- The work items to link are Azure DevOps work item ids.
- Agents open pull requests only through `kodi pr` (ADR-0002).

### Dependencies

| Dependency | Owner |
|---|---|
| PRD-0007: pull requests with a validated template | kodi |
| FDD-0003: kodi-dev.yaml configuration, for `prTarget` and `repository` | kodi |
| FDD-0005: ticket lifecycle, for the hand-off and `azure.pr` | kodi |
| ADR-0002: the CLI is the only path to the board and PRs | kodi |
| ADR-0003: only a human approves | kodi |
| ADR-0008: a ticket is a file; its status lives with the provider | kodi |
| ADR-0009: remote mutations are dry-run unless `--yes` | kodi |
| Azure DevOps Repos | External |
| `az` CLI | External |
| git | External |

## 15. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for kodi pr
    Container_Boundary(pr, "kodi pr") {
        Component(cmd, "PR command", "src/commands/pr.ts", "create, edit, list, abandon")
        Component(sel, "Ticket selection", "src/commands/pr.ts", "--ticket, slice key, --link, --without-ticket")
        Component(links, "Work-item linking", "src/commands/pr.ts", "Ids from --issue; new ones on edit")
        Component(tpl, "PR template", "src/templates/pr.ts", "Schema, cap, rendering")
    }
    Component_Ext(git, "Slice git", "src/git.ts", "Head branch on the remote")
    Component_Ext(prov, "Ticket provider", "src/providers", "Sub tasks, azure.pr, To review")
    System_Ext(repos, "Azure DevOps Repos", "Pull requests through az")
    Rel(cmd, tpl, "Validates and renders")
    Rel(cmd, sel, "Chooses the tickets")
    Rel(cmd, links, "Links work items")
    Rel(cmd, git, "Checks the head branch")
    Rel(cmd, prov, "Checks sub tasks, hands off")
    Rel(cmd, repos, "Creates, updates, lists, abandons")
    Rel(links, repos, "Adds work-item links")
```

### Other Diagrams

```mermaid
sequenceDiagram
    participant A as Agent
    participant C as kodi pr create
    participant G as git remote
    participant T as Ticket provider
    participant R as Azure DevOps Repos
    A->>C: Source branch, template fields, issues, tickets, yes
    C->>C: Validate the draft, choose the tickets, take the target
    C->>G: Head branch on the remote?
    G-->>C: Yes, or refuse with the push command
    C->>T: Every sub task done or promoted?
    T-->>C: Yes, or refuse before the PR opens
    C->>C: Render the body, check the cap
    C->>R: az repos pr create --work-items
    R-->>C: The pull request id
    C->>T: Record the PR, move each handed-off ticket to To review
```

## 16. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
