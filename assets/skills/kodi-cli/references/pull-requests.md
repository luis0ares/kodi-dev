# Pull requests — `kodi pr`

The PR body follows a **fixed template** rendered from a validated draft. Every
section is always emitted (only **Notes** is optional). Required:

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

## Create

```bash
kodi pr create \
  --source slice/task-0012 --target main \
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
- **`--draft`** opens the PR in draft / work-in-progress mode.
- **`--file <path>`** supplies the whole draft as JSON instead of flags.
- `--issue` links a work item when it reads `123`, `#123` or `AB#123`.
- **The PR hands its tickets off.** After the PR opens, each ticket records it and
  moves to To review. The ticket comes from a `slice/<key>` source branch, or from
  `--ticket <key>` (repeatable). `--link <key>` records the PR on a ticket without
  moving it. `--without-ticket` is the explicit way to open a PR that hands off none;
  otherwise a PR that names no ticket is refused.
- A ticket moves to To review only when every sub task is `done` or promoted and every
  acceptance criterion is met. See `references/tickets.md`.

## Edit / list / abandon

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
  `--issue` the PR should reference (the old ones too, since the body is re-rendered).
  `--ticket <key>` hands an added ticket off, and `--link <key>` records the PR without
  moving it. Never abandon and recreate a PR to change its work items.

## Provider / repository overrides (rarely needed)

```bash
--provider azure               # open PRs on Azure DevOps even when the board is local
--repository <repo>            # repository name
```

## Typical slice flow

```bash
kodi tickets start TASK-0012 --yes   # → In progress, cuts slice/<key>
# … implement the sub tasks on the branch …
kodi gate --scoped                   # the checks the acceptance criteria name
git push -u origin slice/<key>
kodi pr create --source slice/<key> --target main \
  -t "feat: CSV import" -s "…" --type feature --feature "…" \
  --issue "AB#1196" --testing unit --yes   # opens the PR, then the ticket → To review
# human reviews & merges, then answers Approve to the ticket's Done question
kodi tickets set-status TASK-0012 Done --yes   # run by you, only after that Approve
```
