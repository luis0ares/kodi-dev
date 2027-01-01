---
name: kodi-build
description: >-
  Build one board ticket: ask every question about it and end on a Start or Change it
  summary, start it with kodi, then orchestrate sub-agents: one engineer develops the
  ticket through its sub tasks, a second engineer takes a sub task that can run in
  parallel, and a reviewer always runs at the end to confirm every acceptance criterion
  (regression tests first), security, linters and the refactoring the ticket's code
  needs. Bring every deviation to the human and close with a PR that hands the ticket
  off. Use whenever the user runs /kodi-build <ticket>, or says "start ticket 14",
  "build this ticket", "begin the next slice", "pick up the next ready ticket", "kick
  off the build".
---

# /kodi-build [ticket] — build one ticket

You are the **orchestrator**. You talk to the human, run `kodi` and git, and spawn
sub-agents. You do not write the ticket's code yourself: `engineer` does. `reviewer`
always runs after it. Read the `kodi-cli` skill (`references/tickets.md`) before the
first CLI call.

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
- **A ticket sent back.** A ticket in `To review` with a sub task still `todo` came back
  from `Change it` on its Done question; that sub task holds the human's note. It stays
  in `To review`: do not run `kodi tickets start`. Use its existing `slice/<key>` branch
  or worktree, build the open sub tasks from step 2, review, and close as in step 6 (on Azure,
  pushing the branch updates the PR it already has).
- **Complement.** Detail the ticket lacks. When it contradicts the ticket, the
  complement wins; tell the human where the two differ before you start.
- **Branch or worktree.** A branch switches this checkout; a worktree gets its own
  directory at `.claude/worktrees/slice-<key>` and leaves this checkout alone. A
  worktree has no `.env`: symlink it (`ln -s ../../../.env <worktree>/.env`).

Then read what the build will owe, before anything moves:

```bash
kodi spec context <key>      # the ticket plus what its derived_from and related_adrs point to
```

**The go-ahead** is the last question, options `Start` and `Change it`, with this
summary in the `preview` of `Start`:

- the ticket: key, name, status, its acceptance criteria and its sub tasks, each with
  what it depends on;
- which sub tasks you plan to run in parallel, if any: none depends on another, and they
  touch different files;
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

## 2. Build: spawn `engineer`

One `engineer` develops the ticket, sub task by sub task, each after the ones it
depends on. Brief:

```
Ticket: <key>
Sub tasks to build: <ST ids, or "all">
Complement (verbatim): <text, or none>
Context: the output of `kodi spec context <key>`
Working directory: <checkout or worktree path>
Commit: yes | no (the orchestrator commits)
```

**Parallel sub tasks.** They come from the dependencies:

```bash
kodi tickets subtask list-ready <key>          # the ones that can start, then what the others wait on
```

When it prints two or more that touch different files, spawn a second `engineer`, in the
same message as the first, each with its own `Sub tasks to build`. Then:

- name in each brief the files that engineer owns; two engineers never edit the same
  file;
- set `Commit: no` for all of them, and commit yourself when they return;
- when in doubt whether two sub tasks touch the same files, run them in sequence.

**Keep the board true.** You are the only one that writes sub task status:

```bash
kodi tickets subtask set <key> ST-02 "in progress" --yes
kodi tickets subtask set <key> ST-02 done --yes
```

`in progress` is refused while a sub task it depends on is not `done`. Nothing is split or
turned into a ticket during the build: a sub task that turns out bigger than planned is
still built here, and you tell the human.

## 3. Review: always

When every sub task is `done`, spawn `reviewer`. Always, for every ticket.

1. Write the diff where no diff sees it:

   ```bash
   D="$(git rev-parse --absolute-git-dir)/kodi-review-<key>.diff"
   git diff <base>...HEAD > "$D"
   ```

2. Spawn `reviewer` with the diff path, the working directory, and the ticket's
   acceptance criteria, numbered, verbatim. Nothing else: no summary of what was built,
   no reasons, no conversation. Its value is that it has not seen the reasoning.
3. **A `blocking` verdict goes back to `engineer`**, with the reviewer's output verbatim.
   The engineer fixes; you review again with a fresh diff. Two rounds at most. A ticket
   still blocking after two comes to the human with the failing output and your
   diagnosis.
4. The reviewer may have removed comments that referenced artifacts. Commit that as its
   own commit.

A security finding blocks like any unmet criterion. It is fixed in this ticket, not
deferred.

## 4. Never the full gate

`kodi gate --full` is never run here: not by you, not by `engineer`, not by `reviewer`.
It can take hours. The ticket's acceptance criteria name the checks that stand in for
it — regression tests, linter, leak checks, the project's other gates — and they run
through `kodi gate --scoped`.

## 5. Deviations

Every `DEVIATION:` line — the engineer's or the reviewer's — goes to the human before
the close, one question each: the criterion verbatim, what was built, the evidence. An
accepted one goes into the PR's Notes. A rejected one is built as worded.

## 6. Close

The ticket moves to `To review` only when **every sub task is `done` and every
acceptance criterion is MET**.

- **Azure.** Push the branch, then open the PR. It hands the ticket off itself.

  ```bash
  git push -u origin slice/<key>
  kodi pr create --source slice/<key> <template fields> --yes
  ```

- **Local board.** No PR: `kodi tickets hand-off <key> --yes`.

## 7. Report and the Done question

To the human: the per-criterion outcome, every deviation and the ruling on it, the last
check result, the PR link.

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
  types no command.
- **`Change it`** → ask what to change. Add it as a sub task, the human's words
  verbatim: `kodi tickets subtask add <key> "<note>" --yes`. The ticket stays in
  `To review`; resume this command from that sub task (step 1, "A ticket sent back").
- **`Not now`** → stop. The ticket stays in `To review`.
- **The CLI refuses** (no recorded answer, expired, or the ticket file changed since the
  answer) → ask the question again. Unset git identity → have the human set it with
  `git config`, then run the command again.

Recommend no other command. When something worth doing was left out of this ticket —
a wider refactor, an issue in code the ticket did not touch — list it and suggest
gathering those follow-ups in one HLD in `draft` (`/kodi-plan`). Every piece of work
goes through an HLD.

## Never

- Write the ticket's code yourself, or skip the reviewer.
- Run the full gate.
- Let code reference an artifact (see `engineer`); the reviewer removes any it finds.
- Move a ticket to `To review` with a sub task open or a criterion unmet.
- Skip the Done question, answer it for the human, or move a ticket to `Done` without
  their `Approve`.
