# kodi

kodi turns a Claude Code session into a small, disciplined software team: it plans the work with you, writes the plan down, then has agents build and review it.

## What is kodi?

kodi is a command-line tool that adds a way of working to
[Claude Code](https://claude.com/claude-code). You describe what you want in your own
words. kodi looks at what your project already has, asks you the questions that matter,
writes a plan, splits it into tickets, and has agents build each ticket, several at a time
where the work allows, while another one judges what they built.

Coding agents are fast, but left alone they guess what you meant, forget what was decided
last week, and call their own work finished. kodi fixes that by putting the thinking
before the code and writing it down. Plans, decisions and tickets are plain Markdown
files in your repository, so you can close a session, come back days later and carry on
where you stopped, and anyone on the team can read why something was built the way it was.

You stay in charge throughout. Agents ask, propose, write and build. You approve every
plan, and you decide when a ticket is done. kodi works on a new project or on one that
already has years of code, and it keeps tickets in your repository or on Azure DevOps
Boards.

## Install and use

You need Claude Code and Node.js 24 or newer.

```bash
npm install -g kodi-dev
cd your-project
kodi init
```

`kodi init` asks where your ticket board is and where documents should go, then sets the
project up. Open the project in Claude Code and run your first command:

```text
/kodi-discover
```

### How the pieces fit together

- **The `/kodi-…` commands** are what you type in Claude Code. Each one runs one step of
  the work and then stops, so nothing moves on without you.
- **The agents** do the work inside a step: one investigates the code, one writes the
  documents, several build, and one judges what they built.
- **The `kodi` CLI** does the bookkeeping. It creates and checks the documents, updates
  the ticket board and opens pull requests. The agents call it for you.
- **Your repository** holds the results: the plans, the decisions and the tickets.

### From discovery to build

![The kodi flow in six steps. 1, Discover: learn the project, once; you approve. 2, Plan: write the plan documents; you approve. 3, Clarify: settle open questions, only if needed. 4, Tasks: split the plan into tickets; you approve. 5, Build: agents write and review the code. 6, Done: you close the ticket.](https://raw.githubusercontent.com/luis0ares/kodi-dev/master/docs/images/flow.png)

1. **Discover**, once per project. `/kodi-discover` learns what the project is, or what
   you want it to be, and writes down its foundations.
2. **Plan.** `/kodi-plan I want to rate-limit the public API` studies your code, asks you
   questions and writes a high-level plan with an ID, such as `HLD-0002`. Once you approve
   it, `/kodi-plan HLD-0002` writes the detailed documents, which you approve too.
3. **Clarify**, when something is still open. `/kodi-clarify HLD-0002` asks you what is
   missing. A document with open questions can't be approved.
4. **Tasks.** `/kodi-tasks HLD-0002` turns the approved plan into tickets. You see them in
   a table before any is created.
5. **Build.** `/kodi-build TASK-0001` has an engineer agent write the code and tests of
   each sub task, several at the same time when they don't depend on each other. A judge
   agent checks each one before it joins the ticket's branch, and a new judge reviews the
   whole ticket at the end. On Azure DevOps it also opens a pull request.
6. **Done.** You look at the result and approve the ticket, or say what to change.

To follow the work in your browser, run `kodi server`: it shows the tickets and documents
of every kodi project on your machine.

### While a ticket is being built

Once you pick `Start`, you can leave the build running. Each engineer works in a folder of
its own (a git worktree), so the engineers don't get in each other's way. What they decide
and ask is kept in the ticket's **task memory**, on your machine only.

The judge answers the small questions. You are asked only when it matters: a question that
would change what you approved or that carries a risk, work the judge sent back three times,
something that blocks the build, or a result that differs from what the ticket says.

If the session closes or crashes, run `/kodi-build` on the same ticket again: it goes on
from where it stopped.

Three optional settings in `.claude/kodi-dev.yaml` fit the build to your project:

```yaml
engineers: 2 # how many engineers work at once; 3 when not set
worktreeLinks: # files or folders each new worktree shares with your checkout; .env when not set
  - .env
  - config/local.json
worktreeCommands: # commands that make a new worktree ready; none when not set
  - npm ci
```

Fewer engineers use fewer tokens at a time. With `engineers: 1`, sub tasks are built one by
one. kodi installs nothing by itself in a new worktree, so if your project needs its
dependencies installed to run its tests, say how in `worktreeCommands`.

### Approving

When something needs your approval, the session asks you a question like this one:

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

You only pick an answer, and the session does the rest. The CLI refuses to approve a
document or close a ticket without that answer. This guards against an agent's habit of
approving its own work. It does not stop an agent with a shell that sets out to forge an
approval.

### Changing what you already approved

An approved PRD, ADR or FDD is not rewritten. When a new plan changes one, `/kodi-plan`
asks what you want to do with it:

| Your choice   | What happens                                             | It becomes   |
| ------------- | -------------------------------------------------------- | ------------ |
| **Correct**   | a short new document corrects it, and both stay in force | `amended`    |
| **Replace**   | a new document takes its place                           | `superseded` |
| **Deprecate** | it stopped being true, and nothing takes its place       | `deprecated` |

Nothing changes until you answer an approval question, and the question shows everything
your answer does. Here a new document replaces an old one, and a correction of the old one
goes with it:

```text
[kodi-approval] approve ADR-0011
Title: One queue per service
Status: review
Open questions: 0
Path: docs/hld/0004-queues/adrs/adr-0011-one-queue-per-service.md
Replaces: ADR-0007
Corrections taken along: ADR-0008
```

The old files stay in your repository, with links to what replaced or corrected them, and
with the reason when you deprecated them. The commands behind this are `kodi spec amend`,
`kodi spec supersede` and `kodi spec deprecate`. `kodi tickets amend` is something else: it
edits a ticket.

### The documents a plan creates

Every plan starts with an **HLD** (high-level design), which says what the work is and
lists the documents it needs. After you approve it, those are created from it: **PRDs**
say what gets built and why, **ADRs** record technical decisions, and **FDDs** describe
exact behavior where a PRD needs more detail. The CLI creates each file from a template
with its own number, an agent fills it in from your words, your answers and what it found
in the code, and you approve it. The **tickets** come last, from the approved documents.

### Where the documents live

Each plan has one folder, with everything that came from it inside:

```text
docs/hld/
└── 0002-rate-limit-the-public-api/
    ├── hld-0002-rate-limit-the-public-api.md
    ├── prds/
    ├── fdds/
    ├── adrs/
    └── tickets/
```

You choose the folders during `kodi init`. To change them later, run `kodi init` again or
edit `.claude/kodi-dev.yaml`:

```yaml
paths:
  hld: docs/hld # plans and everything that comes from them
  design: docs/artifacts # mock-ups from the optional /kodi-design command
```

Changing a folder doesn't move the documents you already have, so move those yourself.

## Keeping kodi up to date

The CLI keeps itself current. Once a day, when you run any `kodi` command, it checks npm
for a new version and installs it. The new version is used from the next command on.

| To do this                                    | Use                              |
| --------------------------------------------- | -------------------------------- |
| Update the CLI now                            | `kodi update`                    |
| Update the CLI and this project's kodi files  | `kodi upgrade`                   |
| Turn the daily update off                     | set `KODI_NO_AUTO_UPDATE=1`      |
| Update by hand, if the automatic update can't | `npm install -g kodi-dev@latest` |

The daily update covers only the CLI. The commands and agents installed in a project
change when you run `kodi upgrade` there, so run it after a new release. The
[changelog](CHANGELOG.md) says what changed in each one.

`kodi upgrade` also brings the statuses and links of your PRDs, ADRs and FDDs to the
current format. It changes only the fields at the top of each file, never the text, and
lists every file it changed. Review them with `git diff` and commit them.

## Good to know

- **Help:** `kodi --help` and `kodi <command> --help` always match your installed version.
- **Remote changes:** a CLI command that would change your board or a pull request only
  shows what it would do, until `--yes` is added.
- **Checks:** each ticket names the checks that prove it works, and `kodi gate` runs the
  ones that match the files you changed. They are defined in a `kodi-gate` block in your
  project's `CLAUDE.md`, which `/kodi-discover` writes for you.
- **Azure DevOps:** kodi uses your existing `az login` and never stores credentials.
- **Building from source:** clone the repository and run `make install`.
