# Changelog

Versions before 2.0.0 are described by their commits (`git log`, one `X.Y.Z: …` commit
per release).

## 2.2.0

Run `kodi upgrade` in every project. It installs the skills that match this version and
updates your documents (see [Upgrading from 2.1](#upgrading-from-21)).

**Breaking in a minor release:**

| What stops working                                                                           | What to do instead                                                                                    |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `kodi tickets subtask promote` is removed                                                    | Decide what is a ticket of its own in `/kodi-tasks`                                                   |
| A new or edited ticket with no sub task is refused, and so is a sub task with no `dependsOn` | Give the draft at least one sub task, each with `dependsOn`: the IDs it depends on, or `[]`           |
| `parallel:` in the notes of a sub task has no effect                                         | Say what each sub task depends on: the ones that do not depend on each other can run at the same time |
| The `reviewer` agent is removed from your project by `kodi upgrade`                          | `judge` takes its place. Move any change you made to `.claude/agents/reviewer.md` before you upgrade  |

Existing tickets keep working as they are: with no sub task, with the old table, or with a
sub task promoted before, which counts as done.

### What changed

- **`/kodi-build` builds sub tasks at the same time.** Every sub task that is ready gets an
  engineer of its own, three at a time unless you set another number. One that depends on
  others starts once they are on the ticket branch.
- **Each sub task is built in its own worktree** and enters the ticket branch as one commit.
  Then its worktree and its temporary branch are removed. On a conflict, the engineer of
  that sub task resolves it, and it is checked again.
- **The `judge` replaces the `reviewer`.** It checks each sub task before it enters the
  ticket branch and returns it to the same engineer at most twice; after that, you decide. A
  new `judge`, which sees only the diff and the criteria, always reviews the whole ticket at
  the end.
- **You are asked less during a build.** The `judge` answers the doubts that are not
  critical, and the report lists what it decided. You still decide what would contradict an
  ADR, change the scope or a criterion, bring a security or data-loss risk, or cannot be
  undone.
- **A security finding always blocks.** It is never accepted as it is.
- **The agents of a ticket share a task memory:** decisions, contracts, doubts and answers.
  It stays on your machine, is never committed, and is deleted when the ticket is `Done`.
- **An interrupted build resumes.** Run `/kodi-build` on the ticket again: what is finished
  is not built again.
- **Three new keys in `.claude/kodi-dev.yaml`**, all optional, set by hand and kept by
  `kodi init` and `kodi upgrade` (see [New settings](#new-settings)).
- **Sub tasks say what they depend on.** The table of a ticket has a **Depends on** column,
  and kodi refuses an unknown sub task or a cycle. A sub task cannot go `in progress` while
  one it depends on is not `done`.
- **An old table is read as a sequence:** each sub task depends on the one in the row
  before. The next `kodi tickets amend -f` or `kodi tickets subtask add` writes the column.
- **`/kodi-tasks` plans the dependencies.** When sub tasks share contracts or common files,
  the first one lays them for the others. You see what each sub task depends on before you
  approve the table.
- **On Azure DevOps, each dependency is a Predecessor link** between the two child Tasks.
  kodi keeps those links equal to the table and leaves your other links alone.
- **The board draws each sub task after the ones it depends on**, names them, and marks as
  parallel the ones that can run at the same time.
- **An approved document that changes says how.** PRDs, FDDs and ADRs have two new
  statuses. A document that another one corrects becomes `amended`, and both stay in force.
  A document that another one replaces becomes `superseded`; before, it became
  `deprecated`. Now `deprecated` means that it stopped being true and nothing took its
  place, and it keeps the reason.
- **You decide each one by answering the approval question.** When a story changes a
  document in force, `/kodi-plan` asks whether to correct, replace, deprecate or keep it.
- **The approval question shows what your answer does to other documents**, in the lines
  `Replaces`, `Corrects`, `Reason` and `Corrections taken along`. **A question that needs
  one of these lines and does not have it, or has it wrong, is refused before you see it.**
  When any of this changes after your answer, the command is refused and the session asks
  again. An answer given before the update does not count: answer again.
- **Corrections go with the document they correct.** When it is replaced or deprecated,
  they leave force with it.
- **Both documents carry the link:** `superseded_by` and `supersedes`, `amended_by` and
  `amends`. They are written together or not at all, and `kodi spec lint` reports two sides
  that do not match.
- **`amended` counts as approved** wherever a PRD, FDD or ADR has to be approved. An
  amended ADR is protected from edits like an approved one.
- **Replaced and deprecated documents no longer block tickets.** `kodi spec ready` leaves
  them out and says why. A `superseded` document still blocks while its last replacement is
  not in force.
- **A new ticket cannot cite a replaced or deprecated document.** A ticket that already
  cites one keeps it, with a warning.
- **The board shows the new statuses**, the links between documents and the reason of a
  deprecation.

### New settings

| Key in `.claude/kodi-dev.yaml` | What it sets                                                        | When it is absent |
| ------------------------------ | ------------------------------------------------------------------- | ----------------- |
| `engineers`                    | how many engineers build at the same time                           | 3                 |
| `worktreeLinks`                | the files and folders linked from your checkout into a new worktree | `.env`            |
| `worktreeCommands`             | the commands that make a new worktree ready, run in order           | none              |

### New commands

| Command                                                    | What it does                                                                                                  |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `kodi tickets worktree add <key> <ST-NN>`                  | cuts the worktree of a sub task from the ticket branch and prepares it, or reuses it                          |
| `kodi tickets worktree merge <key> <ST-NN> --commit <sha>` | puts the approved commit on the ticket branch as one commit and removes the worktree; needs git 2.38 or later |
| `kodi tickets worktree remove <key> <ST-NN>`               | removes a worktree; refuses while work would be lost, unless `--discard`                                      |
| `kodi tickets worktree list <key>`                         | lists the worktrees of a ticket and what is already on its branch                                             |
| `kodi task-memory <key> add`, `list`, `escalate`           | records and reads what the agents of a ticket share                                                           |
| `kodi spec amend <ID> --by <ID>`                           | names the document that corrects another; `--cancel` withdraws it                                             |
| `kodi spec deprecate <ID> --reason "…"`                    | deprecates a document after your answer, and lists what is still in force and derives from it                 |
| `kodi tickets subtask list-ready <key>`                    | lists the sub tasks that can start, then what each of the others waits on                                     |

`kodi spec amend` is not `kodi tickets amend`, which edits a ticket.

### Changed commands

| Command                                                    | What it does now                                                                                |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `kodi spec supersede <ID> --by <ID>`                       | refuses a replacement that is already approved: name it before its approval                     |
| `kodi spec set-status <ID> approved`                       | its `--json` output lists what changed in `superseded` and `amended`, no longer in `deprecated` |
| `kodi spec get <ID>`                                       | also prints what the document replaces, corrects and takes along                                |
| `kodi spec context <ticket>`                               | also names the corrections of each amended document the ticket cites                            |
| `kodi tickets subtask add <key> "…"`                       | takes `--depends-on <ST-NN>`, repeatable                                                        |
| `kodi tickets subtask set`                                 | refuses `in progress` while a sub task it depends on is not done                                |
| `kodi tickets start --worktree`                            | also links files and runs commands in the new worktree, before the ticket moves                 |
| `kodi tickets start`, `kodi tickets set-status <key> Done` | also delete the task memory of finished tickets                                                 |
| `kodi gate --scoped`                                       | in the worktree of a sub task, checks only what changed since the ticket branch                 |
| `kodi upgrade`                                             | also updates the statuses and links of your documents, as its last step                         |

### Upgrading from 2.1

```bash
kodi upgrade
```

- It installs the skills that write the new lines of the approval question. Until then, a
  question that needs one is refused.
- A `deprecated` document that names its replacement becomes `superseded`, and every
  replacement lists what it replaces. Only the fields at the top of each file change, never
  the text. Review the files it lists with `git diff` and commit them.
- It names each document it could not read, and each `deprecated` one that has no reason.
- It exits 1 when it could not write a file. Run it again.

Documents that are not updated yet keep working, and `kodi spec lint` warns about them.

## 2.1.0

**Breaking in a minor release:** `--human` and `KODI_HUMAN=1` are gone, with no escape
hatch. A script or a habit that passes them stops working. Run `kodi upgrade` in every
project (see [Upgrading from 2.0.0](#upgrading-from-200)).

### What changed

- **The human approves by answering a question.** Before every human-only step —
  approving an HLD, a PRD, an FDD or an ADR, reopening an HLD, moving a ticket to
  `Done` — the session asks the approval question: a single-choice question whose text
  opens with `[kodi-approval] <action> <ID>`, with an option labelled exactly `Approve`
  (`Reopen` to reopen an HLD). On that answer the session runs the command itself; the
  human types no shell command.
- **An approval token proves the answer.** A hook after the question reads the human's
  real answer and, on `Approve` or `Reopen`, writes a one-use approval token for that ID
  and action, valid 10 minutes, under `kodi-approvals/` in the repository's common git
  dir, outside the working tree. The token is bound to the content the human saw:
  changed content needs the question again (the front matter `kodi spec lint --fix`
  rewrites does not count). A later answer other than the approving one deletes a
  pending token; expired tokens are deleted whenever the hook or the CLI touches the
  store.
- **The CLI refuses a human-only step without a valid token.** Approving a document,
  reopening an HLD and moving a ticket to `Done` check the token, and the first
  successful command consumes it. A refused command leaves it for a retry within the
  window, on unchanged content.
- **Two guards protect the token.** A hook before the question refuses an approval
  question that arrives with its answers already filled, and the existing guards refuse
  any Edit, Write or Bash that writes into the approval store.
- **The approver is recorded.** Approving a document or a local ticket writes
  `approved_by` (the git user, `Name <email>`) and `approved_at` in its front matter;
  reopening an HLD clears both. Azure DevOps tickets skip them.
- **Approving needs a git identity.** When `git config user.name` or `user.email` is
  not set, the approval is refused with the commands that set them.
- **The board shows "Approved by".** A local ticket's sheet shows who approved it and
  when.
- The threat model is unchanged: the protection stops an agent's habit of approving
  itself, not an adversarial agent with a shell.

### Changed commands

| Command                              | What it does now                                                      |
| ------------------------------------ | --------------------------------------------------------------------- |
| `kodi spec set-status <ID> <status>` | approving or reopening needs the approval token of the human's answer |
| `kodi tickets set-status <key> Done` | needs the approval token of the human's answer                        |

### New hooks

| Hook                       | When                        | What it does                                                 |
| -------------------------- | --------------------------- | ------------------------------------------------------------ |
| `kodi hook guard-approval` | before an `AskUserQuestion` | refuses an approval question with its answers pre-filled     |
| `kodi hook approval`       | after an `AskUserQuestion`  | writes or deletes the approval token from the human's answer |

### Removed

| Gone                      | Instead                                 |
| ------------------------- | --------------------------------------- |
| `--human`, `KODI_HUMAN=1` | the human answers the approval question |
| The human guard           | the approval token, checked by the CLI  |

### Upgrading from 2.0.0

```bash
kodi upgrade
```

`kodi upgrade` wires the two new hooks in `.claude/settings.json` and reinstalls the
skills, whose session laws now ask the approval question. Until a project is upgraded,
every approval is refused. When the hook cannot read the human's answer, the step is
refused with a message that names the hook; a release fixes it.

## 2.0.0

**Every change in this release is breaking.** There is no compatibility with the 1.x
layout: a 1.x project is moved to the new one by `kodi upgrade` (see [Upgrading from
1.x](#upgrading-from-1x)).

### What changed

- **The HLD replaces the plan.** Every piece of work starts from an HLD (High-Level
  Design), however small. No PRD, ADR or FDD is created before its HLD is approved, and
  an HLD cannot be approved with an open question.
- **The CLI creates every artifact.** `kodi spec new` writes the file, its number, its
  front matter and the skeleton of its type; an agent only fills the body and never
  touches the front matter.
- **Artifacts have types, and the types are enforced.** PRD: `feature`, `module`, `epic`,
  `product`, `enhancement`, `integration`, `general`. ADR: `full`, `lightweight`. HLD:
  `feature`, `module`. The **FDD** (Functional Design Document) is new — `feature`,
  `module`, `integration`, `general` — and always derives from a PRD.
- **Statuses drive the flow.** `draft`, `review`, `approved`, `deprecated` (an HLD:
  `draft`, `approved`). An agent moves a document to `review`, and may name the
  replacement of an `approved` PRD, FDD or ADR (`superseded_by`); the old one becomes
  `deprecated` when the replacement is approved. Only a human sets `approved`, with
  `--human` and `KODI_HUMAN=1`.
- **`open_questions` is in every front matter**, kept by `kodi spec lint --fix`.
- **One folder per HLD.** `paths` holds only `design` and `hld`. Each HLD folder holds
  the HLD and its `prds/`, `fdds/`, `adrs/` and `tickets/`. IDs are global per kind and
  start at `0001`: `HLD-NNNN`, `PRD-NNNN`, `FDD-NNNN`, `ADR-NNNN`, `TASK-NNNN`.
- **Tickets carry sub tasks.** A ticket is a file in its HLD folder, created only from a
  JSON draft (`kodi tickets create -f draft.json --hld HLD-NNNN`), with its content in
  the body. Work is split into sub tasks inside one ticket; a sub task is promoted to a
  ticket only when it is too big to be one, and the original ticket then depends on it.
  Tickets exist only when the HLD and everything derived from it is approved with no
  open question (`kodi spec ready`).
- **Azure DevOps mirrors the ticket file.** The file holds the content and no status; an
  Issue on Boards mirrors it and each sub task is a child Task. Boards alone holds every
  status; the file wins on content. What only Azure DevOps knows sits under `azure:` in
  the front matter (`work_item`, `pr`).
- **The build uses sub-agents again.** The session orchestrates one `engineer` (and a
  second one for a sub task that can run in parallel) and a `reviewer` that **always**
  runs: acceptance criteria, regression tests, security, linters and the refactoring the
  ticket's code needs. One ticket, one branch.
- **The full gate is never run in the flow.** Each ticket's acceptance criteria name the
  checks that stand in for it. `kodi gate --full` stays for a human to run by hand.
- **Code never references an artifact.** No PRD, ADR, ticket, ID or document path in
  comments, names or messages; the `reviewer` removes the ones it finds.
- **`/kodi-plan`** starts with a brownfield discovery (`plan-investigator`, new), settles
  every conflict with the human, and asks up to twenty questions (was five), as do
  `/kodi-clarify` and `/kodi-design`. `/kodi-clarify` and `/kodi-tasks` take the HLD ID.
- **`/kodi-discover`** works in two passes (HLDs, then what derives from them) and, on a
  project upgraded from 1.x, migrates the old artifacts.
- **`/kodi-reconciliate`** is new: it moves existing documentation (`docs/kodi-v1/`, or
  wherever the human says it lives) into several small HLDs and what derives from them,
  in waves approved before anything is created. Documents only, never tickets.
- **The board shows documents too.** `/<project>/documents` draws each HLD as a tree of
  what derives from it, with type, status and open questions; `/<project>/tickets` shows
  sub tasks. Both read the HLD folders, on either provider. A document opens whole in a
  sheet: every ID in its front matter or body is a link, each step is an entry of the
  browser's history (`?doc=<ID>`), and its Mermaid diagrams are drawn.
- **One shell for every page of the kodi server.** Projects, artifacts, a canvas,
  tickets and documents share a sidebar per project (a project switcher, the three pages
  with their counts, collapse) and a light and a dark theme with a button to switch; the
  theme follows the system until it is picked, and the pick is kept per browser.
  Dragging a canvas no longer selects text, and nothing scrolls under a sheet or a modal.
- **`kodi-cli` is an index** over on-demand references, one per kind of artifact.

### New commands

| Command                                                           | What it does                                                     |
| ----------------------------------------------------------------- | ---------------------------------------------------------------- |
| `kodi spec new <hld\|prd\|fdd\|adr> --type … --name … [--from …]` | create a document from the template of its type, in `draft`      |
| `kodi spec next-id`, `list`, `get`                                | read the documents                                               |
| `kodi spec lint [ID] [--fix]`                                     | check a document; `--fix` rewrites only what the CLI owns        |
| `kodi spec set-status <ID> <status> [--human]`                    | move a document through its statuses                             |
| `kodi spec link`, `supersede`, `index`                            | change links, replace an ADR, rewrite an HLD's Derived Artifacts |
| `kodi spec ready <HLD-ID>`                                        | whether tickets can be created from an HLD                       |
| `kodi spec context <ticket>`                                      | the ticket, and only what it cites of other artifacts            |
| `kodi tickets subtask add \| set \| promote`                      | the sub tasks of a ticket                                        |

### Removed

| Gone                                                                       | Instead                                                                       |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| The plan (`docs/plan`, `NNNN-<slug>.tasks.md`)                             | the HLD                                                                       |
| `/kodi-followup`                                                           | every change goes through an HLD; gather follow-ups in one                    |
| `/kodi-autopilot`, `kodi tickets waves`, `--autopilot`, `--wave`           | sub tasks keep the ticket tree small; parallelism is between sub tasks        |
| `/kodi-security`, `docs/security`, the ticket field `drivers.security`     | the `reviewer` checks security on every ticket's diff; a finding blocks it    |
| `/kodi-refactor`                                                           | the `reviewer` asks for the refactoring a ticket's code needs; more is an HLD |
| `kodi guard`, the ticket field `track`                                     | every ticket follows the same procedure, with the reviewer always             |
| The ticket field `touch`                                                   | —                                                                             |
| `kodi tickets start --no-branch`                                           | one ticket, one branch; what was bundled is sub tasks                         |
| `kodi tickets create -t/-s/--ac/…`, `amend -s/--ac/…`                      | a JSON draft: `create -f`, `amend -f`                                         |
| `kodi gate --full --confirm`, `KODI_FULL_GATE`, the `guard-gate` hook      | `kodi gate --full`, by hand                                                   |
| `kodi add`, `.claude/kodi/packs.yaml`                                      | skills are installed apart from kodi                                          |
| `paths.prd`, `plan`, `adr`, `tickets`, `autopilot`, `security`, `diagrams` | `paths.hld`                                                                   |
| `docs/tickets/{pending,in-progress,to-review,done}/`, `status.yaml`        | `tickets/` in the HLD folder; the status is in the file (local) or on Boards  |
| Ticket keys `1`, `KODI-001`; the `prefix` config field                     | `TASK-NNNN`                                                                   |
| Branches `slice/kodi-<id>`, worktrees `slice-kodi-<id>`                    | `slice/<key>`, `slice-<key>`, key in lower case (`slice/task-0012`)           |
| Requirement and story IDs `R-nnn`, `US1`                                   | `FR-NN`, `NFR-NN`, `US-NN`                                                    |
| ADR statuses `Proposed`, `Accepted`                                        | `draft`, `review`, `approved`, `deprecated`                                   |

### Upgrading from 1.x

```bash
kodi upgrade
```

1. **Commit or stash first.** The upgrade moves folders in your working tree.
2. `kodi upgrade` moves every 1.x artifact folder — `prd`, `plan`, `adr`, `tickets`,
   `autopilot`, `security`, `diagrams`, wherever `paths` put them — to
   `docs/kodi-v1/<kind>/`. A `docs/kodi-v1/` that already exists is merged into; a file
   whose name is taken there keeps both.
3. It runs **even with tickets still open**. They move with the rest, and the report
   says how many.
4. `paths` in `.claude/kodi-dev.yaml` keeps only `design` and `hld`, and the `prefix`
   field is dropped. **Numbering restarts:** the first new artifact of each kind is
   `0001`. Nothing under `docs/kodi-v1/` counts, and old numbers are not references.
5. Nothing inside a moved file is rewritten — links between old files stay as they
   were — and nothing on Azure DevOps Boards is touched.
6. `.claude/kodi/packs.yaml` and the `kodi-pack` blocks of `CLAUDE.md` are removed. The
   skills kodi does not ship stay in `.claude/skills/` and are listed: delete the ones a
   skill pack installed.
7. The harness is reinstalled: the 2.x skills and agents in, the retired skills and the
   `guard-gate` hook out.
8. **Run `/kodi-discover` next. It is strongly recommended.** It maps `docs/kodi-v1/`,
   proposes where each old artifact goes, and migrates them into HLD folders: HLDs
   first, then the PRDs, FDDs and ADRs that derive from them. Tickets that were still
   open are listed as open work.

Work in flight under 1.x has no automatic path: a slice branch `slice/kodi-<id>` keeps
working as a git branch, but its ticket is now history under `docs/kodi-v1/tickets/`.
Finish and merge it, or plan what is left in an HLD.
