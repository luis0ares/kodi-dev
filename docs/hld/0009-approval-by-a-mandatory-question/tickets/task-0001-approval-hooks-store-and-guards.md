---
id: TASK-0001
slug: approval-hooks-store-and-guards
name: Approval hooks, store and guards
artifact: ticket
type: task
status: To review
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-30 11:23 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0010
  - FDD-0013
related_adrs:
  - ADR-0015
  - ADR-0010
  - ADR-0017
depends_on: []
---

# Approval hooks, store and guards

## Skeleton

1. **Description** — Hooks turn the human's answer into a one-use token
2. **Scope** — Format, guards, hook, store, check library, wiring
3. **Acceptance Criteria** — Requirements verbatim plus regression, lint, typecheck
4. **Sub Tasks** — Fixture, format, store, guards, hook, wiring, tests
5. **Technical Notes** — Follow the existing guards and KODI_HOOKS wiring
6. **Diagrams** — None
7. **Open Questions** — None

## 1. Description

| Item | Description |
|---|---|
| What | The approval-question guard (PreToolUse on AskUserQuestion), the approval hook (PostToolUse on AskUserQuestion) that writes or deletes a one-use approval token from the human's real answer, the approval store under the repository's common git dir with its fingerprint, expiry, cleanup and the check/consume library the CLI will call, the token-folder guard on Edit, Write and Bash, and the wiring of both hooks by kodi init and kodi upgrade. |
| Why | The question must always be asked and can never be skipped: the CLI can only refuse a human-only step without proof of the human's answer if a hook mints that proof from the answer itself, fails closed, and nothing else can write it. |

## 2. Scope

### In Scope

- Recognising an approval question by its fixed first line, ID kind per action, approving label and single choice
- Refusing a forged (pre-filled) or malformed approval question before it is shown
- Writing, replacing and deleting `<ID>.<action>.json` in `<git common dir>/kodi-approvals/` from the human's answer
- Fingerprint: SHA-256 of the file text, LF-normalised, leading front-matter block removed
- Expiry of 10 minutes, cleanup of expired or unreadable tokens on every store open
- The check and consume functions the CLI will call (ID, action, expiry, fingerprint; delete on mismatch; consume after the move)
- Refusing Edit or Write into the store and Bash commands naming `kodi-approvals`
- Two new `kodi hook` subcommands, wired by `kodi init` and merged by `kodi upgrade`
- A recorded AskUserQuestion payload the hook tests are pinned to

### Out of Scope

- Calling the check from `kodi spec set-status` and `kodi tickets set-status`, and removing `--human` and `KODI_HUMAN=1` (next ticket)
- The approver fields `approved_by` and `approved_at` (next ticket)
- What the skills show and ask, and the Change it loops (next ticket)
- The ticket table approval: unchanged, it never needed an approval token
- Stopping an adversarial agent with a shell
- Refreshing this repository's own `.claude/`: the human runs `kodi upgrade` after merge

## 3. Acceptance Criteria

| # | Criterion |
|---|---|
| 1 | PRD-0010#FR-02: An approval question has a fixed format: a marker, the ID and the action in its header or question text, and an approving option labelled exactly "Reopen" for the reopen action and exactly "Approve" for every other action; the label "Reopen" is recognised only for the reopen action. |
| 2 | PRD-0010#FR-13: Not now stops: the status is unchanged and a pending approval token for the same ID and action is deleted. |
| 3 | PRD-0010#FR-14: On the approving answer ("Approve", or "Reopen" for the reopen action), an approval token for that ID and action is written from the human's real answer as the question returns it. |
| 4 | PRD-0010#FR-15: An approval token is single-use and valid for 10 minutes. |
| 5 | PRD-0010#FR-16: An approval token holds a fingerprint of the content the human saw; the fingerprint ignores the front matter changes made by `kodi spec lint --fix`. |
| 6 | PRD-0010#FR-17: An approval token keeps the session and the tool call that produced it, for audit only; neither is checked. |
| 7 | PRD-0010#FR-18: The latest answer wins: a later answer other than Approve for the same ID and action deletes a pending approval token. |
| 8 | PRD-0010#FR-21: Approval tokens live outside the working tree, in one store per repository shared by all its worktrees. |
| 9 | PRD-0010#FR-22: Expired approval tokens are deleted whenever the store is touched, on writing an approval token and on checking one. |
| 10 | PRD-0010#FR-23: An approval question, recognised by the fixed format, that arrives with its answers already filled is refused before it is shown. |
| 11 | PRD-0010#FR-24: Any edit, write or shell command of the session that writes into the approval store is refused. |
| 12 | PRD-0010#FR-28: When the human's answer cannot be read after the question, no approval token is written and the step is refused with a message that names the hook; there is no escape hatch. |
| 13 | PRD-0010#FR-32: `kodi init` wires the two new hooks on a new install. |
| 14 | PRD-0010#FR-33: `kodi upgrade` merges the two new hooks into the settings of an existing install. |
| 15 | PRD-0010#NFR-01: Every new hook fails closed: when its input cannot be read, it allows no approval (ADR-0010). |
| 16 | PRD-0010#NFR-05: The hooks run only on the question tool and do local file work only. |
| 17 | PRD-0010#NFR-06: The hooks are tested against a recorded payload of the question tool, so a change in that payload fails the tests. |
| 18 | FDD-0013#FR-01: The first line of an approval question's text is `[kodi-approval] <action> <ID>`: `<action>` is `approve`, `reopen` or `done`; `<ID>` is an `HLD`, `PRD`, `FDD` or `ADR` ID for `approve`, an `HLD` ID for `reopen`, a `TASK` ID for `done`. The question's header holds the ID. |
| 19 | FDD-0013#FR-03: Options per action: `approve` and `done` offer `Approve`, `Change it`, `Not now (Recommended)`; `reopen` offers `Reopen`, `Not now`. The approving label is exactly `Approve`, or exactly `Reopen` for `reopen` only. |
| 20 | FDD-0013#FR-04: An approval question is single-choice; each artifact or ticket gets its own question; one call holds up to 4 questions, and more artifacts take further calls. |
| 21 | FDD-0013#FR-05: The approval-question guard refuses a call in which any approval question arrives with an answer already filled. |
| 22 | FDD-0013#FR-06: The approval-question guard refuses a call holding a malformed approval question: first line starting with `[kodi-approval]` but an unknown action, an ID of the wrong kind for the action, no option with the approving label, or multi-select on. |
| 23 | FDD-0013#FR-07: The approval hook reads every approval question of the call and the human's answer to it from the tool's result, keyed by question text. |
| 24 | FDD-0013#FR-08: On the approving label, the approval hook resolves the artifact or ticket file of the ID, computes its fingerprint, and writes the approval token `<ID>.<action>.json` in the approval store, replacing any earlier one. |
| 25 | FDD-0013#FR-09: An approval token expires 10 minutes after it is written and is consumed by the first successful command. |
| 26 | FDD-0013#FR-10: An approval token holds the `session_id` and `tool_use_id` of the payload; neither is checked. |
| 27 | FDD-0013#FR-11: On any answer other than the approving label, the approval hook deletes the pending approval token for the same ID and action. |
| 28 | FDD-0013#FR-12: The approval store is the folder `kodi-approvals` in the directory `git rev-parse --git-common-dir` names, so every worktree of the repository resolves the same store. |
| 29 | FDD-0013#FR-13: Before a human-only move, the CLI loads `<ID>.<action>.json` and refuses unless it exists, its `id` and `action` match the move, it has not expired, and its fingerprint equals the fingerprint of the current file. |
| 30 | FDD-0013#FR-14: The CLI deletes the approval token only after the move is written; a move refused for any other reason leaves it for a retry within the window; a fingerprint mismatch deletes it. |
| 31 | FDD-0013#FR-15: The approval hook and the CLI delete every expired or unreadable approval token each time they open the store. |
| 32 | FDD-0013#FR-16: The Edit and Write guard refuses a `file_path` that resolves inside the approval store. |
| 33 | FDD-0013#FR-17: The Bash guard refuses a command whose text names the store folder `kodi-approvals`. |
| 34 | FDD-0013#FR-19: When the payload of a call holding an approval question cannot be read, the approval hook writes no approval token and reports, naming itself; the CLI's refusal for a missing approval token names the hook; nothing bypasses the check. |
| 35 | FDD-0013#FR-20: `kodi init` wires the approval-question guard and the approval hook on AskUserQuestion. |
| 36 | FDD-0013#FR-21: `kodi upgrade` adds the two hooks to an existing install's settings when absent, and keeps every other entry. |
| 37 | FDD-0013#FR-22: The hook tests run against a payload of AskUserQuestion recorded from Claude Code and kept with the tests. |
| 38 | FDD-0013#NFR-01: The guard and the hook fail closed: any unreadable input allows no approval (ADR-0010). |
| 39 | FDD-0013#NFR-03: Every refusal names the missing question or the hook, never a flag. |
| 40 | FDD-0013#NFR-04: The two hooks match AskUserQuestion only and do local file work only. |
| 41 | FDD-0013#NFR-05: A change in the recorded payload's shape fails the hook tests. |
| 42 | Regression: tests/hooks.test.ts, tests/init.test.ts, tests/upgrade.test.ts, tests/gate.test.ts and tests/approval.test.ts (new) pass (`pnpm vitest run <paths>`) |
| 43 | Linter passes on the changed paths: `eslint` over the changed src/ and tests/ files and `prettier --check` over every changed file |
| 44 | Typecheck passes: `pnpm typecheck` |

## 4. Sub Tasks

| ID | Sub task | Status | Notes |
|---|---|---|---|
| ST-01 | Build the AskUserQuestion payload fixtures from the captured shape | done | parallel: tests/fixtures/ask-user-question/ (new): post-tool-use.json (approval question answered), pre-tool-use.json (answers absent), pre-tool-use-prefilled.json (answers present); shape as in Technical Notes, with placeholder session_id, tool_use_id, transcript_path and cwd |
| ST-02 | Build the question format recogniser and the fingerprint | done | src/approval.ts (new): parse the first line `[kodi-approval] <action> <ID>`, check ID kind per action, approving label, multiSelect false; SHA-256 of LF-normalised text without the leading front-matter block |
| ST-03 | Build the approval store with check, consume and cleanup | done | src/approval.ts (new): `<git rev-parse --git-common-dir>/kodi-approvals/<ID>.<action>.json`; fields id, action, fingerprint, answer, created, expires, session_id, tool_use_id; delete expired or unreadable on every open; check refuses missing, expired, id/action mismatch, fingerprint mismatch (deletes); consume deletes; refusal texts from FDD-0013 §12; resolve the ID's file through src/spec/store.ts and the ticket files |
| ST-04 | Add the approval-question guard | done | src/hooks.ts: new PreToolUse handler for AskUserQuestion; refuse when `tool_input.answers` holds an answer for any approval question, and refuse malformed approval questions (exit 2); unreadable input refuses; extend HookInput with the AskUserQuestion fields |
| ST-05 | Add the approval hook | done | src/hooks.ts: new PostToolUse handler for AskUserQuestion; read answers from `tool_response.answers` keyed by question text; clean the store; approving label writes or replaces the token; any other answer deletes it; unreadable payload or unknown ID writes nothing and exits 2 naming the hook |
| ST-06 | Extend the Edit, Write and Bash guards to the store | done | src/hooks.ts: guardAdr path check for a file_path inside the store; guardPush (Bash matcher) refusal of a command naming `kodi-approvals`; or new handlers on the same matchers |
| ST-07 | Register the two hook subcommands | done | src/commands/hook.ts: add both to `handlers`; names are not pinned by the FDD |
| ST-08 | Wire both hooks in init and upgrade | done | src/commands/init.ts: two KODI_HOOKS entries with matcher `AskUserQuestion`, the guard with onFailure block; src/commands/upgrade.ts reaches them through installHarness/mergeHooks: verify an existing settings.json keeps every other entry |
| ST-09 | Test format, store, guards, hook and wiring | done | tests/approval.test.ts (new), tests/hooks.test.ts, tests/init.test.ts, tests/upgrade.test.ts; pin the hook tests to the ST-01 fixtures; cover worktree store resolution with tests/helpers/git-repo.ts |

## 5. Technical Notes

- Pattern: src/hooks.ts guardAdr and guardPush (exit codes, stderr refusal), stateFile (state under the git dir; use --git-common-dir here)
- Pattern: src/commands/init.ts KODI_HOOKS and mergeHooks for the wiring
- Contract: FDD-0013 §5 requirements, §9 BR-01 to BR-11, §10 token fields, §12 refusal messages
- Captured payload (2026-12-29, temporary PostToolUse hook on AskUserQuestion), top level: `session_id`, `transcript_path`, `cwd`, `hook_event_name: "PostToolUse"`, `tool_name: "AskUserQuestion"`, `tool_use_id`
- Captured payload, `tool_input`: `{ questions: [{ question, header, options: [{ label, description }], multiSelect }], answers: { "<question text>": "<chosen label>" }, annotations: {} }`; `tool_response` holds the same `questions`, `answers` and `annotations`
- PreToolUse: `tool_input.answers` is absent unless the agent pre-filled it; a pre-filled answer was overwritten by the human's real answer in PostToolUse, so the hook reads `tool_response.answers`
- The check and consume functions are a library here; the next ticket calls them from the CLI
- Artifact IDs never appear in code or code comments (ADR-0004)

## 6. Diagrams

## 7. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
| 1 |  |  |  |
