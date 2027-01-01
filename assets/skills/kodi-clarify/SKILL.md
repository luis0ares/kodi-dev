---
name: kodi-clarify
description: >-
  Resolve what is still open in one planning, identified by its HLD ID: the plan-writer
  scans the HLD and every artifact that derives from it (PRDs, ADRs, FDDs), open
  questions first, then by category (scope, data, user flow and states, non-functional,
  integrations, edge cases, terminology, completion criteria), and the main-loop asks at
  most twenty questions, one at a time, each with a recommended answer; every answer is
  written into the section it belongs to and its row leaves Open Questions. Use whenever
  the user runs /kodi-clarify <HLD-ID>, or says "there are open questions on HLD-0001",
  "clarify the plan", "resolve the open questions", "something is still ambiguous". It
  does not run without the HLD ID.
---

# /kodi-clarify <HLD-ID> — close what the planning left open

Runs after `/kodi-plan`, before `/kodi-tasks`, as many times as needed. One
`plan-writer` sub-agent scans and writes; you ask and run the `kodi` CLI.

## 1. The HLD ID is required

No ID, or something that is not an `HLD-NNNN` → **stop**. Say that `/kodi-clarify` takes
the ID `/kodi-plan` printed, and show the candidates:

```bash
kodi spec list hld
```

Never guess which planning the human means.

## 2. Read the chain

```bash
kodi spec ready <HLD-ID> --json
```

It lists the HLD and every artifact that derives from it, with `status` and
`open_questions`. From it:

- **Nothing open and the human names no doubt** → say there is nothing to clarify, show
  what still awaits approval, and stop.
- **An artifact with `left_out`** was replaced or deprecated. Skip it: it is not clarified.
- **The human's doubt is about a PRD, FDD or ADR in force** (`approved` or `amended`) → do
  not edit it. Say that `/kodi-plan <story>` corrects it, replaces it or deprecates it, and
  stop.
- **The human's doubt is about an approved HLD** → only the human reopens it: ask its
  reopen question (below); on `Reopen`, run `kodi spec set-status <HLD-ID> draft` yourself
  and clarify it as a `draft`; on `Not now`, stop.

```
header:   <HLD-ID>
question: [kodi-approval] reopen <HLD-ID>
          Title: <name>
          Status: approved
          Open questions: <n>
          Path: <path from the project root>
options:  Reopen | Not now
```

Only `draft` and `review` artifacts are clarified. An artifact in `review` that gets a
new open question goes back to `draft` (`kodi spec set-status <ID> draft`).

## 3. Spawn `plan-writer` in CLARIFY mode, first round

```
MODE: CLARIFY
HLD: <ID>
Artifacts: - <ID> <kind> <path>   open questions: <n>
Human's doubt, if any: <verbatim>
```

It returns at most twenty questions, most blocking first, open questions before
anything else, each with the artifact and section it blocks, the quoted sentence that
admits two readings, two to four options with what each costs, and the recommended one
with why. It does not write in this round.

## 4. Ask, one at a time

`AskUserQuestion`, one question per call, recommended option first and marked
`(Recommended)`. Options are concrete outcomes, never bare terms. Stop when the human
says `done` or at twenty. Past twenty, list what remains as **Deferred**; another run
picks it up.

Record each answer verbatim. A question the tree answers is answered by `Grep`, not
asked.

## 5. Send the answers back, `SendMessage` to the same agent

```
MODE: CLARIFY, answers
- Q: … → A: …
```

It writes each answer into the section it belongs to, replacing the uncertain text,
deletes the row from Open Questions, carries the answer to every other artifact in the
chain it changes, and validates: no duplicate requirement, no answered row left behind,
no contradiction with an ADR in force or its corrections. It returns the sections rewritten.

## 6. Sync, show and close

For each artifact the writer changed:

```bash
kodi spec lint <ID> --fix        # rewrites open_questions
```

Show the rewritten sections verbatim and what is still open. Then, per artifact:

- zero open questions and a clean lint, still `draft` → move it to `review`
  (`kodi spec set-status <ID> review`); the HLD, which has no `review`, is ready for
  approval as a `draft`;
- **approval is the human's, by answering the approval question.** Ask one per artifact
  ready for approval, never skipped, up to four per `AskUserQuestion` call (more take
  further calls), in the format of the `kodi-cli` skill, "The approval question":

```
header:   <ID>
question: [kodi-approval] approve <ID>
          Title: <name>
          Status: <draft for the HLD | review>
          Open questions: 0
          Path: <path from the project root>
options:  Approve | Change it | Not now (Recommended)
```

For a PRD, ADR or FDD, run `kodi spec get <ID>` first. What it prints goes below the path,
one line each, in this order: `Replaces: <IDs>`, `Corrects: <ID>`,
`Corrections taken along: <IDs>`. Show the human the name of each of those documents and
what happens to it. A question without a line it needs is refused before it is shown.

- **`Approve`** → run `kodi spec set-status <ID> approved` yourself, in dependency
  order: the HLD first, then the ADRs, the PRDs, the FDDs.
- **`Change it`** → ask what to change. A PRD, ADR or FDD goes back to `draft`
  (`kodi spec set-status <ID> draft`); the HLD stays `draft`. Send the change to the
  writer by `SendMessage`, run `kodi spec lint <ID> --fix`, move a PRD, ADR or FDD back
  to `review`, show what changed, and ask its question again.
- **`Not now`** → leave it as it is.
- **The CLI refuses an approval** (no recorded answer, expired, or the file or what it
  replaces, corrects or takes along changed since the answer) → ask that question again,
  with what is true now.

```
HLD-0001  draft    open questions: 0   → ready for approval
PRD-0003  review   open questions: 0
PRD-0004  draft    open questions: 1
Deferred: <list or none>
Next: /kodi-clarify HLD-0001 again
      /kodi-plan HLD-0001   (HLD just approved: create what derives from it)
      /kodi-tasks HLD-0001  (everything in force)
```

## Never

- Run without an HLD ID, or pick one for the human.
- Edit an artifact yourself. The writer does, so the change is validated.
- Edit front matter; `kodi spec lint --fix` and `kodi spec set-status` do.
- Edit an artifact that is or was in force, or an approved HLD before the human's
  `Reopen`.
- Skip an approval question, answer it for the human, or run an approval without their
  `Approve`.
- Exceed twenty questions in one run.
