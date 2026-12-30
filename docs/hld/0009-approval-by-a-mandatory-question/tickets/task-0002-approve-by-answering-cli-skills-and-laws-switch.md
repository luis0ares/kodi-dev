---
id: TASK-0002
slug: approve-by-answering-cli-skills-and-laws-switch
name: "Approve by answering: CLI, skills and laws switch"
artifact: ticket
type: task
status: Pending
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-30 11:23 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0010
  - PRD-0011
  - PRD-0012
  - PRD-0013
  - FDD-0013
  - FDD-0014
  - FDD-0015
  - FDD-0016
related_adrs:
  - ADR-0015
  - ADR-0016
  - ADR-0017
  - ADR-0005
  - ADR-0008
  - ADR-0010
depends_on:
  - TASK-0001
---

# Approve by answering: CLI, skills and laws switch

## Skeleton

1. **Description** — Human answers the question; session runs the command
2. **Scope** — Token check, approver record, keys removed, skills ask
3. **Acceptance Criteria** — Requirements verbatim plus regression, lint, typecheck
4. **Sub Tasks** — Fields, approver, spec, tickets, guard, board, laws, skills, tests
5. **Technical Notes** — Call K1's check where the human guard is today
6. **Diagrams** — None
7. **Open Questions** — None

## 1. Description

| Item | Description |
|---|---|
| What | `kodi spec set-status` (approve, reopen) and `kodi tickets set-status` (Done) require and consume the approval token instead of `--human` and `KODI_HUMAN=1`; the approver and date are written on approval of a document or a local ticket and cleared on reopen; the human guard is removed; the board ticket view shows the approver; session Law 2, the skills, their references and the README tell the session to ask the mandatory approval question and, on the approving answer, run the command itself, with the Change it and Not now paths, the dependency order, and the git-identity check at the start of /kodi-plan. |
| Why | The owner asked that the LLM ask whether to approve, that the question can never be skipped, that the LLM run the approval command, and that the manual path be removed. The CLI, the skills and the laws must flip together: once `--human` is gone, a skill that hands the human the old command breaks, and the skill-surface test refuses a flag the CLI no longer has. |

## 2. Scope

### In Scope

- Approval check before approve, reopen and Done; consume after the move is written
- Removal of `--human`, `KODI_HUMAN` and src/human.ts from the CLI and the tests
- `approved_by` and `approved_at` in the front matter of documents and local tickets; removed on HLD reopen; lint rules for them
- Refusal when git user.name or user.email is unset at approval
- Board ticket view: approver and date of a local ticket
- Session Law 2 and the everyday flow in the bootstrap
- Skills kodi-plan, kodi-clarify, kodi-discover, kodi-reconciliate, kodi-build, kodi-cli and their references: the fixed-format question, options per action, up to four per call, dependency order, Change it and Not now
- Git-identity check at the start of /kodi-plan
- README: the question replaces the command; the threat model stated as it is

### Out of Scope

- The ticket table approval: it stays as it is
- Changing who may move a document to `review`, or the preconditions of approval (clean lint, zero open questions, related ADRs approved)
- Changing how `kodi spec supersede` works
- Stopping an adversarial agent with a shell
- Refreshing this repository's own `.claude/`: the human runs `kodi upgrade` after merge
- The playground skill copies, the CHANGELOG entry and the 2.1.0 version (last ticket)

## 3. Acceptance Criteria

| # | Criterion |
|---|---|
| 1 | PRD-0010#FR-01: Before every human-only step (approving an HLD, PRD, FDD or ADR; reopening an HLD; moving a ticket to Done) the session asks the human a question; it is never skipped. |
| 2 | PRD-0010#FR-02: An approval question has a fixed format: a marker, the ID and the action in its header or question text, and an approving option labelled exactly "Reopen" for the reopen action and exactly "Approve" for every other action; the label "Reopen" is recognised only for the reopen action. |
| 3 | PRD-0010#FR-03: The question shows the ID, title, status, open-question count and file path of its artifact or ticket, after the sections the skill already displays. |
| 4 | PRD-0010#FR-04: Approving a document offers Approve, Change it and Not now; Not now is the recommended option. |
| 5 | PRD-0010#FR-05: Reopening an HLD offers Reopen and Not now. |
| 6 | PRD-0010#FR-06: Moving a ticket to Done offers Approve, Change it and Not now. |
| 7 | PRD-0010#FR-07: Each artifact or ticket gets its own question; the questions of one step are shown together, up to four at a time. |
| 8 | PRD-0010#FR-08: On Approve, the session runs the approval command itself; the human types no shell command. |
| 9 | PRD-0010#FR-09: When several artifacts are approved in one step, the approvals are applied in dependency order: ADRs, then PRDs, then FDDs. |
| 10 | PRD-0010#FR-10: Change it on a PRD, FDD or ADR asks what to change, moves the document from `review` to `draft`, lets the writer revise it, moves it back to `review`, and asks the question again. |
| 11 | PRD-0010#FR-11: Change it on an HLD asks what to change; the HLD stays in `draft` while revised, and the question is asked again. |
| 12 | PRD-0010#FR-12: Change it on the Done question keeps the ticket in `To review`, keeps the human's note in the ticket, and hands the ticket back to kodi-build, which resumes from the note; no new transition is added. |
| 13 | PRD-0010#FR-13: Not now stops: the status is unchanged and a pending approval token for the same ID and action is deleted. |
| 14 | PRD-0010#FR-19: Approving a document, reopening an HLD and moving a ticket to Done are refused without a valid approval token: same ID, same action, not expired, fingerprint matching the current content. |
| 15 | PRD-0010#FR-20: The first successful command consumes the approval token; a refused command leaves it for a retry within the 10 minutes, only on unchanged content; otherwise the question is asked again. |
| 16 | PRD-0010#FR-25: On approval of a document or a local ticket, the approver (the git user) and the date are recorded in its front matter, and the board shows them as "approved by". |
| 17 | PRD-0010#FR-26: Azure DevOps tickets skip the approver record. |
| 18 | PRD-0010#FR-27: Reopening an HLD clears its approver and date. |
| 19 | PRD-0010#FR-28: When the human's answer cannot be read after the question, no approval token is written and the step is refused with a message that names the hook; there is no escape hatch. |
| 20 | PRD-0010#FR-29: The CLI no longer accepts `--human` and no longer reads `KODI_HUMAN`; the two-key check is gone. |
| 21 | PRD-0010#FR-30: The session laws, the skills and their references, the README, the agents documentation, the tests and the playground skill copies no longer name the keys; only the 2.1.0 CHANGELOG entry and approved artifacts that are never edited still name them. |
| 22 | PRD-0010#FR-31: The session law on approval states that the human approves by answering the question and the session runs the command. |
| 23 | PRD-0010#NFR-02: The protection stops an agent's habit of approving itself, not an adversarial agent with a shell: the same level as the two keys, stated as such. |
| 24 | PRD-0010#NFR-03: A refusal names the missing question, never a flag. |
| 25 | PRD-0010#NFR-04: Who approved a document or a local ticket, and when, is visible on the board without opening the file. |
| 26 | PRD-0011#FR-16: An agent moves a document from `draft` to `review`; only a human sets `approved`, or reopens an HLD, by answering the mandatory approval question; the session then runs the command, and the approver and date are recorded on approval and cleared on reopen (PRD-0010; ADR-0015). |
| 27 | PRD-0011#NFR-02: `approved`, and reopening an HLD, require a valid approval token minted from the human's answer to the mandatory approval question, so no habit of an agent reaches them (PRD-0010; ADR-0015). |
| 28 | PRD-0012#FR-14: `To review → Done` needs the human: a valid approval token minted from the human's Approve on the mandatory approval question; the session runs the command; on a local ticket the approver and date are recorded, on an Azure DevOps ticket they are not (PRD-0010; ADR-0015). |
| 29 | PRD-0012#NFR-02: A move to `Done` requires a valid approval token minted from the human's answer to the mandatory approval question, so no habit of an agent reaches it (PRD-0010; ADR-0015). |
| 30 | PRD-0013#FR-18: The everyday flow is: `kodi init` once per project; then, in a Claude Code session, `/kodi-discover`; `/kodi-plan <story>`; `/kodi-clarify <HLD-ID>`; the human answers Approve to the HLD's approval question and the session runs `kodi spec set-status <HLD-ID> approved`; `/kodi-plan <HLD-ID>`; the human approves each derived artifact the same way; `/kodi-tasks <HLD-ID>`; `/kodi-build <ticket>`; the human answers Approve to the ticket's Done question and the session runs `kodi tickets set-status <key> Done` (`src/bootstrap.ts`, lines 81-101; PRD-0010). |
| 31 | FDD-0013#FR-01: The first line of an approval question's text is `[kodi-approval] <action> <ID>`: `<action>` is `approve`, `reopen` or `done`; `<ID>` is an `HLD`, `PRD`, `FDD` or `ADR` ID for `approve`, an `HLD` ID for `reopen`, a `TASK` ID for `done`. The question's header holds the ID. |
| 32 | FDD-0013#FR-02: After the first line, the question text holds one line each: `Title: <name>`, `Status: <status>`, `Open questions: <n>`, `Path: <path from the project root>`. |
| 33 | FDD-0013#FR-03: Options per action: `approve` and `done` offer `Approve`, `Change it`, `Not now (Recommended)`; `reopen` offers `Reopen`, `Not now`. The approving label is exactly `Approve`, or exactly `Reopen` for `reopen` only. |
| 34 | FDD-0013#FR-04: An approval question is single-choice; each artifact or ticket gets its own question; one call holds up to 4 questions, and more artifacts take further calls. |
| 35 | FDD-0013#FR-09: An approval token expires 10 minutes after it is written and is consumed by the first successful command. |
| 36 | FDD-0013#FR-13: Before a human-only move, the CLI loads `<ID>.<action>.json` and refuses unless it exists, its `id` and `action` match the move, it has not expired, and its fingerprint equals the fingerprint of the current file. |
| 37 | FDD-0013#FR-14: The CLI deletes the approval token only after the move is written; a move refused for any other reason leaves it for a retry within the window; a fingerprint mismatch deletes it. |
| 38 | FDD-0013#FR-18: On approval of a document or a local ticket the CLI writes two front-matter keys: `approved_by`, `Full Name <email>` from `git config user.name` and `user.email`, and `approved_at`, in the format of `created`; an Azure DevOps ticket gets neither; reopening an HLD removes both. |
| 39 | FDD-0013#FR-19: When the payload of a call holding an approval question cannot be read, the approval hook writes no approval token and reports, naming itself; the CLI's refusal for a missing approval token names the hook; nothing bypasses the check. |
| 40 | FDD-0013#FR-23: When git `user.name` or `user.email` is unset at approval, the CLI refuses the move before writing anything and keeps the approval token for a retry within the window; the message names `git config`. |
| 41 | FDD-0013#NFR-02: The protection stops an agent's habit of approving itself, not an adversarial agent with a shell (ADR-0015). |
| 42 | FDD-0013#NFR-03: Every refusal names the missing question or the hook, never a flag. |
| 43 | FDD-0014#FR-07: `approved`, and reopening an HLD, require a valid approval token for the ID and the action (`approve` or `reopen`); the CLI runs the approval check of FDD-0013 where the human-only move is decided (`src/spec/lifecycle.ts`, lines 274-276; ADR-0015). |
| 44 | FDD-0014#FR-14: On approval, the CLI writes `approved_by` and `approved_at` into the document's front matter (FDD-0013). |
| 45 | FDD-0014#FR-15: Reopening an HLD removes `approved_by` and `approved_at` from its front matter. |
| 46 | FDD-0014#FR-16: `kodi spec lint` accepts `approved_by` and `approved_at` on an `approved` or `deprecated` document, accepts their absence, and rejects them on a `draft` or `review` one. |
| 47 | FDD-0014#FR-17: `kodi spec set-status` has no option and reads no environment variable that stands in for the approval token; the human guard is removed. |
| 48 | FDD-0014#NFR-01: A human-only step needs a valid approval token written from the human's answer to the approval question, so no habit of an agent reaches it (ADR-0015; FDD-0013). |
| 49 | FDD-0015#FR-12: `To review → Done` needs a valid approval token for the ticket's ID and the action `done`; `kodi tickets set-status` runs the approval check of FDD-0013 where the Done check is today (`src/commands/tickets.ts`, lines 213 and 451-458; ADR-0015). |
| 50 | FDD-0015#FR-28: On `local`, a move to `Done` writes `approved_by` and `approved_at` into the ticket's front matter (FDD-0013); on `azure` neither is written. |
| 51 | FDD-0015#FR-29: Change it on the Done question keeps the ticket in `To review`; the session adds a sub task holding the human's note with `kodi tickets subtask add <key> "<note>" --yes`; kodi-build resumes from that sub task; no transition is added. |
| 52 | FDD-0015#FR-30: `kodi tickets set-status` has no option and reads no environment variable that stands in for the approval token. |
| 53 | FDD-0015#FR-31: The board ticket view shows `approved_by` and `approved_at` of a local ticket that has them; an Azure DevOps ticket shows none. |
| 54 | FDD-0015#NFR-01: A move to `Done` requires a valid approval token written from the human's answer to the approval question, so no habit of an agent reaches it (ADR-0015; FDD-0013). |
| 55 | FDD-0016#FR-08: `/kodi-plan` stops there until the human approves the HLD: the main-loop asks the HLD's approval question and, on `Approve`, runs `kodi spec set-status <HLD-ID> approved`; on `Change it`, `plan-writer` revises the HLD, which stays `draft`, and the question is asked again; open questions block approval (`assets/skills/kodi-plan/SKILL.md`, lines 127-138; PRD-0010). |
| 56 | FDD-0016#FR-11: A clean artifact with no open question moves to `review`; approval is the human's, artifact by artifact, by answering its approval question (FR-24, FR-25) (`assets/skills/kodi-plan/SKILL.md`, lines 169-178). |
| 57 | FDD-0016#FR-24: The main-loop asks one approval question per artifact in review, up to four per call, in the format of FDD-0013, and applies the `Approve` answers in dependency order: ADRs, then PRDs, then FDDs. |
| 58 | FDD-0016#FR-25: `Change it` on a PRD, FDD or ADR: the main-loop asks what to change, moves it `review → draft`, `plan-writer` revises it, the main-loop moves it back to `review` and asks the question again; `Not now` stops with the status unchanged. |
| 59 | FDD-0016#FR-26: At the start of `/kodi-plan`, before `plan-investigator` runs, the main-loop checks git `user.name` and `user.email`; if either is unset it stops the planning and asks the human to set them with `git config`, then the planning resumes. |
| 60 | Regression: tests/spec-lifecycle.test.ts, tests/spec-commands.test.ts, tests/spec-lint.test.ts, tests/spec-store.test.ts, tests/templates-roundtrip.test.ts, tests/tickets-commands.test.ts, tests/local-tickets.test.ts, tests/azure-tickets.test.ts, tests/tickets-tree.test.ts, tests/ready.test.ts, tests/pr.test.ts, tests/board-data.test.ts, tests/board.test.ts, tests/shell.test.ts, tests/server.test.ts, tests/hooks.test.ts, tests/approval.test.ts and tests/assets-cli-surface.test.ts pass (`pnpm vitest run <paths>`) |
| 61 | Regression: board/test/data.test.ts, board/test/components/Card.test.tsx, board/test/components/Board.test.tsx and board/test/components/LiveBoard.test.tsx pass (`pnpm -C board test <paths>`) |
| 62 | Linter passes on the changed paths: `eslint` over the changed src/ and tests/ files, `prettier --check` over every changed file, and `pnpm -C board lint` when board/ changed |
| 63 | Typecheck passes: `pnpm typecheck` |
| 64 | A text search for `--human` and `KODI_HUMAN` over src/, tests/, assets/ and README.md finds nothing |

## 4. Sub Tasks

| ID | Sub task | Status | Notes |
|---|---|---|---|
| ST-01 | Add approved_by and approved_at to the front-matter schemas | todo | src/templates/registry.ts (FRONT_MATTER_FIELDS and the ticket fields), src/templates/hld.ts, src/templates/prd/base.ts, src/templates/fdd/base.ts, src/templates/adr/full.ts, src/templates/adr/lightweight.ts, src/templates/ticket.ts, src/spec/lint.ts: optional; accepted on approved or deprecated, rejected on draft or review |
| ST-02 | Build the approver fields from git | todo | src/approval.ts: `Full Name <email>` from git config, `approved_at` in the format of `created` (formatCreated in src/spec/lifecycle.ts); unset identity refuses before anything is written, token kept; author pattern at src/commands/spec.ts lines 51-56 |
| ST-03 | Require the approval token in the document lifecycle | todo | src/spec/lifecycle.ts: replace mustBeHuman/proof with the K1 check (approve or reopen) before the preconditions; write status plus approver; remove approver on reopen; consume after the write. src/commands/spec.ts: drop the `--human` option and HUMAN_ENV |
| ST-04 | Require the approval token for Done | todo | src/commands/tickets.ts: drop `--human`, HUMAN_ENV and assertDoneConfirmed; run the check for `done`, consume after the move; src/providers/local.ts or src/providers/base.ts writes the approver on local; src/providers/azure.ts writes none |
| ST-05 | Remove the human guard | todo | src/human.ts (delete), tests/done-policy.test.ts (delete or replace with the token refusal) |
| ST-06 | Show the approver on the board ticket view | todo | parallel: src/board-data.ts (BoardTicket, toBoardTicket), board/lib/tickets/types.ts, board/lib/data.ts, board/app/components/TicketModal.tsx; local tickets only |
| ST-07 | Rewrite session Law 2 and the everyday flow | todo | parallel: src/bootstrap.ts lines 65-66 and 81-101 |
| ST-08 | Make the skills ask the approval question | todo | parallel: assets/skills/kodi-plan/SKILL.md (git-identity check before plan-investigator; HLD and derived approvals; Change it loops), assets/skills/kodi-clarify/SKILL.md, assets/skills/kodi-discover/SKILL.md, assets/skills/kodi-reconciliate/SKILL.md, assets/skills/kodi-build/SKILL.md (Done question; Change it adds a sub task), assets/skills/kodi-cli/SKILL.md, assets/skills/kodi-cli/references/lifecycle.md, assets/skills/kodi-cli/references/tickets.md, assets/skills/kodi-cli/references/hld.md, assets/agents/planning/plan-writer.md (revise on Change it) |
| ST-09 | Describe the approval question in the README | todo | parallel: README.md line 103 and the flow section; state the threat model as it is |
| ST-10 | Move the tests to approval tokens | todo | tests/helpers/spec-project.ts and tests/tickets-commands.test.ts (approve through a token in the temp repo's store), tests/spec-lifecycle.test.ts, tests/spec-commands.test.ts, tests/spec-lint.test.ts, tests/local-tickets.test.ts, tests/azure-tickets.test.ts, tests/board-data.test.ts, board/test/data.test.ts: no token, expired, other ID or action, changed content, unset git identity, approver written and cleared |

## 5. Technical Notes

- Pattern: the check sits where mustBeHuman runs today, src/spec/lifecycle.ts lines 28-31 and 274-276, and where assertDoneConfirmed runs, src/commands/tickets.ts lines 205-214 and 448-458
- Contract: FDD-0013 §12 and FDD-0014 §12, FDD-0015 §12 refusal messages; FDD-0013 BR-08 (consume only after the write) and BR-13
- Question shape for the skills: FDD-0013 §10 and §11 (header the ID; marker line; Title, Status, Open questions, Path; options per action)
- Pattern for asking and running on the answer: assets/skills/kodi-reconciliate/SKILL.md
- Board: FDD-0014 §8 says documents need no board change (front-matter lines already shown); FDD-0015 §8 adds approver to the ticket model
- tests/assets-cli-surface.test.ts refuses any flag a skill shows that the CLI lacks: the CLI and the skills change in this one ticket
- Artifact IDs never appear in code, code comments or skill text shipped to projects (ADR-0004)

## 6. Diagrams

## 7. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
| 1 |  |  |  |
