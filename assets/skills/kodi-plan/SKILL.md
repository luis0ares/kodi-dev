---
name: kodi-plan
description: >-
  Run kodi's Planning for one feature or module from a user story the human types after
  the command: capture the story verbatim, send a brownfield discovery agent to map what
  the project already has, settle with the human anything the discovery found that
  contradicts the request, grill at most twenty questions with a recommended answer
  each, have the CLI create the HLD and get its ID, and have one plan-writer fill it.
  Only after the human approves the HLD are its PRDs and ADRs created and filled, and
  FDDs where a PRD topic needs more detail. Use whenever the user runs /kodi-plan
  <story> or /kodi-plan <HLD-ID> to continue one, or says "plan this feature", "spec
  this out", "I want to implement X", "let's plan this", "plan these follow-ups" —
  anytime an idea, however small, should become work.
---

# /kodi-plan <user story | HLD-ID> — one HLD, then what derives from it

You (main-loop) talk to the human and run the `kodi` CLI. Sub-agents investigate or
write; they never interview and never create an artifact file. Read the `kodi-cli`
skill before the first CLI call.

**Laws:** ask, never assume; ADR is law; only the human approves, by answering the
approval question, and you then run the command (the `kodi-cli` skill, "The approval
question").

**The HLD comes first and alone.** No PRD, ADR or FDD is created before the human
approves the HLD. The HLD's ID identifies this planning: `/kodi-clarify` and
`/kodi-tasks` take it.

`/kodi-plan <HLD-ID>` continues a planning already started: skip to the step its state
calls for (HLD still `draft` → step 7; HLD `approved` → step 8).

## 1. The user story is the anchor

The text after the command is the owner's words. Copy it exactly, typos included.
Given across several messages → concatenate in order. A path → the file's content.
Never paraphrase it, in a brief, a question or a file.

No story typed → ask for one sentence: who, wants what, so that what. Then continue.

A list of small changes or follow-ups is one story: they are planned together, in one
HLD. Every piece of work goes through an HLD, however small.

## 2. Discovery, always

**First, the git identity.** Every approval records the git user, so check it before
anything else:

```bash
git config user.name
git config user.email
```

Either one empty → stop the planning. Tell the human which is unset and ask them to set
it (`git config user.name "<name>"`, `git config user.email "<email>"`). Once both are
set, resume from step 1.

Then, before any question, spawn `plan-investigator` once:

```
User story (verbatim): <text>
```

It returns what the project already has that the story touches: modules, routes,
tables, contracts, the artifacts in force that bind it, each `amended` one with its
corrections, and **Conflicts**: findings that contradict what the owner asked. Read it
whole.

## 3. Settle every conflict

Each conflict goes to the human before anything else, `AskUserQuestion`, one per call:
the owner's sentence quoted, the finding quoted with the file that proves it, and the
options (change the request, change what exists, or both hold because …), the
recommended one first.

Nothing proceeds with a conflict open. Record each ruling verbatim.

**An ADR in force that forbids the story is a conflict of this kind.**

### When the story changes a document in force

What a PRD, FDD or ADR in force says is never rewritten. When the story changes one, or
the human says one is no longer true, ask what to do with it. Quote the owner's sentence
and the document's. For each option, say what stays in force and which corrections leave
with the document (`kodi spec get <ID>` prints them as `takes along`):

| Option | Recommend it when | What follows |
|---|---|---|
| **Correct** it | The change is small and the rest still holds | A new document of the same kind corrects it, and both stay in force |
| **Replace** it | A reader could no longer follow it with a correction beside it | A new document of the same kind takes its place; its corrections leave with it |
| **Deprecate** it | It is no longer true and nothing takes its place | It leaves force, and its corrections with it; settle the reason now, in one line |
| **Keep** it | The story can give way | The story gives way; the document does not change |

You recommend; the human chooses. Record the ruling verbatim: it goes to the writer and
into the HLD's Key Decisions. A correction or a replacement is also a row of its Derived
Artifacts. Nothing happens to the document yet: that takes the human's answer to an
approval question, after the HLD is approved (steps 8 and 9).

## 4. The design artifact, when there is one

`/kodi-design` is optional. Do not recommend it and do not ask for it.

When the story changes something a user sees, look in `<design>/README.md` for an
`Approved` row that matches the story, or that the human names. Found → it is the source
of truth for everything visible; hand its folder to the writer. Not found, or `Draft` →
plan without one.

## 5. Grill, twenty questions at most, one at a time

Before anything is written. Read the story and the discovery and find what admits two
readings, in priority: scope and non-goals, permissions and tenancy, user experience and
states, data and lifecycle, integrations, the rest. Ask the highest-impact ones first.
`AskUserQuestion`, one question per call, each carrying:

1. the decision in one sentence and what changes with the answer;
2. the sentence of the story that admits two readings, quoted;
3. two to four options, each saying what happens concretely if picked and what it
   costs; never a bare term as a label;
4. the recommended option first, marked `(Recommended)`, with the reason.

Stop when the human says so or at twenty. Record every answer verbatim. A question the
discovery or the tree answers is not asked.

## 6. Create the HLD

Settle the type with the human when the story does not make it obvious: `feature` (one
feature) or `module` (a group of related features). It cannot be changed later.

```bash
kodi spec new hld --type <feature|module> --name "<name>"
```

Keep the ID and the path it prints. Tell the human the ID now: it is what they pass to
`/kodi-clarify` and `/kodi-tasks`.

## 7. Fill and approve the HLD

Spawn `plan-writer`:

```
MODE: HLD
User story (verbatim): <text>
Grilling answers (verbatim): - Q: … → A: …
Discovery (brownfield): <the investigator's report>
Disagreements settled: - <finding> vs <owner's request> → <the human's ruling>
Documents to change: - <ID> → correct | replace | deprecate: <reason>, or none
HLD: <ID> <path>
Neighbours (read nothing else): <paths the discovery named>
Design artifact: <design>/<slug>/ (Approved <date>), or none
```

Then:

```bash
kodi spec lint <HLD-ID> --fix
```

Show in the terminal, not by path: Overview, Goals and Non-Goals, Proposed Solution,
Key Decisions, **Derived Artifacts**, and every open question.

- **A change request** goes back to the writer by `SendMessage`, once per request.
- **Open questions block approval.** Settle them here, or point the human at
  `/kodi-clarify <HLD-ID>`, and stop.
- **With zero open questions and a clean lint, ask the HLD's approval question.** Never
  skip it. `AskUserQuestion`, after the sections above:

```
header:   <HLD-ID>
question: [kodi-approval] approve <HLD-ID>
          Title: <name>
          Status: draft
          Open questions: 0
          Path: <path from the project root>
options:  Approve | Change it | Not now (Recommended)
```

- **`Approve`** → run `kodi spec set-status <HLD-ID> approved` yourself, at once, and go
  on to step 8.
- **`Change it`** → ask what to change, send it to the writer by `SendMessage`, run
  `kodi spec lint <HLD-ID> --fix`, show the changed sections, and ask the question
  again. The HLD stays `draft` throughout.
- **`Not now`** → stop. The HLD stays `draft`.
- **The CLI refuses the approval** (no recorded answer, expired, or the file changed
  since the answer) → ask the question again. Unset git identity → have the human set
  it with `git config`, then run the command again.

```
HLD: <ID> <path>   draft | approved   open questions: <n>
Next: /kodi-clarify <HLD-ID>  (open questions)
      /kodi-plan <HLD-ID>     (to approve the HLD, or create what derives from it)
```

**Stop here until the HLD is `approved`.** Do not create a PRD, an ADR or an FDD.

## 8. Create and fill what derives from it

Only with the HLD `approved`. The HLD's Derived Artifacts table is the list. Confirm it
with the human before creating: types cannot be changed afterwards.

```bash
kodi spec new prd --type <type> --name "<name>" --from <HLD-ID>
kodi spec new adr --type <lightweight|full> --name "<name>" --from <HLD-ID>
```

**Name what each new document changes** as soon as it exists, as the HLD's Key Decisions
say, and always before its approval question:

```bash
kodi spec supersede <old ID> --by <new ID>      # it replaces the old one
kodi spec amend <corrected ID> --by <new ID>    # it corrects it
```

The old document keeps its status until the human approves the new one.

Spawn `plan-writer` again:

```
MODE: DERIVE
HLD: <ID> <path> (approved)
Artifacts to fill: - <ID> <kind> <type> <path>   replaces <ID> <path> | corrects <ID> <path>
Corrections taken along: - <ID> <path>, or none
Neighbours (read nothing else): <paths>
Design artifact: <design>/<slug>/ (Approved <date>), or none
```

Run `kodi spec lint <ID> --fix` on each artifact it filled.

**Artifacts the writer requests:**

- **An FDD** (a PRD topic needs more detail): an FDD needs its PRD in force. Note it,
  and create it with `kodi spec new fdd --type … --from <PRD-ID>` once the human
  approves that PRD in step 9; then spawn the writer for it, and bring the FDD to step 9
  in its turn.
- **An ADR the HLD did not list:** create it and spawn the writer for it.

**Each document the human chose to deprecate** has no new document. Ask its own approval
question now. First show its name, the reason, and the name of each correction that leaves
with it:

```
header:   <ID>
question: [kodi-approval] deprecate <ID>
          Title: <name>
          Status: <approved | amended>
          Open questions: 0
          Path: <path from the project root>
          Reason: <text>
          Corrections taken along: <IDs, when kodi spec get prints any>
options:  Approve | Change it | Not now (Recommended)
```

- **`Approve`** → run `kodi spec deprecate <ID> --reason "<text>"` yourself, with the same
  text. It lists the documents still in force that derive from it. Show them, and ask the
  human about each, one by one: keep it, or correct, replace or deprecate it too.
- **`Change it`** → ask what to change, usually the reason, and ask the question again.
- **`Not now`** → the document stays in force.

## 9. Sign-off

Show in the terminal: each PRD's Overview, Requirements and open questions; each ADR's
Decision; each FDD's Overview and Functional Requirements.

- An artifact with zero open questions and a clean lint: move it to `review`
  (`kodi spec set-status <ID> review`).
- PRDs, ADRs and FDDs can raise open questions of their own. They block approval the
  same way: settle them, or point the human at `/kodi-clarify <HLD-ID>`.
- **Show what the approval does to other documents.** Run `kodi spec get <ID>`. For each
  document it replaces, corrects or takes along, show the ID, the name and what happens to
  it: `superseded`, `amended`, or `superseded` with the document it corrects.
- **Approval is the human's, artifact by artifact.** Ask one approval question per
  artifact in `review`, never skipped, up to four per `AskUserQuestion` call (more
  artifacts take further calls):

```
header:   <ID>
question: [kodi-approval] approve <ID>
          Title: <name>
          Status: review
          Open questions: 0
          Path: <path from the project root>
          Replaces: <IDs, when it replaces any>
          Corrects: <ID, when it corrects one>
          Corrections taken along: <IDs, when any leave force>
options:  Approve | Change it | Not now (Recommended)
```

Write the last three lines only when `kodi spec get <ID>` prints `replaces`, `corrects` or
`takes along`. A question without a line it needs, or with a wrong one, is refused before
the human sees it: correct it as the refusal says and ask it.

- **`Approve`** → run `kodi spec set-status <ID> approved` yourself for each, in
  dependency order: the ADRs first, then the PRDs, then the FDDs. An FDD waiting on a
  PRD just approved is created now (step 8).
- **`Change it`** → ask what to change, move it back
  (`kodi spec set-status <ID> draft`), send the change to `plan-writer`, run
  `kodi spec lint <ID> --fix`, move it to `review` again, show it, and ask its question
  again. A correction taken along that still holds is a change like this: the writer brings
  it into the replacement.
- **`Not now`** → leave it as it is, in `review`. What it replaces or corrects stays as it
  was, and stays named.
- **The CLI refuses an approval** (no recorded answer, expired, or the file or what it
  replaces, corrects or takes along changed since the answer) → ask that artifact's
  question again, with what is true now. A PRD or FDD whose related ADR is not yet in
  force is refused too: approve the ADR first.
- **The CLI says another document waits on the one that would leave force** → show the
  human what waits. They approve it first, or you withdraw it with the command the refusal
  gives.

## 10. Close

Say what exists and what is next:

```
HLD-0001  approved
PRD-0003  feature      review    open questions: 0
PRD-0004  integration  draft     open questions: 2
ADR-0007  lightweight  review    open questions: 0
FDD pending: "Opt-in flow" (feature) from PRD-0003, after its approval
Next: /kodi-clarify HLD-0001  (open questions)
      /kodi-tasks HLD-0001    (when everything is in force)
```

## Never

- Create a PRD, an ADR or an FDD before the HLD is `approved`.
- Create an artifact file by hand, pick its number, or edit its front matter.
- Skip the discovery, or proceed with a conflict unsettled.
- Recommend `/kodi-design`.
- Skip an approval question, answer it for the human, or run an approval or a deprecation
  without their `Approve`.
- Edit a document in force, or correct, replace or deprecate one without the human's
  ruling.
- Approve over an open question.
- Create tickets. That is `/kodi-tasks`.
