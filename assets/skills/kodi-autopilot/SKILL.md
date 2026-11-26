---
name: kodi-autopilot
description: >-
  Build a range of board tickets unattended, from a starting ticket to a finishing
  ticket, in sequential waves of tickets that are safe to build at once, on one branch
  named by a short slug. It asks for the range, checks the build can be done, asks for
  an optional complement, then asks the human nothing: one engineer per ticket of a
  wave builds in its own worktree, a reviewer checks each diff, each ticket merges into
  the run branch, and the run ends with one PR and a report under <autopilot>/. Use
  whenever the user runs /kodi-autopilot, or says "implement from 1779 to 1782", "build
  these tickets on autopilot", "take the chain all the way to 1759 without asking me",
  "run all of this PRD's tickets and give me a report at the end". For one ticket with
  the human in the loop, use /kodi-build.
---

# /kodi-autopilot [from <start> to <finish>] [complement] — build a range, unattended

Folders written `<prd>/`, `<plan>/`, `<adr>/` and so on are the ones `paths` in
`.claude/kodi-dev.yaml` names; the session context lists them.

The human is in the loop twice: the opening questions and the final report. A run
takes hours and moves the board, so the opening is where a mistake is still cheap.
After it, a question would stall the run with nobody there to answer.

This session runs the whole loop. Every agent it spawns is one level deep, short-lived,
and spawns nothing; it receives the result itself.

Before anything else, `kodi tickets waves --help` must exist. If it does not, stop and
tell the human to update kodi.

## 1. Ask

Ask even when the invocation already says everything: `/kodi-autopilot implement from
abc123 to xyz123 doing potato potato` fills in the first option of each question, it
does not replace them. Use `AskUserQuestion`, four options at most; `Other` lets the
human type any answer. In this order, because each needs the one before:

1. **Starting and finishing ticket.** When the message named no starting ticket, ask
   that one first on its own, because the finishing options come from its chain.

   | question | first option | other options |
   |---|---|---|
   | Starting ticket | the one the message named | `kodi tickets list-ready` |
   | Finishing ticket | the one the message named | chain ends from `kodi tickets tree`; the starting ticket for a one-ticket run |
2. **Can it be built?** Run section 2. Each finding there is a question.
3. **Do you need a complement?** First option `Keep: "<the message's complement,
   verbatim>"`, or `No complement` when it had none. Second option `No complement`, or
   `Add one`. If `Add one` comes back with no text, ask for the text.
4. **Go-ahead.** One question, options `Start` and `Change it`, with this summary in the
   `preview` of `Start`, because the dialog may be all the human sees. `Change it` goes
   back to step 1. This is the last question of the run.
   - The slug, and so the branch and the worktrees. The base and the PR target.
   - The waves from `kodi tickets waves`, each ticket with key, title, status and track.
     The cap: `--parallel 2` unless the human asked otherwise; it is lowered, never
     raised, when the machine cannot run that many builds. One PR carries them all.
   - What was left out and why, and how each finding from step 2 was answered.
   - Any ticket whose own `Branch:` line or `Base:` note names something else. It still
     goes on this run's branch and into this run's target; `Change it` can drop it.
   - The complement verbatim, and anything in it the run will not obey.
   - A closing full-gate ticket, if the range holds one (`/kodi-tasks` adds one only
     for a structural change): it builds alone, last, and the
     project's full gate keeps the machine busy for hours. This go-ahead is the human's
     word for that gate.
   - The criteria already certain to end waiting on the human, read from `kodi tickets
     get`: an ADR that must read `Accepted`, a by-hand walk, a merge.
   - A permission prompt stalls an unattended run exactly like a question, so this
     session needs a permission mode that will not prompt.

**The complement** goes verbatim into every spawn and into the report. It wins over a
ticket when they disagree, as in `/kodi-build`. It cannot change how the run works —
the worktrees and branches, no questions after the go-ahead, the report — and when it
asks for that, the summary and the report say it was not obeyed.

## 2. Check the build can be done

Run this once the range is picked, before asking for the complement. A run that starts
without this check duplicates someone's work, takes their ticket over (`kodi tickets
start` assigns it to the caller), or builds on code that is not on its base.

Use keys as `kodi tickets list` prints them: on Azure the bare id (`1779`), never with a
prefix added.

```bash
git fetch origin
kodi tickets waves --from <start> --to <finish> --json   # the range, its waves, the blocked
kodi tickets get <key> --json                            # criteria, notes, prUrl, track, touch
kodi pr list --json                                      # open PRs: source, target, author
```

`waves` takes every open ticket with an id between the two, plus any open ticket on a
dependency path between them, and lists as `blocked` each one whose dependency outside
the range is still open. A ticket with an empty touch set builds alone; that is
expected of the closing ticket and a warning for any other, so name those in the
summary.

**Walk every ticket in the range and its open dependencies.** kodi's ticket JSON names
no assignee, so name the holder from the evidence: the ticket's `prUrl`, and that PR's
source branch and author in `kodi pr list`; a local or remote `slice/kodi-<id>` branch
and its last commit (`git log -1 --format='%an, %ar'`); `git worktree list`; and a peer
session in `ListAgents` whose name points at the ticket.

| found | options |
|---|---|
| `In progress`, no open PR: someone is building it | `Abort`; `Ignore it and redo it along the trail` |
| `To review`, or `In progress` with an open PR: built, not merged | `Abort`; `Ignore it and redo it along the trail`; `Build on top of its branch`, when a branch was found |
| `Pending` dependency outside the range: nobody built it | `Abort`; `Build it along the trail` |

Ask one question per finding, naming the ticket, its status, the evidence, and which
ticket in the range needs it.

- **Abort:** stop here. Nothing has been touched.
- **Ignore it and redo it, or build it, along the trail:** the ticket joins the run and
  is built from scratch on this run's branches. Its existing branch, worktree and PR are
  neither used nor changed, but the ticket itself moves to this run: assigned to the
  caller and linked to this run's PR. The question says so. Re-run `waves` with the new
  range ends.
- **Build on top of its branch:** this run's branch starts from that branch, and the
  run's PR carries its commits until it merges. The ticket itself is not rebuilt; pass
  it to `waves` as `--done`.

**A resumed run** is one with a report for this range saying `status: running`, found in
`.claude/worktrees/*/<autopilot>/`. It keeps that worktree, branch and report; the
report's ticket table says where to re-enter (section 4). Tickets it lists are this
run's own, so they are not findings.

**Then settle the rest for the summary:**

- **Base:** `origin/<sourceBranch>`, or `origin/<prTarget>` when no `sourceBranch` is
  set, or the branch chosen under `Build on top of its branch`.
- **Target:** `prTarget`. Read it and `sourceBranch` once, now, from the main checkout's
  `.claude/kodi-dev.yaml`. A closing ticket may restore that file on the branch, so a
  later read from a worktree can answer differently.
- **Slug:** two to four lowercase kebab-case words naming what the tickets build
  together, such as `proposal-links`. It is the run branch and names the report. It
  must not already exist as a local or remote branch.

## 3. Open the run

From the repo root, as soon as the human says `Start`. This starts the first ticket of
the first wave and creates the run's worktree `.claude/worktrees/<slug>` on branch
`<slug>`:

```bash
git fetch origin
kodi tickets start <first-key> --autopilot <slug> --base <base> --yes
ln -s ../../../.env .claude/worktrees/<slug>/.env      # skip when the project has no .env
```

With several `Build on top of its branch` answers, merge the others in:
`git -C .claude/worktrees/<slug> merge --no-edit <other-branch>`.

Symlink `.env`, never copy it: a copy is a second live secrets file that outlives the
worktree. kodi cuts these worktrees with git, so Claude Code's `.worktreeinclude` does
not reach them.

Create the report in the run's worktree at
`<autopilot>/<id>-<start>-<finish>-<slug>.md`, in the shape of section 6, with
`status: running`. `<id>` is four digits, one above the highest in `<autopilot>/`
across `origin/<target>` and `.claude/worktrees/*`. Commit it alone and push the run
branch. From here the report changes only in commits of its own, made by this session.

## 4. Waves

Repeat until `waves` returns no wave:

```bash
kodi tickets waves --from <start> --to <finish> --parallel <n> --done <key> … --json
```

`--done` names every ticket this run already merged. Take the first wave only, because
a conflict or an unfinished ticket changes what comes next.

1. **Still free?** `kodi tickets get <key> --json` per ticket. A ticket that moved since
   the go-ahead has someone on it, and nobody can be asked: record it as taken and
   leave it out.
2. **Cut one worktree per ticket**, from the repo root, beside the run's worktree and
   never inside it, each on `<slug>-<key>` from the run branch's current tip:

   ```bash
   kodi tickets start <key> --autopilot <slug> --wave --yes
   ln -s ../../../.env .claude/worktrees/<slug>-<key>/.env
   ```

   A fresh worktree has no installed dependencies; each engineer installs its own. A
   shared, symlinked dependency directory would let one ticket's lockfile change break
   its sibling mid-build, and the package managers' caches make a second install cheap.
3. **Record the wave** in the report's ticket table — wave, branch, build `building`,
   merge `—` — commit that file alone on the run branch.
4. **Spawn one `engineer` per ticket, all in a single message**, so they run at once.
   Each prompt carries: the ticket key and its `kodi guard` output; the worktree's
   absolute path as its working directory and `<slug>-<key>` as its branch, with
   everything else off limits; the complement verbatim; the caps in
   `.claude/rules/machine-budget.md`, copied in, when the project has one; and the
   autopilot block below with the blanks filled in.
5. **Wait.** End the turn with a one-line status and no question; this session is
   re-invoked as each engineer returns. Use `Monitor` only for a file an engineer named,
   and `ListAgents` only after a resume, to see what is still running.
6. **Review.** For each returned ticket whose track asks for a reviewer, write its diff
   and spawn the reviewers, all in one message, each with its diff path and its
   ticket's numbered criteria verbatim, nothing else:

   ```bash
   D="$(git -C <run-worktree> rev-parse --absolute-git-dir)/kodi-review-<key>.diff"
   git -C <run-worktree> diff <slug>...<slug>-<key> > "$D"
   ```

   A NOT MET or a blocking defect goes back to a fresh engineer on the same worktree
   with the reviewer's findings, then to a fresh review. Two rounds at most; a ticket
   still blocking after two is not finished. A `DEVIATION:` line does not block: it
   goes to the report for the human.
7. **Integrate**, one ticket at a time, in the order `waves` listed the wave — which is
   dependency order, ties by id — so the run branch is reproducible:

   ```bash
   git -C <run-worktree> merge --no-ff --no-edit <slug>-<key>
   ```

   `--no-ff` keeps each ticket one identifiable merge in the PR and one revertible unit.
   Then remove the ticket's worktree (`git worktree remove .claude/worktrees/<slug>-<key>`)
   and keep its branch until the run closes.
8. **On a merge conflict, do not resolve it.** An unattended run does not invent a
   resolution. Record the conflicting paths, then abort:

   ```bash
   git -C <run-worktree> diff --name-only --diff-filter=U
   git -C <run-worktree> merge --abort
   git worktree remove --force .claude/worktrees/<slug>-<key>
   git branch -D <slug>-<key>
   ```

   Mark the ticket `CONFLICT` in the report with those paths: the conflict is evidence
   its touch set was wrong, feedback for `tasks-writer`. It is not in `--done`, so the
   next `waves` puts it in a later wave, rebuilt on top of the integrated branch where
   it sees the other ticket's code. A second conflict on the same ticket stops the run;
   close it as in section 5.
9. **Update the report** — build and merge state per ticket — commit that file alone,
   and push the run branch. Then the next wave.

### Resuming

The report's ticket table is the run's state. Merged tickets go to `--done`. A ticket
built but not merged is reviewed and integrated from step 6. A ticket still `building`
gets a fresh engineer on its existing worktree, told to read what the branch and the
working tree already hold. Nothing is merged twice: a branch already in the run
branch's history (`git merge-base --is-ancestor`) counts as merged.

### When a ticket does not finish

Not finished: still blocking after two review rounds, still red after two engineer
attempts, or taken by someone during the run. It does not stop the run and raises no
question. Its branch `<slug>-<key>` is never merged; push it as is so its work
survives. The ticket stays `In progress`. Tickets that depend on it are never ready in
`waves`, so they are recorded as NOT STARTED with the blocker named. Everything else
runs on.

A ticket WAITING ON OWNER did finish: it merges, and what depends on it builds on top.

A failure that would hit every ticket, such as the board unreachable or Docker down,
gets one retry and then ends the run early. Close the run as usual.

### The autopilot block

```text
AUTOPILOT RUN. No human is reachable until the run ends. Where this block disagrees with
your instructions or with a rule in .claude/rules/ that tells you to stop for a human,
this block wins; everything else in them still binds.

WHERE. Work only in <worktree>, on <branch>, which is already cut and started. Commit
there. The session that spawned you merges, pushes and opens the PR; a Branch: line in
the ticket does not apply here.

DECIDE. End on a decision, not a question. A ruling the owner already made, in the
ticket, the PRD or the plan, stays made. For everything else take the best option: the
one that serves the owner's words, keeps to Accepted ADRs and .claude/rules, builds
what the design artifact draws, and is simplest to undo. Record each as a pick: what was
open, what you chose, what you rejected and why. A design artifact that disagrees with
the plan, PRD, ticket or tree: build the best option and record a pick quoting both,
the artifact by file and line.

DEVIATION. A criterion you cannot meet as worded: build what reaches its goal and write
the DEVIATION line. The human rules on it from the report.

THE OWNER'S. Mark the criterion NOT MET, WAITING ON OWNER, and carry on:
- Accepting or changing an ADR: write the amendment as Proposed, and build on it only
  when the ticket itself asks for it.
- A by-hand walk: write the checklist; no box is ticked, no text says a walk ran.
- A merge nobody has made, such as bringing master into the track: write the exact
  commands for the owner.

CHECKS. kodi gate --scoped while you iterate and once over the whole diff at the end,
then the ticket's Regression: paths with kodi gate --scoped <paths>, plus the tests of
any caller you changed that the line misses. E2E only when the ticket's budget or
criteria ask, the touched spec alone. A closing full-gate ticket, when the range has
one, runs kodi gate --full --confirm, in the background, and waits for it;
a red part goes to a fix proven by kodi gate --scoped on those files, and the report
says which parts were green, which failed and how each fix was verified.

STILL RED after two attempts: commit the work in progress and return the diagnosis
with the failing output.

REPORT BACK: each numbered criterion's outcome, every pick, every DEVIATION line, the
check commands and results, any full gate run, the tip commit, and refactor and
follow-up recommendations.
```

## 5. Close the run

From the repo root, once no wave is left:

1. **Bring the target in.** `git -C <run-worktree> merge --no-edit origin/<target>`. A
   conflict is not resolved by guessing: abort it, and put the conflicting paths and
   the exact commands under Waiting on you. Push the run branch.
2. **Preview the PR** with `kodi pr create` and no `--yes`: `--source <slug> --target
   <target>`, the template fields, one `--issue` per ticket on the branch (`AB#<id>` on
   Azure), one `--ticket <key>` per ticket that finished, one `--link <key>` per ticket
   WAITING ON OWNER. kodi refuses a body over 4000 characters, so give each ticket one
   line, list the deviations, and point to the report for the rest. Do not tick Manual
   testing when no walk ran.
3. **Open it**, the same command with `--yes`. It hands off every `--ticket` to To review
   and links every `--link`. If it fails, retry once, then put the exact command under
   Waiting on you.
4. **Finish the report:** `status: finished`, the PR link, every section complete.
   Commit and push. Delete the merged `<slug>-<key>` branches.

If no ticket finished, open no PR; still finish, commit and push the report. On the
`local` provider there are no PRs: `kodi tickets hand-off <key> --yes` per finished
ticket, and skip every push when the project has no remote.

The DECIDE rule binds the engineers, which are sub-agents. `/goal` would hold this
session to finishing the run, but it is the human's command and session-scoped, so the
skill cannot set it; the human may, before the go-ahead.

## 6. The report

Every section is always present; one with nothing in it says `None.`

```markdown
---
report: <id>
title: <what the run built, in one line>
status: running | finished
author: <git config user.name of whoever called the skill>
startingPoint: <starting ticket>
finishingPoint: <finishing ticket>
branch: <slug>
parallel: <n>
created: <YYYY-MM-DD>
---

# Autopilot report <id>: <title>

**Run:** <started> to <finished>, base `<base>`, PR <link> into `<target>`
**Complement:** "<verbatim>", or none. <Anything in it the run did not obey, and why.>
**Outcome:** <n> handed off, <n> waiting on you, <n> not finished, <n> not started.

## Tickets
| ticket | title | track | wave | branch | build | merge | left in |

build: building · built · not finished · taken · not started
merge: — · merged <sha> · CONFLICT

## Waiting on you
Numbered. Each names the ticket, the criterion verbatim and exactly what you do, with
the command when there is one.

## Deviations
One entry per DEVIATION line, across all tickets, for your ruling.
### <key>, criterion <n>
- **Criterion:** <verbatim>
- **Owner's words:** "<verbatim>"
- **Built:** <what was built instead>
- **Evidence:** <test name or file:line>

## Conflicts
Per CONFLICT: the ticket, the wave, the paths, and the ticket it met. Each is evidence
a touch set was wrong.

## Not finished or not started
For each: the diagnosis or the blocker, the last failing output, and the branch that
holds the work.

## Gates
Each full gate that ran, on which commit, with its result. `No full gate ran.` when
none did. A red gate fixed by scoped checks says exactly that.

## Per ticket
### <key>: <title>
- **Built:** <what now exists>
- **Criteria:** <number and outcome: MET or NOT MET>
- **Checks:** <the commands and their results>
- **Picks:** <numbered: what was open, what was chosen, what was rejected and why>

## Refactor recommendations
Candidates for /kodi-refactor: the target and why.

## Follow-ups
Everything else worth doing later, candidates for /kodi-security included.
```

## 7. Tell the human

The engineers' and reviewers' output is not shown to the human, so relay the outcome:
the ticket table, everything under Waiting on you, one line per deviation, the PR link,
and the report's path in the run's worktree. The worktree stays in place; the human
removes it after the merge.
