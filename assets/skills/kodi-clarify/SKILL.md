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
- **A `deprecated` artifact in the chain** → stop and tell the human: something went
  wrong in this planning.
- **The human's doubt is about an `approved` artifact** → do not edit it. An approved
  HLD is reopened by the human; an approved ADR is never edited, only replaced. Say
  which applies and stop.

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
no contradiction with an approved ADR. It returns the sections rewritten.

## 6. Sync, show and close

For each artifact the writer changed:

```bash
kodi spec lint <ID> --fix        # rewrites open_questions
```

Show the rewritten sections verbatim and what is still open. Then, per artifact:

- zero open questions and a clean lint, still `draft` → move it to `review`
  (`kodi spec set-status <ID> review`); for the HLD, which has no `review`, say it is
  ready for approval;
- **approval is the human's.** Give them the commands; never run one.

```
HLD-0001  draft    open questions: 0   → ready for approval
PRD-0003  review   open questions: 0
PRD-0004  draft    open questions: 1
Deferred: <list or none>
Next: /kodi-clarify HLD-0001 again
      /kodi-plan HLD-0001   (HLD just approved: create what derives from it)
      /kodi-tasks HLD-0001  (everything approved)
```

## Never

- Run without an HLD ID, or pick one for the human.
- Edit an artifact yourself. The writer does, so the change is validated.
- Edit front matter; `kodi spec lint --fix` and `kodi spec set-status` do.
- Touch an `approved` artifact.
- Approve anything for the human.
- Exceed twenty questions in one run.
