# kodi agents & orchestration

kodi ships a **small, neutral team of sub-agents** and drives them through explicit
commands. There is **no auto-advancing pipeline and no message bus** — a human runs one
command at a time, the main-loop grills them on the main thread, and short-lived
sub-agents produce durable artifacts the next command reads. Every sub-agent is spawned
by the session, one level deep; none has the tool to spawn another.

Every agent knows its **role**, not your stack. The stack lives in a thin `CLAUDE.md`
(written during discovery) and in installable **skill-packs** (`kodi add`), so the same
engineer agent builds a FastAPI service or a Next.js app without being rewritten. No agent
pins a model: every sub-agent inherits the session's model.

Every artifact folder — PRDs, plans, ADRs, tickets, autopilot reports, security
reports, diagrams — is defined once, in `paths` in `.claude/kodi-dev.yaml`, asked folder
by folder by `kodi init`. Skills and agents write `<prd>/`, `<plan>/`… for those folders;
the SessionStart context lists them, and agents read the file. `CLAUDE.md` names none.
The diagrams below show the defaults.

Three laws hold across every command, as judgement:

- **Ask, never assume.** Every genuine decision (mode, scope, an ADR change, a ticket
  table, a deviation from a criterion) goes to the human.
- **ADR is law.** Approved decisions are followed; changing or accepting one is the
  human's call.
- **The owner's words are the anchor.** A user story or a discovery answer is copied
  verbatim into the brief and the artifact. Nothing is paraphrased between the prompt
  and the ticket.

| Command                            | Grilling                     | Writer                | Output                                                                                                 |
| ---------------------------------- | ---------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------ |
| `/kodi-discover`                   | main-loop, topic by topic    | `discover-writer`     | thin `CLAUDE.md`, one rule per convention, PRD 0000, founding ADRs; brownfield: as-built PRDs and ADRs |
| `/kodi-design <user story>`        | main-loop, five questions    | the session           | an approved visual artifact in `docs/artifacts/<slug>/`, indexed in its README                         |
| `/kodi-plan <user story>`          | main-loop, five questions    | `plan-writer`         | `docs/prd/NNNN-<slug>.md` + `docs/plan/NNNN-<slug>.md`, ADR only when forced                           |
| `/kodi-clarify <prd>`              | main-loop, five questions    | `plan-writer`         | answers in `## Clarifications`, ambiguous sentences replaced                                           |
| `/kodi-tasks <prd>`                | main-loop approves the table | `tasks-writer`        | `docs/plan/NNNN-<slug>.tasks.md`, one ticket per user story on the board                               |
| `/kodi-build <ticket>`             | every question, a go-ahead   | the session           | the slice; `reviewer` when the track asks; PR in To Review                                             |
| `/kodi-followup <user story>`      | every question, a go-ahead   | the session           | one small change as one new ticket; `reviewer` when the track asks; a PR or a hand-off                 |
| `/kodi-autopilot`                  | the opening questions        | `engineer` per ticket | a range in parallel waves; `reviewer` per diff; one PR, a report in `docs/autopilot/`                  |
| `/kodi-security`, `/kodi-refactor` | —                            | main-loop             | audit reports / a tidied target                                                                        |

---

## `/kodi-discover`

**Goal:** establish the durable context every later command reads. The main-loop is the
only one that talks to the human.

- **`discover-investigator`** (brownfield only) — runs _before_ the grilling. Maps every
  project and its stack, the modules, the decisions the code already took (tenancy, auth,
  async, layout, persistence, deploy), the existing docs and how far they still match the
  code, the gates and conventions, and what is half-built. Returns a map whose **Gaps**
  seed the grilling. Read-only.
- **The grilling** covers problem, users, how they work today, constraints, destination
  and — greenfield — the stack choices; brownfield — how the team works and which
  existing docs are still true. One question at a time, recommended answer first.
- **The human approves the artifact list** before anything is written.
- **`discover-writer`** writes the approved list from the verbatim answers and the map:
  the thin `CLAUDE.md` (or a diff when one exists), one `.claude/rules/` file per
  convention, `docs/prd/0000-product-vision.md`, the founding ADRs and, on brownfield,
  one as-built PRD per module and one ADR per decision found. It never rewrites an
  `Accepted` document and never writes `briefing.md`.

## `/kodi-design <user story>`

**Goal:** the visual artifact for one feature, approved before it is planned.

- Runs in the session, because the artifact is iterated with the human and the drawing
  tools belong to the session. No sub-agent.
- **Evaluates before it asks:** the tools the session has for a visual artifact (a
  canvas or artifact tool, a Figma connector, a design MCP server; a static HTML page
  always works), the skills installed that serve design, and the visual system the
  stack and the tree already use. It asks only what it could not settle.
- Grills at most five questions: the screens and who uses them, the flow and every
  state, the visual libraries, breakpoints and accessibility, the tool when several fit.
- Draws one artboard or section per screen and state, an anatomy of the data each part
  shows, and notes for the rules a drawing cannot show. Iterates until the human
  approves.
- Saves the snapshot under `<design>/<slug>/` and a row in `<design>/README.md` — link,
  version, status, what each artboard holds.
- The artifact is the source of truth from then on: `plan-writer` describes what it
  shows, `tasks-writer` cites the artboards in each ticket's `Design:` line, and the
  build builds them.

## `/kodi-plan <user story>`

**Goal:** one feature, one PRD, one plan — spec-kit's `specify` + `plan` in one pass.

- A story with anything visible is planned from an approved `/kodi-design` artifact.
  With none, the first question recommends running `/kodi-design` first.

- The user story typed after the command is copied **verbatim**; it becomes
  `## In the owner's words` at the top of the PRD.
- The main-loop asks **at most five questions** before anything is written, each with
  the quoted sentence that admits two readings, concrete options and a recommendation.
- **`plan-writer`** writes:
  - `docs/prd/NNNN-<slug>.md` — short prose: users and stories (P1, P2 …), requirements
    `R-nnn`, permissions and tenancy in full sentences, edge cases, non-goals,
    assumptions, and at most three inline `[NEEDS CLARIFICATION: …]` markers. Under 200
    lines; longer means two features.
  - `docs/plan/NNNN-<slug>.md` — **caveman**: no articles, no filler, exact paths and
    names. Data, backend, frontend, contract, tests, the rules that bind, risks, open
    items. Under 150 lines.
  - an ADR only when the feature binds code outside itself and no ADR already decides
    it. An accepted ADR that forbids the story stops the command.
- The human approves the PRD and the plan and accepts the ADR. An open marker blocks
  approval.

## `/kodi-clarify <prd>`

**Goal:** close what the plan left open, as many times as needed.

- **`plan-writer`** in CLARIFY mode scans the PRD and the plan across scope, data, UX
  flow and states, non-functional, integrations, edge cases, terminology and completion
  criteria; open markers first. It returns at most five questions.
- The main-loop asks them one at a time; each answer goes to `## Clarifications` and
  replaces the ambiguous sentence in the PRD or the plan. No obsolete text survives.

## `/kodi-tasks <prd>`

**Goal:** from an approved spec to the board — spec-kit's `tasks` + tasks-to-issues.

- Refuses a Draft PRD, an open marker, a `Proposed` ADR, or a PRD that already has live
  tickets.
- **`tasks-writer`** derives by rule: a foundation ticket when the plan changes data, one
  vertical-slice ticket per user story, backend before frontend unless one cannot be
  tested without the other. Every `R-nnn` lands in a ticket; acceptance criteria are the
  requirement text verbatim; the ticket summary carries the owner's words, the plan
  path, the design, the files, the pattern, the contract, the `T0nn [P] [US1]` steps
  and a `Regression:` line — the existing suites the change can break, its modules' and
  their callers', which the ticket runs itself.
- **The full gate is the exception.** The writer recommends it, with the reason, only
  for a structural change (a migration that alters existing data, auth or tenancy, a
  widely imported module, a dependency upgrade, build or CI) or a change to code whose
  callers it could not list. Only then does the set end with a closing full-gate ticket.
  The feature-wide criteria — drafted ADRs `Accepted`, no test infrastructure left, a
  by-hand walk — sit on the last ticket either way. It writes `docs/plan/NNNN-<slug>.tasks.md`.
- The main-loop shows the ticket table, the requirement-to-ticket matrix (**Uncovered**,
  **Orphan**), **Owner's words not served** and the full-gate verdict. The human approves
  the table, and can add or drop the closing ticket; only then
  does the main-loop run `kodi tickets create … --iteration "$ITERATION" --yes` in
  dependency order.

## `/kodi-build <ticket>`

**Goal:** one ticket, one vertical slice, one PR in To Review — built in the session.

- The session asks every question — the ticket, a complement, branch or worktree — even
  when the invocation answers them, reads `kodi guard <key>` (what the ticket's
  **track** asks for), and ends on a **go-ahead**: `Start` or `Change it`, with the
  whole build summarised. Nothing moves before `Start`.
- Then it runs `kodi tickets start <key> --yes` (branch or worktree).
- **The session builds the slice itself**, following `.claude/agents/engineer.md`: it
  reads the ticket and the plan sections it names once, builds both sides of the
  contract and their tests, and checks with `kodi gate --scoped`. One context wrote both
  sides, so there is no step to make them fit.
- **The design is already settled.** A slice that renders UI builds what the artifact
  its ticket's `Design:` line names shows. A conflict between the artifact and the plan,
  the ticket or the tree stops that point for the human.
- **`reviewer`** runs when the track asks: read-only (`Read, Grep, Glob`), it receives
  the diff and the numbered criteria and nothing else, and returns MET or NOT MET per
  criterion. Its value is that it never saw the reasoning. Two rounds at most.
- **Deviations are the human's.** A `DEVIATION:` line — the author's or the reviewer's —
  goes to the human before the PR; only an accepted one goes into the PR body. On the
  `risky` track the human also sees the result before the PR.
- `kodi pr create` opens the PR and hands the ticket off to To review in the same step.

| track      | what runs                          |
| ---------- | ---------------------------------- |
| `trivial`  | the session + the scoped gate      |
| `standard` | + `reviewer` of the diff           |
| `risky`    | + a human checkpoint before the PR |

`tasks-writer` proposes the track; the human approves it in the ticket table. A track
selects procedures and never relaxes an invariant: those are the CLI's and the hooks'.

## `/kodi-followup <user story>`

**Goal:** one small change, built in the session, tracked on the board like any other
work, without `/kodi-plan` or `/kodi-tasks`.

- The story is the spec. The session drafts one ticket from it (title, the story
  verbatim as the summary, two to five testable criteria) and asks every question: the
  change, whether it is small enough for a follow-up (else `/kodi-plan`), a new ticket
  or an existing one, the track, branch or worktree, and how it closes — a PR, a push
  and hand-off, or left In progress. A last question is the go-ahead, `Start` or
  `Change it`, with the summary.
- At `Start` it creates the ticket with `kodi tickets create`, starts it, and builds,
  reviews and brings deviations to the human exactly as `/kodi-build` does, with the
  criteria and the story as the whole spec.

## `/kodi-autopilot [from <start> to <finish>]`

**Goal:** a range of tickets, unattended, one PR.

- The human answers the opening questions and gives the go-ahead; nothing is asked
  after it.
- `kodi tickets waves` splits the range into **waves**: tickets with no dependency path
  between them and disjoint `touch` sets, at most `--parallel` (default 2) per wave. A
  ticket with no touch set — a closing full-gate ticket, when there is one — runs alone.
- Per wave, the session cuts one worktree per ticket beside the run's
  (`kodi tickets start <key> --autopilot <slug> --wave`), spawns one **`engineer`** per
  ticket in a single message, then one **`reviewer`** per diff, then merges each ticket
  into the run branch with `git merge --no-ff`, in dependency order with ties by id.
- A merge conflict is never resolved by guessing: aborted, recorded with its paths, and
  the ticket rebuilt in a later wave on top of the integrated branch.
- `kodi gate` lets one test process run at a time across every worktree, so parallel
  builds queue their checks.
- The report in `docs/autopilot/` records each ticket's wave, branch, build and merge
  state; a resumed run re-enters at the first unfinished wave and merges nothing twice.

## What is enforced, not instructed

| Law                                       | Where                                                                          |
| ----------------------------------------- | ------------------------------------------------------------------------------ |
| Done is the human's sign-off              | `kodi tickets set-status … Done` refuses without `--human` and `KODI_HUMAN=1`  |
| A PR and its hand-off go together         | `kodi pr create` hands its tickets off                                         |
| The full gate belongs to a closing ticket | `kodi gate --full` needs `--confirm`; the `guard-gate` hook refuses it in Bash |
| Every turn ends on green checks           | the `stop-gate` hook runs the scoped checks for the diff                       |
| Forced pushes only on kodi branches       | the `guard-push` hook                                                          |
| An Accepted ADR is not edited             | the `guard-adr` hook                                                           |
| Formatting                                | the `format` hook                                                              |
| No nesting                                | no sub-agent has the `Agent` tool                                              |

## On demand — `/kodi-security`, `/kodi-refactor`

Neither is a build step. `/kodi-security` audits a scope the human names and writes one
`docs/security/` report per confirmed breach. `/kodi-refactor <target>` cleans up a
target the human names, behavior-preservingly, in small steps under a green suite.

## How the commands connect

```
/kodi-discover ─► CLAUDE.md · rules · PRD 0000 · ADRs
      │
/kodi-design <story> ─► docs/artifacts/<slug>/ · README row          ◄── human approves
      │
/kodi-plan <story> ─► docs/prd/NNNN · docs/plan/NNNN · (ADR)      ◄─┐ human approves
      │                                                             │
/kodi-clarify NNNN ─► markers closed, sentences replaced ───────────┘
      │
/kodi-tasks NNNN ─► docs/plan/NNNN.tasks.md · tickets on the board   ◄── human approves the table
      │
/kodi-build <key> ─► slice · scoped checks · PR in To Review         ◄── human merges to Done
      or
/kodi-autopilot ─► waves of slices · one PR · docs/autopilot/NNNN    ◄── human merges to Done
```

Every arrow is a file on disk or a ticket on the board. A command can be re-run after a
`/clear` or `/compact` because nothing lives only in a conversation.
