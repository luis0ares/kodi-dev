---
id: FDD-0024
slug: approval-question-token-and-guards
name: Approval question, token and guards
artifact: fdd
type: module
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2027-01-01 13:18 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2027-01-01 13:44 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0018
  - PRD-0010
related_adrs:
  - ADR-0021
  - ADR-0010
  - ADR-0017
superseded_by:
supersedes:
  - FDD-0013
---

# Approval question, token and guards

## Skeleton

1. **Overview** — Approval question format, approval token, its checks and guards.
2. **Scope** — Question, hooks, store, CLI check, guards, approver fields, wiring.
3. **References** — PRD-0010, PRD-0018, ADR-0021, ADR-0010, ADR-0017, FDD-0023, FDD-0022.
4. **Actors** — Human, session, approval hooks, CLI, git, Claude Code.
5. **Functional Requirements** — Format, targets, reason, corrections, guards, token, check, wiring.
6. **Functional Decomposition** — One function per hook, guard and CLI check.
7. **Process Flows** — Approve, deprecate, decline, check, forged answer, store, wiring.
8. **Interfaces with Other Modules** — Lifecycles consume the token; hooks read Claude Code payloads.
9. **Business Rules** — Fixed format, latest answer wins, bound to what was shown.
10. **Data Requirements** — Question lines, hook payload, token file, approver fields.
11. **User Interface** — The approval question as the session shows it.
12. **Error Handling** — Each refusal names the question or the hook.
13. **Non-Functional Requirements** — Fail closed, honest threat model, pinned payload, local work.
14. **Assumptions and Dependencies** — Payload carries the real answer; git identity set.
15. **Diagrams** — Components and the approval token's lifecycle.
16. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The mandatory approval question (its fixed format and options per action, what an approval replaces or corrects, the reason of a deprecation and the corrections taken along), the guard that refuses a forged or wrong question, the hook that turns the human's real answer into a one-use approval token, the approval store, the check the CLI runs before a human-only step, the cleanup, the token-folder guard, the approver fields, and the wiring of the hooks. |
| Purpose | Details PRD-0010, and what PRD-0018 adds to it, to the level of formats, fields, rules, flows and refusals, so the document lifecycle (FDD-0023) and the ticket lifecycle (FDD-0022) only call the check. Replaces FDD-0013: deprecating a document becomes an action of the question, and the token is also bound to what is replaced or corrected, to the reason and to the corrections taken along. |

## 2. Scope

### In Scope

- The fixed format of an approval question, per action: `approve`, `reopen`, `deprecate`, `done`.
- The option labels per action, and which label approves.
- The documents an approval replaces or corrects, the reason of a deprecation, and the corrections a replacement or a deprecation takes along, as lines of the question.
- The approval-question guard (PreToolUse on AskUserQuestion): forged, malformed and wrong approval questions.
- The approval hook (PostToolUse on AskUserQuestion): reading the human's answer, writing or deleting an approval token.
- The approval store under the repository's common git dir: layout, file fields, fingerprint, expiry, cleanup.
- The check the CLI runs before a human-only step, and when the approval token is consumed, kept or deleted.
- The token-folder guard added to the existing Edit, Write and Bash guards.
- The approver fields written on approval.
- `kodi init` and `kodi upgrade` wiring the two hooks.
- The recorded payload the hook tests are pinned to.

### Out of Scope

- Which steps need an approval token, how what is replaced, corrected and taken along is worked out, and where the CLI writes the approver and the reason: FDD-0023 for documents, FDD-0022 for tickets.
- What the skills show before the question, and the Change it loops: FDD-0025 and the skills.
- The ADR edit guard: FDD-0023 holds what it protects.
- The ticket table approval: unchanged; it never needed an approval token.
- Stopping an adversarial agent with a shell (ADR-0021, threat model).

## 3. References

| Reference | Description |
|---|---|
| HLD-0011 | Document statuses: the deprecation by question and the corrections listed in it. |
| HLD-0009 | The origin of the approval by a mandatory question. |
| PRD-0010 | The behaviour of the approval question this FDD details. |
| PRD-0018 | The deprecation with a reason, and the corrections shown before the human confirms. |
| ADR-0021 | The decision: question, hook-minted approval token, what it is bound to, guards, approver record, no escape hatch. |
| ADR-0010 | Hooks fail closed. |
| ADR-0017 | A deterministic law is enforced in the CLI or a hook. |
| FDD-0023 | Document lifecycle: calls the check on approve, deprecate and reopen; computes what is replaced, corrected and taken along; writes the approver and the reason. |
| FDD-0022 | Ticket lifecycle: calls the check on Done; writes the approver on local tickets. |
| FDD-0013 | The version this FDD replaces. |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Human | user | Reads the approval question and picks an option. |
| Session | system | The main-loop: asks the approval question in the fixed format and, on the approving answer, runs the command of the step. |
| Approval-question guard | system | PreToolUse hook on AskUserQuestion; refuses a forged, malformed or wrong approval question before it is shown. |
| Approval hook | system | PostToolUse hook on AskUserQuestion; writes or deletes approval tokens from the human's real answer. |
| kodi CLI | system | `kodi spec set-status`, `kodi spec deprecate` and `kodi tickets set-status`: check, consume and clean approval tokens. |
| git | system | Gives the common git dir and the approver's `user.name` and `user.email`. |
| Claude Code | system | Shows the question; pipes the hook payloads. |

## 5. Functional Requirements

| ID | Requirement | Source |
|---|---|---|
| FR-01 | The first line of an approval question's text is `[kodi-approval] <action> <ID>`: `<action>` is `approve`, `reopen`, `deprecate` or `done`; `<ID>` is an `HLD`, `PRD`, `FDD` or `ADR` ID for `approve`, an `HLD` ID for `reopen`, a `PRD`, `FDD` or `ADR` ID for `deprecate`, a `TASK` ID for `done`. The question's header holds the ID. | PRD-0010#FR-02 |
| FR-02 | After the first line, the question text holds one line each: `Title: <name>`, `Status: <status>`, `Open questions: <n>`, `Path: <path from the project root>`, then, when they apply and in this order, the lines `Replaces`, `Corrects` (FR-30), `Reason` (FR-24) and `Corrections taken along` (FR-25). | PRD-0010#FR-03 |
| FR-03 | Options per action: `approve`, `deprecate` and `done` offer `Approve`, `Change it`, `Not now (Recommended)`; `reopen` offers `Reopen`, `Not now`. The approving label is exactly `Approve`, or exactly `Reopen` for `reopen` only. | PRD-0010#FR-04, PRD-0010#FR-05, PRD-0010#FR-06 |
| FR-04 | An approval question is single-choice; each artifact or ticket gets its own question; one call holds up to 4 questions, and more artifacts take further calls. | PRD-0010#FR-07 |
| FR-05 | The approval-question guard refuses a call in which any approval question arrives with an answer already filled. | PRD-0010#FR-23 |
| FR-06 | The approval-question guard refuses a call holding a malformed approval question: first line starting with `[kodi-approval]` but an unknown action, an ID of the wrong kind for the action, a header without the ID, no option or more than one with the approving label, multi-select on, or a `Replaces`, `Corrects`, `Reason` or `Corrections taken along` line that FR-24 to FR-26 and FR-30 do not allow. | PRD-0010#FR-02 |
| FR-07 | The approval hook reads every approval question of the call and the human's answer to it from the tool's result, keyed by question text. | PRD-0010#FR-14 |
| FR-08 | On the approving label, the approval hook resolves the artifact or ticket file of the ID, computes its fingerprint, and writes the approval token `<ID>.<action>.json` in the approval store, replacing any earlier one. | PRD-0010#FR-14, PRD-0010#FR-16 |
| FR-09 | An approval token expires 10 minutes after it is written and is consumed by the first successful command. | PRD-0010#FR-15 |
| FR-10 | An approval token holds the `session_id` and `tool_use_id` of the payload; neither is checked. | PRD-0010#FR-17 |
| FR-11 | On any answer other than the approving label, the approval hook deletes the pending approval token for the same ID and action. | PRD-0010#FR-13, PRD-0010#FR-18 |
| FR-12 | The approval store is the folder `kodi-approvals` in the directory `git rev-parse --git-common-dir` names, so every worktree of the repository resolves the same store. | PRD-0010#FR-21 |
| FR-13 | Before a human-only step, the CLI loads `<ID>.<action>.json` and refuses unless it exists, its `id` and `action` match the step, it has not expired, its fingerprint equals the fingerprint of the current file, and FR-28 holds. | PRD-0010#FR-19 |
| FR-14 | The CLI deletes the approval token only after the step is written; a step refused for any other reason leaves it for a retry within the window; a change in the content, in what is replaced or corrected, in the reason or in the corrections taken along deletes it. | PRD-0010#FR-20 |
| FR-15 | The approval hook and the CLI delete every expired or unreadable approval token each time they open the store. | PRD-0010#FR-22 |
| FR-16 | The Edit and Write guard refuses a `file_path` that resolves inside the approval store. | PRD-0010#FR-24 |
| FR-17 | The Bash guard refuses a command whose text names the store folder `kodi-approvals`. | PRD-0010#FR-24 |
| FR-18 | On approval of a document or a local ticket the CLI writes two front-matter keys: `approved_by`, `Full Name <email>` from `git config user.name` and `user.email`, and `approved_at`, in the format of `created`; an Azure DevOps ticket gets neither; reopening an HLD removes both; a deprecation changes neither. | PRD-0010#FR-25, PRD-0010#FR-26, PRD-0010#FR-27 |
| FR-19 | When the payload of a call holding an approval question cannot be read, the approval hook writes no approval token and reports, naming itself; the CLI's refusal for a missing approval token names the hook; nothing bypasses the check. | PRD-0010#FR-28 |
| FR-20 | `kodi init` wires the approval-question guard and the approval hook on AskUserQuestion. | PRD-0010#FR-32 |
| FR-21 | `kodi upgrade` adds the two hooks to an existing install's settings when absent, and keeps every other entry. | PRD-0010#FR-33 |
| FR-22 | The hook tests run against a payload of AskUserQuestion recorded from Claude Code and kept with the tests. | PRD-0010#NFR-06 |
| FR-23 | When git `user.name` or `user.email` is unset at approval, the CLI refuses the step before writing anything and keeps the approval token for a retry within the window; the message names `git config`. | PRD-0010#FR-25 |
| FR-24 | A `deprecate` question has the line `Reason: <text>`, one line of 1 to 300 characters; no other action has it. | PRD-0018#FR-23 |
| FR-25 | A question whose step takes corrections along, a `deprecate` or the `approve` of a replacement, has the line `Corrections taken along: <ID>, <ID>`, with every ID in order of number; when the step takes none, the line is absent. | PRD-0018#FR-26 |
| FR-26 | The approval-question guard works out what the step would replace and correct (FDD-0023#BR-45) and the corrections it would take along (FDD-0023#BR-25), and refuses a question whose `Replaces`, `Corrects` or `Corrections taken along` line is missing, wrong or not needed, before the human sees it. | PRD-0018#FR-26 |
| FR-27 | On the approving label, the approval hook writes into the approval token what is replaced and corrected, the corrections taken along and, for `deprecate`, the reason, all as the question showed them. | PRD-0018#FR-39 |
| FR-28 | Before an `approve` or a `deprecate`, the CLI works out again what is replaced, corrected and taken along, and refuses when any of them differs from the token's; before a `deprecate`, it also refuses when `--reason` differs from the token's reason. | PRD-0018#FR-39 |
| FR-29 | A `deprecate` question is also asked for a document already `deprecated` with no reason; its status line says `deprecated`, and its answer allows only the reason to be recorded (FDD-0023#FR-22). | PRD-0018#FR-36 |
| FR-30 | An `approve` question of a document that replaces others has the line `Replaces: <ID>, <ID>`, with every ID in order of number, and one of a document that corrects another has the line `Corrects: <ID>`; each line is absent when there is none, and no other action has them. | PRD-0018#FR-16 |

## 6. Functional Decomposition

| Function | Description | Related requirements |
|---|---|---|
| Question format | Builds and recognises the first line, the summary lines, what is replaced or corrected, the reason, the corrections taken along and the options of an approval question. | FR-01, FR-02, FR-03, FR-04, FR-24, FR-25, FR-29, FR-30 |
| Approval-question guard | Refuses forged, malformed and wrong approval questions before they are shown. | FR-05, FR-06, FR-26 |
| Approval hook | Reads the real answer; writes, replaces or deletes approval tokens. | FR-07, FR-08, FR-10, FR-11, FR-19, FR-27 |
| Fingerprint | Hashes the file of an ID without its front matter. | FR-08, FR-13 |
| Approval store | Resolves the folder under the common git dir; reads, writes, deletes and cleans approval tokens. | FR-09, FR-12, FR-15 |
| Approval check | The call FDD-0023 and FDD-0022 make before a human-only step, and the consume after it. | FR-13, FR-14, FR-19, FR-28 |
| Token-folder guard | Extends the Edit, Write and Bash guards to the store. | FR-16, FR-17 |
| Approver fields | Builds `approved_by` and `approved_at` from git; refuses when the git identity is unset. | FR-18, FR-23 |
| Wiring | Adds the two hooks in `kodi init` and merges them in `kodi upgrade`. | FR-20, FR-21 |
| Payload fixture | The recorded payload the tests read. | FR-22 |

## 7. Process Flows

### Ask and approve

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Session | For a document, reads what it replaces, what it corrects and the corrections taken along from `kodi spec get <ID>` (FDD-0023#FR-42). | It knows which of the lines of FR-25 and FR-30 the question needs. |
| 2 | Session | Calls AskUserQuestion with one approval question per artifact or ticket, in the fixed format. | The approval-question guard runs first. |
| 3 | Approval-question guard | Checks every question whose first line starts with `[kodi-approval]`. | Refused when one is malformed, wrong or arrives answered; else allowed. |
| 4 | Human | Picks `Approve` (or `Reopen` on a reopen question). | Claude Code returns the answers. |
| 5 | Approval hook | Cleans the store, reads each approval question and its answer, resolves the file of the ID, fingerprints it. | Writes `<ID>.<action>.json` with fingerprint, what is replaced and corrected, corrections taken along, expiry 10 minutes ahead, `session_id` and `tool_use_id`. |
| 6 | Session | Runs the command of the step (`kodi spec set-status <ID> approved`, `kodi spec set-status <HLD> draft`, `kodi spec deprecate <ID> --reason "<text>"`, or `kodi tickets set-status <key> Done`). | The CLI runs the approval check (below). |

### Ask and deprecate

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Session | Writes the reason as one line, and shows the human the document and the name of each correction taken along. | The human has read what the question is about. |
| 2 | Session | Asks the `deprecate` question with the `Reason` line and, when needed, the `Corrections taken along` line. | The guard checks both lines. |
| 3 | Human | Picks `Approve`. | The approval hook writes `<ID>.deprecate.json` with the reason and the corrections. |
| 4 | Human | Picks `Change it` instead. | The session asks what to change, usually the reason, and asks the question again; the pending approval token is deleted. |
| 5 | Session | After `Approve`, runs `kodi spec deprecate <ID> --reason "<text>"` with the text of the `Reason` line. | The CLI compares it with the approval token. |

### Decline

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Human | Picks `Change it` or `Not now`. | Claude Code returns the answer. |
| 2 | Approval hook | Deletes `<ID>.<action>.json` when present. | No approval token is pending for that ID and action; status unchanged. |

### Approval check in the CLI

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | CLI | Cleans the store; loads `<ID>.<action>.json`. | Refused when missing or expired. |
| 2 | CLI | Compares `id`, `action` and the fingerprint of the current file. | Refused on a mismatch; a fingerprint mismatch deletes the approval token. |
| 3 | CLI | For `approve` and `deprecate`, works out what is replaced, corrected and taken along now and compares them; for `deprecate`, compares `--reason`. | Refused on a difference; the approval token is deleted. |
| 4 | CLI | Runs the step's own preconditions (FDD-0023, FDD-0022). | Refused on failure; the approval token stays for a retry within the window. |
| 5 | CLI | Writes the step: the approver fields on an approval, the reason on a deprecation. | The approval token is deleted. |

### Forged answer

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Session | Calls AskUserQuestion with an approval question and an answer already filled. | The approval-question guard refuses the call; nothing is shown and no approval token is written. |

### Target or corrections left out of the question

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Session | Asks to approve ADR-0031, which replaces ADR-0013, without naming ADR-0013 or its correction ADR-0020. | The approval-question guard refuses the call and gives the lines the question needs; the human sees nothing. |
| 2 | Session | Asks again with `Replaces: ADR-0013` and `Corrections taken along: ADR-0020`. | The question is shown. |

### Target changed after the answer

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Human | Answers `Approve` to a question that says `Replaces: ADR-0013`. | The approval token holds ADR-0013. |
| 2 | Agent | Names ADR-0031 as the replacement of ADR-0008 too, then runs the approval. | The CLI refuses and deletes the approval token; no document changes. |
| 3 | Session | Asks the question again, with `Replaces: ADR-0008, ADR-0013`. | The human decides on what is now true. |

### Write into the store

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Session | Runs an Edit or Write into the store, or a Bash command naming `kodi-approvals`. | The guard refuses it. |

### Wire the hooks

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Human | Runs `kodi init` on a new project, or `kodi upgrade` on an existing one. | The settings hold a PreToolUse and a PostToolUse entry on AskUserQuestion; other entries are kept. |

## 8. Interfaces with Other Modules

| Module / System | Direction (consumes / provides) | What is exchanged |
|---|---|---|
| Document lifecycle (FDD-0023) | provides | The approval check for `approve`, `deprecate` and `reopen`; the approver fields |
| Document lifecycle (FDD-0023) | consumes | What a step on a document would replace, correct and take along |
| Ticket lifecycle (FDD-0022) | provides | The approval check for `done`; the approver fields on local tickets |
| Spec store and ticket files | consumes | The file of an ID, to fingerprint |
| Existing guards (ADR-0010) | provides | The store path the Edit, Write and Bash guards refuse |
| Claude Code hooks | consumes | PreToolUse and PostToolUse payloads of AskUserQuestion |
| git | consumes | `git rev-parse --git-common-dir`; `git config user.name` and `user.email` |
| `kodi init`, `kodi upgrade` | provides | The two hook entries for the settings |

## 9. Business Rules

| ID | Rule |
|---|---|
| BR-01 | A question is an approval question exactly when its first line starts with `[kodi-approval]`; the guard and the hook use the same recognition. |
| BR-02 | Only the approving label approves: `Approve` for `approve`, `deprecate` and `done`, `Reopen` for `reopen`; `Reopen` approves nothing else. |
| BR-03 | Every other answer, including a free-text answer, is a decline. |
| BR-04 | The latest answer wins: an approving answer replaces an earlier approval token; a decline deletes it. |
| BR-05 | One approval token per ID and action; it is single-use and valid 10 minutes from writing, on the local clock. |
| BR-06 | The fingerprint is the SHA-256 of the file's text after line endings are normalised to LF and the leading front-matter block is removed, so `kodi spec lint --fix` front-matter rewrites do not change it. |
| BR-07 | The CLI checks ID, action, expiry, fingerprint, what is replaced and corrected, the corrections taken along and, for a deprecation, the reason; `session_id` and `tool_use_id` are audit only. |
| BR-08 | The approval token is consumed only after the step is written; a refusal for a precondition keeps it; a mismatch of fingerprint, of what is replaced or corrected, of the corrections taken along or of the reason deletes it, so anything that changed needs the question again. |
| BR-09 | Every hook fails closed: unreadable input writes no approval token (ADR-0010). |
| BR-10 | There is no escape hatch: no flag, variable or file lets a human-only step pass without an approval token. |
| BR-11 | Only the approval hook writes the store, and only the hook and the CLI delete from it; Edit, Write and Bash into it are refused. |
| BR-12 | The approver is `Full Name <email>` from git; documents and local tickets get it; Azure DevOps tickets do not; reopening an HLD removes it. |
| BR-13 | An unset git `user.name` or `user.email` refuses the approval before anything is written; the approval token is kept for a retry within the window. |
| BR-14 | An approval token for one action never serves another: a token to approve a document does not deprecate it. |
| BR-15 | The documents replaced and the corrections taken along are compared as sets of IDs, the document corrected as one ID, the reason as text with the spaces at both ends removed; any other difference counts. |
| BR-16 | The fingerprint does not cover links, which are in the front matter; what is replaced, corrected and taken along is in the approval token instead. |
| BR-17 | Approving one document can change what another replaces, corrects or takes along; a later answer of the same call for which one of them changed is refused, and its question is asked again. |
| BR-18 | The guard fails closed on a document it cannot read: with no way to work out what the step reaches, the question is not shown (ADR-0010). |
| BR-19 | After a crash in the middle of a step, documents already moved by that step still count as replaced, corrected or taken along (FDD-0023, "Write several documents as one group"), so the same approval token lets it finish. |

## 10. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| Approval question | `header` | string | yes | The ID. |
| Approval question | `question` | string | yes | First line `[kodi-approval] <action> <ID>`, then the four summary lines of FR-02, then the lines below when they apply. |
| Approval question | `Replaces:` line | list of IDs | no | `approve` of a PRD, FDD or ADR; IDs of its own kind separated by a comma and a space, in order of number; absent when there is none. |
| Approval question | `Corrects:` line | ID | no | `approve` of a PRD, FDD or ADR; one ID of its own kind; absent when there is none. |
| Approval question | `Reason:` line | string | no | `deprecate` only, and always there; one line, 1 to 300 characters. |
| Approval question | `Corrections taken along:` line | list of IDs | no | `approve` of a PRD, FDD or ADR, and `deprecate`; IDs separated by a comma and a space, in order of number; absent when there is none. |
| Approval question | `options[].label` | string | yes | The labels of FR-03 for the action; exactly one approving label. |
| Approval question | `multiSelect` | boolean | yes | `false`. |
| PreToolUse payload | answers in the tool input | map | no | Must be absent or empty for every approval question. |
| PostToolUse payload | `session_id` | string | yes | Not empty. |
| PostToolUse payload | `tool_use_id` | string | yes | Not empty. |
| PostToolUse payload | answers in the tool result | map | yes | {question text: option label}, at the path the recorded payload holds. |
| Approval token | `id` | string | yes | The ID of the first line. |
| Approval token | `action` | string | yes | `approve`, `reopen`, `deprecate` or `done`. |
| Approval token | `fingerprint` | string | yes | 64 lowercase hex characters (BR-06). |
| Approval token | `replaces` | list of IDs | yes | The IDs of the `Replaces` line; an empty list when the question has none. |
| Approval token | `corrects` | string | no | The ID of the `Corrects` line; absent when the question has none. |
| Approval token | `corrections` | list of IDs | yes | The IDs of the `Corrections taken along` line; an empty list when the question has none. |
| Approval token | `reason` | string | no | `deprecate` only, and required there: the text of the `Reason` line. |
| Approval token | `answer` | string | yes | The approving label. |
| Approval token | `created` | string | yes | ISO 8601, UTC. |
| Approval token | `expires` | string | yes | ISO 8601, UTC; `created` plus 10 minutes. |
| Approval token | `session_id` | string | yes | From the payload; audit only. |
| Approval token | `tool_use_id` | string | yes | From the payload; audit only. |
| Approval token file | name | string | yes | `<ID>.<action>.json`, in `<git common dir>/kodi-approvals/`. |
| Front matter | `approved_by` | string | no | Written on approval of a document or a local ticket; `Full Name <email>` from `git config`. |
| Front matter | `approved_at` | string | no | Written with `approved_by`; `YYYY-MM-DD HH:MM (UTC±HH:MM)`, as `created`. |
| Front matter | `deprecated_reason` | string | no | Written by a deprecation from the reason the approval token holds (FDD-0023). |

## 11. User Interface

| Screen | Element | Behavior |
|---|---|---|
| Claude Code session | Approval question | Shown after the sections the skill already displays; header the ID; text the marker line, the four summary lines and, when they apply, what is replaced, what is corrected, the reason and the corrections taken along. |
| Claude Code session | Options | `Approve`, `Change it`, `Not now (Recommended)` for `approve`, `deprecate` and `done`; `Reopen`, `Not now` for `reopen`; single choice. |
| Claude Code session | Several artifacts | One question each, up to 4 per call, shown together. |
| Claude Code session | Example: approval of a replacement, one text line per item | `[kodi-approval] approve ADR-0031`; `Title: One store per project`; `Status: review`; `Open questions: 0`; `Path: docs/hld/0012-storage/adrs/adr-0031-one-store-per-project.md`; `Replaces: ADR-0013`; `Corrections taken along: ADR-0020, ADR-0024` |
| Claude Code session | Example: approval of a correction | The same first lines for the correction, then `Corrects: ADR-0013` |
| Claude Code session | Example: deprecation, one text line per item | `[kodi-approval] deprecate ADR-0013`; `Title: Neutral role-based sub-agents`; `Status: amended`; `Open questions: 0`; `Path: docs/hld/0008-agent-harness/adrs/adr-0013-neutral-role-based-sub-agents.md`; `Reason: The project no longer uses sub-agents`; `Corrections taken along: ADR-0020` |
| Claude Code session | Before a question that reaches other documents | The session shows the ID and name of each document replaced, corrected or taken along, and what happens to it. |

### Design References

| Reference | Link |
|---|---|
| None | N/A: the question is text in a terminal session, with no mockup. |

## 12. Error Handling

| Condition | System response | Message |
|---|---|---|
| Approval question with an answer already filled | The guard refuses the call (exit 2). | `refused: the approval question for <ID> arrived with its answer filled in. Ask it with no answer; only the human answers it.` |
| Malformed approval question | The guard refuses the call (exit 2). | `refused: the approval question for <ID> is not in kodi's format: <what is wrong>. See the kodi-cli skill.` |
| `deprecate` question with no usable reason | The guard refuses the call, as malformed. | `<what is wrong>` is `deprecate needs one line "Reason: <why>", at most 300 characters` |
| `Reason` line on another action | The guard refuses the call, as malformed. | `<what is wrong>` is `only a deprecate question has a Reason line` |
| `Replaces` or `Corrects` line missing, wrong or not needed | The guard refuses the call, as malformed. | `<what is wrong>` is `it must have the line "Replaces: <IDs>"`, `it must have the line "Corrects: <ID>"`, or `it replaces nothing: remove the line`, or `corrects nothing` |
| `Corrections taken along` line missing, wrong or not needed | The guard refuses the call, as malformed. | `<what is wrong>` is `it must have the line "Corrections taken along: <IDs>"`, or `no correction is taken along: remove the line` |
| The guard cannot read the document of the question | The guard refuses the call (exit 2). | `kodi approval guard: <ID> could not be read, so what it replaces, corrects or takes along is unknown; the question is not shown.` |
| Payload unreadable after an approval question | The approval hook writes nothing and reports (exit 2). | `kodi approval hook: could not read the human's answer; no approval recorded. The Claude Code payload may have changed; a kodi release fixes it.` |
| File of the ID not found when writing | The approval hook writes nothing and reports (exit 2). | `kodi approval hook: <ID> not found; no approval recorded.` |
| No approval token for the step | The CLI refuses (exit 1). | `refused: <ID> needs the human's "<label>" on the approval question (<action>). Ask it, then run this command again. If it was answered, the approval hook recorded nothing: check it is wired (kodi upgrade).` |
| Approval token expired | The CLI deletes it and refuses. | `refused: the approval of <ID> (<action>) expired. Ask the approval question again.` |
| Fingerprint mismatch | The CLI deletes the approval token and refuses. | `refused: <ID> changed after the human approved it. Ask the approval question again.` |
| What is replaced or corrected differs from the approval token's | The CLI deletes the approval token and refuses. | `refused: what <ID> replaces changed after the human answered (shown: <IDs or none>; now: <IDs or none>). Ask the approval question again.`, or `what <ID> corrects` |
| Corrections differ from the approval token's | The CLI deletes the approval token and refuses. | `refused: the corrections <ID> takes along changed after the human answered (shown: <IDs or none>; now: <IDs or none>). Ask the approval question again.` |
| `--reason` differs from the approval token's | The CLI deletes the approval token and refuses. | `refused: the reason is not the one the human approved for <ID>. Ask the approval question again.` |
| Edit, Write or Bash into the store | The guard refuses (exit 2). | `refused: <path> is kodi's approval store; only the approval hook writes it. Ask the approval question instead.` |
| git `user.name` or `user.email` unset on approval | The CLI refuses before writing anything; the approval token is kept for a retry within the window. | `refused: <ID> cannot record its approver: git user.name or user.email is not set. Run git config user.name "<name>" and git config user.email "<email>", then run this command again.` |

## 13. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Reliability | The guard and the hook fail closed: any unreadable input allows no approval (ADR-0010). |
| NFR-02 | Security | The protection stops an agent's habit of approving or deprecating by itself, not an adversarial agent with a shell (ADR-0021). |
| NFR-03 | Usability | Every refusal names the missing question or the hook, never a flag that would replace the answer. |
| NFR-04 | Performance | The two hooks match AskUserQuestion only and do local file work only; the guard reads documents only when a question is an approval of one. |
| NFR-05 | Testability | A change in the recorded payload's shape fails the hook tests. |
| NFR-06 | Security | The human approves what the question showed: content, what is replaced or corrected, reason and corrections taken along; a change in any of them needs the question again (ADR-0021). |

## 14. Assumptions and Dependencies

### Assumptions

- The PostToolUse payload of AskUserQuestion keeps carrying the human's real answers keyed by question text (observed 2026-12-29, undocumented).
- Pre-filled answers stay ineffective; the guard covers the case where they become effective.
- Ten minutes is long enough between the answer and the command.
- The session and the CLI run in the same repository, so they resolve the same common git dir.
- An approval token written by an older kodi, with no list of what is replaced or taken along, reads as unreadable: it is deleted and the question is asked again.

### Dependencies

| Dependency | Owner |
|---|---|
| PRD-0010: approval by a mandatory question | kodi |
| PRD-0018: documents, kinds, types and statuses | kodi |
| ADR-0021, ADR-0010, ADR-0017 | kodi |
| FDD-0023, FDD-0022: the callers of the check | kodi |
| Claude Code AskUserQuestion, PreToolUse and PostToolUse | External |
| git | External |

## 15. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for the approval question, token and guards
    Container_Boundary(kodi, "kodi") {
        Component(qguard, "Approval-question guard", "kodi hook, PreToolUse AskUserQuestion", "Refuses forged, malformed or wrong approval questions")
        Component(ahook, "Approval hook", "kodi hook, PostToolUse AskUserQuestion", "Writes or deletes approval tokens")
        Component(store, "Approval store", "git common dir/kodi-approvals", "One file per ID and action")
        Component(check, "Approval check", "kodi spec, kodi tickets", "Check, consume, clean")
        Component(corr, "Reach of a step", "src/spec/lifecycle.ts", "What a step replaces, corrects and takes along")
        Component(fguard, "Token-folder guard", "Edit, Write and Bash guards", "Refuses writes into the store")
    }
    Component_Ext(cc, "Claude Code", "AskUserQuestion", "Shows the question, pipes payloads")
    Component_Ext(git, "git", "CLI", "Common git dir, user identity")
    Rel(cc, qguard, "PreToolUse payload")
    Rel(cc, ahook, "PostToolUse payload")
    Rel(qguard, corr, "Compares the lines of the question")
    Rel(ahook, store, "Writes, deletes")
    Rel(check, store, "Reads, consumes")
    Rel(check, corr, "Compares the token")
    Rel(check, git, "Reads approver")
    Rel(fguard, store, "Protects")
```

### Other Diagrams

```mermaid
stateDiagram-v2
    [*] --> Pending: human answers the approving label
    Pending --> Pending: approving label again (replaced)
    Pending --> [*]: decline (deleted)
    Pending --> [*]: expired (deleted on next touch)
    Pending --> [*]: content, target, reason or corrections changed (deleted)
    Pending --> Pending: step refused by a precondition (kept)
    Pending --> [*]: step written (consumed)
```

## 16. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
