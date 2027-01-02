---
name: kodi-cli
description: >-
  How to drive the kodi CLI to create and manage every kodi artifact: HLDs, PRDs, FDDs,
  ADRs, tickets with their sub tasks, and pull requests, across the active provider
  (local / Azure DevOps). Use this whenever you need to create, fill, link, lint or
  change the status of an HLD, PRD, FDD or ADR; to create, list, update or transition a
  ticket or a sub task; to cut, merge or remove the worktree of a sub task; to record or
  read task memory; to check whether an HLD is ready for tickets; or to open, edit, list
  or abandon a pull request. kodi is the sanctioned path: the CLI creates every
  artifact file, and raw `az repos pr` and `az boards` are denied.
---

# kodi CLI

This file is an index. It holds the rules that always apply and says which reference to
read for the task at hand. **Read one reference when you need it; never read them all.**

## Rules that always apply

- **The CLI creates the file; you fill it.** Never create an artifact file with `Write`,
  never pick its number, never name it. `kodi spec new` and `kodi tickets create` do that.
- **Never edit front matter.** The YAML block at the top of an artifact belongs to the
  CLI. Every change to it (status, links, counts) is a `kodi` command.
- **Never add, remove, rename or reorder a section.** The CLI scaffolds the skeleton for
  the artifact's type and `kodi spec lint` rejects any other shape.
- **Skeleton first.** Write the one-line Skeleton entry of every section before
  expanding any section. Then fill sections with bullets and tables, not paragraphs.
- **Unknown is an open question, not a guess.** Add a row to Open Questions. An
  artifact with open questions cannot leave `draft`.
- **Only a human approves, by answering the approval question.** You may move an
  artifact from `draft` to `review`. Approving an HLD, PRD, FDD or ADR, deprecating a PRD,
  FDD or ADR, reopening an HLD and moving a ticket to `Done` happen only after the human
  picks the approving option of the approval question (below); then you run the command
  yourself. Never skip the question, never answer it, never run the command without it.
- **In force means `approved` or `amended`.** An `amended` document is read together with
  the documents in force in its `amended_by`; where they differ, the correction holds.
- **What a PRD, FDD or ADR in force says is never rewritten.** You may propose to correct
  it (`kodi spec amend`), replace it (`kodi spec supersede`) or deprecate it
  (`kodi spec deprecate`); none takes effect without the human's answer.
- **`kodi spec amend` is not `kodi tickets amend`.** The first names a document that
  corrects another; the second edits the content of a ticket.
- **Remote mutations are dry-run by default.** A create, update or delete against a
  remote provider prints the provider command and does nothing until you add `--yes`.
- **Go through `kodi`.** Raw `az repos pr` and `az boards` are denied by the project
  permissions.
- **`--json`** is available on most commands when you need machine-readable output.

## The approval question

Before every human-only step, ask it with `AskUserQuestion`, after the sections the
command already shows. Its answer is the only approval the CLI accepts: a hook records
the human's approving answer, and the command is refused without it.

```
header:   <ID>
question: [kodi-approval] <action> <ID>
          Title: <name>
          Status: <status>
          Open questions: <n>
          Path: <path from the project root>
          <the lines below that apply>
options:  (single choice, exactly these labels)
```

A question about a PRD, FDD or ADR also shows what the answer does to other documents. Run
`kodi spec get <ID>` right before asking, and add one line for each thing it prints, in
this order:

| Line | When | From `kodi spec get` |
|---|---|---|
| `Replaces: <ID>, <ID>` | `approve` of a document that replaces others | `replaces` |
| `Corrects: <ID>` | `approve` of a document that corrects another | `corrects` |
| `Reason: <text>` | Every `deprecate`, and no other action | The reason agreed with the human: one line, 300 characters at most |
| `Corrections taken along: <ID>, <ID>` | `approve` of a replacement, or `deprecate`, when corrections leave force with the document | `takes along` |

IDs go in order of number, separated by a comma and a space. Leave out a line that does
not apply. Above the question, tell the human the name of each of those documents and what
happens to it.

| Step | `<action>` | `<ID>` | Options | On the approving answer, run |
|---|---|---|---|---|
| Approve a document | `approve` | HLD, PRD, FDD or ADR | `Approve`, `Change it`, `Not now (Recommended)` | `kodi spec set-status <ID> approved` |
| Deprecate a document | `deprecate` | PRD, FDD or ADR | `Approve`, `Change it`, `Not now (Recommended)` | `kodi spec deprecate <ID> --reason "<text>"`, with the text of the `Reason` line |
| Reopen an HLD | `reopen` | HLD | `Reopen`, `Not now` | `kodi spec set-status <HLD-ID> draft` |
| Move a ticket to Done | `done` | the ticket key | `Approve`, `Change it`, `Not now (Recommended)` | `kodi tickets set-status <key> Done --yes` |

A replacement that takes corrections along:

```
header:   ADR-0011
question: [kodi-approval] approve ADR-0011
          Title: One queue per service
          Status: review
          Open questions: 0
          Path: docs/hld/0004-queues/adrs/adr-0011-one-queue-per-service.md
          Replaces: ADR-0007
          Corrections taken along: ADR-0008, ADR-0009
options:  Approve | Change it | Not now (Recommended)
```

A correction:

```
header:   PRD-0009
question: [kodi-approval] approve PRD-0009
          Title: Opt-in by phone
          Status: review
          Open questions: 0
          Path: docs/hld/0004-queues/prds/prd-0009-opt-in-by-phone.md
          Corrects: PRD-0003
options:  Approve | Change it | Not now (Recommended)
```

A deprecation:

```
header:   ADR-0007
question: [kodi-approval] deprecate ADR-0007
          Title: Use the existing job queue
          Status: amended
          Open questions: 0
          Path: docs/hld/0001-jobs/adrs/adr-0007-use-the-existing-job-queue.md
          Reason: The project no longer runs background jobs
          Corrections taken along: ADR-0008
options:  Approve | Change it | Not now (Recommended)
```

- **One question per artifact or ticket.** One call holds up to 4; more take further
  calls. Approve several documents in dependency order: ADRs, then PRDs, then FDDs.
- **The first line is exact.** `[kodi-approval]`, the action, the ID, nothing else; the
  four summary lines follow, then the lines that apply. A question in another format, or
  one that leaves out or gets wrong what the answer does to other documents, is refused
  before it is shown: correct it as the refusal says and ask it.
- **Never fill in an answer.** A question that arrives answered is refused. Never write
  into kodi's approval store either; only the hook writes it.
- **`Approve`** (or `Reopen` on a reopen question): run the command at once, yourself.
  The human types no command. The approval is single-use and expires 10 minutes after
  the answer. It covers what the question showed: a change after the answer to the file, to
  what is replaced, corrected or taken along, or to the reason voids it.
- **`Change it`:** ask what to change, have it revised, and ask the question again.
- **`Not now`:** stop. The status stays as it is and nothing is approved.
- **The command refuses** (no recorded answer, expired, or something it covers changed):
  ask the question again, with what is true now. A refusal that says the approval hook recorded nothing means the hook
  is not wired: tell the human to run `kodi upgrade`. When git `user.name` or
  `user.email` is unset, ask the human to set them with `git config`, then run the
  command again within the 10 minutes.
- **What it protects against:** an agent's habit of approving its own work. It does not
  stop an agent with a shell set on forging an approval.

## Which reference to read

All paths are relative to this skill's folder.

| You are about to | Read |
|---|---|
| Find where an artifact lives, resolve an ID, or understand the front matter | `references/layout-and-ids.md` |
| Change a status, check what blocks the next step, or resolve open questions | `references/lifecycle.md` |
| Create or fill an HLD, or check whether one is ready for tickets | `references/hld.md` |
| Create or fill a PRD, or choose its type | `references/prd.md` |
| Create or fill an FDD, or decide whether a PRD topic needs one | `references/fdd.md` |
| Create or fill an ADR | `references/adr.md` |
| Correct, replace or deprecate a PRD, FDD or ADR | `references/lifecycle.md` |
| Create, start, update or hand off a ticket, or work with sub tasks and their worktrees | `references/tickets.md` |
| Record or read what the agents of one build share | `references/task-memory.md` |
| Run the project's checks | `references/gate.md` |
| Open, edit, list or abandon a pull request | `references/pull-requests.md` |
| List or open a design artifact | `references/design-artifacts.md` |

## The chain in one table

| Artifact | Comes from | Created when |
|---|---|---|
| HLD | The user story | `/kodi-plan` starts |
| PRD | An approved HLD, or a parent PRD | The HLD is `approved` |
| ADR | An HLD, PRD or FDD | The HLD is `approved` and a decision is forced |
| FDD | A PRD | The PRD is in force and a topic of it needs more detail than a PRD holds |
| Ticket | PRDs and FDDs | The HLD is `approved` and everything derived from it is in force, with no open questions |

Every piece of work goes through an HLD, however small.
