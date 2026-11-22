---
name: kodi.build
description: >-
  Build one board ticket as a vertical slice in this session: start it with kodi, read
  its track with kodi guard, build both sides with their tests, have a read-only
  reviewer check the diff against the criteria when the track asks, bring every
  deviation to the human, and close with a PR that hands the ticket off. Use whenever
  the user runs /kodi.build <ticket>, or says "start ticket KODI-014", "build this
  ticket", "begin the next slice", "pick up the next ready ticket", "kick off the
  build".
---

# /kodi.build [ticket…] — build one vertical slice

You build the slice yourself, in this session. You spawn at most two short-lived
sub-agents, each once per round: `ui-designer` and `reviewer`, when the ticket's track
asks for them.

## 1. Start

1. **Resolve the ticket.** A given key, or recommend one from `kodi tickets list-ready`.
   Several keys named together are one bundled slice on one branch, built on the
   strictest of their tracks.
2. **Optional complement.** The human adds detail the ticket lacks. When it
   contradicts the ticket, reconcile first: the complement wins, confirmed.
3. **Branch or worktree.** From the complement when it says; otherwise ask, with the
   consequence of each: a branch switches this checkout; a worktree gets its own
   directory at `.claude/worktrees/slice-kodi-<id>` and leaves this checkout alone. A
   worktree has no `.env`: symlink it (`ln -s ../../../.env <worktree>/.env`), so no
   second secrets file outlives the worktree.
4. **Start it on the board.**

   ```bash
   kodi tickets start <key> --yes                 # cuts slice/kodi-<key>; or --worktree
   kodi tickets start <key2> --no-branch --yes    # bundling: every key after the first
   ```

5. **Read the track.** `kodi guard <key>` prints what this ticket's track asks for:
   designer, reviewer, human checkpoint. Follow it; the human approved the track with
   the ticket table, so it is not re-judged here.

## 2. Build

Read `.claude/agents/engineer.md` and work as it says, in this session: read the
ticket and the plan sections it names once, invoke the skills the slice needs, follow
the `T0nn` steps, write the tests in the same pass, and keep every `DEVIATION:` line.

- **Designer.** When `kodi guard` says `when the slice creates or changes rendered UI`
  and this slice does, spawn `ui-designer` before you build the screen, with the
  ticket key and the design-system headings the plan's `## Frontend` cites. Build the
  frontend against the components and spec it returns.
- **Checks.** `kodi gate --scoped <paths>` while you iterate. At the end of every turn
  the Stop hook runs the scoped checks for everything the slice changed; when they are
  red, the turn continues with the failing output.
- **The closing full-gate ticket** runs the project's full gate with
  `kodi gate --full --confirm`, once, with nothing else running.

Commit as the project's conventions say.

## 3. Review

When the track asks for a reviewer:

1. Write the slice's diff where no diff sees it:

   ```bash
   D="$(git rev-parse --absolute-git-dir)/kodi-review-<key>.diff"
   git diff <base>...HEAD > "$D"
   ```

2. Spawn `reviewer` with the diff path and the ticket's acceptance criteria, numbered,
   verbatim. Nothing else: no summary of what you built, no reasons, no conversation.
   Its value is that it has not seen your reasoning.
3. A NOT MET or a blocking defect: fix it and review again, with a fresh diff. Two
   rounds at most. A slice still blocking after two comes to the human with the
   failing output and your diagnosis.

## 4. Deviations and the checkpoint

Every `DEVIATION:` line — yours or the reviewer's — goes to the human before the PR,
one question each: the criterion verbatim, the owner's words it serves, what was built,
the evidence. An accepted one goes into the PR's Notes. A rejected one is built as
worded.

On the `risky` track, show the human the per-criterion outcome and `git diff --stat`
and wait for their go-ahead before the PR.

## 5. Close

- **Azure.** Push the branch, then open the PR. It hands the ticket off itself: the
  ticket records the PR and moves to To review.

  ```bash
  git push -u origin slice/kodi-<key>
  kodi pr create --source slice/kodi-<key> <template fields> --yes
  ```

  A bundled slice passes `--ticket <key>` once per ticket.
- **Local board.** No PR: `kodi tickets hand-off <key> --yes`.

## 6. Report

To the human: the per-criterion outcome, every deviation and the ruling on it, the
last check result, the PR link, and anything worth a later `/kodi.security` or
`/kodi.refactor`.
