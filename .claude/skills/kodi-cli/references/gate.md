# The gate — `kodi gate`

```bash
kodi gate                       # = --scoped over the diff: only the checks whose paths changed
kodi gate --scoped backend/app/x.py frontend/src/a.tsx
```

- **Run only the scoped gate.** It is how a ticket's acceptance criteria are checked:
  the regression tests, the linter, leak checks and the project's other gates, for the
  paths the ticket changed.
- **Never run `kodi gate --full`.** It can take hours. It exists for a human to run by
  hand; no skill, agent or ticket invokes it.

The checks come from the ` ```kodi-gate ` block in `CLAUDE.md`: `scoped` entries with
`paths` globs, an optional `cwd`, and a `run` command where `{files}` is the matched
paths and `{tests}` the matched test files; `format`, the formatter per path. One test
process runs at a time across every worktree of the repository; a second waits. Output
is cut to the tail of each failure. Exit 1 on any red.

**What counts as changed** is measured against the branch the work is based on. In the
worktree of a sub task that is the ticket branch, `slice/<key>`, so what was already merged
is not checked again. Everywhere else it is the project's source branch.
