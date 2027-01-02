---
name: kodi-build
description: >-
  Build one board ticket: ask every question about it and end on a Start or Change it
  summary, start it with kodi, then orchestrate sub-agents: an engineer per ready sub
  task, several at once, each in its own worktree; one judge that checks each sub task
  before it enters the ticket branch and answers their doubts; and a new judge for the
  final review of the whole ticket. Ask the human only what is critical, resume an
  interrupted build, and close with a PR that hands the ticket off. Use whenever the user
  runs /kodi-build <ticket>, or says "start ticket 14", "build this ticket", "begin the
  next slice", "pick up the next ready ticket", "resume the build", "kick off the build".
---

# /kodi-build [ticket] — build one ticket

You are the **orchestrator**. You talk to the human, run `kodi` and git, spawn and wake
the sub-agents, merge, and alone write the ticket. You do not write the ticket's code:
`engineer` does. `judge` checks it. Only you spawn agents; no agent spawns another.

Read the `kodi-cli` skill (`references/tickets.md` and `references/task-memory.md`) before
the first CLI call.

**The ticket checkout** is where `slice/<key>` is checked out: this checkout, or the
ticket's own worktree. From `Start` on, run every command there. Keep it clean: a file
there that is not committed, other than the ticket file, stops every merge. Put your
scratch files (drafts, diffs, long texts) in `"$(git rev-parse --absolute-git-dir)"`.

**Everything a later session needs** is in the ticket, the branches and task memory.
Record a thing when it happens, not at the end: this conversation can be cut at any point,
and step 9 resumes from what is recorded.

## 1. Ask, then start

Ask every question below, even when the invocation already answers it. Use
`AskUserQuestion`, four options at most; `Other` lets the human type any answer. In this
order, because each needs the one before:

| question | first option | other options |
|---|---|---|
| Which ticket? | the key the message named | the top of `kodi tickets list-ready` |
| Any complement? | `Keep: "<the message's complement, verbatim>"`, or `No complement` when it had none | `No complement`, or `Add one` |
| Branch or worktree? | what the message said, or `Branch` when it said nothing | the other one |

- **Ticket.** It must be ready: every ticket in `depends_on` is `Done`. A ticket that is
  not ready is not started; say which dependency blocks it.
- **A ticket already started.** `In progress`, or `To review` with a sub task not `done`
  (it came back from `Change it` on its Done question): this is a resume. Ask the same
  questions, with the place its `slice/<key>` branch is already in as the first option of
  the third, then follow step 9.
- **Complement.** Detail the ticket lacks. When it contradicts the ticket, the
  complement wins; tell the human where the two differ before you start.
- **Branch or worktree.** A branch switches this checkout; a worktree gets its own
  directory at `.claude/worktrees/slice-<key>` and leaves this checkout alone. Either
  way, each sub task gets a worktree of its own.

Then read what the build will owe, before anything moves:

```bash
kodi spec context <key>      # the ticket whole, plus only what it cites of other documents, with their corrections
git status --porcelain
git --version                # merging a sub task needs 2.38 or later
```

Read `engineers` in `.claude/kodi-dev.yaml`: how many engineers work at once, 3 when it is
absent. No command prints it.

Settle these before the go-ahead:

- **The ticket file and the documents it cites must be committed** on the base the branch
  is cut from: a worktree holds only what is committed. Not committed → propose that commit
  in the summary and, on `Start`, make it first, with those files and nothing else.
- **Other uncommitted changes in this checkout.** With `Branch` they come along and stop
  every merge: ask the human to commit or set them aside, or to take a worktree. Never do
  either for them. In a worktree, a `?? <path>` that is a link named by `worktreeLinks`
  does not count.

**The go-ahead** is the last question, options `Start` and `Change it`. Write this summary
in your message right before it, and repeat in the question the ticket, the branch or
worktree and anything that changes before the build: the human may see only the question.

- the ticket: key, name, status, its acceptance criteria and its sub tasks, each with
  what it depends on;
- the order of the sub tasks, which ones run at the same time, and how many engineers
  work at once;
- the complement verbatim, and where it differs from the ticket;
- the branch or worktree, with its name, path and base;
- the close: the PR and its target on Azure, the hand-off on the local board;
- anything the human should know first: the ticket already `In progress` or holding a
  PR, a branch or worktree that exists, uncommitted changes in this checkout.

`Change it` goes back to the first question. Nothing on the board or in git changes
before `Start`. Then:

```bash
kodi tickets start <key> --yes                 # cuts slice/<key>; or --worktree
```

- **It cannot prepare the ticket's worktree** (`cannot prepare <key>: …`): the ticket was
  not moved and the build does not start. Show the human what it printed, and run it again
  once they say the cause is fixed.
- With `--worktree` it prints the path: that is the ticket checkout from now on.

Record what the go-ahead settled, so that a resumed build knows it:

```bash
kodi task-memory <key> add --as session --type notice -f <file>   # the base branch, and the complement verbatim
```

A complement that changes an acceptance criterion is also written beside that criterion in
the ticket ("Write into the ticket", step 6), before the first worktree is cut.

## 2. Build: the loop

Give each numbered criterion to the sub tasks that serve it; every criterion belongs to at
least one. Then repeat until every sub task is `done`:

1. **Look** at what can start: `kodi tickets subtask list-ready <key>`. It prints the sub
   tasks that can start, then what each of the others waits on.
2. **Fill the free slots** (below).
3. **Wait** for an agent to hand back, and act on it (step 3).

Run every agent in the background, so that each one hands back when it finishes and the
others go on.

**Slots.** At most `engineers` engineers work at the same time. One holds a slot only
while it works: when it hands back, the slot is free, whatever it handed back. An
`engineer` you have to wake takes the next free slot before any new sub task does. With
`engineers: 1`, sub tasks are built one at a time. The `judge` takes no slot.

**Start a sub task**, for each free slot, in this order:

```bash
kodi tickets worktree add <key> ST-02 --yes              # prints the worktree's absolute path and its branch
kodi tickets subtask set <key> ST-02 "in progress" --yes
```

Then spawn its `engineer`:

```
Ticket: <key>
Piece of work: ST-02
Worktree: <absolute path>
Criteria it serves: <numbered, verbatim>
Takes over: no | yes (the worktree already holds work)
```

- **`add` fails with `cannot prepare ST-02: …`** → the sub task is not started and stays
  `todo`. Show the human what it printed. The others go on. Run `add` again once the human
  says the cause is fixed: it reuses the worktree.
- **`add` refuses for another reason** → it says which: a dependency not `done` (start only
  what `list-ready` gives), a folder in the way (ask the human; never delete it), work
  already on the branch (step 9).
- **The foundation.** When the other sub tasks depend on `ST-01`, only it is ready. It is
  checked and merged before any of them starts.
- **A ticket with no sub task** (an old one) is one piece of work, `WHOLE`: the same steps
  with `WHOLE` in place of `ST-02` and every criterion, one `engineer`, and no sub task
  status to write.

**The build's judge.** Spawn one `judge` when there is first something for it to do, and
wake that same one from then on:

```
Ticket: <key>
Ticket checkout: <absolute path>
Check: ST-02 at <commit> in <worktree path>, criteria 1, 4, 7
Doubts waiting: #7, #8
```

**Waking an agent** is a message to it (`SendMessage`) that gives the ticket, the number
of the entry and what to do. Never copy the text of a doubt, an answer or a return into it:
it reads that in task memory. An agent that cannot be woken is replaced by a new one of the
same role, with the same brief and, for an `engineer`, the same worktree and
`Takes over: yes`. The human does not need to know.

**Sub task status is yours alone**, written in the ticket checkout. Nothing is split or
turned into a ticket during the build: a sub task that turns out bigger than planned goes
on as it is, and you tell the human.

**Tell the human in one line** when a sub task starts, is returned, is merged or waits for
them. After the go-ahead, ask them only what is critical, rejected three times, blocked, or
a deviation. Before you ask, start and wake everything that can go on: what does not depend
on the answer never waits for it.

## 3. What an agent hands back

Each time any agent hands back, first look at the doubts:

```bash
kodi task-memory <key> list --unanswered
```

Anything there goes through step 4. Then act on the hand-back:

| Hand-back | Do |
|---|---|
| `engineer`: `READY <commit>` | No unanswered doubt about that piece → wake the `judge` to check that commit. One left → settle it first (step 4). A `FIX-NN` is not checked here: merge it (step 5) |
| `engineer`: `WAITING #<number>` | Step 4. Wake it once the doubt is answered: `<key> ST-02: an answer waits (#<n>). Read it and go on` |
| `engineer`: `BLOCKED <reason>` | Show the human the reason and its output. The others go on. Record what they say as a `notice` about that piece, then wake the `engineer` to read it |
| `judge`: `APPROVED <commit>` | Merge that commit (below) |
| `judge`: `RETURNED #<number>` | Wake the same `engineer`: `<key> ST-02 was returned: read #<n> and fix it`. Its next `READY` goes to the `judge` again |
| `judge`: a third rejection | Ask the human (step 4) |
| `judge`: answered a doubt | Wake the `engineer` that waits for it |
| `judge`: escalated a doubt | Ask the human (step 4) |

Keep every `DEVIATION:` line for step 6, and every follow-up for the report.

**Returns are counted in task memory**, so the count survives a crash: the `notice` entries
of `judge` about that piece, recorded after the last `decision` of `session` about it. Two
at most; a check after a conflict counts like any other. The third is a third rejection,
whether or not the `judge` says so:

```bash
kodi task-memory <key> list --type notice --type decision --about ST-02
```

### Merge

The commit that is merged is exactly the one the `judge` approved or the human accepted:

```bash
kodi tickets worktree merge <key> ST-02 --commit <commit> --yes
kodi tickets subtask set <key> ST-02 done --yes          # only after the merge succeeded
```

`merge` puts the work on `slice/<key>` as one commit, then removes the worktree and its
branch. One at a time. Then go back to the loop: what depends on it may be ready.

When `merge` exits 1, nothing entered the ticket branch and the sub task is not `done`:

| It says | Do |
|---|---|
| `ST-02 conflicts with slice/<key>:` and the files | Wake the same `engineer`: `<key> ST-02 conflicts with slice/<key>: bring it into your worktree and resolve it`. Its new `READY` goes to the `judge` again before the merge |
| `has nothing to merge` | See below |
| `has uncommitted changes in <path>`, `changes the ticket file`, or `commits <path>, which is linked` | Wake the `engineer` with that reason; then the `judge` checks the new commit |
| `moved after it was approved` | The `judge` checks the new tip |
| `slice/<key> has uncommitted changes: <files>` | Something in the ticket checkout. Yours: commit it or move it to the git directory. Not yours: ask the human; never delete it. Then merge again |
| `was not merged:` and a commit hook's output | The code fails the hook: wake the `engineer` with that reason. Anything else: show the human |
| `is here and not in git` | A file git ignores is in the way: ask the human to move it |
| `another merge runs in this checkout` | Wait for it and merge again |
| `needs git 2.38 or later` | Ask the human to update git, then merge again |

- **Nothing to merge.** The sub task changed nothing in the end: a check, a walk, or work
  another sub task already brought. Look at `kodi tickets worktree list <key>`. When it
  shows the sub task, its `judge` approved that commit and nothing is uncommitted, run
  `kodi tickets worktree remove <key> ST-02 --yes`, set it `done` and say so in the report.
  When it does not show the sub task, its branch is gone: run `worktree add` again and
  spawn a new `engineer`.
- **It exits 0 and warns that something could not be removed** → the work is on the ticket
  branch: set the sub task `done`, and run `kodi tickets worktree remove <key> ST-02 --yes`
  later.

## 4. Doubts and third rejections

**A doubt that is not critical** goes to the `judge`, never to the human. Wake it:
`<key>: doubts wait: #7, #8`. When it has answered, wake the `engineer`.

**A critical doubt** always goes to the human, and the `judge` never answers it. It is
critical when its answer would contradict an ADR, change the scope or an acceptance
criterion, bring a security or data-loss risk, or take an action that cannot be undone.
The `engineer` marks it, or the `judge` escalates it:

```bash
kodi task-memory <key> list --unanswered --critical
```

Ask the human: the doubt, what the project's documents say about it, the options, and the
one you recommend. Record the ruling in their words, then wake the `engineer`:

```bash
kodi task-memory <key> add --as session --type answer --answers 7 --about ST-02 "<ruling>"
```

- A doubt the `judge` answered and later escalated is listed again: it waits for the human
  like any other, and the earlier answer no longer holds.
- A ruling that changes a criterion is also written beside it in the ticket (step 6).

**A third rejection.** Read the entry. Show the human what is still wrong and ask:

| Option | Then |
|---|---|
| `Fix another way` | Ask how. Record it, and wake the `engineer` to read the ruling. The count of returns starts again |
| `Accept as is` | Record it, write it beside the criterion (step 6), merge the commit the entry names on its first line (`Checked <commit>`, the tip after the `judge`'s own commit), and set the sub task `done` |
| `Stop` | Record it. The sub task stays `in progress`, with its worktree and its work. What depends on it does not start, and the ticket does not reach `To review`. The rest goes on |

**While a security finding is open, `Accept as is` is not offered**: only
`Fix another way` or `Stop`. The entry lists them under `SECURITY:`.

```bash
kodi task-memory <key> add --as session --type decision --about ST-02 "Fix another way: <their words>"
```

**What you record, and as what.** The counts depend on it, so a `decision` of yours is
always a ruling:

| What | Entry |
|---|---|
| What the go-ahead settled | `notice` |
| The ruling on a critical doubt | `answer`, with `--answers` |
| The ruling on a third rejection | `decision` about that piece |
| The findings of a final review, its `VERDICT: blocking` line included | `notice` about `FIX-NN` |
| The ruling on a blocked final review | `decision` about the last `FIX-NN` |
| A ticket sent back by the human | `decision`, about nothing |
| The ruling on a deviation, or on a `BLOCKED` piece | `notice`; about the piece only when it is blocked |

Never record a sub task's status there, or a secret.

## 5. The final review: always

When every sub task is `done`, for every ticket, whatever its size. First settle the
deviations recorded so far (step 6), so that the review reads the criteria as the human
accepted them.

1. Write the diff where no diff sees it, without the ticket file, which holds reasoning.
   `<base>` is the branch recorded at the go-ahead:

   ```bash
   D="$(git rev-parse --absolute-git-dir)/kodi-review-<key>.diff"
   git diff <base>...HEAD -- ':(top)' ':(top,exclude,glob)**/<ticket file name>' > "$D"
   ```

2. Spawn a **new** `judge`, never the one of the build and never one that already
   reviewed, with these three things and nothing else: the path of the diff, the directory
   to run checks in (the ticket checkout), and the ticket's acceptance criteria, numbered,
   verbatim. No ticket key, no summary, no reasons, no task memory, no earlier verdict. Its
   value is that it has not seen the reasoning.
3. It returns MET or NOT MET per criterion, the security findings, the refactoring the
   code needs, the stubs left and other defects, and a verdict.

**`pass`** → step 6, then step 7.

**`blocking`** → take its `DEVIATION:` lines to the human first (step 6). When nothing else
was open and every one is accepted, the review is settled. Otherwise it takes a fix, which
enters as one more commit:

1. Take the next number: one more than the last `FIX-NN` that
   `kodi tickets worktree list <key>` shows as `merged`, or `FIX-01`. `add` refuses any
   other.
2. Record the findings, the whole output verbatim, before anything else:
   `kodi task-memory <key> add --as session --type notice --about FIX-01 -f <file>`.
3. `kodi tickets worktree add <key> FIX-01 --yes`, and spawn an `engineer` with
   `Piece of work: FIX-01` and the criteria that are not met. It reads the findings in
   task memory. Its doubts go through step 4.
4. On `READY <commit>`, merge that commit as it was handed back: the next review judges it.
   There is no sub task status to write. `has nothing to merge` → remove its worktree; the
   round still counts.
5. Review again from the start of this step: a new diff and another new `judge`.

**Two rounds at most.** A round is one fix and the review after it. Count the findings you
recorded: the `notice` entries of `session` about a `FIX-NN` that hold `VERDICT: blocking`,
after the last `decision` of `session` that is not about a sub task. What the human said on a
`BLOCKED` fix is a `notice` about it too, and is no round. When there are two rounds and the
review still blocks, the human decides. Show what still fails, with the output and your
diagnosis:

- `Fix another way`: ask how; it opens two more rounds.
- `Accept as is`: write each thing accepted beside its criterion (step 6), and go on to
  step 7 with no other review. **Not offered while a security finding is open.**
- `Stop`: the ticket stays where it is. Go to step 8.

Record the ruling as a `decision` about the last `FIX-NN`, before you act on it.

**A security finding blocks** a sub task and the ticket like any unmet criterion. It is
fixed in this ticket: never deferred, never accepted as is.

**Never the full gate.** `kodi gate --full` is not run here: not by you, not by `engineer`,
not by `judge`. It can take hours. The checks the acceptance criteria name stand in for it:
regression tests, linter, leak checks, the project's other gates. They run through
`kodi gate --scoped`, one at a time in the repository.

## 6. Deviations, and what goes into the ticket

**Every `DEVIATION:` line**, an `engineer`'s or a `judge`'s, goes to the human before the
close, one question each: the criterion verbatim, what was built, the evidence. Ask the
ones of the sub tasks once all are merged, before the final review, and the ones of a final
review when it returns. They are also in task memory, in entries with a `DEVIATION:` line.

- **Accepted** → write it beside its criterion in the ticket; it also goes into the PR's
  Notes.
- **Rejected** → it is built as worded. Before the final review: take the next `FIX-NN`,
  record `kodi task-memory <key> add --as session --type decision --about FIX-01 "Build as worded: #14"`,
  and build it as the fixes of step 5; this is not a round. After a final review: it is one
  more of the findings of that round.

Record each ruling as a `notice`, so it is not asked twice.

**Write into the ticket** with `kodi tickets amend`, never by editing the file. The draft
is the ticket as it is, with your change:

```bash
G="$(git rev-parse --absolute-git-dir)"
kodi tickets get <key> --json | node -e '
const t = JSON.parse(require("fs").readFileSync(0, "utf8"));
const f = t.frontMatter;
t.sections.subTasks = t.subTasks.map(({ id, subTask, dependsOn, notes }) => ({ id, subTask, dependsOn, notes }));
console.log(JSON.stringify({ name: t.name, derived_from: f.derived_from, related_adrs: f.related_adrs,
  depends_on: f.depends_on, skeleton: t.skeleton, sections: t.sections }, null, 2));
' > "$G/kodi-draft-<key>.json"
# edit the draft, then:
kodi tickets amend <key> -f "$G/kodi-draft-<key>.json" --yes
git commit -m "<key>: <what changed>" -- <ticket file>
```

- **Beside a criterion** means in the same criterion, after its text, which stays as it
  is: `<criterion> (Accepted by the human: <what was built instead>)`. What was accepted is
  a defect and no criterion? Put it beside the closest criterion of that piece: the final
  `judge` reads only the criteria.
- **Commit the ticket file each time its content changes**, before the next worktree is
  cut: a worktree holds only what is committed. A change of status alone waits for the
  hand-off.
- Each sub task keeps its status.
- **An old ticket with no sub task** cannot be edited without one. Wait until `WHOLE` is
  merged, then give the draft one, `{"id": "ST-01", "subTask": "Build the whole ticket", "dependsOn": []}`,
  and run `kodi tickets subtask set <key> ST-01 done --yes` right after the amend.

## 7. Close

The ticket moves to `To review` only when **every sub task is `done` and every
acceptance criterion is MET**, or its deviation was accepted by the human. In an old ticket,
a sub task `promoted to TASK-NNNN` counts as done. Anything else: do not hand it off, go to
step 8.

1. **Write into the ticket what must stay.** Task memory is deleted when the ticket moves
   to `Done`. Read it whole with `kodi task-memory <key> list`, and add to the Technical
   Notes, as step 6 says: the human's rulings, and the decisions and contracts that later
   work relies on. Short, each on its own.
2. **Nothing is left over.** `kodi tickets worktree list <key>` shows only `merged`, with
   `-` for the branch and the path. Anything more: step 9 says what to do with it.
3. **Hand it off.**

   - **Azure.** Push the branch, then open the PR. It hands the ticket off itself.

     ```bash
     git push -u origin slice/<key>
     kodi pr create --source slice/<key> <template fields> --yes
     ```

   - **Local board.** No PR: `kodi tickets hand-off <key> --yes`.
   - **A ticket sent back** is already in `To review`, and on Azure pushing the branch
     updates the PR it already has.

4. Commit the ticket file, which now holds the statuses or the PR, and on Azure push again.

Never push a `subtask/…` branch.

## 8. Report and the Done question

To the human:

- the outcome per criterion, and the last result of each check;
- every deviation and the ruling on it;
- **what the `judge` decided without them:** its answers and decisions, from
  `kodi task-memory <key> list --author judge --type answer --type decision`;
- what was stopped or is still open, where its worktree is, and that
  `/kodi-build <key>` resumes it;
- the PR link.

**A build that did not reach `To review` ends here**, with no Done question.

`Done` is the human's, by answering the ticket's approval question. Ask it after the
report, never skipped, once the human has what they need to sign off (on Azure, usually
after the PR is merged):

```
header:   <key>
question: [kodi-approval] done <key>
          Title: <name>
          Status: To review
          Open questions: <n>
          Path: <path of the ticket file from the project root>
options:  Approve | Change it | Not now (Recommended)
```

- **`Approve`** → run `kodi tickets set-status <key> Done --yes` yourself. The human
  types no command. It also deletes the ticket's task memory.
- **`Change it`** → ask what to change. Add it as a sub task, the human's words
  verbatim: `kodi tickets subtask add <key> "<note>" --yes`, commit the ticket file, and
  record `kodi task-memory <key> add --as session --type decision "Sent back: <note>"`.
  The ticket stays in `To review`; resume this command from that sub task (step 9).
- **`Not now`** → stop. The ticket stays in `To review`.
- **The CLI refuses** (no recorded answer, expired, or the ticket file changed since the
  answer) → ask the question again. Unset git identity → have the human set it with
  `git config`, then run the command again.

Recommend no other command. When something worth doing was left out of this ticket —
a wider refactor, an issue in code the ticket did not touch — list it and suggest
gathering those follow-ups in one HLD in `draft` (`/kodi-plan`). Every piece of work
goes through an HLD.

## 9. Resume

For a ticket already started: after a `/clear`, a crash, a `Stop`, or `Change it` on its
Done question. Nothing finished is built again.

1. **Read where it stands**, in the ticket checkout (`git worktree list` shows where
   `slice/<key>` is) or, when the branch is checked out nowhere, here:

   ```bash
   kodi tickets get <key>
   kodi tickets worktree list <key>
   kodi task-memory <key> list
   ```

   A worktree is `open` (ready to work in), `unprepared` (its preparation did not finish),
   `detached` (a branch whose folder is gone) or `merged` (on the ticket branch).
2. **Ask for the go-ahead** as in step 1, with what is finished, what was under way and
   what is left in the summary.
3. **Go to the branch.** `In progress` → `kodi tickets start <key> --yes` again, with
   `--worktree` when it has its own worktree: it reuses the branch. `To review` → do not
   run `start`, the ticket is not moved: only go to its `slice/<key>` branch or worktree.
4. **Take up each sub task:**

   | Ticket | `worktree list` | Do |
   |---|---|---|
   | `done` | nothing, or `merged` | Nothing: it is not built again |
   | not `done` | `merged` | Set it `done` |
   | `in progress` | `open`, `unprepared` or `detached` | `worktree add` again: it reuses the work that is there. A new `engineer` with `Takes over: yes` |
   | `in progress` | nothing | `worktree add`, and a new `engineer`: it starts again |
   | `todo` | anything else | Starts when it is ready, with `worktree add` as usual |

   The slots still hold: when more are `in progress` than there are slots, the rest wait.
   `WHOLE` is taken up the same way; once it is `merged`, an `ST-01` that reads
   `Build the whole ticket` is set `done`.
5. **Leftovers.** A piece that is `merged` or `done` and still shows a branch or a path:
   `kodi tickets worktree remove <key> <ref> --yes`. When it refuses, there is work that is
   not on the ticket branch: show the human. `--discard` loses it for good, so pass it only
   when they say so.
6. **What was waiting** is still in task memory:
   - an unanswered doubt → step 4;
   - a return with no `decision` after it → the new `engineer` reads it and fixes it; a
     third one → ask the human (step 4);
   - a piece whose last ruling is `Stop` → ask the human again, before anyone works on it;
   - a piece whose last ruling is `Accept as is` and is not `merged` → write it into the
     ticket if it is not there yet, and merge the commit its entry names (step 4);
   - a `FIX-NN` that is not `merged`, with its findings or a `Build as worded` and no later
     ruling → go on with that fix (step 5).
7. **Every sub task `done`** → the build stopped in the final review or after it. A new
   `judge` reviews again (step 5); the rounds already done still count, as step 5 counts them.
   When the last ruling on the review is `Stop` and it still blocks, ask the human instead of
   opening a round.

The agents are new: the `judge` and each `engineer` read task memory whole. Then go on with
the loop of step 2.

## Never

- Write the ticket's code yourself, or skip the `judge` of a sub task or the final review.
- Run the full gate.
- Merge a commit that neither the `judge` approved nor the human accepted. A `FIX-NN` is
  the one exception: the next final review judges it.
- Answer a critical doubt yourself, offer `Accept as is` while a security finding is open,
  or pass `--discard` without the human's word.
- Let an agent ask the human, spawn another agent, or write the ticket.
- Let code reference an artifact (see `engineer`); the `judge` removes or returns any it
  finds.
- Move a ticket to `To review` with a sub task open or a criterion unmet.
- Skip the Done question, answer it for the human, or move a ticket to `Done` without
  their `Approve`.
