---
name: kodi-reconciliate
description: >-
  Reconcile a project's existing documentation with the kodi 2 layout: find the old
  documents (the `docs/kodi-v1/` folder a kodi upgrade left, or wherever the human says
  the project's documentation lives), send the brownfield investigator to map them
  against the code, grill the human on what to migrate, and plan the migration in waves
  of several small HLDs, each with the PRDs, FDDs and ADRs that derive from it. The
  human approves the plan, and the migration runs right after, wave by wave; at the end
  of each wave the human picks, from a checklist, which of the old documents just
  migrated may be deleted. Documents only: it never creates, migrates or touches
  tickets. Use whenever the user runs
  /kodi-reconciliate, or says "reconcile the old docs", "migrate the documentation to
  the new format", "bring the kodi-v1 artifacts into HLDs", "convert our docs to kodi
  2", "the old PRDs and ADRs are still in the old layout".
---

# /kodi-reconciliate — old documents into HLD folders, in waves

You (main-loop) talk to the human and run the `kodi` CLI. Sub-agents investigate or
write; they never interview and never create an artifact file. Read the `kodi-cli`
skill before the first CLI call.

**Laws:** ask, never assume; ADR is law; only the human approves, by answering the
approval question, and you then run the command (the `kodi-cli` skill, "The approval
question").

**What this is.** A change of format: content that already exists moves into the kodi 2
templates. It writes no new requirement and takes no new decision. A wish belongs to
`/kodi-plan`.

**What this is not.**

- **No tickets.** Old tickets are not read for content, not recreated and not migrated.
  Nothing here runs `kodi tickets`.
- **No project setup.** It writes no `CLAUDE.md` and no rule. That is `/kodi-discover`.

**The new artifacts replace the old documents, and leave no trace of them.** The point
of a reconciliation is that only the new layout remains: once a new artifact is
approved, the old documents it came from are no longer needed and can be deleted. So no new
artifact names an old document — no old path, no old document number (`PRD 0003`,
`old ADR 0007`), no old requirement id (`R-001`, `US1`), no `Migrated from`. A reference
to something that was migrated becomes the new ID (`PRD-0012`); a reference to
something left as history becomes the fact it held, or nothing. The old documents are
named in one place only: the migration table in `.claude/kodi/reconcile-plan.md`.

**Several small HLDs, never one big one.** Everything lives under an HLD, and an HLD
that holds a whole product is unreadable. The migration is cut into many HLDs, and the
HLDs into waves.

## 1. Find the old documents

Look, in this order:

| What you find | Then |
|---|---|
| `.claude/kodi/reconcile-plan.md` exists | A reconciliation was started. Go to **Resume** (below) |
| `docs/kodi-v1/` exists and holds documents (`prd/`, `plan/`, `adr/`, `security/`, `diagrams/`) | Those are the sources. Confirm with one question, naming each folder and its file count |
| `docs/kodi-v1/` is missing, or holds nothing but tickets | **Ask where the documentation lives** |

**Asking where the documentation lives.** Never guess a location and never proceed on
an empty answer. `Glob` for candidates first (`docs/**`, `doc/**`, `documentation/**`,
`wiki/**`, `adr/**`, `specs/**`, `rfcs/**`, `design/**`, `*.md` at the root), then ask
with `AskUserQuestion`, one question per call:

1. Where the project's documentation is: the candidates you found as options, each
   with its file count; `Other` lets the human type a path or several.
2. For each location they name, what it holds: requirements, architecture, decisions,
   functional specifications, something else.
3. Whether anything inside those locations is out of scope (generated files, meeting
   notes, drafts someone abandoned).

A location that does not exist, or holds no document, is said so and asked again.
`docs/kodi-v1/tickets` and any other ticket folder are never a source.

Nothing found and nothing named → stop: there is nothing to reconcile. Point the human
at `/kodi-discover`.

## 2. Spawn `discover-investigator`

One spawn, the repository root as its scope:

```
Purpose: reconciliation (documents only, no tickets)
Old documents: <each source folder or file the human confirmed>
Out of scope: <what the human excluded, or none>
```

It returns the map of the tree and, for **every old document**, what it holds, whether
the code still matches it, and where it should go: the HLD, the kind (PRD, FDD or ADR),
the **type**, the parent, or `left as history` with the reason. It closes with a
**migration proposal** and **Gaps**. Read it whole.

Ignore its list of open work from old tickets: tickets are not part of this.

## 3. Grill. One question at a time. Recommended answer first.

The questions are not optional: a plan drawn without them is the investigator's guess,
not the human's decision. `AskUserQuestion`, one question per call. Each one carries
the decision in one sentence, the investigator's row that raised it, quoted, two to
four options that say what happens concretely if picked, and the recommended one first
with the reason.

Cover, in this order. Stop a topic when the human has nothing to add.

| Topic | Ask |
|---|---|
| The cut into HLDs | Whether the HLDs the investigator proposes are the right ones: which module or feature area each covers, which to merge, which to split. Recommend one HLD per module or feature area |
| What is too big | For any HLD that would carry more than about eight derived documents, or more than one module: where to split it |
| What stays behind | For each document the investigator marks `left as history`: confirm, or migrate anyway |
| Documents the code contradicts | Per document: migrate as the code is today (the difference becomes an open question), or leave as history |
| Types | Every type the investigator was not sure of. A type decides the sections and cannot change after creation |
| Old plans and mixed documents | A plan, or a document that mixes architecture and behaviour, is never migrated one-to-one: which part feeds the HLD, which an FDD |
| Decisions | Which old decisions still stand and become ADRs; a decision the code abandoned is history |
| Gaps | Each gap the investigator could not settle |
| Order | Which HLDs matter first |

Record every answer **verbatim**. The writer receives your transcript, not a summary.

## 4. Draw the plan, in waves

A **wave** is a group of HLDs migrated together, with everything that derives from
them. Waves exist so the human reviews and approves a few documents at a time, and so
a later HLD can lean on an earlier one that is already approved.

| Rule | Why |
|---|---|
| One HLD per module or feature area; never one HLD for the whole product | A small HLD stays readable |
| At most three HLDs in a wave | What the human can review in one sitting |
| The foundation HLD (the product as a whole), when the old documents have a product vision, goes alone in wave 1 | Every other HLD refers to it |
| An HLD another one depends on goes in an earlier wave | It is approved by the time the other is written |
| Within a wave: the HLDs first, then their PRDs and ADRs, then the FDDs | A PRD needs its HLD approved; an FDD needs its PRD in force |
| Every old document appears exactly once: under one new artifact, or under `left as history` | Nothing is lost and nothing is migrated twice |

## 5. Show the plan and get it approved

Show it in the terminal, whole, before anything is created:

```
Wave 1
  HLD  module   "Product foundation"        ← docs/kodi-v1/prd/0000-product-vision.md
    PRD  product      "Product vision"      ← docs/kodi-v1/prd/0000-product-vision.md
    ADR  lightweight  "PostgreSQL"          ← docs/kodi-v1/adr/0001-postgres.md
Wave 2
  HLD  module   "Billing"                   ← docs/kodi-v1/plan/0003-billing.md (architecture)
    PRD  module       "Billing"             ← docs/kodi-v1/prd/0003-billing.md
    FDD  module       "Invoice lifecycle"   ← docs/kodi-v1/plan/0003-billing.md (behaviour)
    ADR  full         "Ledger model"        ← docs/kodi-v1/adr/0007-ledger.md
  HLD  feature  "Invoice export"            ← …
Left as history
  docs/kodi-v1/adr/0004-redis-sessions.md   the code no longer uses it
Not part of this: tickets (docs/kodi-v1/tickets is left as it is)
```

Then the totals: waves, HLDs, PRDs, FDDs, ADRs, documents left as history.

Ask for approval with `AskUserQuestion`: `Approve and run`, or `Change it`.

- **`Change it`** → apply what they say (move a document, merge or split an HLD, change
  a type, reorder waves), show the plan again, ask again.
- **`Approve and run`** → write the approved plan to `.claude/kodi/reconcile-plan.md`,
  exactly as shown, with the human's answers below it, and a section **Old to new**
  that every created artifact's ID is added to (old path, the number or name it was
  known by → new ID, or `history`). Then **start wave 1 at once.**
  Do not stop to ask whether to begin.

Nothing is created before `Approve and run`. That file is working state, not an
artifact: it lets the migration resume after a `/clear`, and it is deleted at the close.

## 6. Run each wave

For each wave, in order:

### The trace check

Run it after every `discover-writer` pass, on the files that pass filled, before
`lint` and before showing anything to the human:

```bash
grep -nE 'kodi-v1|Migrated from|\b(old )?(PRD|ADR|FDD|HLD|plan|ticket|spec) [0-9]{3,4}\b|\bR-[0-9]{3}\b|\bUS[0-9]+\b' <files>
grep -nF -e '<each old source path from step 1>' <files>
```

Every hit is a reference to an old document. Send the hits back to the same writer by
`SendMessage` (`PASS: SCRUB`, with the current **Old to new** map), and check again. A
hit the writer says cannot be mapped is removed, never kept. Nothing moves to `review`
while a file has a hit.

### 6.1 The HLDs

1. Create each HLD of the wave: `kodi spec new hld --type <feature|module> --name "<name>"`.
   Keep each ID and path.
2. Spawn `discover-writer` once for the wave (brief below), `PASS: HLD`.
3. Run **the trace check** on the HLDs, then `kodi spec lint <HLD-ID> --fix` on each.
   Add each HLD to **Old to new**.
4. Show the human each HLD's Overview, Goals and Non-Goals, Derived Artifacts and open
   questions.
5. Open questions block approval. Settle them with the human now, or point them at
   `/kodi-clarify <HLD-ID>`.
6. **Approval is the human's, by answering the approval question.** Ask one per HLD
   with zero open questions and a clean lint, never skipped, up to four per
   `AskUserQuestion` call (more take further calls):

   ```
   header:   <HLD-ID>
   question: [kodi-approval] approve <HLD-ID>
             Title: <name>
             Status: draft
             Open questions: 0
             Path: <path from the project root>
   options:  Approve | Change it | Not now (Recommended)
   ```

   - **`Approve`** → run `kodi spec set-status <HLD-ID> approved` yourself.
   - **`Change it`** → ask what to change, send it to `discover-writer` by
     `SendMessage`, run the trace check and `kodi spec lint <HLD-ID> --fix`, show what
     changed, and ask the question again. The HLD stays `draft`.
   - **`Not now`** → it stays `draft`.
   - **The CLI refuses** (no recorded answer, expired, or the file changed since the
     answer) → ask the question again. Unset git identity → have the human set it with
     `git config`, then run the command again.

An HLD the human did not approve keeps its derived documents out of this wave; say so
and carry on with the others.

### 6.2 The PRDs and the ADRs

1. For each approved HLD, create what the plan lists:

   ```bash
   kodi spec new prd --type <type> --name "<name>" --from <HLD-ID>
   kodi spec new adr --type <lightweight|full> --name "<name>" --from <HLD-ID>
   ```

2. Add each new PRD and ADR to **Old to new** before the writer runs, so it can map
   references between documents of this wave.
3. Spawn `discover-writer` once, `PASS: DERIVED`.
4. Run **the trace check**, then `kodi spec lint <ID> --fix` on each. Move each one that
   is clean, has no open question and no trace to `review`
   (`kodi spec set-status <ID> review`).
5. Show each PRD's Overview and Requirements, each ADR's Decision, and the open
   questions. Mark the ones whose old document was already accepted or approved, so the
   human can approve those fast.
6. Ask one approval question per document in `review`, as in 6.1 with
   `Status: review`, up to four per call.
   - **`Approve`** → run `kodi spec set-status <ID> approved` yourself, in dependency
     order: the ADRs first, then the PRDs.
   - **`Change it`** → ask what to change, move it back
     (`kodi spec set-status <ID> draft`), send the change to `discover-writer`, run the
     trace check and `kodi spec lint <ID> --fix`, move it to `review` again, and ask its
     question again.
   - **`Not now`** → it stays in `review`.

   When one of them replaces or corrects a document in force, name it first
   (`kodi spec supersede` or `kodi spec amend`); its question then carries the extra lines
   of the `kodi-cli` skill, "The approval question".

### 6.3 The FDDs

Only when the wave has any. An FDD needs its PRD in force.

1. Only for a PRD the human approved in 6.2. Confirm with
   `kodi spec list prd` that it is `approved` or `amended`.
2. `kodi spec new fdd --type <type> --name "<name>" --from <PRD-ID>`, then
   `discover-writer` again (`PASS: DERIVED`), lint, `review`, show, and ask each FDD's
   approval question the same way.

### 6.4 Ask which old documents to delete

Every wave ends with this question. Never skip it, and never delete anything without
it.

**What goes on the checklist:** each old document this wave finished migrating. A
document is finished when every new artifact the plan feeds from it now exists and is
filled. Leave out, and say why in the text above the question:

- a document that still feeds an artifact of a later wave (an old plan whose behaviour
  goes to an FDD not created yet): it is offered at the end of that wave;
- a document whose content the writer reported as finding no home: deleting it would
  lose that content;
- everything the plan marks `left as history`, and every ticket folder: they are not
  part of this.

**How to ask:** `AskUserQuestion` with `multiSelect: true`, as a checklist. **A checked
document is deleted; an unchecked one is kept.** Nothing is checked for the human.

- One option per old document: the label is its path, and the description names the new
  artifact or artifacts it became and their status (`→ PRD-0003 (review), FDD-0002
  (draft)`).
- A question takes four options and a call takes four questions, so sixteen documents
  fit in one call, grouped by old folder (`prd`, `adr`, `plan`, …), one question per
  group. With more than sixteen, ask again, call after call, until every finished
  document was offered. Never fold several documents into one option, and never leave
  one out to make the list fit.
- Say, above the checklist, which of these documents became artifacts that are **not
  approved yet**, and recommend keeping those until they are: the old document is what
  the human compares the new one against.

**Then:**

1. Delete exactly the checked documents, and nothing else: `git rm` for a tracked file,
   `rm` for an untracked one. Do not commit; the deletion is the human's to commit.
2. Remove a folder only when the deletion left it empty.
3. Record in `.claude/kodi/reconcile-plan.md`, under the wave, which documents were
   deleted and which were kept.
4. Tell the human both lists.

No document checked → delete nothing and say so. A kept document is not offered again
in a later wave; the human can delete it by hand at any time.

### 6.5 Close the wave

Mark the wave done in `.claude/kodi/reconcile-plan.md` with the IDs it created, tell
the human what the wave produced, and **go on to the next wave.** The approvals still
pending from this wave do not hold the next one, unless one of its HLDs depends on
something not yet approved.

### Writer brief

```
PASS: HLD | DERIVED
MODE: brownfield
Scope: documents only (write no CLAUDE.md and no rule)
Owner: <git user or named>   Date: <YYYY-MM-DD>
Human's answers (verbatim, by topic): <the transcript>
Investigator map: <pasted>
Artifacts to fill: - <ID> <kind> <type> <path> ← <old paths it migrates>
Old to new: <the whole map so far, every wave: old path and old number → new ID, or history>
Left as history: - <old path>: <reason>
Existing docs to respect: <paths of artifacts in force, with their corrections>
Rule: no new artifact names an old document, its path, its number or its old ids
```

It returns the artifacts filled, the migration table, any old content that found no
home, and the open questions. Keep the list of content that found no home: step 6.4
needs it.

## 7. Close

First run **the trace check** over every artifact the reconciliation created, and scrub
any hit. Then show:

- the migration table: every old document → the new artifact, with its status, and
  whether the old document was deleted or kept;
- what was left as history, and why;
- old content that found no home in any template;
- the open questions that remain, by HLD, and `/kodi-clarify <HLD-ID>` for each;
- the documents still awaiting approval; ask their approval questions now, as in 6.1.

Delete `.claude/kodi/reconcile-plan.md`. Say plainly that tickets were not part of this:
old tickets stay where they are, and new work is planned with `/kodi-plan`.

## Resume

`.claude/kodi/reconcile-plan.md` exists: a reconciliation was approved and not finished.

1. Read it, and `kodi spec list --json` for what already exists.
2. Run **the trace check** over every artifact the plan lists with an ID. Artifacts
   written before this rule may still name old documents: build **Old to new** from the
   plan if it lacks one, and scrub them with `discover-writer` (`PASS: SCRUB`) before
   anything else. A scrub rewrites references only, so an artifact in force keeps its
   status; an ADR in force is the exception, since it cannot be edited — list it for the
   human, who corrects it, replaces it or accepts the reference.
3. Tell the human where it stopped: the waves done, the wave in progress and the step
   it is at, the approvals it is waiting for.
4. Ask one question: continue from there, or discard the plan and start over. Starting
   over deletes the file and nothing else; artifacts already created stay.
5. Continue at the step the state calls for. Never create an artifact the file already
   lists with an ID.

## Never

- Skip the questions, or run a plan the human did not approve.
- Ask again whether to start after `Approve and run`.
- Put the whole project in one HLD.
- Leave a reference to an old document in a new artifact: its path, its number, its old
  ids, or `Migrated from`.
- Create, migrate, read for content or touch a ticket.
- Create an artifact file by hand, pick its number, or edit its front matter. The CLI
  does all three.
- Skip an approval question, answer it for the human, or run an approval without their
  `Approve`.
- Carry an old `Accepted` or `Approved` status over as `approved`. Migrated artifacts
  start as `draft` like any other.
- Edit or move an old document. The sources are read-only while they are migrated.
- Delete an old document the human did not check at the end of its wave, or one that
  was never offered: unfinished, left as history, or a ticket.
- Write a requirement or take a decision the old documents and the code do not hold.
- Write `CLAUDE.md` or a rule.
