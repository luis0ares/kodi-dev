# kodi agents & orchestration

kodi ships a **small, neutral team of sub-agents** and drives them through explicit
commands. There is **no auto-advancing pipeline and no message bus** — a human runs one
command at a time, the main-loop grills them on the main thread, and short-lived
sub-agents produce durable artifacts the next command reads. Every sub-agent is spawned
by the session, one level deep; none has the tool to spawn another.

Every agent knows its **role**, not your stack. The stack lives in a thin `CLAUDE.md`
(written during discovery), so the same engineer agent builds a FastAPI service or a
Next.js app without being rewritten. No agent pins a model: every sub-agent inherits the
session's model.

The two artifact folders — `design` and `hld` — are defined once, in `paths` in
`.claude/kodi-dev.yaml`, asked by `kodi init`. Skills and agents write `<hld>/` for that
folder; the SessionStart context lists both, and `CLAUDE.md` names none. Each HLD owns
one folder under `<hld>/`, holding the HLD and its `prds/`, `fdds/`, `adrs/` and
`tickets/`. The diagrams below show the defaults.

Eight laws hold across every command:

1. **Ask, never assume.** Every genuine decision (a conflict between the request and
   what the project has, scope, a deviation from a criterion, an artifact's type) goes
   to the human.
2. **Only the human approves:** an HLD, a PRD, an FDD, an ADR, a ticket table, a ticket
   as Done. The session gives them the command; it never runs it.
3. **Everything starts from an HLD**, however small the work. No PRD, ADR or FDD before
   its HLD is approved; no ticket before the HLD and everything derived from it is
   approved with no open question.
4. **ADR is law.** Approved ADRs are followed; a change to one is a new ADR that
   supersedes it.
5. **The owner's words are the anchor:** copied verbatim into the HLD, never paraphrased.
6. **The CLI creates every artifact.** An agent fills what it created; it never writes an
   artifact file, picks its number or edits its front matter.
7. **Code never references an artifact:** no HLD, PRD, FDD, ADR or ticket, no ID, no
   document path. Comments say what the function or class does, briefly.
8. **The full gate is never run.** Each ticket's acceptance criteria name the checks that
   stand in for it.

| Command                        | Grilling                                 | Sub-agents                                 | Output                                                                                  |
| ------------------------------ | ---------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------- |
| `/kodi-discover`               | main-loop, topic by topic                | `discover-investigator`, `discover-writer` | thin `CLAUDE.md`, rules, HLDs first; then the PRDs, ADRs and FDDs that derive           |
| `/kodi-reconciliate`           | main-loop, topic by topic, then the plan | `discover-investigator`, `discover-writer` | old documents as several small HLDs and what derives from them, in waves; never tickets |
| `/kodi-plan <story \| HLD-ID>` | main-loop, twenty questions at most      | `plan-investigator`, `plan-writer`         | one HLD; after its approval, its PRDs, ADRs and FDDs                                    |
| `/kodi-clarify <HLD-ID>`       | main-loop, twenty questions at most      | `plan-writer`                              | answers written into their sections, rows gone from Open Questions                      |
| `/kodi-tasks <HLD-ID>`         | main-loop approves the table             | `tasks-writer`                             | as few tickets as the work allows, each with sub tasks, on the board                    |
| `/kodi-build <ticket>`         | every question, a go-ahead               | `engineer`, `reviewer`                     | the ticket built sub task by sub task, reviewed, a PR in To review                      |
| `/kodi-design <user story>`    | main-loop, twenty questions (optional)   | —                                          | an approved visual artifact in `docs/artifacts/<slug>/`, indexed in its README          |

---

## `/kodi-discover`

**Goal:** establish the durable context every later command reads, in the kodi 2 layout.
The main-loop is the only one that talks to the human.

- **Three modes.** Greenfield (nothing yet), brownfield (code exists), and brownfield
  with **migration** when `docs/kodi-v1/` exists — what `kodi upgrade` left of a 1.x
  project.
- **`discover-investigator`** (brownfield) runs _before_ the grilling. It maps every
  project and its stack, the modules, the decisions the code already took, the docs, the
  gates and conventions and, when `docs/kodi-v1/` exists, **every old artifact with a
  proposed destination and type** in the new layout; tickets that were still open are
  listed as open work. Read-only.
- **Two passes, because everything derives from an HLD.** First the HLDs: the CLI
  creates each (`kodi spec new hld`), `discover-writer` fills them, the human approves.
  Then, with the HLDs approved, the PRDs, ADRs and FDDs: created by the CLI, filled by
  the writer, which returns the **migration table** (old path → new artifact).
- **Greenfield** writes a foundation HLD, the PRD of type `product` and one ADR per
  stack choice. **Brownfield** adds one HLD per module with its as-built PRDs, FDDs and
  ADRs.
- `CLAUDE.md` and `.claude/rules/` are not kodi artifacts: the writer writes them
  directly. Nothing under `docs/kodi-v1/` is ever edited.

## `/kodi-reconciliate`

**Goal:** change the format of documentation that already exists, into the kodi 2
layout. Documents only: it never creates, migrates or touches a ticket, and it writes
no `CLAUDE.md` and no rule.

- **It finds the old documents:** `docs/kodi-v1/` when it holds any; otherwise it asks
  the human where the project's documentation lives, and what each location holds.
- **`discover-investigator`** maps them against the code and proposes, for each old
  document, the HLD, the kind, the type and the parent it should become, or
  `left as history`.
- **The grilling is not optional:** the cut into HLDs, what is too big, what stays
  behind, what the code contradicts, types, the order.
- **Several small HLDs, in waves.** One HLD per module or feature area, three HLDs at
  most per wave, each wave with the PRDs, ADRs and FDDs that derive from its HLDs.
- **The human approves the plan** (`Approve and run` or `Change it`). On approval the
  migration starts at once, wave by wave: the CLI creates each artifact,
  `discover-writer` fills it, and each approval stays the human's.
- **No trace of the old documents.** No new artifact names an old path, an old document
  number or an old requirement id; a reference becomes the new ID it maps to. A grep
  after every writer pass sends any hit back to the writer.
- **Each wave ends with a checklist** of the old documents it finished migrating: the
  ones the human checks are deleted, the rest are kept. Nothing is deleted without it.
- The approved plan is kept in `.claude/kodi/reconcile-plan.md` while it runs, so a
  re-run resumes where it stopped; the file is deleted at the close.

## `/kodi-plan <user story | HLD-ID>`

**Goal:** one HLD, then what derives from it.

- The user story typed after the command is copied **verbatim**. A list of small changes
  or follow-ups is one story: they are planned together, in one HLD.
- **`plan-investigator`** runs first, always: what the project already has that the
  story touches, the approved artifacts that bind it, and the **conflicts** — findings
  that contradict what the owner asked. It investigates; it never interviews or writes.
- **Every conflict is settled with the human** before anything else. An approved ADR
  that forbids the story is a conflict of this kind.
- The main-loop asks **at most twenty questions**, one at a time, each with the quoted
  sentence that admits two readings, concrete options and a recommendation.
- The CLI creates the HLD (`kodi spec new hld`) and prints its ID — the ID
  `/kodi-clarify` and `/kodi-tasks` take. **`plan-writer`** (mode HLD) fills it;
  `kodi spec lint <ID> --fix` syncs the open-question count.
- **It stops there until the human approves the HLD.** Open questions block approval.
- `/kodi-plan <HLD-ID>` then continues: the CLI creates each PRD and ADR the HLD's
  Derived Artifacts table lists, `plan-writer` (mode DERIVE) fills them, and an FDD is
  created when a PRD topic needs more detail than a PRD holds — after that PRD is
  approved. A clean artifact with no open question moves to `review`; approval is the
  human's, artifact by artifact.

## `/kodi-clarify <HLD-ID>`

**Goal:** close what the planning left open, as many times as needed. It does not run
without the HLD ID.

- `kodi spec ready <HLD-ID> --json` gives the chain: the HLD and every artifact that
  derives from it, with status and open questions. Only `draft` and `review` artifacts
  are clarified; an approved one is never edited here.
- **`plan-writer`** in CLARIFY mode scans the chain, open questions first, and returns
  at most twenty questions.
- The main-loop asks them one at a time and sends the answers back; the writer writes
  each into the section it belongs to and deletes the row from Open Questions. No
  obsolete text survives.

## `/kodi-tasks <HLD-ID>`

**Goal:** from an approved planning to the board.

- **Refuses what is not ready:** `kodi spec ready <HLD-ID>` must pass — the HLD and
  everything derived from it `approved`, no open question, nothing `deprecated`.
- **`tasks-writer`** derives by rule. **Sub tasks first, tickets last:** a step of the
  work is a sub task, and a separate ticket exists only when a sub task is not enough.
  Every `FR-NN`, `NFR-NN` and `US-NN` lands in a ticket, cited as `PRD-0003#FR-02`;
  acceptance criteria are the requirement text verbatim, plus **the checks that replace
  the full gate**, scoped to what the ticket changes: the regression tests, the linter,
  the leak checks and any other gate the project defines. It writes one JSON draft per
  ticket and never runs `kodi`.
- The main-loop shows the ticket table, the requirement-to-ticket matrix (**Uncovered**,
  **Orphan**) and **Owner's words not served**. The human approves the table; only then
  does the main-loop run `kodi tickets create -f <draft>.json --hld <HLD-ID>` in
  dependency order. With Azure DevOps each sub task becomes a child work item.
- There is no full-gate verdict and no closing ticket for it.

## `/kodi-build <ticket>`

**Goal:** one ticket, one branch, one PR in To review.

- The session is the **orchestrator**: it asks every question — the ticket, a complement,
  branch or worktree — reads `kodi spec context <key>` (the ticket whole, plus only what
  it cites of other artifacts), and ends on a **go-ahead**: `Start` or `Change it`.
  Nothing moves before `Start`. Then `kodi tickets start <key> --yes`.
- **`engineer`** develops the ticket, sub task by sub task, with the tests. A sub task
  that depends on no other and touches different files gets a **second `engineer`** in
  the same message; two engineers never edit the same file. The orchestrator alone
  writes sub task status (`kodi tickets subtask set`).
- **`reviewer` always runs**, on the diff and the numbered criteria and nothing else:
  it runs the regression tests and the other checks the criteria name first, then
  returns MET or NOT MET per criterion, **security** findings, the **refactoring the
  ticket's code needs**, and other defects. A `blocking` verdict goes back to
  `engineer`; two rounds at most. A security finding blocks like any unmet criterion.
- **The one thing the reviewer edits:** comments that reference a kodi artifact, in the
  files the diff touches. It removes the reference and keeps what the comment says
  about the code.
- **Deviations are the human's.** A `DEVIATION:` line — the engineer's or the
  reviewer's — goes to the human before the close.
- The ticket moves to To review only when every sub task is `done` or promoted and every
  criterion is MET. `kodi pr create` opens the PR and hands the ticket off; on the local
  board, `kodi tickets hand-off`.
- It recommends no other command. Leftovers are gathered in one HLD in `draft`.

## `/kodi-design <user story>` (optional)

**Goal:** the visual artifact for one feature, approved before it is planned. Nothing
requires it and no other command recommends it.

- Runs in the session, because the artifact is iterated with the human and the drawing
  tools belong to the session. No sub-agent.
- Grills at most twenty questions, draws one artboard or section per screen and state,
  and saves the snapshot under `<design>/<slug>/` with a row in `<design>/README.md`.
- When an approved artifact exists for a story, it is the source of truth for
  everything visible: `plan-writer` describes what it shows and the build builds it.

## What is enforced, not instructed

| Law                                                         | Where                                                                                               |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Only a human approves a document                            | `kodi spec set-status … approved` refuses without `--human` and `KODI_HUMAN=1`                      |
| A document is deprecated only by its replacement's approval | `kodi spec supersede` names the replacement in `superseded_by`; approving it deprecates the old one |
| Done is the human's sign-off                                | `kodi tickets set-status … Done` refuses the same way                                               |
| No PRD, ADR or FDD before its HLD is approved               | the creation gate of `kodi spec new`                                                                |
| No approval over an open question or a lint error           | `kodi spec set-status`                                                                              |
| No ticket before the whole chain is approved                | `kodi tickets create` runs the check of `kodi spec ready`                                           |
| A ticket starts only with its dependencies Done             | `kodi tickets start`                                                                                |
| To review needs every sub task done or promoted             | `kodi tickets hand-off`, `set-status`, and `kodi pr create` before it opens the PR                  |
| The CLI owns the front matter                               | `kodi spec lint` rejects any other shape; `--fix` rewrites only what the CLI owns                   |
| A PR and its hand-off go together                           | `kodi pr create` hands its tickets off                                                              |
| Every turn ends on green checks                             | the `stop-gate` hook runs the scoped checks for the diff                                            |
| Forced pushes only on slice branches                        | the `guard-push` hook                                                                               |
| An approved ADR is not edited                               | the `guard-adr` hook                                                                                |
| Formatting                                                  | the `format` hook                                                                                   |
| No nesting                                                  | no sub-agent has the `Agent` tool                                                                   |

Two laws stay judgement: that code never references an artifact (the `reviewer` removes
what it finds), and that the full gate is never run (`kodi gate --full` stays for a
human, by hand).

## How the commands connect

```
/kodi-discover ─► CLAUDE.md · rules · HLDs ─► PRDs · ADRs · FDDs      ◄── human approves each
      │
/kodi-plan <story> ─► discovery · conflicts settled · HLD-NNNN (draft)
      │
/kodi-clarify HLD-NNNN ─► open questions closed ──────────────────────┐
      │                                                               │
   human approves the HLD                                             │
      │                                                               │
/kodi-plan HLD-NNNN ─► PRDs · ADRs · FDDs (draft → review)  ◄─────────┘ human approves each
      │
/kodi-tasks HLD-NNNN ─► tickets with sub tasks in <hld>/…/tickets/    ◄── human approves the table
      │
/kodi-build TASK-NNNN ─► engineer · reviewer · PR in To review        ◄── human merges to Done
```

Every arrow is a file on disk or a ticket on the board. A command can be re-run after a
`/clear` or `/compact` because nothing lives only in a conversation.
