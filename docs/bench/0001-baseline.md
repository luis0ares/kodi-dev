# 0001 — Build-phase baseline (before the roster fold)

The reference every later stage of the roster refactor is judged against. One row per
regression ticket. The `after` columns get filled per stage, from new runs of the same
ticket on the same base commit.

## The regression set

| class   | ticket    | project               | what it is                                                                                                                           | base commit to re-run from            |
| ------- | --------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| trivial | KODI-044  | gplayer (local board) | Split one device-picker combo into cascading resolution → FPS dropdowns. Frontend only, one file family, no contract or data change. | `d1ffd9e` on `main`                   |
| normal  | KODI-1703 | epr (azure board)     | PRD 0040 K1: one read route, three additive response fields, two repository methods. Backend only, additive contract.                | `ba1acc774` on `diary-rework`         |
| risky   | KODI-1778 | epr (azure board)     | PRD 0048 B1: new data, a type option, a rule, tokens, a mail. Schema + token (auth-adjacent) work.                                   | `2d2294059` on `appointment-proposal` |

None of the single-ticket runs on record touched both sides; the only two-sided run
(KODI-1765+1766) bundles two tickets and also migrates schema, so it sits in the
appendix instead of the set.

## Baseline

Depth counts the main loop as level 0; `3` means main → orchestrator → engineer → qa,
four levels. Tokens are summed over every context in the build tree, each assistant
message counted once.

| ticket             | wall-clock | spawns                                      | max depth | remediation rounds           | cache write | cache read | output  | orchestrator's share of cache write | model    |
| ------------------ | ---------- | ------------------------------------------- | --------- | ---------------------------- | ----------- | ---------- | ------- | ----------------------------------- | -------- |
| KODI-044 (trivial) | 15.4 min   | 4: orch 1, ui-designer 1, fe-eng 1, fe-qa 1 | 3         | 0                            | 563,960     | 3,282,063  | 4,610   | 56%                                 | opus-4-8 |
| KODI-1703 (normal) | 79.3 min   | 4: orch 1, be-eng 1, be-qa 2                | 3         | 0 eng re-spawns, 1 QA re-run | 938,450     | 30,240,226 | 34,817  | 21%                                 | opus-5   |
| KODI-1778 (risky)  | 122.7 min  | 6: orch 1, be-eng 2, be-qa 3                | 3         | 1 eng re-spawn, 2 QA re-runs | 2,923,477   | 28,773,388 | 436,259 | 28%                                 | opus-5-5 |

### Per sub-agent

| ticket    | agent              | spawns | turns | cache write | cache read | output  |
| --------- | ------------------ | ------ | ----- | ----------- | ---------- | ------- |
| KODI-044  | build-orchestrator | 1      | 17    | 316,672     | 1,243,940  | 1,711   |
|           | ui-designer        | 1      | 2     | 29,721      | 11,112     | 8       |
|           | frontend-engineer  | 1      | 28    | 170,168     | 1,883,710  | 2,875   |
|           | frontend-qa        | 1      | 5     | 47,399      | 143,301    | 16      |
| KODI-1703 | build-orchestrator | 1      | 47    | 199,443     | 4,002,589  | 3,934   |
|           | backend-engineer   | 1      | 104   | 441,565     | 15,514,321 | 19,897  |
|           | backend-qa         | 2      | 108   | 297,442     | 10,723,316 | 10,986  |
| KODI-1778 | build-orchestrator | 1      | 21    | 805,786     | 2,849,932  | 53,665  |
|           | backend-engineer   | 2      | 67    | 1,462,201   | 14,658,543 | 192,130 |
|           | backend-qa         | 3      | 70    | 655,490     | 11,264,913 | 190,464 |

### After (filled per stage)

| ticket    | stage | run | wall-clock | spawns | max depth | remediation | cache write | output | Δ wall vs baseline |
| --------- | ----- | --- | ---------- | ------ | --------- | ----------- | ----------- | ------ | ------------------ |
| KODI-044  |       |     |            |        |           |             |             |        |                    |
| KODI-1703 |       |     |            |        |           |             |             |        |                    |
| KODI-1778 |       |     |            |        |           |             |             |        |                    |

## How these numbers were taken, and what they are not

- **Source.** Real `/kodi.build` runs already on disk, not fresh runs: the Claude Code
  transcripts under `~/.claude/projects/<project>/<session>/subagents/`. Each sub-agent's
  `.meta.json` gives `agentType`, `spawnDepth` and the `toolUseId` that spawned it; the
  parent is whichever transcript issued that tool use. The build tree is the
  `build-orchestrator` plus all its descendants.
- **Wall-clock** is the first to the last timestamp across that tree: from the
  orchestrator's first turn to the last report it received. It leaves out the main
  loop's preamble (`kodi tickets start`, worktree cut) and the hand-off after the
  orchestrator returns. No run in the set had an idle gap over 10 minutes.
- **`/usage` is not available to an agent.** It is an interactive command. The
  per-sub-agent token split above is read from the `usage` block of each assistant
  message, which is what `/usage` aggregates. No dollar figure: it depends on the model,
  and the three runs used three different ones.
- **Remediation rounds** = engineer spawns − 1 per side; a QA spawn beyond one per engineer
  spawn is counted as a QA re-run.
- **Confounders to keep in mind when comparing:** the model differs per row (opus-4-8,
  opus-5, opus-5-5), and each baseline is a single run. Later stages re-run each ticket
  more than once on its base commit, with the same model throughout, and report every run.

The extraction script is [`extract.py`](extract.py):
`python3 -I docs/bench/extract.py ~/.claude/projects/<project-dir>` prints one JSON line
per build run anchored on a `build-orchestrator` (kodi 1.6 and earlier).
`KODI_BENCH_FLAT=1` anchors a run on the `/kodi.build` or `/kodi.autopilot` invocation
in the main transcript instead, for kodi 1.7 and later, where no orchestrator exists:
it counts the session's own turns plus every sub-agent it spawned before the human's
next message.

**Status of the after columns (1.7.0):** empty. The refactor landed without re-running
the regression set: each run is a 15-to-120-minute `/kodi.build` in another project
(`gplayer`, `epr`), and the two epr tickets move a shared Azure board and open PRs. Re-run
each ticket on its base commit, at least twice, on one model, then fill the table with
`KODI_BENCH_FLAT=1`. Until then every claim about speed in 1.7.0 is unmeasured.

## Appendix — every recorded build run

18 `build-orchestrator` runs across `epr` and `gplayer`. "Orphaned" lists descendants
still writing after the orchestrator's last turn: children outliving their coordinator.

| date        | project | slice                  | wall                                       | spawns | orchestrator spawns | orphaned                               |
| ----------- | ------- | ---------------------- | ------------------------------------------ | ------ | ------------------- | -------------------------------------- |
| 10-15 19:35 | epr     | KODI-1703              | 79.3                                       | 4      | 1                   | —                                      |
| 10-15 21:43 | epr     | KODI-1704              | 157.9                                      | 5      | 1                   | —                                      |
| 10-21 21:57 | gplayer | KODI-001..005          | 47.1                                       | 12     | 1                   | —                                      |
| 10-21 22:54 | gplayer | KODI-006..013          | 70.5                                       | 13     | 1                   | —                                      |
| 10-22 02:02 | gplayer | KODI-014..026          | 91.7                                       | 28     | 1                   | —                                      |
| 10-22 05:34 | gplayer | KODI-027..032          | 64.7                                       | 12     | 1                   | —                                      |
| 10-22 14:54 | gplayer | KODI-033..038          | 46.2                                       | 14     | 1                   | —                                      |
| 10-22 16:34 | gplayer | KODI-039..043          | 64.6                                       | 13     | 1                   | backend-engineer                       |
| 10-22 17:48 | gplayer | KODI-044               | 15.4                                       | 4      | 1                   | —                                      |
| 10-26 14:09 | gplayer | KODI-046..051          | 0.8                                        | 1      | 1                   | orchestrator died at once, no children |
| 10-26 14:20 | gplayer | KODI-046..051 (retry)  | 58.8                                       | 12     | 1                   | —                                      |
| 11-02 04:07 | epr     | KODI-1764              | 88.2                                       | 7      | 1                   | —                                      |
| 11-02 04:10 | epr     | KODI-1765+1766         | 186.6 active (504.5 wall, one 328-min gap) | 8      | 1                   | —                                      |
| 11-03 17:34 | epr     | KODI-1778              | 122.7                                      | 6      | 1                   | —                                      |
| 11-06 16:22 | gplayer | KODI-052..059          | 84.2                                       | 13     | 1                   | frontend-engineer                      |
| 11-06 17:55 | gplayer | KODI-057..059 (resume) | 9.8                                        | 3      | 1                   | frontend-engineer, frontend-qa         |
| 11-06 18:11 | gplayer | KODI-058..059          | 19.7                                       | 3      | 1                   | —                                      |
| 11-06 19:08 | gplayer | KODI-060               | 32.5                                       | 4      | 1                   | —                                      |

Every run that spawned at all reached depth 3. 3 of 18 runs show a child outliving the
orchestrator, and a fourth orchestrator stopped within a minute. Two gplayer runs are
resumptions written by hand after a coordinator was lost: one after a session exit, one
after a power outage. The power outage is not the design's fault; the hand-written
resume prompt it needed is.
