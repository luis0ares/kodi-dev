# Task memory — `kodi task-memory`

What the agents that build one ticket share while they build it: decisions, contracts,
doubts and their answers, returns and rulings. One file per ticket, in the repository's
local git directory: every worktree reads the same one, and no commit or push carries it.

It is a shared context, not a message bus: **nobody is notified of an entry**. The session
wakes the agent that has something to read.

## Record

```bash
kodi task-memory TASK-0012 add --as engineer:ST-02 --type contract --about ST-02 "POST /opt-in takes {channel}"
kodi task-memory TASK-0012 add --as engineer:ST-02 --type doubt --about ST-02 "Is the channel name case-sensitive?"
kodi task-memory TASK-0012 add --as judge --type answer --answers 7 "No: it is stored in lower case"
kodi task-memory TASK-0012 add --as judge --type notice --about ST-02 -f return.md
kodi task-memory TASK-0012 escalate 7 --as judge
```

`add` prints `#<number> recorded`. It writes at once: there is no `--yes`.

| Option | Use |
|---|---|
| `--as` | Who records: `session`, `judge` or `engineer:<ref>`, such as `engineer:ST-02` |
| `--type` | `decision`, `contract`, `doubt`, `answer` or `notice` |
| `--about` | The piece of work it concerns: `ST-NN`, `FIX-NN` or `WHOLE` |
| `-f` | The text comes from a file. Use it for anything long or with quotes in it |
| `--answers` | The doubt an `answer` answers; always given with one |
| `--replaces` | The `contract` or `decision` this one takes the place of |
| `--critical` | On a `doubt`: only the human's ruling answers it, recorded by `session` |

- An entry is never edited or deleted: a change is a new entry. A second answer to the same
  doubt is accepted, and the last one holds.
- `escalate` makes a recorded doubt critical, for good. One the `judge` had already answered
  waits again, until `session` records the human's ruling.
- Never record a secret, or the status of a sub task.

## Read

```bash
kodi task-memory TASK-0012 list                              # everything, in order
kodi task-memory TASK-0012 list --new --as engineer:ST-02    # what came since that author last read this way
kodi task-memory TASK-0012 list --unanswered                 # doubts that wait for an answer
kodi task-memory TASK-0012 list --unanswered --critical      # the ones only the human answers
kodi task-memory TASK-0012 list --type contract --json
```

- Filters given together all apply: `--type` and `--author` (both repeatable), `--about`,
  `--unanswered`, `--critical`.
- Use `--new` without other filters: what a filter hides stays new, and what came after it
  is shown again. An agent that takes over from another reads the whole list, without
  `--new`.
- With nothing to show it prints `no entries`.

## When it goes

Moving the ticket to `Done` with `kodi tickets set-status` deletes its memory, and
`kodi tickets start` deletes the memory of every ticket already `Done`. What must stay is
written into the ticket before the hand-off. The final review never reads it.
