---
id: HLD-0009
slug: approval-by-a-mandatory-question
name: Approval by a mandatory question
artifact: hld
type: feature
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 22:51 (UTC-03:00)
open_questions: 0
---

# Approval by a mandatory question

## Skeleton

1. **Overview** — Human approves by answering a mandatory question; session runs command.
2. **Background and Problem** — Two-key shell command makes every approval costly, counterintuitive.
3. **Goals and Non-Goals** — Question-based approval for every `--human` step; ticket table untouched.
4. **Proposed Solution** — Question, hook-minted approval token, CLI check, guards, approver record.
5. **High-Level Architecture** — Skills ask, hook mints token, CLI consumes it.
6. **External Dependencies and Integrations** — Claude Code AskUserQuestion and hooks; git.
7. **Key Decisions** — One full ADR supersedes ADR-0003; replacements for bound docs.
8. **Non-Functional Considerations** — Fail closed, honest threat model, audit trail, breaking change.
9. **Assumptions and Constraints** — Hook payload carries real answer; ADR-0014, ADR-0010 bind.
10. **Risks** — Undocumented payload, content drift after approval, worktree git dir.
11. **Derived Artifacts** — One ADR, one PRD, one FDD, eight replacements.
12. **Diagrams** — Context, containers, approval flow.
13. **Open Questions** — None.

## 1. Overview

| Item | Description |
|---|---|
| What | Every human-only step (approve an HLD, PRD, FDD or ADR; reopen an HLD; move a ticket to Done) is decided by the human's answer to a question the session must ask; on Approve the session runs the command itself. |
| For whom | The human who owns the planning and signs off tickets, working through a Claude Code session with the kodi harness. |
| Why | Typing `KODI_HUMAN=1 kodi spec set-status <ID> approved --human` in a shell is costly and counterintuitive; the human should only answer. |

## 2. Background and Problem

- Owner's story, verbatim: "How can we remove the need to run a command like "KODI_HUMAN=1 kodi spec set-status ADR-0007 approved --human" to approve an artifact? Having to run a command like that makes the process very costly and counterintuitive. Instead, the LLM asks whether I want to approve or not. That question must always be asked and can never be skipped. If I choose to approve, the LLM runs the approval command, with no need for me to run commands in the shell. This covers every step that today requires --human: approving an HLD, PRD, FDD or ADR, reopening an HLD, and moving a ticket to Done. The manual path (--human with KODI_HUMAN=1) is removed."
- Today a human-only step needs both `--human` and `KODI_HUMAN=1`; the guard lives in `src/human.ts` (`isHuman`, `assertHuman`).
- The refusal today reads "refused: <what> — a human runs it with --human and KODI_HUMAN=1." (`src/human.ts`).
- Human-only document moves are marked in the transition table of `src/spec/lifecycle.ts`: HLD draft to approved and back, PRD/FDD/ADR review to approved.
- `kodi spec set-status` and `kodi tickets set-status` carry the `--human` option (`src/commands/spec.ts`, `src/commands/tickets.ts`, `assertDoneConfirmed`).
- ADR-0003 (approved) decides the two keys and "We will have the session give the human the command, and never run it."
- Session Law 2 (`src/bootstrap.ts`, injected by the SessionStart hook) and the skills kodi-plan, kodi-clarify, kodi-discover, kodi-reconciliate, kodi-build and kodi-cli tell the session to hand the human the command.
- kodi-reconciliate already asks a question and runs the command on the answer: the pattern to follow.
- `kodi init` allows `Bash(kodi:*)` with no prompt, so nothing outside the CLI stops a session from running an approval once the keys are gone.
- ADR-0014 (approved): a law that can be checked deterministically is enforced by the CLI or a hook; an instructed law can slip.
- ADR-0010 (approved): hooks fail closed. `guardPush` and `guardAdr` in `src/hooks.ts` are the existing guards; `stopGate` already keeps state under the git dir.
- Test run in this session (2026-12-29): a PostToolUse hook on AskUserQuestion receives `session_id`, `tool_use_id`, the questions and the human's real answers as {question text: option label}.
- Same test: answers pre-filled by the agent did not replace the human's answer; the prompt was still shown and PostToolUse saw the real one. This behaviour is undocumented.
- The board already displays "approved by X" (`src/artifacts.ts`) but no command writes the approver today.
- The keys are named in approved artifacts: ADR-0003, ADR-0006 Context, ADR-0014 diagram, PRD-0002, PRD-0004 FR-14, PRD-0009 FR-18, FDD-0001, FDD-0005, FDD-0011 FR-08, and HLD-0001, HLD-0003, HLD-0004.
- The keys are also named in README.md, CHANGELOG.md, docs/agents.md, the tests, and the installed skill copies in playground/kodi2 and playground/kodi2-azure.

## 3. Goals and Non-Goals

### Goals

| ID | Goal |
|---|---|
| G-01 | The human approves, reopens or signs off Done by answering a question; never by typing a shell command. |
| G-02 | The question is asked before every human-only step and cannot be skipped: the CLI refuses the step without a valid approval token minted from the human's Approve. |
| G-03 | On Approve, the session runs the command itself. |
| G-04 | The human sees ID, title, status, open-question count and file path in the question, and picks Approve, Change it or Not now. |
| G-05 | Several artifacts in one step get one question each, shown together. |
| G-06 | The approval token is single-use, short-lived, bound to the content the human saw, and cannot be forged by pre-filling the question's answer. |
| G-07 | Every approval of a document or a local ticket records who approved and when, so the board's "approved by" is filled. |
| G-08 | `--human` and `KODI_HUMAN=1` are removed from code, skills, docs and tests; the change ships in 2.1.0 with a CHANGELOG entry announcing the removal. |
| G-09 | ADR-0003, ADR-0006, ADR-0014 and the approved PRDs and FDDs that name the keys are superseded by replacements, not edited. |
| G-10 | The installed skill copies in playground/kodi2 and playground/kodi2-azure are regenerated; existing installs get the new hooks through `kodi upgrade`. |
| G-11 | HLD-0009 is done when its derived artifacts are approved, the originals they replace are deprecated, the keys are absent from the repo, and the playgrounds are regenerated. |

### Non-Goals

- The ticket table approval: it never used `--human` and is already an in-session approval (kodi-tasks, FDD-0011 FR-22); it stays as is.
- Stopping an adversarial agent with a shell: the protection stops an agent's habit of approving itself, the same level as today.
- Refreshing this repo's own `.claude/`: the human runs `kodi upgrade` after merge; agents are denied it.
- Changing who may move a document to `review`, or the preconditions of approval (clean lint, zero open questions, related ADRs approved).
- Changing how `kodi spec supersede` works.
- Cleaning the key references from HLD-0001, HLD-0003 and HLD-0004 in a ticket: it is a precondition done before build (see Constraints).

## 4. Proposed Solution

| Capability | Description |
|---|---|
| Mandatory approval question | Before any human-only step, the session asks one question per artifact or ticket, in a fixed format: a marker, the ID and the action in the header or question text, and an option labelled exactly "Approve". It shows ID, title, status, open-question count and path after the sections the skill already displays. |
| Options per action | Approving a document: Approve, Change it, Not now (recommended). Reopening an HLD: Reopen, Not now. Moving a ticket to Done: Approve, Change it, Not now. |
| Change it loop (document) | Change it asks what to change; a PRD, FDD or ADR moves review→draft, the writer edits, it moves back to review, and the question is asked again. An HLD stays in draft through the loop. |
| Change it (Done) | Change it records the human's note and hands the ticket back to kodi-build. |
| Not now | Stops; status unchanged; a pending approval token for the same ID and action is deleted. |
| Approval order | When several artifacts are approved in one step, the session applies the approvals in dependency order: ADRs, then PRDs, then FDDs. |
| Approval token | A hook reads the human's real answer after the question; on Approve it writes a one-use approval token for that ID and action, valid 10 minutes, outside the working tree, holding a fingerprint of the content that ignores front matter changes made by `lint --fix`. A later non-Approve answer for the same ID and action deletes it. |
| CLI approval check | Approving a document, reopening an HLD and moving a ticket to Done are refused without a valid approval token. The CLI checks ID, action, expiry and content fingerprint; session and tool call are kept for audit only. The first successful command consumes it; a refused command leaves it for a retry within the window, only on unchanged content; otherwise the question is asked again. |
| Approval store cleanup | The hook and the CLI delete expired approval tokens whenever they touch the store. |
| Forged-answer guard | A guard before the question refuses an approval question, recognised by the same fixed format, that arrives with answers already filled (fail closed). |
| Token-folder guard | The existing guards refuse any Edit, Write or Bash that writes into the approval store. |
| Approver record | On approval of a document or a local ticket, the CLI records the approver (git user) and the date in the front matter; Azure DevOps tickets skip it; reopening an HLD clears approver and date. |
| No escape hatch | When the hook payload cannot be read, the step is refused with a message that names the hook; a release fixes it. |
| Keys removed | `--human`, `KODI_HUMAN=1` and the human guard leave the CLI, the session laws, the skills, the references, the docs and the tests. |
| Harness wiring | `kodi init` wires the two new hooks on new installs; `kodi upgrade` merges them into the settings of existing installs; the playgrounds are regenerated. |
| Release 2.1.0 | The change ships in 2.1.0; a CHANGELOG entry announces the removal of the keys. |

## 5. High-Level Architecture

### Components

| Component | Responsibility | New or existing |
|---|---|---|
| Skills (kodi-plan, kodi-clarify, kodi-discover, kodi-reconciliate, kodi-build, kodi-cli and references) | Changed: ask the approval question in the fixed format; on Approve run the commands in dependency order; on Change it loop through the writer or kodi-build | existing |
| Session laws (Law 2) | Rewritten: state that the human approves by answering the question and the session runs the command | existing |
| Approval-question guard (PreToolUse on AskUserQuestion) | Recognise an approval question by the fixed format; refuse it when answers are pre-filled | new |
| Approval hook (PostToolUse on AskUserQuestion) | Read the human's real answer; on Approve write the approval token with the content fingerprint; on any other answer delete a pending one; delete expired ones | new |
| Approval store | One-use approval tokens under the repository's common git dir, one per ID and action | new |
| Token-folder guard | Existing guards extended: refuse Edit, Write and Bash writes into the approval store | existing |
| Document lifecycle (`kodi spec set-status`) | Changed: check ID, action, expiry and fingerprint; consume the approval token on approve and reopen; record approver and date, clear them on reopen; delete expired tokens | existing |
| Ticket lifecycle (`kodi tickets set-status`) | Changed: check and consume the approval token on Done; record approver and date on local tickets | existing |
| Human guard (`src/human.ts`) | Removed: the two-key check goes away | existing |
| `kodi init` and `kodi upgrade` | Changed: init wires the two new hooks; upgrade merges them into existing settings | existing |
| Board | Unchanged: show "approved by" from front matter | existing |
| Docs and playgrounds | Updated: README, CHANGELOG, docs/agents.md; playground skill copies | existing |

### Interactions

| From | To | What is exchanged |
|---|---|---|
| Skill | Approval-question guard | The approval question, before it is shown |
| Approval-question guard | Skill | Allow, or refusal when answers are pre-filled |
| Skill | Human | The question: ID, title, status, open questions, path; the options for its action |
| Human | Approval hook | The real answer, via the tool's result |
| Approval hook | Approval store | An approval token: ID, action, content fingerprint, expiry; session and tool call for audit |
| Skill | Document or ticket lifecycle | The approval command, run by the session |
| Lifecycle | Approval store | Look up the approval token; consume it on success; delete expired ones |
| Lifecycle | Artifact front matter | New status, approver, date |
| Token-folder guard | Session | Refusal of any write into the approval store |

## 6. External Dependencies and Integrations

| Dependency | Type (system / service / team) | Purpose |
|---|---|---|
| Claude Code AskUserQuestion tool | system | Shows the question; up to 4 questions per call |
| Claude Code PreToolUse and PostToolUse hooks | system | Guard the question; read the human's real answer (payload shape undocumented) |
| git | system | Locates the git dir for the approval store; supplies the approver's name and email |

## 7. Key Decisions

| Decision | Options | Needs ADR (yes / no) |
|---|---|---|
| The human approves by answering a mandatory question; the session runs the command; supersedes ADR-0003 Decision 3 | Question + session runs (chosen, settled by the human) / keep handing the command to the human | yes |
| Enforce the question with a PostToolUse hook that mints a one-use, 10-minute approval token the CLI requires and consumes | Hook + approval token (chosen) / PreToolUse "ask" permission prompt on the approval command / instruction only | yes |
| The approval token binds ID, action, expiry and a content fingerprint that ignores `lint --fix` front matter changes; session and tool call are audit only; the latest answer wins | As stated (chosen, settled by the human) / also bind the session / no fingerprint | yes |
| Remove `--human` and `KODI_HUMAN=1` entirely, with no escape hatch; when the payload cannot be read the refusal names the hook | Remove, no hatch (chosen, settled by the human) / keep as a manual fallback / TTY-only hatch | yes |
| Recognise an approval question by a fixed format (marker, ID, action; option labelled exactly "Approve"), used by the hook and the guard | Fixed format (chosen, settled by the human) / any question with an Approve option | yes |
| Refuse an approval question whose answers arrive pre-filled, fail closed per ADR-0010 | Guard (chosen) / trust the observed behaviour | yes |
| Refuse writes into the approval store through Edit, Write and Bash, by extending the existing guards | Extend guards (chosen) / no guard | yes |
| Record approver (git user) and date in front matter on approval of a document or a local ticket; Azure DevOps tickets skip it; reopening an HLD clears them | Record (chosen, settled by the human) / not record / also on Azure | yes |
| Carry ADR-0003 Decisions 1 and 4 into the new ADR: only the human approves (ticket table included), deprecation only on approval of a replacement | Restate (chosen) / leave them in a deprecated ADR | yes |
| All the "yes" rows above are recorded in one full ADR | One ADR (chosen) / one ADR per decision | no |
| One question per artifact; up to 4 shown per call | Per artifact (chosen) / one per batch | no |
| Three options (Approve, Change it, Not now) for document approval and Done; two (Reopen, Not now) for reopening an HLD | As stated (chosen, settled by the human) / three everywhere | no |
| Change it on a PRD, FDD or ADR moves it review→draft and back to review before asking again; on Done it hands the ticket back to kodi-build | As stated (chosen, settled by the human) / keep in review while edited | no |
| Approvals in one step are applied in dependency order: ADRs, PRDs, FDDs | Dependency order (chosen, settled by the human) / question order with retries | no |
| The hook and the CLI delete expired approval tokens whenever they touch the store | Both clean (chosen, settled by the human) / leave them | no |
| `kodi upgrade` merges the two new hooks into existing settings | Upgrade merges (chosen, settled by the human) / re-run `kodi init` by hand | no |
| The question shows ID, title, status, open-question count and path | Summary + path (chosen) / full document | no |
| Approved PRDs and FDDs that name the keys are superseded by full replacements derived from HLD-0009 (same kind, same type, same name, keys rewritten); each becomes deprecated when its replacement is approved | Supersede (chosen, settled by the human) / edit in place (refused by the lifecycle) | no |
| Approved ADR-0006 and ADR-0014 are superseded by corrected copies (same kind, type and name; decisions unchanged; key references rewritten) | Supersede both (chosen, settled by the human) / leave them | no |
| HLD-0001, HLD-0003 and HLD-0004 are reopened now, before HLD-0009 ships: the human reopens each with the current two-key command, the writer removes the key references, the human re-approves with the current command; done before build, outside the tickets | Reopen now (chosen, settled by the human) / last ticket / leave them | no |
| The new behaviour itself is specified once, in one enhancement PRD and one FDD; the replacements point to it instead of restating it | One home (chosen) / spread across the replacements | no |
| The change ships as 2.1.0 | 2.1.0 (chosen, settled by the human) / 3.0.0 | no |
| Ticket table approval stays as it is | Unchanged (chosen) / route through the question | no |
| A ticket regenerates the playgrounds; this repo's `.claude/` waits for the human's `kodi upgrade` | As stated (chosen) | no |

## 8. Non-Functional Considerations

| Category | Consideration |
|---|---|
| Security | Threat model stated honestly: stops an agent's habit of approving itself, not an adversarial agent with a shell; same level as the two keys. |
| Security | The approval token is single-use, bound to one ID, one action and the content fingerprint, expires after 10 minutes, and lives outside the working tree. |
| Reliability | Every new hook fails closed (ADR-0010): when the payload cannot be read, no approval token is written and the step is refused with a message that names the hook; there is no escape hatch. |
| Usability | The human never types a shell command for an approval; refusals name the missing question, not a flag. |
| Auditability | Approver and date are in the front matter of documents and local tickets and visible on the board; session and tool call are kept in the approval token. |
| Performance | The hooks run on AskUserQuestion only and do local file work. |
| Compatibility | Breaking change shipped in 2.1.0, not a major: scripts or habits using `--human` stop working; the CHANGELOG entry announces the removal of the keys. |

## 9. Assumptions and Constraints

### Assumptions

- The PostToolUse payload of AskUserQuestion keeps carrying the human's real answer keyed by question text (observed 2026-12-29, undocumented).
- Pre-filled answers stay ineffective, as observed; the forged-answer guard covers the case where they become effective.
- git `user.name` and `user.email` are set where the session runs.
- Ten minutes is long enough between Approve and the command.
- The session and the CLI resolve the same approval store for a given repository.

### Constraints

| Constraint | Type |
|---|---|
| Approved ADR-0014: a deterministic law is enforced in the CLI or a hook | technical |
| Approved ADR-0010: hooks fail closed | technical |
| Approved ADR-0006: nothing derives from an HLD before its approval; unchanged | technical |
| Process: approved artifacts are superseded, never edited (`guardAdr`, lifecycle) | technical |
| AskUserQuestion accepts at most 4 questions per call | technical |
| Process: agents are denied `kodi upgrade` | technical |
| The CLI owns the front matter | technical |
| Precondition before build, outside the tickets: the human reopens HLD-0001, HLD-0003 and HLD-0004 with the current two-key command, the writer removes the key references, the human re-approves each with the current command | technical |

## 10. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Claude Code changes the undocumented PostToolUse payload; no approval can pass | Medium | High | Fail closed with a refusal that names the hook; tests pinned to a recorded payload; no escape hatch, a release fixes it |
| Pre-filled answers become effective in a future Claude Code | Low | High | Forged-answer guard refuses them before the question is shown |
| Content changes between Approve and a retried command, so the human approved another version | Medium | Medium | The approval token holds a content fingerprint; a retry passes only on unchanged content, otherwise the question is asked again |
| Session in a worktree resolves a different git dir from the CLI | Medium | Medium | Resolve the store from the repository's common git dir |
| Approved ADR-0006, ADR-0014 and HLD-0001, HLD-0003, HLD-0004 keep naming the keys | High | Low | ADR-0006 and ADR-0014 are superseded by corrected copies; the three HLDs are reopened and cleaned before build |
| An agent with a shell writes an approval token by a path the guard does not match | Low | Medium | Accepted under the stated threat model; Bash guard matches the store path |
| Users with scripts that pass `--human` break, in a minor release (2.1.0) | Medium | Low | CHANGELOG entry announcing the removal of the keys |
| Existing installs lack the two new hooks, so every approval is refused | Medium | High | `kodi upgrade` merges the hooks into existing settings |
| Eight replacement documents drift from their originals beyond the keys | Medium | Medium | Replacements copy the originals and change only what names the keys or the approval path |

## 11. Derived Artifacts

| Artifact (prd / adr / fdd) | Type | Name | ID |
|---|---|---|---|
| adr | full | Approval by a mandatory question (supersedes ADR-0003) |  |
| adr | lightweight | Everything derives from an approved HLD (supersedes ADR-0006) |  |
| adr | lightweight | Enforce in the CLI and hooks, instruct only the rest (supersedes ADR-0014) |  |
| prd | enhancement | Approval by a mandatory question | PRD-0010 |
| fdd | module | Approval question, token and guards | FDD-0013 |
| prd | module | Documents: kinds, types and statuses (supersedes PRD-0002) |  |
| prd | module | Tickets and sub tasks (supersedes PRD-0004) |  |
| prd | module | Commands, laws and flow (supersedes PRD-0009) |  |
| fdd | module | Document lifecycle (supersedes FDD-0001) |  |
| fdd | module | Ticket lifecycle, slice branches and listings (supersedes FDD-0005) |  |
| fdd | feature | Planning chain: plan, clarify, tasks (supersedes FDD-0011) |  |
| adr | full | Approval by a mandatory question | ADR-0015 |
| adr | lightweight | Everything derives from an approved HLD | ADR-0016 |
| adr | lightweight | Enforce in the CLI and hooks, instruct only the rest | ADR-0017 |
| prd | module | Documents: kinds, types and statuses | PRD-0011 |
| prd | module | Tickets and sub tasks | PRD-0012 |
| prd | module | Commands, laws and flow | PRD-0013 |
| fdd | module | Document lifecycle | FDD-0014 |
| fdd | module | Ticket lifecycle, slice branches and listings | FDD-0015 |
| fdd | feature | Planning chain: plan, clarify, tasks | FDD-0016 |
| fdd | module | Ticket lifecycle, slice branches and listings | FDD-0022 |
| fdd | module | Document lifecycle | FDD-0023 |
| fdd | module | Approval question, token and guards | FDD-0024 |
| fdd | feature | Planning chain: plan, clarify, tasks | FDD-0025 |

## 12. Diagrams

### C4: System Context (Level 1)

```mermaid
C4Context
    title System Context for approval by a mandatory question
    Person(human, "Human", "Answers the approval question")
    System(kodi, "kodi", "CLI, hooks and skills")
    System_Ext(claude, "Claude Code", "Session, AskUserQuestion, hooks")
    System_Ext(git, "git", "Git dir and user identity")
    Rel(human, claude, "Answers Approve, Change it or Not now")
    Rel(claude, kodi, "Runs hooks and kodi commands")
    Rel(kodi, git, "Stores approval tokens, reads approver")
```

### C4: Container (Level 2)

```mermaid
C4Container
    title Container diagram for approval by a mandatory question
    Person(human, "Human", "Decides")
    System_Boundary(kodi, "kodi") {
        Container(skills, "Skills and session laws", "Markdown", "Ask the question, run the command")
        Container(qguard, "Approval-question guard", "PreToolUse hook", "Refuses pre-filled answers")
        Container(ahook, "Approval hook", "PostToolUse hook", "Mints the approval token on Approve")
        ContainerDb(store, "Approval store", "Files under the common git dir", "One-use approval tokens")
        Container(cli, "kodi spec and kodi tickets", "CLI", "Check, consume, record approver")
        Container(fguard, "Token-folder guard", "PreToolUse hook", "Refuses writes into the store")
    }
    Rel(skills, qguard, "Question")
    Rel(skills, human, "Question")
    Rel(human, ahook, "Real answer")
    Rel(ahook, store, "Writes or deletes approval token")
    Rel(skills, cli, "Approval command")
    Rel(cli, store, "Reads and consumes")
    Rel(fguard, skills, "Blocks writes to store")
```

### Other Diagrams

```mermaid
flowchart LR
    S[Step needs human] --> Q[Ask question]
    Q --> A{Answer}
    A -- Approve --> T[Hook writes approval token with fingerprint]
    T --> C[Session runs command]
    C --> V{CLI: token valid, content unchanged?}
    V -- yes --> D[Status moved, approver recorded, token consumed]
    V -- refused, content unchanged --> C
    V -- content changed or expired --> Q
    A -- Change it --> W[Ask what to change; review to draft; writer revises; back to review]
    W --> Q
    A -- Not now --> K[Stop, status kept, pending token deleted]
```

## 13. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
