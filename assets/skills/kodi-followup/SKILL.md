---
name: kodi-followup
description: >-
  Make one small change from a user story, in this session, without a plan or a ticket
  breakdown: turn the story into one ticket on the board, ask every question about it —
  the criteria, whether it is small enough, the ticket, the track, branch or worktree,
  how it closes — end on a Start or Change it summary, then build it with its tests,
  review it when the track asks, and close it with a PR or a hand-off so the board
  tracks it. Use whenever the user runs /kodi-followup <story>, or asks for a small
  change, tweak, adjustment or fix to something already built that needs no planning:
  "follow up on the gallery: make the cards open in the same tab", "small change: add a
  page picker to the canvas", "quick fix, track it on the board", "just do this one
  change and open a PR". For a feature that needs a PRD, use /kodi-plan; for a ticket
  already on the board, /kodi-build.
---

# /kodi-followup <user story> — one small change, tracked, without a plan

Folders written `<prd>/`, `<design>/`, `<adr>/` and so on are the ones `paths` in
`.claude/kodi-dev.yaml` names; the session context lists them.

A follow-up skips `/kodi-plan` and `/kodi-tasks`: the story is the spec and becomes one
ticket. It does not skip the board. Every follow-up is a ticket that moves through its
statuses and ends handed off, so the board shows the change like any other work. It
also does not skip the human: the questions below are the planning a follow-up still
gets, so all of them are asked, every time.

You build it yourself, in this session, like `/kodi-build`, and you spawn at most one
short-lived sub-agent per round: `reviewer`, when the track asks for it.

## 1. The story is the anchor

Copy the text after the command exactly, typos included. A path → the file's content.
It is the owner's words: it goes verbatim into the ticket's summary and the PR.

A story that does not say what must be true when the change is done is too thin to
build from. Ask for that in one free-text question before anything else: what changes,
where, and how the human will know it works. Nothing is built from a guess.

Before asking the questions, read enough of the tree to answer them well: the files the
story points at, the tests beside them, and any ticket, PR or design artifact it names
(`kodi tickets get`, `kodi pr list`, `<design>/README.md`). Grep before Read.

## 2. Ask every question, then the go-ahead

Ask each question below, even when the invocation already answers it: the message fills
in the first option, it does not replace the question. Use `AskUserQuestion`, one
question per call, in this order, because each depends on the one before; four options
at most, the recommended one first, and `Other` lets the human type any answer.

| # | question | first option | other options |
|---|---|---|---|
| 1 | **The change.** The ticket you drafted from the story, in the `preview`: title, summary (the story verbatim), and two to five acceptance criteria, each one testable | `Use this` | `Edit it` |
| 2 | **Small enough?** What you found, in one line: files, layers, whether it needs a design or an ADR | `Yes, a follow-up` | `Plan it instead` |
| 3 | **Which ticket?** | `Create a new ticket` | `Use ticket <key>`, when the story or the board names one for this |
| 4 | **Track** | the one you recommend | `trivial` (no reviewer), `standard` (a reviewer), `risky` (a reviewer and a checkpoint before the PR) |
| 5 | **Branch or worktree?** | what the message said, or `Branch` | the other one |
| 6 | **How does it close?** | `Open a PR` (Azure) / `Hand off on the board` (local) | `Push, no PR` (Azure); `Leave it In progress` |
| 7 | **Go-ahead** | `Start` | `Change it` |

- **1, the change.** The criteria are yours to draft and the human's to accept, so each
  is a sentence a test can check. `Edit it` with no text: ask what to change, redraft,
  ask question 1 again.
- **2, small enough.** A follow-up is one ticket, built in one sitting: a few files, no
  new screen that needs drawing first, no decision worth an ADR. When the story is
  bigger than that, say so and recommend `Plan it instead`. That answer ends here and
  points at `/kodi-design` or `/kodi-plan` with the same story.
- **3, the ticket.** A new ticket is created at the go-ahead, not before. `Use ticket
  <key>` takes an existing one whose criteria this change meets; when the story is a
  follow-up to a ticket already handed off, recommend a new ticket and name the old one
  in its notes rather than reopening it.
- **4, the track.** Recommend `trivial` for a change a test can't get wrong (copy,
  config, one obvious line), `standard` for most, `risky` for anything touching auth,
  data, money or a migration.
- **5, branch or worktree.** Each option says its consequence: a branch switches this
  checkout; a worktree gets its own directory at `.claude/worktrees/slice-kodi-<id>` and
  leaves this checkout alone. A worktree has no `.env`: symlink it
  (`ln -s ../../../.env <worktree>/.env`), so no second secrets file outlives it.
- **6, the close.** It decides whether the board gets a PR. `Open a PR` hands the ticket
  off to To review with the PR. `Push, no PR` and `Hand off on the board` hand it off
  without one. `Leave it In progress` stops after the commit, for a change the human
  wants to look at first.
- **7, the go-ahead.** The last question. Put this summary in the `preview` of `Start`,
  because the dialog may be all the human sees:
  - the ticket: new or `<key>`, title, summary, criteria, track and what that track
    runs;
  - the branch or worktree, with its name and path, and its base (`sourceBranch`, else
    the current branch);
  - the close, with the PR target (`prTarget`) when there is a PR;
  - the files you expect to touch;
  - anything you found that the human should know: a ticket or branch someone else
    holds, uncommitted changes in this checkout, a design artifact the change must
    match.

  `Change it` goes back to question 1, with every answer so far as the first options.
  Nothing on the board or in git changes before `Start`.

## 3. Open it

As soon as the human says `Start`:

1. **The ticket.** A new one:

   ```bash
   kodi tickets create -t "<title>" -s "<the story, verbatim>" \
     --ac "<criterion>" … --track <track> --touch <path> … \
     --notes "Follow-up of <key>." --yes          # --notes only when it follows one
   ```

   Use the key it prints. On an existing ticket whose criteria the change adds to, amend
   it first. `--ac` replaces the whole list, so pass every criterion it already has and
   then the new ones: `kodi tickets amend <key> --ac "<old>" … --ac "<new>" … --yes`.
2. **Start it**, which assigns it and cuts the branch:

   ```bash
   kodi tickets start <key> --yes            # or --worktree
   ```

3. **Read the track.** `kodi guard <key>` prints what the build owes it.

## 4. Build, review, deviations

Build exactly as `/kodi-build` sections 2, 3 and 4 say (read
`.claude/skills/kodi-build/SKILL.md`): the engineer file in this session, tests in the
same pass, `kodi gate --scoped` while you iterate, the reviewer when the track asks with
the criteria verbatim and nothing else, and every `DEVIATION:` line brought to the human
before the close. Two differences: there is no plan and there are no `T0nn` steps, so
the ticket's criteria and the story are the whole spec; and the regression is the tests
beside every file you changed, run with `kodi gate --scoped <paths>` before the close.

Keep to the change. Something else you notice goes to the report as a follow-up, not
into this diff.

## 5. Close, as question 6 said

- **Open a PR** (Azure):

  ```bash
  git push -u origin slice/kodi-<key>
  kodi pr create --source slice/kodi-<key> <template fields> --ticket <key> --yes
  ```

  It records the PR on the ticket and moves it to To review.
- **Push, no PR** (Azure): push the branch, then `kodi tickets hand-off <key> --yes`.
- **Hand off on the board** (local): `kodi tickets hand-off <key> --yes`.
- **Leave it In progress:** commit, and stop.

## 6. Report

To the human: the ticket and its status now, each criterion's outcome, every deviation
and the ruling on it, the last check result, the PR link or the branch, and anything
worth its own follow-up, `/kodi-security` or `/kodi-refactor`.

## Not done here

- A change bigger than one ticket. It is `/kodi-plan`'s, with the same story.
- A screen nobody has drawn. It is `/kodi-design`'s first.
- Moving a ticket to Done. That is the human's, on merge.
