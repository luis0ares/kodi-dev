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
- **Promote a sub task to a ticket only when it is too big to be a sub task:** it needs
  its own acceptance criteria and its own sub tasks.
- **Promotion direction:** when a sub task of ticket A is promoted to ticket B, A depends
  on B. A cannot start until B is `Done`.
- With Azure DevOps, sub tasks are the child work items of the issue on Boards.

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
| Sub Tasks | `ST-NN`, in execution order, each starting as `todo` |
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
kodi tickets subtask add TASK-0012 "Validate the phone number" --yes
kodi tickets subtask set TASK-0012 ST-02 "in progress" --yes
kodi tickets subtask set TASK-0012 ST-02 done --yes
kodi tickets subtask promote TASK-0012 ST-03 --yes   # new ticket; TASK-0012 now depends on it
```

Sub task statuses: `todo`, `in progress`, `done`, or `promoted to TASK-NNNN`.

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
| `In progress` | `To review` | Every sub task `done` or promoted, and every acceptance criterion met |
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
  `.claude/worktrees/slice-<key>`.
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
