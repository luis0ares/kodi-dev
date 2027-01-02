---
id: ADR-0015
slug: approval-by-a-mandatory-question
name: Approval by a mandatory question
artifact: adr
type: full
status: superseded
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 23:38 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0009
superseded_by: ADR-0021
supersedes:
  - ADR-0003
---

# Approval by a mandatory question

## Skeleton

1. **Context and Problem Statement** — Two-key shell approval is costly; agents must not self-approve.
2. **Decision Drivers** — Human only answers; question unskippable; fail closed; honest threat model.
3. **Considered Options** — Hook-minted token, permission prompt, instruction only, two keys.
4. **Decision Outcome** — Hook-minted approval token the CLI requires; keys removed.
5. **Pros and Cons of the Options** — One block per option, same order.
6. **More Information** — HLD-0009, ADR-0003, ADR-0010, ADR-0017, observed payload.
7. **Diagrams** — Containers of the approval path; approval flow.
8. **Open Questions** — None.

## 1. Context and Problem Statement

- Owner's words, verbatim: "If I choose to approve, the LLM runs the approval command, with no need for me to run commands in the shell. This covers every step that today requires --human: approving an HLD, PRD, FDD or ADR, reopening an HLD, and moving a ticket to Done. The manual path (--human with KODI_HUMAN=1) is removed."
- ADR-0003 (approved) decides four points: only a human approves an HLD, PRD, FDD, ADR or ticket table and moves a ticket to `Done`; a human-only step needs both `--human` and `KODI_HUMAN=1`; the session gives the human the command and never runs it; a document becomes `deprecated` only when its named replacement is approved.
- The human-only steps are: HLD `draft → approved`, HLD `approved → draft` (reopen), PRD, FDD or ADR `review → approved`, and a ticket `To review → Done`.
- Today the refusal reads "refused: <what> — a human runs it with --human and KODI_HUMAN=1."
- `kodi init` allows `Bash(kodi:*)` with no prompt: once the keys are gone, nothing outside the CLI stops a session from running an approval.
- ADR-0017 (replacement of ADR-0014, same decision): a law that can be checked deterministically is enforced by the CLI or a hook; an instructed law can slip.
- ADR-0010 (approved): hooks fail closed; `guardPush` and `guardAdr` are the existing guards; `stopGate` already keeps state under the git dir.
- Test run of 2026-12-29: a PostToolUse hook on AskUserQuestion receives `session_id`, `tool_use_id`, the questions and the human's real answers as {question text: option label}.
- Same test: answers pre-filled by the agent did not replace the human's; the prompt was still shown. This behaviour is undocumented.
- AskUserQuestion shows at most 4 questions per call.
- The board already displays "approved by X", but no command writes the approver.
- kodi-reconciliate already asks a question and runs the command on the answer.
- **Question to answer:** How does the human approve, reopen or sign off `Done` by only answering a question the session must ask, with the session running the command, while an agent still cannot approve by habit?

## 2. Decision Drivers

- The human only answers; the human never types a shell command for an approval (owner's words).
- The question is always asked and can never be skipped (owner's words).
- The manual path is removed (owner's words).
- A law that can be checked deterministically is enforced by the CLI or a hook (ADR-0017).
- Every hook fails closed (ADR-0010).
- The human approves the content they saw, not a later version of it.
- Protection at least at the level of the two keys: it stops an agent's habit of approving itself.

## 3. Considered Options

| # | Option | Summary |
|---|---|---|
| 1 | Question + hook-minted approval token | The session asks; a hook after the question reads the human's real answer and, on Approve, writes a one-use approval token the CLI requires and consumes; the session runs the command. |
| 2 | Question + permission prompt on the command | The session asks; a PreToolUse "ask" permission prompt makes Claude Code ask the human to allow the approval command itself. |
| 3 | Question by instruction only | Skills and session laws tell the session to ask; the CLI checks nothing. |
| 4 | Keep the two keys | The session hands the human the command with `--human` and `KODI_HUMAN=1` (ADR-0003, status quo). |

## 4. Decision Outcome

- **Chosen option:** Question + hook-minted approval token
- **Justification:** It is the only option in which the human only answers and the CLI refuses the step without proof of that answer: the law is enforced, not instructed (ADR-0017). Option 2 guards the command, not the question; option 3 can slip; option 4 is what the owner asked to remove.
- **Decision points:**
  - We will let only the human approve an HLD, a PRD, an FDD, an ADR or a ticket table, and only the human move a ticket to `Done` (restates ADR-0003 Decision 1).
  - We will make a document `deprecated` only when the human approves its named replacement (restates ADR-0003 Decision 4).
  - We will have the session ask the human a question before every human-only step (approving a document, reopening an HLD, moving a ticket to `Done`) and, on the approving answer, run the command itself (supersedes ADR-0003 Decisions 2 and 3).
  - We will recognise an approval question by a fixed format: a marker, the ID and the action in the header or question text, and an approving option labelled exactly "Reopen" for the reopen action and exactly "Approve" for every other action; the hook and the guard use the same format (rejected: any question with an Approve option; "Approve" for reopen too).
  - We will have a hook after the question read the human's real answer and, on the approving answer ("Approve", or "Reopen" for the reopen action), write a one-use approval token for that ID and action, valid 10 minutes, under the repository's common git dir, outside the working tree (rejected: permission prompt on the command; instruction only).
  - We will bind the approval token to ID, action, expiry and a fingerprint of the content that ignores the front matter changes made by `lint --fix`; session and tool call are kept for audit only (rejected: also bind the session; no fingerprint).
  - We will let the latest answer win: a later non-Approve answer for the same ID and action deletes a pending approval token.
  - We will have the CLI refuse approving a document, reopening an HLD and moving a ticket to `Done` without a valid approval token; the first successful command consumes it; a refused command leaves it for a retry within the window, only on unchanged content.
  - We will have the hook and the CLI delete expired approval tokens whenever they touch the store.
  - We will refuse, before it is shown, an approval question that arrives with answers already filled, failing closed per ADR-0010 (rejected: trust the observed behaviour).
  - We will extend the existing guards to refuse any Edit, Write or Bash that writes into the approval store.
  - We will record the approver (git user) and the date in the front matter on approval of a document or a local ticket; Azure DevOps tickets skip it; reopening an HLD clears both (rejected: not record; also record on Azure).
  - We will remove `--human`, `KODI_HUMAN=1` and the human guard entirely, with no escape hatch; when the hook payload cannot be read, the step is refused with a message that names the hook, and a release fixes it (rejected: keep a manual fallback; TTY-only hatch).
  - We will state the threat model as it is: the protection stops an agent's habit of approving itself, not an adversarial agent with a shell; the same level as the two keys.

### Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
| The human approves, reopens or signs off `Done` by answering; no shell command. | positive |
| An agent cannot approve by habit: the CLI refuses without an approval token minted from the human's answer. | positive |
| An approval is bound to the content the human saw; changed content needs the question again. | positive |
| The board's "approved by" is filled for documents and local tickets. | positive |
| Approval rests on an undocumented hook payload; if Claude Code changes it, no approval passes until a release. | negative |
| With no escape hatch, a broken hook blocks every human-only step. | negative |
| An agent with a shell can still write an approval token by a path the guard does not match; accepted under the stated threat model. | negative |
| Breaking change in a minor release (2.1.0): scripts or habits that pass `--human` stop working. | negative |
| Existing installs need `kodi upgrade` to get the two new hooks; until then every approval is refused. | neutral |
| The ticket table approval stays as it is: an in-session approval that never used the keys. | neutral |

### Confirmation

- Tests pinned to a recorded hook payload: Approve writes an approval token; any other answer deletes a pending one.
- The CLI refuses each human-only step with no approval token, an expired one, one for another ID or action, or one whose fingerprint no longer matches.
- The forged-answer guard refuses a pre-filled approval question; the token-folder guard refuses an Edit, Write or Bash into the store.
- `--human` and `KODI_HUMAN=1` are absent from the CLI, the session laws, the skills, the references, the docs and the tests (HLD-0009 G-11).

## 5. Pros and Cons of the Options

### Question + hook-minted approval token

| Argument | Type (good / neutral / bad) |
|---|---|
| The human only answers; the session runs the command. | good |
| The CLI refuses without proof of the answer: enforced, not instructed (ADR-0017). | good |
| The content fingerprint binds the approval to what the human saw. | good |
| Rests on an undocumented hook payload; fails closed if it changes. | bad |
| Adds a store, two hooks and a guard extension to maintain. | bad |
| Stops an agent's habit, not an adversarial agent with a shell. | neutral |

### Question + permission prompt on the command

| Argument | Type (good / neutral / bad) |
|---|---|
| No approval store: Claude Code shows the prompt. | good |
| The prompt guards the command, not the question: the question itself can be skipped. | bad |
| Two prompts per approval: the question, then the permission prompt. | bad |
| Nothing binds the approval to the content the human saw. | bad |

### Question by instruction only

| Argument | Type (good / neutral / bad) |
|---|---|
| Nothing to build beyond the skills and the session laws. | good |
| An instructed law can slip (ADR-0017); with `Bash(kodi:*)` allowed, nothing stops a session approving by itself. | bad |
| Protection below the level of the two keys. | bad |

### Keep the two keys

| Argument | Type (good / neutral / bad) |
|---|---|
| Already built; nothing changes. | good |
| The human types a shell command for every approval: costly and counterintuitive (owner's words). | bad |
| Keeps the manual path the owner asked to remove. | bad |

## 6. More Information

| Reference | Type (related artifact / evidence / link) | Description |
|---|---|---|
| HLD-0009 | related artifact | Approval by a mandatory question: the source of this decision. |
| ADR-0003 | related artifact | Superseded by this ADR; its Decisions 1 and 4 are restated here. |
| ADR-0010 | related artifact | Hooks fail closed. |
| ADR-0017 | related artifact | Enforce in the CLI and hooks, instruct only the rest (replacement of ADR-0014). |
| ADR-0016 | related artifact | Everything derives from an approved HLD (replacement of ADR-0006); unchanged by this decision. |
| PRD-0010 | related artifact | The behaviour this decision enables. |
| Test run of 2026-12-29 | evidence | PostToolUse on AskUserQuestion carries the human's real answers; pre-filled answers were ineffective; both undocumented. |

- **Revisit when:** Claude Code changes or documents the AskUserQuestion hook payload; pre-filled answers become effective; or the threat model must cover an adversarial agent with a shell.

## 7. Diagrams

### C4: Level Affected by the Decision

```mermaid
C4Container
    title Container diagram for approval by a mandatory question
    Person(human, "Human", "Answers the approval question")
    System_Boundary(kodi, "kodi") {
        Container(skills, "Skills and session laws", "Markdown", "Ask the question, run the command")
        Container(qguard, "Approval-question guard", "PreToolUse hook", "Refuses pre-filled answers")
        Container(ahook, "Approval hook", "PostToolUse hook", "Writes the approval token on Approve")
        ContainerDb(store, "Approval store", "Files under the common git dir", "One-use approval tokens")
        Container(cli, "kodi spec and kodi tickets", "CLI", "Check, consume, record approver")
        Container(fguard, "Token-folder guard", "PreToolUse hook", "Refuses writes into the store")
    }
    System_Ext(git, "git", "Common git dir, user identity")
    Rel(skills, qguard, "Question")
    Rel(skills, human, "Question")
    Rel(human, ahook, "Real answer")
    Rel(ahook, store, "Writes or deletes approval token")
    Rel(skills, cli, "Approval command")
    Rel(cli, store, "Reads and consumes")
    Rel(cli, git, "Reads approver")
    Rel(fguard, skills, "Blocks writes to store")
```

### Other Diagrams

```mermaid
flowchart LR
    S[Human-only step] --> Q[Ask question]
    Q --> A{Answer}
    A -- Approve --> T[Hook writes approval token with fingerprint]
    T --> C[Session runs command]
    C --> V{CLI: token valid, content unchanged?}
    V -- yes --> D[Status moved, approver recorded, token consumed]
    V -- refused, content unchanged --> C
    V -- content changed or expired --> Q
    A -- Change it --> W[Revise, then ask again]
    W --> Q
    A -- Not now --> K[Stop, status kept, pending token deleted]
```

## 8. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
