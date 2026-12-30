---
name: kodi-discover
description: >-
  Run kodi's Discovery: grill the human on the main thread to learn what they want to
  build (greenfield) or what already exists, how they work and where they want to go
  (brownfield, after an investigator maps the tree and any old artifacts), then have
  the durable artifacts written in the kodi 2 standard: a thin CLAUDE.md, one rule per
  convention, a foundation HLD, the product PRD and the founding ADRs. On brownfield it
  also migrates every artifact of the old layout (`docs/kodi-v1/**`) into HLD folders: one
  HLD per module, its PRDs with a type, FDDs where the old plans hold behaviour, and
  one ADR per decision already taken. Use whenever the user runs /kodi-discover, starts
  a new project, onboards kodi onto an existing repo, has just upgraded kodi from 1.x to
  2.x, or says "let's figure out what we're building", "set up the project",
  "understand this codebase before we plan", "migrate the old docs".
---

# /kodi-discover — Discovery (main-loop, grilling, one writer)

You (main-loop) talk to the human and run the `kodi` CLI. Sub-agents investigate or
write; they never interview and never create an artifact file. Read the `kodi-cli`
skill before the first CLI call.

**Laws:** ask, never assume; ADR is law; only the human approves.

**Everything lives under an HLD.** There is no free-standing PRD or ADR. Discovery
therefore works in two passes: the HLDs first, then, once the human approves them, what
derives from them.

## 1. Detect the mode, confirm it

| What you find | Propose |
|---|---|
| `docs/kodi-v1/` exists (kodi was upgraded from 1.x) | **brownfield, with migration** |
| Code with substance (source files, a manifest, a git history) | **brownfield** |
| Empty, or a single new corner | **greenfield** |

Confirm with one question. Never assume on an ambiguous repo.

## 2. Brownfield only: spawn `discover-investigator` first

One spawn, the repo root as its scope. It returns the map: projects and stacks,
modules, decisions the code already took, docs and their drift, gates and conventions,
state, the **old artifacts** under `docs/kodi-v1/` with a proposed destination for each,
and **Gaps** with the question that settles each. Read it whole. The grilling starts
from its gaps, not from zero.

## 3. Grill. One question at a time. Recommended answer first.

Each question: the decision in one sentence, why it came up (on brownfield, quote the
investigator's row), two to four options that say what happens concretely if picked,
the recommended one first and why. `AskUserQuestion`, one question per call.

Cover, in this order, and stop a topic when the human has nothing to add:

| topic | greenfield asks | brownfield asks |
|---|---|---|
| problem | what hurts, for whom, what outcome | same, plus what the code already solves |
| users | roles, volumes, what each does | which roles the code has, which are missing |
| how they work today | current process, tools, friction | how the TEAM works: gates, branches, review, board, what never merges |
| constraints | regulatory, integrations, timeline, budget | same, plus the decisions the map found: confirm each or mark it as debt |
| destination | the first shippable thing, then the next | where the product must get to, what is half-built and what to finish or drop |
| stack | language and framework per project, database, auth, async, deploy, board and PR tooling, with a recommended default each | which existing docs are still true, which modules deserve an HLD, which decisions deserve an ADR |
| migration (when `docs/kodi-v1/` exists) | — | for each group of old artifacts: migrate, merge into another, or leave as history; what to do with the tickets that were still open |

Record every answer **verbatim**. The writer receives your transcript, not a
summary.

## 4. Approve the artifact list

Before anything is created, show the human the full list as one table:

| Row | Shows |
|---|---|
| `CLAUDE.md` and each rule | new, or the diff |
| Each HLD | name, type (`feature` or `module`), what it covers |
| Each PRD | name, type, the HLD it derives from |
| Each FDD | name, type, the PRD it derives from |
| Each ADR | name, type (`lightweight` or `full`), its one-line decision, what it derives from |
| Each old artifact (migration) | old path → new artifact, or `left as history` with the reason |

**Greenfield** always has: one foundation HLD (type `module`) for the product, one PRD
of type `product` derived from it, and one ADR per stack or infrastructure choice.

**Brownfield** always has: the foundation HLD and product PRD, plus one HLD of type
`module` per module the human wants documented, its as-built PRDs, and one ADR per
decision the code already took.

The human strikes, adds or retypes rows. Only the approved list is created. A type
cannot be changed after creation, so settle it here.

## 5. First pass: the HLDs

1. Create each approved HLD: `kodi spec new hld --type … --name …`.
2. Spawn `discover-writer` once, `PASS: HLD` (brief below). It also writes `CLAUDE.md`
   and the rules.
3. Run `kodi spec lint <ID> --fix` for each HLD.
4. Show the human each HLD's Overview, Goals and Derived Artifacts, the diffs for
   `CLAUDE.md` and any existing rule (apply only on yes), and the open questions.
5. Open questions block approval. Settle them with the human, or point them at
   `/kodi-clarify <HLD-ID>`.
6. The human approves each HLD. Give them the commands; never run an approval yourself.

Stop here until the HLDs are approved.

## 6. Second pass: what derives from them

1. Create each approved PRD, ADR and FDD with `kodi spec new`, in this order: PRDs,
   then ADRs, then FDDs (an FDD needs its PRD approved; create FDDs after the human
   approves the PRDs they come from).
2. Spawn `discover-writer` once, `PASS: DERIVED`.
3. Run `kodi spec lint <ID> --fix` for each artifact.
4. Show the human each PRD's Overview, each ADR's Decision, the migration table, and
   the open questions.
5. Give the human the approval commands. On a migration, mark which artifacts were
   already `Accepted` or `Approved` in the old layout, so they can approve those fast.

### Writer brief

```
PASS: HLD | DERIVED
MODE: greenfield | brownfield
Owner: <git user or named>   Date: <YYYY-MM-DD>   Provider: <from .claude/kodi-dev.yaml or asked>
Human's answers (verbatim, by topic): <the transcript>
Investigator map: <pasted, brownfield only>
Artifacts to fill: - <ID> <kind> <type> <path> ← <old paths it migrates, or none>
Left as history: - <old path>: <reason>
Existing docs to respect: <paths, brownfield only>
```

It returns the artifacts filled, the diffs proposed for files that existed, the
migration table, and the open questions.

## 7. Close

Show the human:

- what was created, by HLD;
- on a migration, the table old path → new artifact, and what stayed as history;
- **the old tickets that were still open**, grouped by the HLD they belong to. They are
  not recreated here. Once an HLD and everything derived from it is approved, the human
  runs `/kodi-tasks <HLD-ID>` to create them again in the new template;
- the open questions that remain.

Then point them at `/kodi-plan <user story>` for the first new feature.

## Never

- Delegate the interview. Sub-agents cannot talk to the human.
- Create an artifact file by hand, pick its number, or edit its front matter. The CLI
  does all three.
- Approve anything, or carry an old `Accepted` or `Approved` status over as `approved`.
  Migrated artifacts start as `draft` like any other.
- Write, move or delete anything under `docs/kodi-v1/`. It is history.
- Write tickets. That is `/kodi-tasks`.
- Write `briefing.md`.
