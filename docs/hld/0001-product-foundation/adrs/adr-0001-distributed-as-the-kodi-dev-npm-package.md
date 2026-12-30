---
id: ADR-0001
slug: distributed-as-the-kodi-dev-npm-package
name: Distributed as the kodi-dev npm package
artifact: adr
type: lightweight
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 19:22 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0001
superseded_by:
---

# Distributed as the kodi-dev npm package

## Skeleton

1. **Context** — Any project; `kodi init` once; published package and Makefile.
2. **Decision** — npm package `kodi-dev`: npx, global install, or source build.
3. **Consequences** — No global install needed; three ways to get kodi.
4. **Diagrams** — The three install paths to the `kodi` command.
5. **Open Questions** — None.

## 1. Context

- kodi installs a thin harness into any project.
- `kodi init` is required once per project, before any other command.
- The CLI is published as the npm package `kodi-dev`; its binary is `kodi` (`package.json`, `bin`).
- `make install` builds and installs the `kodi` binary globally from a local clone, with no npm registry (`Makefile`, target `install`).

## 2. Decision

- We will distribute kodi as the npm package `kodi-dev`.
- We will let a project run kodi through `npx kodi-dev`, with no global install: `npx kodi-dev init`, then `npx kodi-dev <command>`.
- We will offer a global `kodi` binary through `npm install -g kodi-dev`.
- We will offer a build and global install from a local clone through `make install`, with no npm registry.

## 3. Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
| A project starts with kodi without a global install. | positive |
| A local clone builds and installs kodi without the npm registry. | positive |
| The same command takes two forms: `npx kodi-dev <command>`, or `kodi <command>` once installed globally. | neutral |

## 4. Diagrams

### Other Diagrams

```mermaid
flowchart LR
    NPM[npm registry: kodi-dev] -->|npx kodi-dev| P[kodi in the project]
    NPM -->|npm install -g kodi-dev| G[global kodi binary]
    SRC[local clone] -->|make install| G
    G --> P
```

## 5. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
