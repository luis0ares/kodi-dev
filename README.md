# kodi

kodi turns a Claude Code session into a small, disciplined software team.

You describe what you want. kodi asks you the questions that matter, writes the plan
down, splits it into tickets, and has agents build and review each one, while you stay
the one who decides and approves. Everything it produces is a plain file in your
repository, so the work can be read, reviewed and picked up again at any time.

---

## The idea in four sentences

1. **You decide, the agents work.** Agents ask, propose, write and build. Only you
   approve a plan or close a ticket.
2. **Nothing gets built without a written plan.** Every change, however small, starts
   as a short high-level document. Everything else follows from it.
3. **Every step leaves a file behind.** Plans, decisions and tickets live in your repo,
   so a session can stop, be cleared, and carry on exactly where it was.
4. **One tool touches the outside world.** The `kodi` CLI is the only thing that changes
   your ticket board or opens a pull request, and it does nothing remote until you
   confirm.

---

## Getting started

kodi needs [Claude Code](https://claude.com/claude-code) and Node.js.

```bash
npm install -g kodi-dev     # or run any command through npx kodi-dev …
cd your-project
kodi init
```

`kodi init` asks a few questions (where your board is, where the documents go) and
installs what kodi needs into the project: its commands, its agents, its hooks and a
config file at `.claude/kodi-dev.yaml`. You can run it again at any time. That's also
how you change your answers or pick up the agents of a newer kodi. Anything of your own
in `.claude/` is left alone.

Then open the project in Claude Code and start with:

```text
/kodi-discover
```

It learns what the project is, or what you want it to be, and writes down the
foundations every later plan builds on.

---

## How a piece of work goes

A feature goes through the same few steps every time. Each step is a command you run
yourself. Nothing moves on by itself.

```text
 idea ──▶ plan ──▶ details ──▶ tickets ──▶ build & review ──▶ pull request
          (HLD)   (PRD, FDD,                (engineer +
                     ADR)                     reviewer)
            ▲         ▲            ▲                                ▲
        you approve  you approve  you approve                  you mark it done
```

In a session it looks like this:

```text
/kodi-plan I want to rate-limit the public API   # questions, then a high-level plan
/kodi-clarify HLD-0002                            # settle anything still open
   you answer Approve to the plan's approval question
/kodi-plan HLD-0002                               # the detailed documents
   you answer Approve to each one's question
/kodi-tasks HLD-0002                              # tickets, shown to you as a table first
/kodi-build TASK-0001                             # built, reviewed, opened as a PR
   you review the PR and answer Approve to the ticket's Done question
```

Type `/kodi-` in Claude Code to see every command kodi installed, each with a one-line
description.

### The documents

| Document   | Answers                                                      |
| ---------- | ------------------------------------------------------------ |
| **HLD**    | What is this, at a high level, and what will follow from it? |
| **PRD**    | What gets built, for whom, and why?                          |
| **FDD**    | How exactly does it behave?                                  |
| **ADR**    | Why was this technical decision made?                        |
| **Ticket** | What's the smallest piece of work that can be checked?       |

Each document has a type that decides which sections it holds. The CLI creates every
document with the right number and skeleton, and the agents fill it in. An unanswered
question stays visible as an open question, and a document with open questions can't
be approved.

### Approving

Approval is deliberately something only a person does. When a document is ready to
approve, an approved plan needs reopening, or a ticket is ready to be marked done, the
session asks you an approval question. It is never skipped, and it always looks the
same: the ID, title, status, open questions and file path of what you're approving.

```text
[kodi-approval] approve HLD-0002
Title: Rate-limit the public API
Status: draft
Open questions: 0
Path: docs/hld/0002-rate-limit-the-public-api/hld-0002-rate-limit-the-public-api.md

  1. Approve
  2. Change it
  3. Not now (Recommended)
```

- **Approve** (or **Reopen**, when reopening a plan): the session runs the command
  itself. You type nothing.
- **Change it**: the session asks what to change, has it revised, and asks again. On a
  ticket, your note becomes a new sub task and the build picks it up.
- **Not now**: nothing changes.

Several documents are asked together, up to four at a time, and approved in order:
decisions (ADRs) first, then PRDs, then FDDs. A hook records your answer, and the CLI
refuses to approve, reopen or close anything without it. Your answer is good for one
use, for ten minutes, and only for the content you saw: if the file changes, you're
asked again. Who approved a document or a local ticket, and when, is written into it
from your git `user.name` and `user.email` (set them first; `/kodi-plan` checks) and
shown on the board.

What this protects against, stated plainly: an agent's habit of approving its own work.
It does not stop an agent with a shell that sets out to forge an approval. After
upgrading, run `kodi upgrade` in each project so its hooks are in place; until then
every approval is refused.

---

## Where things live

Everything for one plan sits in one folder:

```text
docs/hld/
└── 0001-rate-limiter/
    ├── hld-0001-rate-limiter.md
    ├── prds/
    ├── fdds/
    ├── adrs/
    └── tickets/
```

Design mock-ups made with `/kodi-design` go in a separate design folder. Both locations
are chosen at `kodi init` and kept in `.claude/kodi-dev.yaml`.

### Your ticket board

Tickets are always files in the plan's folder. What changes is where their status
lives:

- **local**: in the file itself. No external service, and everything is versioned
  with your code.
- **Azure DevOps**: on your Boards, where each ticket gets a matching work item. kodi
  uses your existing `az login` and never stores credentials.

### Seeing the work

```bash
kodi server
```

This opens a read-only page for every kodi project on your machine: the tickets by
status, the documents of each plan as a tree, and the design gallery. It updates as the
work moves.

---

## Checks

kodi never runs your whole test suite as part of the flow, because it can take far too
long. Instead, each ticket names the specific checks that prove it works, and those run
only against what changed. You tell kodi which checks exist in a `kodi-gate` block in
your project's `CLAUDE.md` (`/kodi-discover` writes one for you):

````markdown
```kodi-gate
full: make ci
scoped:
  - name: backend
    paths: ['backend/**/*.py']
    cwd: backend
    run: uv run ruff check {files} && uv run pytest -q {tests}
format:
  - paths: ['backend/**/*.py']
    cwd: backend
    run: uv run ruff format {files}
```
````

`kodi gate` runs the scoped checks for your changes. `kodi gate --full` is there for you
to run by hand.

---

## Keeping kodi up to date

kodi checks for a new version about once a day and updates itself. Set
`KODI_NO_AUTO_UPDATE=1` to turn that off.

To bring a project's agents and commands up to the version you have installed, run:

```bash
kodi upgrade
```

What changed in each release, and how to move from an older layout, is in
[CHANGELOG.md](CHANGELOG.md).

---

## The CLI

The commands you'll use most are covered above. The CLI documents itself, and its help
always matches the version you have installed:

```bash
kodi --help
kodi <command> --help        # e.g. kodi tickets --help
```

Anything that would change your board or a pull request only shows what it would do,
until you add `--yes`.

---

## Building from source

```bash
make install     # build and install the kodi binary from this clone
```

See the `Makefile` for the other targets.
