---
id: ADR-0021
slug: approval-by-a-mandatory-question
name: Approval by a mandatory question
artifact: adr
type: full
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2027-01-01 12:58 (UTC-03:00)
approved_by: LuisMSoares <luisedu.soares@outlook.com>
approved_at: 2027-01-01 13:17 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0011
superseded_by:
supersedes:
  - ADR-0015
---

# Approval by a mandatory question

## Skeleton

1. **Context and Problem Statement** — ADR-0015 blocks corrections and deprecation without replacement.
2. **Decision Drivers** — Human only answers; unskippable; fail closed; statuses tell truth.
3. **Considered Options** — Hook-minted token, permission prompt, instruction only, two keys.
4. **Decision Outcome** — Token kept; superseded, amended and deprecated told apart.
5. **Pros and Cons of the Options** — One block per option, same order.
6. **More Information** — HLD-0011, ADR-0015, ADR-0003, ADR-0010, ADR-0017, ADR-0022.
7. **Diagrams** — Containers of the approval path; approval flow.
8. **Open Questions** — None.

## 1. Context and Problem Statement

- This ADR replaces ADR-0015. The approval by a mandatory question stays as decided there; what changes is which steps need it and what happens to a document that is replaced, corrected or no longer true (HLD-0011).
- Owner's words on approval, verbatim: "If I choose to approve, the LLM runs the approval command, with no need for me to run commands in the shell. This covers every step that today requires --human: approving an HLD, PRD, FDD or ADR, reopening an HLD, and moving a ticket to Done. The manual path (--human with KODI_HUMAN=1) is removed."
- Owner's words on statuses, verbatim: "hoje quando um artefato é substituído por outro, o antigo fica como status deprecated, quero que mude isso para superseded e o deprecated fica valendo apenas quando aquele artefato deixa de ser verdade e não foi substituído por ninguém, quero também um novo status de amended, um artefato que corrige um existente sem substituí-lo".
- ADR-0015 makes a document `deprecated` only when the human approves its named replacement, so a document that stopped being true with no replacement cannot be deprecated: the CLI refuses it and lint reports it as an error.
- A correction, however small, needs a whole replacement today.
- The human-only steps until now are: HLD `draft → approved`, HLD `approved → draft` (reopen), PRD, FDD or ADR `review → approved`, and a ticket `To review → Done`.
- `kodi init` allows `Bash(kodi:*)` with no prompt: nothing outside the CLI stops a session from running an approval.
- ADR-0017 (approved): a law that can be checked deterministically is enforced by the CLI or a hook; an instructed law can slip.
- ADR-0010 (approved): hooks fail closed.
- Test run of 2026-12-29: a PostToolUse hook on AskUserQuestion receives `session_id`, `tool_use_id`, the questions and the human's real answers as {question text: option label}.
- Same test: answers pre-filled by the agent did not replace the human's; the prompt was still shown. This behaviour is undocumented.
- AskUserQuestion shows at most 4 questions per call.
- **Question to answer:** How does the human approve a document, reopen an HLD, deprecate a document or sign off `Done` by only answering a question the session must ask, and what does that answer do to a document that is replaced, corrected or no longer true?

## 2. Decision Drivers

- The human only answers; the human never types a shell command for an approval (owner's words).
- The question is always asked and can never be skipped (owner's words).
- There is no manual path (owner's words).
- A law that can be checked deterministically is enforced by the CLI or a hook (ADR-0017).
- Every hook fails closed (ADR-0010).
- The human approves the content they saw, not a later version of it.
- The protection stops an agent's habit of approving itself.
- The status of a document tells whether it was replaced, corrected or simply stopped being true.
- A small correction does not need a whole replacement.

## 3. Considered Options

| # | Option | Summary |
|---|---|---|
| 1 | Question + hook-minted approval token | The session asks; a hook after the question reads the human's real answer and, on Approve, writes a one-use approval token the CLI requires and consumes; the session runs the command. |
| 2 | Question + permission prompt on the command | The session asks; a PreToolUse "ask" permission prompt makes Claude Code ask the human to allow the approval command itself. |
| 3 | Question by instruction only | Skills and session laws tell the session to ask; the CLI checks nothing. |
| 4 | Two keys in the shell | The session hands the human the command with `--human` and `KODI_HUMAN=1` (ADR-0003, removed by ADR-0015). |

## 4. Decision Outcome

- **Chosen option:** Question + hook-minted approval token
- **Justification:** It is the only option in which the human only answers and the CLI refuses the step without proof of that answer: the law is enforced, not instructed (ADR-0017). Option 2 guards the command, not the question; option 3 can slip; option 4 is what the owner asked to remove. Deprecating a document changes its force as an approval does, so it takes the same path.
- **Decision points, what the human decides:**
  - We will let only the human approve an HLD, a PRD, an FDD, an ADR or a ticket table, and only the human move a ticket to `Done`.
  - We will make a PRD, FDD or ADR `superseded` when the human approves its named replacement.
  - We will make a PRD, FDD or ADR `amended` when the human approves a document that corrects it; the correcting document is `approved` and both stay in force (rejected: giving the status to the correcting document).
  - We will let only the human make a PRD, FDD or ADR `deprecated` with no replacement, always with a reason; an agent may propose it, and the status is final (rejected: deprecating only through a replacement, as ADR-0015 decided).
  - We will take the corrections of an amended document along when it is superseded or deprecated, and list them in the approval question before the human confirms.
  - We will keep HLDs and tickets out of these statuses.
- **Decision points, how the answer is proven:**
  - We will have the session ask the human a question before every human-only step (approving a document, reopening an HLD, deprecating a document, moving a ticket to `Done`) and, on the approving answer, run the command itself.
  - We will recognise an approval question by a fixed format: a marker, the ID and the action in the header or question text, and an approving option labelled exactly "Reopen" for the reopen action and exactly "Approve" for every other action; the hook and the guard use the same format (rejected: any question with an Approve option; "Approve" for reopen too).
  - We will show the reason in the approval question of a deprecation.
  - We will have a hook after the question read the human's real answer and, on the approving answer ("Approve", or "Reopen" for the reopen action), write a one-use approval token for that ID and action, valid 10 minutes, under the repository's common git dir, outside the working tree (rejected: permission prompt on the command; instruction only).
  - We will bind the approval token to ID, action, expiry and a fingerprint of the content that ignores the front matter changes made by `lint --fix`; session and tool call are kept for audit only (rejected: also bind the session; no fingerprint).
  - We will also bind the approval token to what the question showed beside the document: the reason of a deprecation, and the list of corrections that a replacement or a deprecation takes along; if either differs when the command runs, the CLI refuses and the question is asked again (rejected: bind only the content of the document).
  - We will let the latest answer win: a later non-approving answer for the same ID and action deletes a pending approval token.
  - We will have the CLI refuse approving a document, reopening an HLD, deprecating a document and moving a ticket to `Done` without a valid approval token; the first successful command consumes it; a refused command leaves it for a retry within the window, only on unchanged content, reason and corrections.
  - We will have the hook and the CLI delete expired approval tokens whenever they touch the store.
  - We will refuse, before it is shown, an approval question that arrives with answers already filled, failing closed per ADR-0010 (rejected: trust the observed behaviour).
  - We will have the guards refuse any Edit, Write or Bash that writes into the approval store.
  - We will record the approver (git user) and the date in the front matter on approval of a document or a local ticket; Azure DevOps tickets skip it; reopening an HLD clears both (rejected: not record; also record on Azure).
  - We will keep no `--human`, no `KODI_HUMAN=1` and no other escape hatch; when the hook payload cannot be read, the step is refused with a message that names the hook, and a release fixes it (rejected: keep a manual fallback; TTY-only hatch).
  - We will state the threat model as it is: the protection stops an agent's habit of approving itself, not an adversarial agent with a shell.

### Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
| The human approves, reopens, deprecates or signs off `Done` by answering; no shell command. | positive |
| An agent cannot approve or deprecate by habit: the CLI refuses without an approval token minted from the human's answer. | positive |
| An approval is bound to what the human saw: the content, the reason and the corrections taken along; a change in any of them needs the question again. | positive |
| A document's status tells whether it was replaced, corrected or stopped being true. | positive |
| An approved document can be corrected without being replaced. | positive |
| The board's "approved by" is filled for documents and local tickets. | positive |
| A reader of an amended document must also read its corrections. | negative |
| Every check that demands `approved` must also accept `amended`; one that is missed refuses a document in force. | negative |
| Replacing or deprecating an amended document takes away a correction that may still hold; the question lists it first. | negative |
| Approval rests on an undocumented hook payload; if Claude Code changes it, no approval passes until a release. | negative |
| With no escape hatch, a broken hook blocks every human-only step. | negative |
| An agent with a shell can still write an approval token by a path the guard does not match; accepted under the stated threat model. | negative |
| Documents deprecated through a replacement before this decision become `superseded` in `kodi upgrade`. | neutral |
| The ticket table approval stays as it is: an in-session approval with no token. | neutral |

### Confirmation

- Tests pinned to a recorded hook payload: Approve writes an approval token; any other answer deletes a pending one.
- The CLI refuses each human-only step, deprecation included, with no approval token, an expired one, one for another ID or action, or one whose fingerprint no longer matches.
- The CLI refuses a deprecation with no reason, or with a reason other than the one the question showed.
- The CLI refuses a replacement or a deprecation when the corrections it takes along differ from those the question listed.
- Approving a replacement leaves the old document `superseded`; approving a correction leaves the corrected one `amended` and the correcting one `approved`.
- The forged-answer guard refuses a pre-filled approval question; the token-folder guard refuses an Edit, Write or Bash into the store.
- `--human` and `KODI_HUMAN=1` are absent from the CLI, the session laws, the skills, the references, the docs and the tests.

## 5. Pros and Cons of the Options

### Question + hook-minted approval token

| Argument | Type (good / neutral / bad) |
|---|---|
| The human only answers; the session runs the command. | good |
| The CLI refuses without proof of the answer: enforced, not instructed (ADR-0017). | good |
| The content fingerprint binds the approval to what the human saw. | good |
| Already built; deprecation is one more action on the same path. | good |
| Rests on an undocumented hook payload; fails closed if it changes. | bad |
| A store, two hooks and a guard extension to maintain. | bad |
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

### Two keys in the shell

| Argument | Type (good / neutral / bad) |
|---|---|
| Does not depend on a hook payload. | good |
| The human types a shell command for every approval: costly and counterintuitive (owner's words). | bad |
| Brings back the manual path the owner asked to remove. | bad |

## 6. More Information

| Reference | Type (related artifact / evidence / link) | Description |
|---|---|---|
| HLD-0011 | related artifact | Document statuses: the source of what changes here. |
| ADR-0015 | related artifact | Replaced by this ADR; its approval path is restated here. |
| HLD-0009 | related artifact | The origin of the approval by a mandatory question. |
| ADR-0003 | related artifact | The two keys, replaced by ADR-0015. |
| ADR-0010 | related artifact | Hooks fail closed. |
| ADR-0017 | related artifact | Enforce in the CLI and hooks, instruct only the rest. |
| ADR-0022 | related artifact | Everything derives from an approved HLD; which statuses stop a ticket. |
| PRD-0010 | related artifact | The behaviour of the approval question. |
| PRD-0018 | related artifact | The document statuses this decision enables. |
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
        Container(cli, "kodi spec and kodi tickets", "CLI", "Check, consume, move the status, record approver or reason")
        Container(fguard, "Token-folder guard", "PreToolUse hook", "Refuses writes into the store")
    }
    System_Ext(git, "git", "Common git dir, user identity")
    Rel(skills, qguard, "Question")
    Rel(skills, human, "Question")
    Rel(human, ahook, "Real answer")
    Rel(ahook, store, "Writes or deletes approval token")
    Rel(skills, cli, "Approval or deprecation command")
    Rel(cli, store, "Reads and consumes")
    Rel(cli, git, "Reads approver")
    Rel(fguard, skills, "Blocks writes to store")
```

### Other Diagrams

```mermaid
flowchart LR
    S[Human-only step] --> Q[Ask question, with the reason and the corrections affected]
    Q --> A{Answer}
    A -- Approve --> T[Hook writes approval token bound to content, reason and corrections]
    T --> C[Session runs command]
    C --> V{CLI: token valid, nothing shown has changed?}
    V -- yes --> D[Status moved, token consumed]
    V -- refused, nothing changed --> C
    V -- content, reason or corrections changed, or expired --> Q
    A -- Change it --> W[Revise, then ask again]
    W --> Q
    A -- Not now --> K[Stop, status kept, pending token deleted]
    D --> R{What was approved?}
    R -- a replacement --> R1[Old document superseded]
    R -- a correction --> R2[Corrected document amended]
    R -- a deprecation --> R3[Document deprecated, with its reason]
```

## 8. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|