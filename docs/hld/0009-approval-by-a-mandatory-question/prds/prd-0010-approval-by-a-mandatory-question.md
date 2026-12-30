---
id: PRD-0010
slug: approval-by-a-mandatory-question
name: Approval by a mandatory question
artifact: prd
type: enhancement
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 23:38 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0009
related_adrs:
  - ADR-0015
  - ADR-0010
  - ADR-0017
superseded_by:
---

# Approval by a mandatory question

## Skeleton

1. **Overview** — Human approves by answering; the session runs the command.
2. **Problem Statement** — Two-key shell command makes every approval costly, counterintuitive.
3. **Goals and Non-Goals** — Question-based approval for every human-only step; ticket table untouched.
4. **Users and Use Cases** — Human answers; session asks and runs; writer revises.
5. **Current State** — Two keys, command handed to human, no approver written.
6. **Proposed Changes** — Question, approval token, guards, approver record, keys removed.
7. **Impact on Existing Users** — Breaking in 2.1.0; `kodi upgrade` adds the hooks.
8. **Requirements** — Question, options, token, guards, approver, removal, wiring, release.
9. **Success Metrics** — No shell command per approval; keys gone; approver recorded.
10. **Dependencies** — Claude Code question tool and hooks, git, binding ADRs.
11. **Assumptions and Constraints** — Payload carries the real answer; ADR-0017, ADR-0010 bind.
12. **Risks** — Payload change, content drift, worktree store, missing hooks.
13. **Milestones** — Precondition, approved specs, release 2.1.0.
14. **Diagrams** — System context and the approval flow.
15. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | Every human-only step (approve an HLD, PRD, FDD or ADR; reopen an HLD; move a ticket to Done) is decided by the human's answer to a question the session must ask; on Approve, the session runs the command itself. |
| For whom | The human who owns the planning and signs off tickets, working through a Claude Code session with the kodi harness. |
| Why now | Typing a two-key shell command for every approval is costly and counterintuitive; the owner asked that the human only answer and that the manual path be removed (HLD-0009). |

## 2. Problem Statement

- **Problem:** every human-only step needs the human to type a command such as `KODI_HUMAN=1 kodi spec set-status ADR-0007 approved --human` in a shell.
- **Who is affected:** the human who approves documents, reopens HLDs and signs off tickets.
- **Impact of not solving it:** each approval, each reopen and each Done stays a shell command the human types by hand, outside the conversation that prepared it.

### Evidence

| Evidence | Source (data, research, feedback) |
|---|---|
| "Having to run a command like that makes the process very costly and counterintuitive." | Feedback: the owner's story, verbatim in HLD-0009 |
| "We will have the session give the human the command, and never run it." | ADR-0003, Decision 3 |
| The refusal today reads "refused: <what> — a human runs it with --human and KODI_HUMAN=1." | Data: the current CLI (HLD-0009 §2) |

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | The human approves, reopens or signs off Done by answering a question; never by typing a shell command. |
| G-02 | The question is asked before every human-only step and cannot be skipped: the step is refused without a valid approval token minted from the human's Approve. |
| G-03 | On Approve, the session runs the command itself. |
| G-04 | The human sees ID, title, status, open-question count and file path in the question, and picks Approve, Change it or Not now. |
| G-05 | Several artifacts in one step get one question each, shown together. |
| G-06 | The approval token is single-use, short-lived, bound to the content the human saw, and cannot be forged by pre-filling the question's answer. |
| G-07 | Every approval of a document or a local ticket records who approved and when, so the board's "approved by" is filled. |
| G-08 | `--human` and `KODI_HUMAN=1` are removed from code, skills, docs and tests; the change ships in 2.1.0 with a CHANGELOG entry announcing the removal. |
| G-09 | Existing installs get the new hooks through `kodi upgrade`; the installed skill copies of the playground projects are regenerated. |

### Non-Goals

- The ticket table approval: it never used the keys and is already an in-session approval; it stays as is.
- Stopping an adversarial agent with a shell: the protection stops an agent's habit of approving itself, the same level as today.
- Refreshing this repository's own installed harness: the human runs `kodi upgrade` after merge; agents are denied it.
- Changing who may move a document to `review`, or the preconditions of approval (clean lint, zero open questions, related ADRs approved).
- Changing how `kodi spec supersede` works.
- The step-by-step behaviour, the fixed format's exact text, the token's fields, the store layout and the refusal messages: the FDD "Approval question, token and guards" holds them.

## 4. Users and Use Cases

| User / Persona | Need | Use case |
|---|---|---|
| Human | Approve without a shell | Reads the question, answers Approve; the session runs the command. |
| Human | Ask for changes before approving | Answers Change it and says what to change; sees the revised document in a new question. |
| Human | Decide later | Answers Not now; nothing changes. |
| Human | Reopen an HLD | Answers Reopen on the reopen question; the session runs the command. |
| Human | Sign off a reviewed ticket | Answers Approve on the Done question, or Change it with a note for kodi-build. |
| Session (main-loop) | Prove that the human decided | Asks the question in the fixed format, then, on Approve, runs the approval commands in dependency order. |
| Writer agent | Revise a document the human sent back | Edits the document the session moved back to `draft`. |
| Owner of an existing install | Keep approving after 2.1.0 | Runs `kodi upgrade`, which merges the two new hooks. |

## 5. Current State

### How It Works Today

- A human-only step needs both `--human` and `KODI_HUMAN=1`; without them the CLI refuses.
- The human-only steps are approving an HLD, PRD, FDD or ADR, reopening an HLD, and moving a ticket to Done.
- The session hands the human the command and never runs it (ADR-0003; the session law on approval; the skills kodi-plan, kodi-clarify, kodi-discover, kodi-reconciliate, kodi-build and kodi-cli).
- kodi-reconciliate already asks a question and runs the command on the answer.
- The session runs `kodi` with no permission prompt; the two keys are the only barrier to self-approval.
- The board displays "approved by", but no command writes the approver.
- The ticket table approval is already an in-session approval and never used the keys.

### Limitations

| Limitation | Who is affected | Evidence |
|---|---|---|
| Every approval is a shell command typed by hand | Human | Owner's story (HLD-0009 §2) |
| The session cannot run the step even after the human decided | Human, session | ADR-0003 Decision 3 |
| Nothing ties an approval to the content the human read | Human | No content check in the current approval path (HLD-0009 §2) |
| "approved by" stays empty on the board | Human, reviewers | No command writes the approver (HLD-0009 §2) |

## 6. Proposed Changes

| Area | Current behavior | Proposed behavior |
|---|---|---|
| Approving a document | The human types the two-key command | The session asks the mandatory question; on Approve it runs the command |
| Reopening an HLD | The human types the two-key command | The session asks the question with Reopen and Not now; on Reopen it runs the command |
| Moving a ticket to Done | The human types the two-key command | The session asks the question with Approve, Change it and Not now; on Approve it runs the command |
| Proof that the human decided | A flag and an environment variable | A one-use approval token written from the human's real answer |
| Content binding | None | The approval token holds a fingerprint of the content the human saw |
| Pre-filled answers | Not applicable | An approval question with answers already filled is refused before it is shown |
| Writes into the approval store | Not applicable | Refused |
| Approver record | Nothing written | Approver and date recorded for documents and local tickets; cleared on reopen |
| Refusal message | Names the flag and the variable | Names the missing question; names the hook when its payload cannot be read |
| Installation | No approval hooks | `kodi init` wires the two hooks; `kodi upgrade` merges them into existing installs |
| Session law and skills | Hand the human the command | Ask the question and run the command on Approve |

## 7. Impact on Existing Users

| Aspect | Details |
|---|---|
| Backward compatibility | Breaking: `--human` and `KODI_HUMAN=1` stop working; shipped in a minor release, 2.1.0, not a major. |
| Migration | Existing installs run `kodi upgrade` to merge the two new hooks; until then every approval is refused. Documents already approved need no change. |
| Communication | A CHANGELOG entry in 2.1.0 announces the removal of the keys; the README and the agents documentation describe the question. |

## 8. Requirements

### Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | Before every human-only step (approving an HLD, PRD, FDD or ADR; reopening an HLD; moving a ticket to Done) the session asks the human a question; it is never skipped. | Must |
| FR-02 | An approval question has a fixed format: a marker, the ID and the action in its header or question text, and an approving option labelled exactly "Reopen" for the reopen action and exactly "Approve" for every other action; the label "Reopen" is recognised only for the reopen action. | Must |
| FR-03 | The question shows the ID, title, status, open-question count and file path of its artifact or ticket, after the sections the skill already displays. | Must |
| FR-04 | Approving a document offers Approve, Change it and Not now; Not now is the recommended option. | Must |
| FR-05 | Reopening an HLD offers Reopen and Not now. | Must |
| FR-06 | Moving a ticket to Done offers Approve, Change it and Not now. | Must |
| FR-07 | Each artifact or ticket gets its own question; the questions of one step are shown together, up to four at a time. | Must |
| FR-08 | On Approve, the session runs the approval command itself; the human types no shell command. | Must |
| FR-09 | When several artifacts are approved in one step, the approvals are applied in dependency order: ADRs, then PRDs, then FDDs. | Must |
| FR-10 | Change it on a PRD, FDD or ADR asks what to change, moves the document from `review` to `draft`, lets the writer revise it, moves it back to `review`, and asks the question again. | Must |
| FR-11 | Change it on an HLD asks what to change; the HLD stays in `draft` while revised, and the question is asked again. | Must |
| FR-12 | Change it on the Done question keeps the ticket in `To review`, keeps the human's note in the ticket, and hands the ticket back to kodi-build, which resumes from the note; no new transition is added. | Must |
| FR-13 | Not now stops: the status is unchanged and a pending approval token for the same ID and action is deleted. | Must |
| FR-14 | On the approving answer ("Approve", or "Reopen" for the reopen action), an approval token for that ID and action is written from the human's real answer as the question returns it. | Must |
| FR-15 | An approval token is single-use and valid for 10 minutes. | Must |
| FR-16 | An approval token holds a fingerprint of the content the human saw; the fingerprint ignores the front matter changes made by `kodi spec lint --fix`. | Must |
| FR-17 | An approval token keeps the session and the tool call that produced it, for audit only; neither is checked. | Must |
| FR-18 | The latest answer wins: a later answer other than Approve for the same ID and action deletes a pending approval token. | Must |
| FR-19 | Approving a document, reopening an HLD and moving a ticket to Done are refused without a valid approval token: same ID, same action, not expired, fingerprint matching the current content. | Must |
| FR-20 | The first successful command consumes the approval token; a refused command leaves it for a retry within the 10 minutes, only on unchanged content; otherwise the question is asked again. | Must |
| FR-21 | Approval tokens live outside the working tree, in one store per repository shared by all its worktrees. | Must |
| FR-22 | Expired approval tokens are deleted whenever the store is touched, on writing an approval token and on checking one. | Must |
| FR-23 | An approval question, recognised by the fixed format, that arrives with its answers already filled is refused before it is shown. | Must |
| FR-24 | Any edit, write or shell command of the session that writes into the approval store is refused. | Must |
| FR-25 | On approval of a document or a local ticket, the approver (the git user) and the date are recorded in its front matter, and the board shows them as "approved by". | Must |
| FR-26 | Azure DevOps tickets skip the approver record. | Must |
| FR-27 | Reopening an HLD clears its approver and date. | Must |
| FR-28 | When the human's answer cannot be read after the question, no approval token is written and the step is refused with a message that names the hook; there is no escape hatch. | Must |
| FR-29 | The CLI no longer accepts `--human` and no longer reads `KODI_HUMAN`; the two-key check is gone. | Must |
| FR-30 | The session laws, the skills and their references, the README, the agents documentation, the tests and the playground skill copies no longer name the keys; only the 2.1.0 CHANGELOG entry and approved artifacts that are never edited still name them. | Must |
| FR-31 | The session law on approval states that the human approves by answering the question and the session runs the command. | Must |
| FR-32 | `kodi init` wires the two new hooks on a new install. | Must |
| FR-33 | `kodi upgrade` merges the two new hooks into the settings of an existing install. | Must |
| FR-34 | The installed skill copies of the playground projects are regenerated. | Must |
| FR-35 | The change ships in 2.1.0 with a CHANGELOG entry announcing the removal of the keys. | Must |

### Non-Functional Requirements

| ID | Category | Requirement | Priority |
|---|---|---|---|
| NFR-01 | Reliability | Every new hook fails closed: when its input cannot be read, it allows no approval (ADR-0010). | Must |
| NFR-02 | Security | The protection stops an agent's habit of approving itself, not an adversarial agent with a shell: the same level as the two keys, stated as such. | Must |
| NFR-03 | Usability | A refusal names the missing question, never a flag. | Must |
| NFR-04 | Auditability | Who approved a document or a local ticket, and when, is visible on the board without opening the file. | Must |
| NFR-05 | Performance | The hooks run only on the question tool and do local file work only. | Must |
| NFR-06 | Testability | The hooks are tested against a recorded payload of the question tool, so a change in that payload fails the tests. | Must |

## 9. Success Metrics

| Metric | Baseline | Target | How it is measured |
|---|---|---|---|
| Shell commands the human types per human-only step | 1 | 0 | Walk each human-only step in a session |
| Human-only steps that pass without the human's Approve on the question | Any call with both keys passes | 0 | CLI tests: no token, expired token, other ID or action, changed content |
| Places that name `--human` or `KODI_HUMAN`, outside the exceptions of FR-30 | Named in code, skills, docs, tests and playground copies (HLD-0009 §2) | 0 | Text search of the repository |
| Approvals of documents and local tickets with approver and date | 0 (nothing writes them) | Every approval after 2.1.0 | The board's "approved by" |

## 10. Dependencies

| Dependency | Type | Owner | Status |
|---|---|---|---|
| Claude Code AskUserQuestion tool, up to 4 questions per call | system | External | In use |
| Claude Code PreToolUse and PostToolUse hooks; the payload shape is undocumented | system | External | In use |
| git: the common git dir and the approver's name and email | system | External | In use |
| ADR-0015: approval by a mandatory question | artifact | kodi | Draft |
| ADR-0010: hooks fail closed | artifact | kodi | Exists |
| ADR-0017: enforce in the CLI and hooks, instruct only the rest | artifact | kodi | Draft |
| PRD-0011, PRD-0012, PRD-0013: the replacements that point here | artifact | kodi | Draft |
| FDD "Approval question, token and guards" | artifact | kodi | To be created |

## 11. Assumptions and Constraints

### Assumptions

- The hook payload after the question keeps carrying the human's real answer keyed by question text (observed 2026-12-29, undocumented).
- Pre-filled answers stay ineffective, as observed; the forged-answer guard covers the case where they become effective.
- git `user.name` and `user.email` are set where the session runs.
- Ten minutes is long enough between Approve and the command.
- The session and the CLI resolve the same approval store for a given repository.

### Constraints

| Constraint | Type |
|---|---|
| ADR-0017: a law that can be checked deterministically is enforced in the CLI or a hook | technical |
| ADR-0010: hooks fail closed | technical |
| ADR-0016: nothing derives from an HLD before its approval; unchanged | technical |
| Approved artifacts are superseded, never edited | technical |
| The question tool accepts at most 4 questions per call | technical |
| Agents are denied `kodi upgrade` | technical |
| The CLI owns the front matter | technical |
| Before build, outside the tickets: the human reopens HLD-0001, HLD-0003 and HLD-0004 with the current command, the writer removes the key references, the human re-approves each | technical |

## 12. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Claude Code changes the undocumented hook payload; no approval can pass | Medium | High | Fail closed with a refusal that names the hook; tests pinned to a recorded payload; a release fixes it |
| Pre-filled answers become effective in a future Claude Code | Low | High | The forged-answer guard refuses them before the question is shown |
| Content changes between Approve and a retried command | Medium | Medium | The fingerprint lets a retry pass only on unchanged content; otherwise the question is asked again |
| A session in a worktree resolves a different store from the CLI | Medium | Medium | One store per repository, shared by all its worktrees |
| An agent with a shell writes an approval token by a path the guard does not match | Low | Medium | Accepted under the stated threat model; the shell guard matches the store path |
| Scripts that pass `--human` break in a minor release | Medium | Low | CHANGELOG entry announcing the removal |
| Existing installs lack the two new hooks, so every approval is refused | Medium | High | `kodi upgrade` merges the hooks into existing settings |

## 13. Milestones

| Milestone | Deliverable | Target date |
|---|---|---|
| Precondition | HLD-0001, HLD-0003 and HLD-0004 cleaned of the key references and re-approved | Before build; no date set in HLD-0009 |
| Specifications approved | ADR-0015, ADR-0016, ADR-0017, PRD-0010 to PRD-0013 and the four FDDs approved; the originals they replace deprecated | No date set in HLD-0009 |
| Release 2.1.0 | Question, approval token, guards, approver record, keys removed, hooks wired, playgrounds regenerated, CHANGELOG entry | No date set in HLD-0009 |

## 14. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for approval by a mandatory question
    Person(human, "Human", "Answers the approval question")
    System(kodi, "kodi", "Skills, hooks and CLI")
    System_Ext(claude, "Claude Code", "Session, question tool, hooks")
    System_Ext(git, "git", "Git dir and user identity")
    Rel(human, claude, "Answers Approve, Change it or Not now")
    Rel(claude, kodi, "Runs hooks and kodi commands")
    Rel(kodi, git, "Stores approval tokens, reads approver")
```

### Other Diagrams

```mermaid
flowchart LR
    S[Human-only step] --> Q[Ask question]
    Q --> A{Answer}
    A -- Approve --> T[Approval token written with fingerprint]
    T --> C[Session runs command]
    C --> V{Token valid, content unchanged?}
    V -- yes --> D[Status moved, approver recorded, token consumed]
    V -- refused, content unchanged --> C
    V -- content changed or expired --> Q
    A -- Change it --> W[Ask what to change; revise; ask again]
    W --> Q
    A -- Not now --> K[Stop, status kept, pending token deleted]
```

## 15. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
