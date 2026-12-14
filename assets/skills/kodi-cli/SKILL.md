---
name: kodi-cli
description: >-
  How to drive the kodi CLI to create and manage board tickets and pull requests
  across the active provider (local / Azure DevOps). Use this whenever you
  need to create, list, update, or transition a ticket/issue/work item, or to open,
  edit, list, or abandon a pull request — anytime the task involves the board or a
  PR. kodi is the sanctioned path: raw `az repos pr` and `az boards` are denied, so route every board/PR action through
  `kodi`.
---

# kodi CLI — tickets & pull requests

Folders written `<prd>/`, `<plan>/`, `<adr>/` and so on are the ones `paths` in
`.claude/kodi-dev.yaml` names; the session context lists them.

`kodi` proxies the board provider (local / Azure DevOps) behind a
**validated template**. The provider is read from `.claude/kodi-dev.yaml` (written
by `kodi init`); you rarely pass it explicitly.

## Golden rules

- **Go through `kodi`.** The raw `az repos pr` / `az boards` commands are denied by the project permissions. Use
  the `kodi` equivalents below.
- **Remote mutations are dry-run by default.** Every create/update/delete prints the
  exact provider command and does nothing until you add `--yes`. Preview first, then
  re-run with `--yes` to execute.
- **Templates are enforced by the CLI (Zod).** A draft that misses a required
  section is rejected with a section-by-section error; fix it and retry.
- **`--json`** is available on most read/mutation commands for machine-readable output.

---

## Tickets — `kodi tickets`

The ticket template requires a **title** (≥3 chars), a **summary**, and **at least
one acceptance criterion**. Statuses: `Pending` | `In progress` | `To review` | `Done`.

### Create

```bash
kodi tickets create \
  -t "Add CSV dataset import" \
  -s "Users can import a dataset from a CSV file." \
  --ac "CSV upload works" \
  --ac "Rows are validated" \
  --non-goal "No XLSX support" \
  --dep 1 \
  --track standard \
  --touch backend/app/datasets/ --touch frontend/src/modules/datasets/import.tsx \
  --prd <prd>/0001 \
  --adr <adr>/0002 \
  --security <security>/14-sqli-login.md \
  --yes
```

- `--ac` / `--non-goal` / `--dep` / `--touch` / `--adr` are **repeatable**.
- `--track trivial|standard|risky` (default `standard`) selects how much ceremony the
  build pays; `kodi guard <key>` prints what it asks for. `--touch` lists the paths or
  globs the slice touches; autopilot builds two tickets at once only when theirs are
  disjoint, and runs a ticket with none alone.
- Drivers: `--prd`, `--adr` (repeatable), `--security` — trace each ticket to what
  drives it.
- Alternatively pass a full JSON draft with `-f/--file <path>` (validated the same way).
- `--iteration <name>` assigns it to an iteration/sprint (azure only — see
  *Iterations / sprints* below). Skipped in a dry-run preview (nothing to assign yet).

### Inspect & order

```bash
kodi tickets list                 # all tickets
kodi tickets list-ready           # tickets with no unmet dependency (+ the blocked set)
kodi tickets tree                 # not-done tickets, finishing ticket down to its base, with status
kodi tickets waves --from 1779 --to 1782 --parallel 2 --done 1779   # autopilot waves (read-only)
kodi guard 3               # what the ticket's track asks of its build (read-only)
kodi tickets get 3         # show one ticket
kodi tickets next-id              # compute the next ticket key
kodi tickets deps 3        # read dependencies
kodi tickets deps 3 --add 1 --add 2 --yes   # declare deps
```

### Transition & edit

```bash
kodi tickets set-status 3 "In progress" --yes
kodi tickets start 3 --yes             # → In progress, assigns you, cuts slice/kodi-3
kodi tickets start 3 --worktree --yes  # …or an isolated worktree instead
kodi tickets start 4 --no-branch --yes # bundling onto a branch another `start` already cut
kodi tickets start 5 --autopilot proposal-links --yes  # the worktree an autopilot run shares
kodi tickets start 6 --autopilot proposal-links --wave --yes  # one ticket's own wave worktree
kodi tickets amend 3 -s "New summary" --ac "New AC" --notes "…" --yes
kodi tickets link-pr 3 <pr-url-or-id> --yes
kodi tickets hand-off 3 --yes          # → To review; the local board's close (no PR)
kodi tickets delete 3 --yes
```

- `start` always cuts (or reuses) a `slice/kodi-<id>` branch — pass that name to
  `kodi pr create --source`. New branches base off the current active branch,
  unless `sourceBranch` is set in `kodi-dev.yaml`, in which case they always
  base off that ref instead. With `--worktree` it creates the branch as an
  isolated worktree instead, at `.claude/worktrees/slice-kodi-<id>` (the `/` is
  flattened to `-` in the directory name only, so worktrees don't all nest under
  one shared `slice/` folder; override the directory with `worktreesDir` in
  `kodi-dev.yaml`), leaving the current checkout untouched. `--no-branch` skips
  branch/worktree creation entirely — use it when
  bundling several tickets onto one branch: only the first `start` in the batch
  omits it. `--worktree` and `--no-branch` are mutually exclusive (rejected).
- `--autopilot <slug>` is what `/kodi-autopilot` uses: one worktree at
  `.claude/worktrees/<slug>` on a branch named `<slug>`, instead of `slice/kodi-<id>`.
  The first ticket of a run cuts it, each later ticket reuses it. It refuses a slug that
  is not lowercase kebab-case, that names `sourceBranch` or `prTarget`, or that already
  exists on the remote. `--base <ref>` bases a new branch on that ref instead of
  `sourceBranch`. Neither combines with `--no-branch`.
- `--wave` (with `--autopilot <slug>`) cuts `.claude/worktrees/<slug>-<key>` on branch
  `<slug>-<key>` from the run branch's tip, beside the run's worktree.
- `set-status <key> Done` refuses: Done is the human's sign-off on merge, and takes
  `--human` plus `KODI_HUMAN=1` in the human's own shell.

### Iterations / sprints — azure only

```bash
kodi tickets iterations                     # every iteration, dates, current one marked
kodi tickets list                           # default: current iteration + unscheduled tickets
kodi tickets list --iteration "Sprint 12"   # one specific iteration instead
kodi tickets list --all-iterations          # disable the filter — every ticket, every sprint
kodi tickets amend 3 --iteration "Sprint 12" --yes   # assign after the fact
```

- **`local` has no iteration concept** — `kodi tickets iterations` and any
  `--iteration`/`--all-iterations` flag error clearly (`the local provider does not
  support iterations/sprints`) rather than silently doing nothing.
- The default (unflagged) listing degrades gracefully — no error, no filter — on a
  project that hasn't configured sprints at all (no team, or no current
  iteration). Only an EXPLICIT `--iteration <name>`
  or the `iterations` command throws when there's nothing to resolve it against.
- Iteration assignment is board-native, never part of the ticket template/marker —
  the same rule `status` already follows (the board's real value always wins over
  anything embedded in the record). That's why it's a flag on `create`/`amend`, not a
  field in a JSON draft.

---

## The gate — `kodi gate`

```bash
kodi gate                       # = --scoped over the diff: only the checks whose paths changed
kodi gate --scoped backend/app/x.py frontend/src/a.tsx
kodi gate --full --confirm      # the full gate: the closing ticket only
```

The checks come from the ` ```kodi-gate ` block in `CLAUDE.md`: `scoped` entries with
`paths` globs, an optional `cwd`, and a `run` command where `{files}` is the matched
paths and `{tests}` the matched test files; `full`, the project's full gate; `heavy`,
more commands that count as the full gate; `format`, the formatter per path. One test
process runs at a time across every worktree of the repository; a second waits. Output
is cut to the tail of each failure. Exit 1 on any red.

---

## Pull requests — `kodi pr`

The PR body follows a **fixed template** rendered from a validated draft. Every
section is always emitted (only **Notes** is optional). Required, enforced by Zod:

- **`-s/--summary`** — non-empty.
- **`--type`** — at least one of `feature|fix|improvement|refactor|documentation`
  (repeatable; these are the "Type of Change" checkboxes).
- **`--issue`** — at least one related issue / work item (repeatable). Pass `"N/A"`
  when there genuinely is none.
- **`--testing`** — at least one of `unit|integration|manual|na` (repeatable; the
  "Testing" checkboxes).

Optional: `--feature` / `--fix` / `--improvement` (repeatable, fill "Included
Changes"), `--notes`, `--reviewer` (repeatable), `-t/--title`. The **Checklist**
section always renders blank for the human to tick after the PR exists.

### Create

```bash
kodi pr create \
  --source feat/csv-import --target main \
  -t "feat: CSV dataset import" \
  -s "Adds CSV import to the dataset flow." \
  --type feature --type improvement \
  --feature "CSV upload modal" \
  --fix "handle empty file" \
  --issue "AB#1196" \
  --testing unit --testing manual \
  --reviewer "Ana Silva" \
  --notes "Deploy after the migration." \
  --yes
```

- `--source` (branch) is **required** for `create`. `--target` is optional: it
  defaults to the **`prTarget`** branch chosen during `kodi init`, and overrides it
  when passed. If neither is set, the command errors asking for one.
- **`--draft`** opens the PR in draft / work-in-progress (non-active) mode
  (`az repos pr create --draft true`).
- **`--file <path>`** supplies the whole draft as JSON instead of flags — the
  ergonomic way to specify the nested checkbox groups.
- `--issue` links a work item when it reads `123`, `#123` or `AB#123`.
- **The PR hands its tickets off.** After the PR opens, each ticket records it and
  moves to To review. The ticket comes from a `slice/kodi-<id>` source branch, or from
  `--ticket <key>` (repeatable). `--link <key>` records the PR on a ticket without
  moving it. `--without-ticket` is the explicit way to open a PR that hands off none;
  otherwise a PR that names no ticket is refused.

### Edit / list / abandon

```bash
kodi pr edit 42 \
  -s "Updated summary" \
  --type fix \
  --issue "AB#1196" \
  --testing unit \
  --yes
kodi pr list
kodi pr abandon 42 --yes
```

- `kodi pr edit <id>` **re-renders the full body/title** from a fresh, fully-validated
  draft — pass the same required flags as `create` (it does not merge with the old
  body). No `--source/--target`.
- **Adding work items / tickets to an open PR is an edit, never a new PR.** Pass every
  `--issue` the PR should reference (the old ones too, since the body is re-rendered);
  each `123` / `#123` / `AB#123` the PR does not link yet is linked through
  `az repos pr work-item add`. `--ticket <key>` hands an added ticket off (records the
  PR, moves it to To review), and `--link <key>` records the PR without moving it.
  Never abandon and recreate a PR to change its work items. Links are only added, so
  dropping an `--issue` removes it from the body but leaves the link in place.

### Provider / repository overrides (rarely needed)

```bash
--provider azure               # open PRs on Azure DevOps even when the board is local
--repository <repo>            # repository name
```

---

## Design artifacts — `kodi artifacts`, `kodi server`

```bash
kodi artifacts --list          # slug, status, date, stale / link / no preview
kodi artifacts <slug>          # open one artifact in the human's browser
kodi artifacts --gallery       # the gallery of all of them
kodi server                    # the kodi server's home: every project
```

They are pages of the one kodi server: `http://127.0.0.1:41000/<project>/artifacts` and
`/<project>/artifacts/<slug>/`. kodi starts it in the background when it is not running,
and prints a URL only when no browser opened. Use `--list` to find an artifact from a
session; open one only when the human asks to see it. `kodi server --install-service` /
`--uninstall-service` change the human's machine (a systemd user unit or a launchd agent):
run them only when asked.

## Typical slice flow

```bash
kodi tickets start 3 --yes   # → In progress, cuts slice/kodi-3 (assigns you)
# … implement on the branch (or inside the worktree, with --worktree) …
kodi gate --scoped                  # the checks CLAUDE.md declares for what changed
git push -u origin slice/kodi-3
kodi pr create --source slice/kodi-3 --target main \
  -t "feat: CSV import" -s "…" --type feature --feature "…" \
  --issue "AB#1196" --testing unit --yes   # opens the PR, then 3 → To review
# human reviews & merges → human moves the ticket to Done
```
