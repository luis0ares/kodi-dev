---
id: ADR-0007
slug: no-1-x-compatibility
name: No 1.x compatibility
artifact: adr
type: lightweight
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 19:48 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0002
superseded_by:
---

# No 1.x compatibility

## Skeleton

1. **Context** — The 2.x upgrade moves 1.x folders into the archive.
2. **Decision** — No 1.x compatibility: move, archive, restart numbering at 0001.
3. **Consequences** — Old links break; numbering restarts; content returns through `/kodi-discover`.
4. **Diagrams** — What the 1.x move does, step by step.
5. **Open Questions** — None.

## 1. Context

- A project is a 1.x project when its configuration records a 1.x `kodiVersion`, or records none and still has a 1.x artifact folder, in its configuration or on disk (`src/commands/upgrade.ts`, lines 53-64).
- From 1.x to 2.x, `kodi upgrade` moves the project to the 2.x layout before it reinstalls the baseline. There is no compatibility with the 1.x layout (`src/commands/upgrade.ts`, lines 206-237).
- Every 1.x artifact folder (`prd`, `plan`, `adr`, `tickets`, `autopilot`, `security`, `diagrams`, wherever `paths` put them) moves into the archive folder for 1.x artifacts, one sub-folder per kind (`V1_ARCHIVE`, `src/commands/upgrade.ts`, line 48; lines 156-186).
- A sub-folder that already exists is merged into. A file whose name is taken there keeps both: the arriving one gets a numbered name (`src/commands/upgrade.ts`, lines 80-105).
- A folder outside the project, or already inside the archive folder, is not moved (`src/commands/upgrade.ts`, lines 172-178).
- The move runs even with tickets still open. They move with the rest, and the report says how many are still open (`src/commands/upgrade.ts`, lines 107-112 and 180-184).
- After the move, `paths` keeps only `design` and `hld` (`src/commands/upgrade.ts`, lines 194-204).
- Numbering restarts at `0001` for every kind, because only the `hld` folder is counted from then on (`src/commands/upgrade.ts`, lines 156-161 and 270).
- The archive folder for 1.x artifacts is history: nothing in it is read, numbered or written (`src/spec/store.ts`; HLD-0003).
- Nothing inside a moved file is rewritten, so links inside those files stay as they were (`src/commands/upgrade.ts`, lines 270-271).
- Nothing on Azure DevOps Boards is touched (`src/commands/upgrade.ts`, lines 156-160).
- `kodi add` is gone. The move removes `.claude/kodi/packs.yaml` and the `kodi-pack` blocks of `CLAUDE.md`, and lists the skills kodi does not ship for the human to judge (`src/commands/upgrade.ts`, lines 114-154).
- The move ends by strongly recommending `/kodi-discover`, which migrates the old artifacts into HLD folders (`src/commands/upgrade.ts`, lines 272-273).

## 2. Decision

- We will not read the 1.x layout: kodi 2.x has no compatibility with it.
- We will move every 1.x artifact folder, on `kodi upgrade`, into the archive folder for 1.x artifacts, one sub-folder per kind, merged when it exists, and keep both files when a name is taken.
- We will run the move even with tickets still open, and report how many are.
- We will keep only `design` and `hld` in `paths`, and restart numbering at `0001` for every kind.
- We will treat the archive folder for 1.x artifacts as history: nothing in it is read, numbered or written.
- We will rewrite nothing inside a moved file, and touch nothing on Azure DevOps Boards.
- We will remove the skill packs of `kodi add`: `.claude/kodi/packs.yaml` and the `kodi-pack` blocks of `CLAUDE.md`, and list the skills kodi does not ship for the human to judge.
- We will end the move by strongly recommending `/kodi-discover`.

## 3. Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
| A 1.x project reaches the 2.x layout with one command, `kodi upgrade`. | positive |
| Links inside the moved files stay broken. | negative |
| Open 1.x tickets move into the archive folder; nothing reads them from then on. | negative |
| New IDs start again at `0001`, so a new artifact can share a number with an archived one. | neutral |
| The content of the 1.x artifacts reaches the HLD folders only through `/kodi-discover`. | neutral |
| Work items on Azure DevOps Boards stay as they were. | neutral |
| Skills a pack installed stay in `.claude/skills/` until the human deletes them. | neutral |

## 4. Diagrams

### Other Diagrams

```mermaid
flowchart TD
    A[kodi upgrade on a 1.x project] --> B[Move each 1.x artifact folder into the archive folder, one sub-folder per kind]
    B --> C[Name taken: keep both files]
    B --> D[Report files moved and tickets still open]
    D --> F[Remove packs.yaml and the kodi-pack blocks]
    F --> E[paths keeps only design and hld]
    E --> G[Reinstall the baseline, record kodiVersion]
    G --> H[Numbering restarts at 0001; the archive folder is never read]
    H --> I[Strongly recommend /kodi-discover]
```

## 5. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
