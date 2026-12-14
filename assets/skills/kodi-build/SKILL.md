---
name: kodi-build
description: >-
  Build one board ticket as a vertical slice in this session: ask every question about
  it and end on a Start or Change it summary, start it with kodi, read its track with
  kodi guard, build both sides with their tests, have a read-only
  reviewer check the diff against the criteria when the track asks, bring every
  deviation to the human, and close with a PR that hands the ticket off. Use whenever
  the user runs /kodi-build <ticket>, or says "start ticket 14", "build this
  ticket", "begin the next slice", "pick up the next ready ticket", "kick off the
  build".
---

# /kodi-build [ticket…] — build one vertical slice

You build the slice yourself, in this session. You spawn at most one short-lived
sub-agent per round: `reviewer`, when the ticket's track asks for it. The design was
settled before planning, by `/kodi-design`; the ticket's `Design:` line names it.

## 1. Ask, then start

Ask every question below, even when the invocation already answers it. `/kodi-build
1780 in a worktree, use the new endpoint` fills in the first option of each question;
it does not replace them. Use `AskUserQuestion`, four options at most; `Other` lets the
human type any answer. In this order, because each needs the one before:

| question | first option | other options |
|---|---|---|
| Which ticket? | the key(s) the message named | the top of `kodi tickets list-ready` |
| Any complement? | `Keep: "<the message's complement, verbatim>"`, or `No complement` when it had none | `No complement`, or `Add one` |
| Branch or worktree? | what the message said, or `Branch` when it said nothing | the other one |

- **Ticket.** Several keys are one bundled slice on one branch, built on the strictest
  of their tracks.
- **Complement.** Detail the ticket lacks. `Add one` with no text: ask for the text.
  When it contradicts the ticket, the complement wins; tell the human where the two
  differ before you start.
- **Branch or worktree.** Each option says its consequence: a branch switches this
  checkout; a worktree gets its own directory at `.claude/worktrees/slice-kodi-<id>`
  and leaves this checkout alone. A worktree has no `.env`: symlink it
  (`ln -s ../../../.env <worktree>/.env`), so no second secrets file outlives it.

Then read what the build will owe, before anything moves: `kodi tickets get <key>` and
`kodi guard <key>`, which prints what this ticket's track asks for (reviewer, human
checkpoint). Follow the track; the human approved it with the ticket table, so it is not
re-judged here.

**The go-ahead** is the last question, options `Start` and `Change it`, with this
summary in the `preview` of `Start`, because the dialog may be all the human sees:

- each ticket: key, title, status, track and what that track runs;
- the complement verbatim, and where it differs from the ticket;
- the branch or worktree, with its name and path, and its base (`sourceBranch`, else the
  current branch);
- the close: the PR and its target (`prTarget`) on Azure, the hand-off on the local
  board;
- anything the human should know first: the ticket already `In progress` or holding a
  PR, a `slice/kodi-<key>` branch or worktree that exists, uncommitted changes in this
  checkout, the design artifact its `Design:` line names.

`Change it` goes back to the first question, with every answer so far as the first
options. Nothing on the board or in git changes before `Start`. Then:

1. **Start it on the board.**

   ```bash
   kodi tickets start <key> --yes                 # cuts slice/kodi-<key>; or --worktree
   kodi tickets start <key2> --no-branch --yes    # bundling: every key after the first
   ```

## 2. Build

Read `.claude/agents/engineer.md` and work as it says, in this session: read the
ticket and the plan sections it names once, invoke the skills the slice needs, follow
the `T0nn` steps, write the tests in the same pass, and keep every `DEVIATION:` line.

- **Design.** A slice that renders UI builds what the artifact its `Design:` line names
  shows. Where the artifact and the plan, the ticket or the tree cannot all be true, the
  engineer file's rule applies: that point stops and goes to the human now, not at the
  PR.
- **Checks.** `kodi gate --scoped <paths>` while you iterate. At the end of every turn
  the Stop hook runs the scoped checks for everything the slice changed; when they are
  red, the turn continues with the failing output.
- **Regression.** Before the ticket closes, its `Regression:` paths run with
  `kodi gate --scoped <paths>`, as the engineer file says. It is this ticket's job.
- **A closing full-gate ticket**, which exists only when `/kodi-tasks` recommended one
  for a structural change, runs the project's full gate with `kodi gate --full
  --confirm`, once, with nothing else running.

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
last check result, the PR link, and anything worth a later `/kodi-security` or
`/kodi-refactor`.
