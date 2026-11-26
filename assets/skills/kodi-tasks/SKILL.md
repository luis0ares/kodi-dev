---
name: kodi-tasks
description: >-
  Turn one approved PRD and its plan into work, spec-kit tasks + tasks-to-issues in
  one pass: the tasks-writer derives one vertical-slice ticket per user story with
  its T0nn step list, exact files, touch set and proposed track, ordered by dependency
  each ticket carrying its own regression, closed by a full-gate ticket only when the
  feature makes a structural change, writes <plan>/NNNN-<slug>.tasks.md, and returns
  the ticket table with the requirement-to-ticket matrix; the human approves the table,
  tracks included, and the
  main-loop creates the tickets on the board through kodi in the current iteration.
  Use whenever the user runs /kodi-tasks <prd>, or says "create the tickets",
  "break this into tasks", "put this on the board", "ticket up PRD 0019".
---

# /kodi-tasks <prd number or path> — from approved spec to board

Folders written `<prd>/`, `<plan>/`, `<adr>/` and so on are the ones `paths` in
`.claude/kodi-dev.yaml` names; the session context lists them.

One `tasks-writer` sub-agent derives. You approve with the human and run `kodi`.
The board is the source the build reads; the tasks file is the readable copy.

## 1. Refuse what is not ready

- PRD `status: Draft` → stop: `/kodi-plan` or `/kodi-clarify` finishes it.
- An open `[NEEDS CLARIFICATION]` in the PRD or the plan → stop: `/kodi-clarify`.
- An ADR the plan binds still `Proposed` → stop: the human accepts it or the
  feature waits.
- Tickets already tracing to this PRD: `kodi tickets list --all-iterations`, grep
  the PRD path. Any hit → show them and ask whether to delete them first
  (`kodi tickets delete <key> --yes`, one by one, on the human's yes) or stop.
  Never create a second set beside a live one.

## 2. Spawn `tasks-writer`

```
PRD: <path>   Plan: <path>   ADRs bound: <paths>
```

It writes `<plan>/NNNN-<slug>.tasks.md` and returns: the table
`K | title | side | track | why | covers | deps`; the matrix `R-nnn → K` with
**Uncovered** and **Orphan**; **Owner's words not served**; one dry-run
`kodi tickets create` per ticket with `--dep K<n>` placeholders, `--track` and
`--touch`; and the **Full gate** verdict with its reason.

## 3. Check before the human sees it

An **Uncovered** id, an **Orphan** ticket, a non-empty **Owner's words not served**,
a missing Full gate verdict, a `recommended` verdict without a closing ticket or a
closing ticket without one, a story ticket without T0nn steps, without `--touch` or
without a `Regression:` line, or a ticket without a track is a defect. Send it back once by `SendMessage` with the exact gap. Show the corrected
result.

## 4. Sign-off: the table

Show the table, the matrix, the three lists and the Full gate verdict with its reason
in the terminal. The human approves the table as a whole or names rows to change — a
track included, or the verdict: adding a closing full-gate ticket, or dropping one; a change goes back to
the writer once. The approved track is what `/kodi-build` and `/kodi-autopilot` follow:
`trivial` builds with the scoped gate only, `standard` adds a reviewer of the diff,
`risky` adds a human checkpoint before the PR.

## 5. Create, in dependency order, in the current iteration

```bash
kodi tickets iterations
ITERATION=$(kodi tickets iterations | sed -n 's/^\* \(.*\)  (.*$/\1/p')
```

Nothing marked current → stop and ask which sprint. Never the backlog. `provider:
local` → no `--iteration`.

For each command from the writer, in the file's `## Order`: substitute the real keys
already returned into `--dep`, append `--iteration "$ITERATION" --yes`, run it,
capture the key it returns. Write the real key next to its `K<n>` in the tasks
file's `## Order` line. Finish:

```bash
kodi tickets tree
```

Show the tree. Point the human at `/kodi-build <first ready key>`.

## Regression and the full gate

Each ticket keeps its own regression: its tests, plus the existing suites of the
modules it touches and of their callers, named on its `Regression:` line and run inside
the ticket with `kodi gate --scoped`. Nothing is left for a final ticket to catch.

The project's full gate is recommended only for a structural change — a migration that
alters or drops existing data, auth, sessions or tenancy, a module many features import,
a dependency or framework upgrade, build or CI — or for a change to code another feature
owns whose callers could not be listed. Then, and only then, the set ends with a closing
ticket that depends on every other one and runs the full gate. With or without it, the
feature-wide criteria (drafted ADRs `Accepted`, no test infrastructure left behind, a
by-hand walk) sit on the last ticket.

## Not done here

- `--yes` before the human approved the table.
- Creating in the backlog, or guessing a sprint name.
- Rewording an acceptance criterion: it is the PRD's requirement text, verbatim.
