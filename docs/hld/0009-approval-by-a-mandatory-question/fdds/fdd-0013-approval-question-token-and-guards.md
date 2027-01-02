---
id: FDD-0013
slug: approval-question-token-and-guards
name: Approval question, token and guards
artifact: fdd
type: module
status: superseded
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 23:53 (UTC-03:00)
open_questions: 0
derived_from:
  - PRD-0010
related_adrs:
  - ADR-0015
  - ADR-0010
  - ADR-0017
superseded_by: FDD-0024
---

# Approval question, token and guards

## Skeleton

1. **Overview** — Approval question format, approval token, its checks and guards.
2. **Scope** — Question, hooks, store, CLI check, guards, approver fields, wiring.
3. **References** — HLD-0009, PRD-0010, ADR-0015, ADR-0010, ADR-0017, FDD-0014, FDD-0015.
4. **Actors** — Human, session, approval hooks, CLI, git, Claude Code.
5. **Functional Requirements** — Format, options, guards, token, check, consume, cleanup, wiring.
6. **Functional Decomposition** — One function per hook, guard and CLI check.
7. **Process Flows** — Approve, decline, check, forged answer, store write, wiring.
8. **Interfaces with Other Modules** — Lifecycles consume the token; hooks read Claude Code payloads.
9. **Business Rules** — Fixed format, latest answer wins, fail closed, single use.
10. **Data Requirements** — Question fields, hook payload, token file, approver fields.
11. **User Interface** — The approval question as the session shows it.
12. **Error Handling** — Each refusal names the question or the hook.
13. **Non-Functional Requirements** — Fail closed, honest threat model, pinned payload, local work.
14. **Assumptions and Dependencies** — Payload carries the real answer; git identity set.
15. **Diagrams** — Components and the approval token's lifecycle.
16. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | The mandatory approval question (its fixed format and options per action), the guard that refuses a forged question, the hook that turns the human's real answer into a one-use approval token, the approval store, the check the CLI runs before a human-only step, the cleanup, the token-folder guard, the approver fields, and the wiring of the hooks. |
| Purpose | Details PRD-0010 to the level of formats, fields, rules, flows and refusals, so the document lifecycle (FDD-0014) and the ticket lifecycle (FDD-0015) only call the check. |

## 2. Scope

### In Scope

- The fixed format of an approval question, per action: `approve`, `reopen`, `done`.
- The option labels per action, and which label approves.
- The approval-question guard (PreToolUse on AskUserQuestion): forged and malformed approval questions.
- The approval hook (PostToolUse on AskUserQuestion): reading the human's answer, writing or deleting an approval token.
- The approval store under the repository's common git dir: layout, file fields, fingerprint, expiry, cleanup.
- The check the CLI runs before a human-only step, and when the approval token is consumed, kept or deleted.
- The token-folder guard added to the existing Edit, Write and Bash guards.
- The approver fields written on approval.
- `kodi init` and `kodi upgrade` wiring the two new hooks.
- The recorded payload the hook tests are pinned to.

### Out of Scope

- Which status moves need an approval token, and where the CLI writes the approver: FDD-0014 for documents, FDD-0015 for tickets.
- What the skills show before the question, and the Change it loops: FDD-0016 and the skills.
- The ticket table approval: unchanged; it never needed an approval token.
- Stopping an adversarial agent with a shell (ADR-0015, threat model).

## 3. References

| Reference | Description |
|---|---|
| HLD-0009 | Approval by a mandatory question. |
| PRD-0010 | The behaviour this FDD details. |
| ADR-0015 | The decision: question, hook-minted approval token, guards, approver record, no escape hatch. |
| ADR-0010 | Hooks fail closed. |
| ADR-0017 | A deterministic law is enforced in the CLI or a hook. |
| FDD-0014 | Document lifecycle: calls the check on approve and reopen; writes and clears the approver. |
| FDD-0015 | Ticket lifecycle: calls the check on Done; writes the approver on local tickets. |

## 4. Actors

| Actor | Type (user / system) | Description |
|---|---|---|
| Human | user | Reads the approval question and picks an option. |
| Session | system | The main-loop: asks the approval question in the fixed format and, on the approving answer, runs the approval command. |
| Approval-question guard | system | PreToolUse hook on AskUserQuestion; refuses a forged or malformed approval question before it is shown. |
| Approval hook | system | PostToolUse hook on AskUserQuestion; writes or deletes approval tokens from the human's real answer. |
| kodi CLI | system | `kodi spec set-status` and `kodi tickets set-status`: check, consume and clean approval tokens. |
| git | system | Gives the common git dir and the approver's `user.name` and `user.email`. |
| Claude Code | system | Shows the question; pipes the hook payloads. |

## 5. Functional Requirements

| ID | Requirement | Source |
|---|---|---|
| FR-01 | The first line of an approval question's text is `[kodi-approval] <action> <ID>`: `<action>` is `approve`, `reopen` or `done`; `<ID>` is an `HLD`, `PRD`, `FDD` or `ADR` ID for `approve`, an `HLD` ID for `reopen`, a `TASK` ID for `done`. The question's header holds the ID. | PRD-0010#FR-02 |
| FR-02 | After the first line, the question text holds one line each: `Title: <name>`, `Status: <status>`, `Open questions: <n>`, `Path: <path from the project root>`. | PRD-0010#FR-03 |
| FR-03 | Options per action: `approve` and `done` offer `Approve`, `Change it`, `Not now (Recommended)`; `reopen` offers `Reopen`, `Not now`. The approving label is exactly `Approve`, or exactly `Reopen` for `reopen` only. | PRD-0010#FR-04, PRD-0010#FR-05, PRD-0010#FR-06 |
| FR-04 | An approval question is single-choice; each artifact or ticket gets its own question; one call holds up to 4 questions, and more artifacts take further calls. | PRD-0010#FR-07 |
| FR-05 | The approval-question guard refuses a call in which any approval question arrives with an answer already filled. | PRD-0010#FR-23 |
| FR-06 | The approval-question guard refuses a call holding a malformed approval question: first line starting with `[kodi-approval]` but an unknown action, an ID of the wrong kind for the action, no option with the approving label, or multi-select on. | PRD-0010#FR-02 |
| FR-07 | The approval hook reads every approval question of the call and the human's answer to it from the tool's result, keyed by question text. | PRD-0010#FR-14 |
| FR-08 | On the approving label, the approval hook resolves the artifact or ticket file of the ID, computes its fingerprint, and writes the approval token `<ID>.<action>.json` in the approval store, replacing any earlier one. | PRD-0010#FR-14, PRD-0010#FR-16 |
| FR-09 | An approval token expires 10 minutes after it is written and is consumed by the first successful command. | PRD-0010#FR-15 |
| FR-10 | An approval token holds the `session_id` and `tool_use_id` of the payload; neither is checked. | PRD-0010#FR-17 |
| FR-11 | On any answer other than the approving label, the approval hook deletes the pending approval token for the same ID and action. | PRD-0010#FR-13, PRD-0010#FR-18 |
| FR-12 | The approval store is the folder `kodi-approvals` in the directory `git rev-parse --git-common-dir` names, so every worktree of the repository resolves the same store. | PRD-0010#FR-21 |
| FR-13 | Before a human-only move, the CLI loads `<ID>.<action>.json` and refuses unless it exists, its `id` and `action` match the move, it has not expired, and its fingerprint equals the fingerprint of the current file. | PRD-0010#FR-19 |
| FR-14 | The CLI deletes the approval token only after the move is written; a move refused for any other reason leaves it for a retry within the window; a fingerprint mismatch deletes it. | PRD-0010#FR-20 |
| FR-15 | The approval hook and the CLI delete every expired or unreadable approval token each time they open the store. | PRD-0010#FR-22 |
| FR-16 | The Edit and Write guard refuses a `file_path` that resolves inside the approval store. | PRD-0010#FR-24 |
| FR-17 | The Bash guard refuses a command whose text names the store folder `kodi-approvals`. | PRD-0010#FR-24 |
| FR-18 | On approval of a document or a local ticket the CLI writes two front-matter keys: `approved_by`, `Full Name <email>` from `git config user.name` and `user.email`, and `approved_at`, in the format of `created`; an Azure DevOps ticket gets neither; reopening an HLD removes both. | PRD-0010#FR-25, PRD-0010#FR-26, PRD-0010#FR-27 |
| FR-19 | When the payload of a call holding an approval question cannot be read, the approval hook writes no approval token and reports, naming itself; the CLI's refusal for a missing approval token names the hook; nothing bypasses the check. | PRD-0010#FR-28 |
| FR-20 | `kodi init` wires the approval-question guard and the approval hook on AskUserQuestion. | PRD-0010#FR-32 |
| FR-21 | `kodi upgrade` adds the two hooks to an existing install's settings when absent, and keeps every other entry. | PRD-0010#FR-33 |
| FR-22 | The hook tests run against a payload of AskUserQuestion recorded from Claude Code and kept with the tests. | PRD-0010#NFR-06 |
| FR-23 | When git `user.name` or `user.email` is unset at approval, the CLI refuses the move before writing anything and keeps the approval token for a retry within the window; the message names `git config`. | PRD-0010#FR-25 |

## 6. Functional Decomposition

| Function | Description | Related requirements |
|---|---|---|
| Question format | Builds and recognises the first line, the summary lines and the options of an approval question. | FR-01, FR-02, FR-03, FR-04 |
| Approval-question guard | Refuses forged and malformed approval questions before they are shown. | FR-05, FR-06 |
| Approval hook | Reads the real answer; writes, replaces or deletes approval tokens. | FR-07, FR-08, FR-10, FR-11, FR-19 |
| Fingerprint | Hashes the file of an ID without its front matter. | FR-08, FR-13 |
| Approval store | Resolves the folder under the common git dir; reads, writes, deletes and cleans approval tokens. | FR-09, FR-12, FR-15 |
| Approval check | The call FDD-0014 and FDD-0015 make before a human-only move, and the consume after it. | FR-13, FR-14, FR-19 |
| Token-folder guard | Extends the Edit, Write and Bash guards to the store. | FR-16, FR-17 |
| Approver fields | Builds `approved_by` and `approved_at` from git; refuses when the git identity is unset. | FR-18, FR-23 |
| Wiring | Adds the two hooks in `kodi init` and merges them in `kodi upgrade`. | FR-20, FR-21 |
| Payload fixture | The recorded payload the tests read. | FR-22 |

## 7. Process Flows

### Ask and approve

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Session | Calls AskUserQuestion with one approval question per artifact or ticket, in the fixed format. | The approval-question guard runs first. |
| 2 | Approval-question guard | Checks every question whose first line starts with `[kodi-approval]`. | Refused when one is malformed or arrives answered; else allowed. |
| 3 | Human | Picks `Approve` (or `Reopen` on a reopen question). | Claude Code returns the answers. |
| 4 | Approval hook | Cleans the store, reads each approval question and its answer, resolves the file of the ID, fingerprints it. | Writes `<ID>.<action>.json` with fingerprint, expiry 10 minutes ahead, `session_id` and `tool_use_id`. |
| 5 | Session | Runs the approval command (`kodi spec set-status <ID> approved`, `kodi spec set-status <HLD> draft`, or `kodi tickets set-status <key> Done`). | The CLI runs the approval check (below). |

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
| 3 | CLI | Runs the move's own preconditions (FDD-0014, FDD-0015). | Refused on failure; the approval token stays for a retry within the window. |
| 4 | CLI | Writes the move and the approver fields. | The approval token is deleted. |

### Forged answer

| Step | Actor | Action | Result |
|---|---|---|---|
| 1 | Session | Calls AskUserQuestion with an approval question and an answer already filled. | The approval-question guard refuses the call; nothing is shown and no approval token is written. |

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
| Document lifecycle (FDD-0014) | provides | The approval check for `approve` and `reopen`; the approver fields |
| Ticket lifecycle (FDD-0015) | provides | The approval check for `done`; the approver fields on local tickets |
| Spec store and ticket files | consumes | The file of an ID, to fingerprint |
| Existing guards (ADR-0010) | provides | The store path the Edit, Write and Bash guards refuse |
| Claude Code hooks | consumes | PreToolUse and PostToolUse payloads of AskUserQuestion |
| git | consumes | `git rev-parse --git-common-dir`; `git config user.name` and `user.email` |
| `kodi init`, `kodi upgrade` | provides | The two hook entries for the settings |

## 9. Business Rules

| ID | Rule |
|---|---|
| BR-01 | A question is an approval question exactly when its first line starts with `[kodi-approval]`; the guard and the hook use the same recognition. |
| BR-02 | Only the approving label approves: `Approve` for `approve` and `done`, `Reopen` for `reopen`; `Reopen` approves nothing else. |
| BR-03 | Every other answer, including a free-text answer, is a decline. |
| BR-04 | The latest answer wins: an approving answer replaces an earlier approval token; a decline deletes it. |
| BR-05 | One approval token per ID and action; it is single-use and valid 10 minutes from writing, on the local clock. |
| BR-06 | The fingerprint is the SHA-256 of the file's text after line endings are normalised to LF and the leading front-matter block is removed, so `kodi spec lint --fix` front-matter rewrites do not change it. |
| BR-07 | The CLI checks ID, action, expiry and fingerprint; `session_id` and `tool_use_id` are audit only. |
| BR-08 | The approval token is consumed only after the move is written; a refusal for a precondition keeps it; a fingerprint mismatch deletes it, so changed content needs the question again. |
| BR-09 | Every hook fails closed: unreadable input writes no approval token (ADR-0010). |
| BR-10 | There is no escape hatch: no flag, variable or file lets a human-only move pass without an approval token. |
| BR-11 | Only the approval hook writes the store, and only the hook and the CLI delete from it; Edit, Write and Bash into it are refused. |
| BR-12 | The approver is `Full Name <email>` from git; documents and local tickets get it; Azure DevOps tickets do not; reopening an HLD removes it. |
| BR-13 | An unset git `user.name` or `user.email` refuses the approval before anything is written; the approval token is kept for a retry within the window. |

## 10. Data Requirements

| Entity | Field | Type | Required | Validation |
|---|---|---|---|---|
| Approval question | `header` | string | yes | The ID. |
| Approval question | `question` | string | yes | First line `[kodi-approval] <action> <ID>`, then the four summary lines of FR-02. |
| Approval question | `options[].label` | string | yes | The labels of FR-03 for the action; exactly one approving label. |
| Approval question | `multiSelect` | boolean | yes | `false`. |
| PreToolUse payload | answers in the tool input | map | no | Must be absent or empty for every approval question. |
| PostToolUse payload | `session_id` | string | yes | Not empty. |
| PostToolUse payload | `tool_use_id` | string | yes | Not empty. |
| PostToolUse payload | answers in the tool result | map | yes | {question text: option label}, at the path the recorded payload holds. |
| Approval token | `id` | string | yes | The ID of the first line. |
| Approval token | `action` | string | yes | `approve`, `reopen` or `done`. |
| Approval token | `fingerprint` | string | yes | 64 lowercase hex characters (BR-06). |
| Approval token | `answer` | string | yes | The approving label. |
| Approval token | `created` | string | yes | ISO 8601, UTC. |
| Approval token | `expires` | string | yes | ISO 8601, UTC; `created` plus 10 minutes. |
| Approval token | `session_id` | string | yes | From the payload; audit only. |
| Approval token | `tool_use_id` | string | yes | From the payload; audit only. |
| Approval token file | name | string | yes | `<ID>.<action>.json`, in `<git common dir>/kodi-approvals/`. |
| Front matter | `approved_by` | string | no | Written on approval of a document or a local ticket; `Full Name <email>` from `git config`. |
| Front matter | `approved_at` | string | no | Written with `approved_by`; `YYYY-MM-DD HH:MM (UTC±HH:MM)`, as `created`. |

## 11. User Interface

| Screen | Element | Behavior |
|---|---|---|
| Claude Code session | Approval question | Shown after the sections the skill already displays; header the ID; text the marker line and the four summary lines. |
| Claude Code session | Options | `Approve`, `Change it`, `Not now (Recommended)` for `approve` and `done`; `Reopen`, `Not now` for `reopen`; single choice. |
| Claude Code session | Several artifacts | One question each, up to 4 per call, shown together. |

### Design References

| Reference | Link |
|---|---|
| None | N/A: the question is text in a terminal session, with no mockup. |

## 12. Error Handling

| Condition | System response | Message |
|---|---|---|
| Approval question with an answer already filled | The guard refuses the call (exit 2). | `refused: the approval question for <ID> arrived with its answer filled in. Ask it with no answer; only the human answers it.` |
| Malformed approval question | The guard refuses the call (exit 2). | `refused: the approval question for <ID> is not in kodi's format: <what is wrong>. See the kodi-cli skill.` |
| Payload unreadable after an approval question | The approval hook writes nothing and reports (exit 2). | `kodi approval hook: could not read the human's answer; no approval recorded. The Claude Code payload may have changed; a kodi release fixes it.` |
| File of the ID not found when writing | The approval hook writes nothing and reports (exit 2). | `kodi approval hook: <ID> not found; no approval recorded.` |
| No approval token for the move | The CLI refuses (exit 1). | `refused: <ID> needs the human's "<label>" on the approval question (<action>). Ask it, then run this command again. If it was answered, the approval hook recorded nothing: check it is wired (kodi upgrade).` |
| Approval token expired | The CLI deletes it and refuses. | `refused: the approval of <ID> (<action>) expired. Ask the approval question again.` |
| Fingerprint mismatch | The CLI deletes the approval token and refuses. | `refused: <ID> changed after the human approved it. Ask the approval question again.` |
| Edit, Write or Bash into the store | The guard refuses (exit 2). | `refused: <path> is kodi's approval store; only the approval hook writes it. Ask the approval question instead.` |
| git `user.name` or `user.email` unset on approval | The CLI refuses before writing anything; the approval token is kept for a retry within the window. | `refused: <ID> cannot record its approver: git user.name or user.email is not set. Run git config user.name "<name>" and git config user.email "<email>", then run this command again.` |

## 13. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Reliability | The guard and the hook fail closed: any unreadable input allows no approval (ADR-0010). |
| NFR-02 | Security | The protection stops an agent's habit of approving itself, not an adversarial agent with a shell (ADR-0015). |
| NFR-03 | Usability | Every refusal names the missing question or the hook, never a flag. |
| NFR-04 | Performance | The two hooks match AskUserQuestion only and do local file work only. |
| NFR-05 | Testability | A change in the recorded payload's shape fails the hook tests. |

## 14. Assumptions and Dependencies

### Assumptions

- The PostToolUse payload of AskUserQuestion keeps carrying the human's real answers keyed by question text (observed 2026-12-29, undocumented).
- Pre-filled answers stay ineffective; the guard covers the case where they become effective.
- Ten minutes is long enough between the answer and the command.
- The session and the CLI run in the same repository, so they resolve the same common git dir.

### Dependencies

| Dependency | Owner |
|---|---|
| PRD-0010: approval by a mandatory question | kodi |
| ADR-0015, ADR-0010, ADR-0017 | kodi |
| FDD-0014, FDD-0015: the callers of the check | kodi |
| Claude Code AskUserQuestion, PreToolUse and PostToolUse | External |
| git | External |

## 15. Diagrams

### C4: Component (Level 3)

```mermaid
C4Component
    title Component diagram for the approval question, token and guards
    Container_Boundary(kodi, "kodi") {
        Component(qguard, "Approval-question guard", "kodi hook, PreToolUse AskUserQuestion", "Refuses forged or malformed approval questions")
        Component(ahook, "Approval hook", "kodi hook, PostToolUse AskUserQuestion", "Writes or deletes approval tokens")
        Component(store, "Approval store", "git common dir/kodi-approvals", "One file per ID and action")
        Component(check, "Approval check", "kodi spec, kodi tickets", "Check, consume, clean")
        Component(fguard, "Token-folder guard", "Edit, Write and Bash guards", "Refuses writes into the store")
    }
    Component_Ext(cc, "Claude Code", "AskUserQuestion", "Shows the question, pipes payloads")
    Component_Ext(git, "git", "CLI", "Common git dir, user identity")
    Rel(cc, qguard, "PreToolUse payload")
    Rel(cc, ahook, "PostToolUse payload")
    Rel(ahook, store, "Writes, deletes")
    Rel(check, store, "Reads, consumes")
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
    Pending --> [*]: fingerprint mismatch (deleted)
    Pending --> Pending: move refused by a precondition (kept)
    Pending --> [*]: move written (consumed)
```

## 16. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
