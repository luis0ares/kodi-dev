# Tickets and sub tasks — `kodi tickets`

The unit of executable work. A ticket carries its own sub tasks.

## Before creating any ticket

```bash
kodi spec ready HLD-0001
```

It must pass: the HLD `approved`, everything derived from it in force (`approved` or
`amended`), zero open questions. What was replaced or deprecated is left out of the check.
Otherwise stop and report what it lists.

## Sub tasks before tickets

- **Split work into sub tasks inside one ticket.** Do not create a chain of small tickets
  that depend on each other.
- **Every ticket has at least one sub task.** `create` and `amend -f` refuse a draft with
  none.
- **Each sub task says what it depends on:** the sub tasks of the same ticket that must be
  done first. Two that do not depend on each other can run at the same time.
- **What is a ticket of its own is decided in `/kodi-tasks`**, never during the build.
- With Azure DevOps, sub tasks are the child work items of the issue on Boards, and
  each dependency is a Predecessor link between two of them. kodi keeps those links equal
  to the table on `create`, `amend -f` and `subtask add`.

## Create

```bash
kodi tickets create -f draft.json --hld HLD-0001 --yes
```

The draft is JSON in the ticket's shape. The CLI validates it and writes
`tickets/task-<NNNN>-<slug>.md` in the HLD's folder.

| Part | Rule |
|---|---|
| Description | What and why, one line each |
| Scope | In scope (at least one bullet); out of scope |
| Acceptance Criteria | At least one. Verifiable. They replace the full gate (below) |
| Sub Tasks | At least one, `ST-NN`, each starting as `todo`. `dependsOn` is required in each: IDs of this ticket, `[]` for none, no cycle |
| Technical Notes | Files, components, APIs worth knowing before starting |
| Diagrams | Optional: C4 Level 4 as a `classDiagram`, plus any Mermaid |
| `derived_from` | At least one PRD or FDD in force that the ticket implements |
| `related_adrs` | The ADRs in force that bind it |
| `depends_on` | Tickets that must be `Done` first. Keep it short |

A `superseded` or `deprecated` document is refused in `derived_from` and `related_adrs`:
cite the one that took its place. `kodi tickets amend` keeps one the ticket already cites,
with a warning, and refuses to add another.

### Acceptance criteria replace the full gate

The full gate is never run in the flow; it can take hours. Each ticket's criteria must
make it unnecessary, so they name, scoped to what the ticket changes:

- the regression tests to run,
- the linter,
- leak checks,
- any other gate the project defines.

## Inspect

```bash
kodi tickets list
kodi tickets list-ready           # tickets whose dependencies are all Done
kodi tickets tree                 # not-done tickets down to their base, with status
kodi tickets get TASK-0012
kodi tickets next-id
kodi tickets deps TASK-0012
kodi tickets deps TASK-0012 --add TASK-0009 --yes
kodi spec context TASK-0012       # the ticket plus only the parts of other artifacts it cites
```

Read `kodi spec context` before building. It prints the whole ticket and, from the PRDs,
FDDs and ADRs it points to, only what it cites: the requirements and sections named
(`PRD-0003#FR-02`) and each ADR's decision. Never whole documents. For an `amended`
document it also names each correction and its path: read it too. Where they differ, the
correction holds.

## Sub tasks

```bash
kodi tickets subtask list-ready TASK-0012    # the ones that can start, then what each other waits on
kodi tickets subtask add TASK-0012 "Validate the phone number" --depends-on ST-02 --yes
kodi tickets subtask set TASK-0012 ST-02 "in progress" --yes
kodi tickets subtask set TASK-0012 ST-02 done --yes
```

- Statuses: `todo`, `in progress`, `done`. `in progress` is refused while a sub task it
  depends on is not `done`.
- `--depends-on` is repeatable. Without it, the new sub task depends on nothing.
- To change what an existing sub task depends on, edit the ticket with
  `kodi tickets amend -f`. Each sub task that keeps its ID keeps its status.
- A `parallel:` prefix in the notes is plain text and has no effect.

**Old tickets stay readable:**

- A table with no Depends on column is read as a sequence: each sub task depends on the one
  in the row before. `amend -f` and `subtask add` write it with the column.
- A ticket with no sub task can still be started, handed off and closed.
- A sub task `promoted to TASK-NNNN` counts as done; its status is that ticket's.

## Sub task worktrees

Each sub task is built in a worktree of its own, cut from the ticket branch, and enters that
branch as one commit. `/kodi-build` is what runs these.

```bash
kodi tickets worktree add TASK-0012 ST-02 --yes                     # cut, or reuse, and prepare; prints path and branch
kodi tickets worktree merge TASK-0012 ST-02 --commit 4f2a9c1 --yes  # one commit on slice/<key>, then removes the worktree
kodi tickets worktree remove TASK-0012 ST-02 --yes                  # refuses while work would be lost
kodi tickets worktree list TASK-0012                                # reference, state, branch, path; --json too
```

- **The reference** is `ST-NN`, `FIX-NN` for a fix of the final review, or `WHOLE` for an
  old ticket with no sub task. `FIX-NN` takes the next number after the last one merged, and
  only once every sub task is done.
- **Where:** `add`, `merge` and `remove` run in the checkout of `slice/<key>`; `list` runs
  anywhere in the repository. Without `--yes` the three only print what they would do.
- **`add`** needs a started ticket, and refuses a sub task whose dependencies are not
  `done`. A worktree that could not be prepared stays, and the next `add` tries again.
- **`merge`** takes the exact commit that was approved, which must be the last one of the
  temporary branch. It needs git 2.38 or later, and nothing uncommitted in the ticket
  checkout other than the ticket file. On a conflict it exits 1, names the files and
  changes nothing. Run again on merged work, it only removes what is left.
- **A sub task with no net change** is refused with `has nothing to merge`: remove its
  worktree instead.
- **`remove --discard`** loses the work for good: only on the human's word.
- **States:** `open`, ready to work in; `unprepared`, its preparation did not finish;
  `detached`, a branch whose folder is gone; `merged`, on the ticket branch.
- The worktree is `.claude/worktrees/subtask-<key>-<ref>` in the main checkout, and its
  branch `subtask/<key>-<ref>`, both in lower case. The branch is never pushed.
- In a sub task worktree every `kodi tickets` command that writes is refused: only the
  session writes the ticket, in the checkout of `slice/<key>`.

**Three keys of `.claude/kodi-dev.yaml`**, set by hand and kept by `kodi init` and
`kodi upgrade`:

| Key | What it sets | When absent |
|---|---|---|
| `engineers` | How many engineers build at the same time; a whole number, 1 or more | 3 |
| `worktreeLinks` | Files or folders linked from the main checkout into a new worktree | `.env`, when there is one |
| `worktreeCommands` | Commands run in order, at the project root of a new worktree | none |

They also prepare the ticket's own worktree, of `kodi tickets start --worktree`. A path
that does not exist or a command that fails stops the preparation, and the command says
which. kodi installs nothing by itself.

## Transition

```bash
kodi tickets start TASK-0012 --yes             # → In progress, assigns you, cuts slice/<key>
kodi tickets start TASK-0012 --worktree --yes  # …or an isolated worktree instead
kodi tickets amend TASK-0012 -f draft.json --yes       # edits the ticket; a document is corrected with kodi spec amend
kodi tickets link-pr TASK-0012 <pr-url-or-id> --yes
kodi tickets hand-off TASK-0012 --yes          # → To review, without a PR (local board)
kodi tickets delete TASK-0012 --yes
```

| From | To | Needs |
|---|---|---|
| `Pending` | `In progress` | Every ticket in `depends_on` is `Done` |
| `In progress` | `To review` | Every sub task `done`, and every acceptance criterion met |
| `To review` | `Done` | **Human only**: the human's `Approve` on the ticket's Done question; then you run `kodi tickets set-status <key> Done --yes` |

- **Done is asked, never assumed.** Ask the ticket's approval question (action `done`,
  the `kodi-cli` skill, "The approval question"). `Change it` keeps the ticket in
  `To review`: add the human's note as a sub task
  (`kodi tickets subtask add <key> "<note>" --yes`) and `/kodi-build <key>` resumes from
  it. `Not now` leaves it in `To review`. On `local`, Done writes `approved_by` (the git
  user) and `approved_at` into the ticket file; on Azure DevOps neither is written.
- Branches and worktrees carry no `kodi-` prefix: `<key>` is the ticket key in lower case
  (`slice/task-0012`).
- `start` cuts or reuses a `slice/<key>` branch; pass that name to
  `kodi pr create --source`. `--worktree` creates it as an isolated worktree at
  `.claude/worktrees/slice-<key>`, prepared as a sub task's. Commit the ticket file before
  it: a worktree holds only what is committed.
- **Task memory is deleted with the ticket's work:** moving a ticket to `Done` deletes its
  memory, and `start` deletes the memory of every ticket already `Done`.
- One ticket, one branch. Several tickets are never bundled on one branch; what used to
  be bundled is now sub tasks of one ticket.
- **Local provider:** the ticket's `status` and each sub task's status live in the ticket
  file.
- **Azure DevOps:** the ticket file still exists in the HLD folder, but carries **no
  status at all**, neither the ticket's nor the sub tasks'. Boards holds them (the issue
  and its child work items) and every status command reads and writes Boards. The
  front matter names the issue as `azure.work_item`, and the Sub Tasks table has a
  Work item column in place of Status. **The file wins on content:** a change goes
  through `kodi`, which rewrites the issue from the file; an edit made on Boards is
  overwritten.

## Iterations / sprints — azure only

```bash
kodi tickets iterations
kodi tickets list --iteration "Sprint 12"
kodi tickets list --all-iterations
kodi tickets amend TASK-0012 --iteration "Sprint 12" --yes
```

The local provider has no iterations; these flags error clearly.

## Gone

`--track`, `--touch`, `--security`, `kodi guard`, `kodi tickets waves`, and
`tickets start --autopilot` / `--wave` no longer exist.

`kodi tickets subtask promote` no longer exists. Work that needs a ticket of its own is
planned with `/kodi-tasks`.
