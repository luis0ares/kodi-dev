---
name: kodi-tasks
description: >-
  Turn one approved planning into work, identified by its HLD ID: it proceeds only when
  the HLD is approved and every artifact that derives from it (PRDs, ADRs, FDDs) is in
  force with no open question. The tasks-writer derives as few tickets as the work
  allows, each with at least one sub task and the dependencies between them, and with
  acceptance criteria that name the regression tests, linter, leak checks and project gates that make a full gate unnecessary; a separate ticket
  exists only when a sub task is not enough. The human approves the table, and the
  main-loop creates the tickets on the board through kodi in the current iteration. Use
  whenever the user runs /kodi-tasks <HLD-ID>, or says "create the tickets", "break
  this into tasks", "put this on the board", "ticket up HLD-0001".
---

# /kodi-tasks <HLD-ID> — from approved planning to board

One `tasks-writer` sub-agent derives. You approve with the human and run `kodi`. Read
the `kodi-cli` skill (`references/tickets.md`) before the first CLI call.

## 1. Refuse what is not ready

No ID, or something that is not an `HLD-NNNN` → stop and show `kodi spec list hld`.

```bash
kodi spec ready <HLD-ID>
```

**It must pass.** It fails when the HLD is not `approved`, or when anything that derives
from it, directly or through another artifact, is not in force (`approved` or `amended`)
or has an open question. On a failure, stop and show what it lists, with what settles
each:

| It reports | Tell the human |
|---|---|
| An artifact in `draft` or `review` | Finish and approve it: `/kodi-plan <HLD-ID>` |
| `open_questions` above zero | `/kodi-clarify <HLD-ID>` |
| A `superseded` artifact whose last replacement is not in force | Finish and approve that replacement: `/kodi-plan` with the ID of the replacement's HLD |

**What was replaced or deprecated does not fail the check.** It is listed as left out, with
the reason, and no ticket implements it or cites it.

Never create tickets over a failed check, and never ask the human to waive it.

**Tickets already derived from this HLD:** `kodi tickets list --all-iterations`, keep
those in this HLD's folder. Any hit → show them and ask whether to delete them first
(`kodi tickets delete <key> --yes`, one by one, on the human's yes) or stop. Never
create a second set beside a live one.

## 2. Spawn `tasks-writer`

```
HLD: <ID> <path>
Artifacts: - <ID> <kind> <type> <path>
Drafts directory: <path>
```

List only the artifacts in force, never one the check left out. Below an `amended` one,
list each document in force in its `amended_by`, as `corrects <ID>`.

The drafts directory is a scratch folder outside the working tree, for example
`"$(git rev-parse --absolute-git-dir)/kodi-drafts-<HLD-ID>"`. Create it first.

It writes one JSON draft per ticket there and returns: the table
`K | name | covers | sub tasks | deps | why a ticket`, with the sub tasks of each ticket and
what each depends on under its row; the matrix requirement → `K` with
**Uncovered** and **Orphan**; **Owner's words not served**; and the draft paths.

## 3. Check before the human sees it

Read the drafts, not only the table. Each of these is a defect. Send it back once by `SendMessage` with the exact gap, and
show the corrected result. A defect that is still there is shown to the human with the
table:

- an **Uncovered** requirement, an **Orphan** ticket, a non-empty **Owner's words not
  served**;
- a ticket with no acceptance criterion, or whose criteria name no regression test, no
  linter and no other check;
- a ticket with no sub task;
- a sub task without its `dependsOn` list, a dependency on a sub task the ticket does not
  have, or a cycle;
- two or more sub tasks that share a contract or a common file, and no foundation as
  `ST-01`;
- a stub outside the foundation, or one with no sub task that fills it, named in the notes
  of both;
- two sub tasks that touch the same region of the code with no dependency between them,
  unless the foundation holds what they share;
- a ticket that could have been a sub task of another: a chain of small tickets, each
  depending on the one before, is the thing to avoid;
- a ticket with an empty `derived_from`, or one that cites a `superseded` or `deprecated`
  artifact;
- anything about a full gate. It is never run, so no ticket asks for it.

**A non-empty "Could not derive" list is not a defect of the writer:** the artifacts
in force leave something undecided. Stop, show the list, and tell the human the
artifact has to be completed before tickets exist. Create nothing.

## 4. Sign-off: the table

Show the table, the matrix and the lists in the terminal. For every ticket beyond the
first, the `why a ticket` column says why sub tasks were not enough. Under each ticket,
list its sub tasks:

```
K1  Channel opt-in
    ST-01  Lay the opt-in table, types and route   none   (foundation)
    ST-02  Save the channels a user opts in to     ST-01
    ST-03  Build the opt-in screen                 ST-01
    ST-04  Test the opt-in from screen to table    ST-02, ST-03
    Can start together: ST-02 and ST-03, after ST-01
```

The human approves the table as a whole or names rows to change: merge two tickets, split
one, move a sub task, change a dependency. A change goes back to the writer, and you show
the corrected table again. Here is where the split is decided: nothing is split or turned
into a ticket during the build.

## 5. Create, in dependency order, in the current iteration

```bash
kodi tickets iterations
ITERATION=$(kodi tickets iterations | sed -n 's/^\* \(.*\)  (.*$/\1/p')
```

Nothing marked current → stop and ask which sprint. Never the backlog. `provider:
local` → no `--iteration`.

For each draft, in the order the writer gave:

1. Replace each `K<n>` placeholder in the draft's `depends_on` with the real key already
   returned.
2. Create it and keep the key it prints:

   ```bash
   kodi tickets create -f <draft>.json --hld <HLD-ID> --iteration "$ITERATION" --yes
   ```

With Azure DevOps, each sub task becomes a child work item of the issue on Boards, and
each dependency between two of them a Predecessor link.

**The CLI refuses a draft** (no sub task, a missing `dependsOn`, a cycle, a document no
longer in force) → no ticket was created from it. Send the refusal to the writer, show the
corrected table for approval again, and go on from that draft. Never create again the ones
already on the board. The one exception: a message that opens with
`<key> was written, but` means the ticket exists. Tell the human and do not create it
again: the next `kodi tickets amend -f` adds a missing link, and
`kodi tickets amend <key> --iteration` schedules it.

Finish:

```bash
kodi tickets tree
```

Show the tree and delete the drafts directory. Point the human at
`/kodi-build <first ready key>`.

## No full gate

The full gate is never run in the flow: it can take hours. There is no full-gate
verdict and no closing ticket for it. What replaces it is in each ticket: acceptance
criteria that name the regression tests of every module the ticket touches and of their
callers, the linter, the leak checks and any other gate the project defines, all run
inside the ticket with `kodi gate --scoped`.

## Not done here

- `--yes` before the human approved the table.
- Creating in the backlog, or guessing a sprint name.
- Rewording an acceptance criterion taken from a requirement: it is that requirement's
  text, verbatim.
- Writing a ticket file by hand. The CLI creates it from the draft.
