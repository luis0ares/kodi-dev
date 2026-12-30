---
id: ADR-0005
slug: one-folder-per-hld-global-numbering-the-cli-owns-front-matte
name: One folder per HLD, global numbering, the CLI owns front matter
artifact: adr
type: lightweight
status: approved
author: LuisMSoares <luisedu.soares@outlook.com>
created: 2026-12-29 19:34 (UTC-03:00)
open_questions: 0
derived_from:
  - HLD-0003
superseded_by:
---

# One folder per HLD, global numbering, the CLI owns front matter

## Skeleton

1. **Context** — Folder per HLD; global IDs; CLI writes the front matter.
2. **Decision** — Folder per HLD; CLI computes numbers, owns front matter.
3. **Consequences** — One file per ID; hand-edited front matter fails lint.
4. **Diagrams** — The folder layout of one HLD.
5. **Open Questions** — None.

## 1. Context

- Each HLD owns one folder `<hld>/NNNN-<slug>/`, holding `hld-NNNN-<slug>.md` and the sub-folders `prds/`, `fdds/`, `adrs/` and `tickets/` (`src/spec/store.ts`, lines 30 and 82-98).
- The `<hld>` folder is `paths.hld` of the project configuration (HLD-0002); its default is `docs/hld`. Changing it does not move what is already in the old folder.
- IDs are `HLD-NNNN`, `PRD-NNNN`, `FDD-NNNN`, `ADR-NNNN` and `TASK-NNNN` (`src/spec/store.ts`, line 21).
- Numbering is global per kind: there is one `ADR-0007` in a project, whatever HLD folder holds it, "so an ID resolves to one file whatever folder holds it" (`src/spec/store.ts`, lines 14-15).
- The CLI computes every number: the next one of a kind is the highest in the project plus one (`src/spec/store.ts`, lines 164-176).
- `kodi spec new` scaffolds the file from the template of its type, with every template comment stripped, in `draft`, and fills the front matter: ID, slug, name, type, status, author from `git config`, date, `open_questions` and the links (`src/spec/lifecycle.ts`, line 143).
- An agent fills what the CLI created; it never writes an artifact file, picks its number or edits its front matter.
- `kodi spec lint` rejects any other front-matter shape: the fields must be exactly the expected ones, in that order (`src/spec/lint.ts`, lines 121-129).
- `kodi spec lint --fix` rewrites only what the CLI owns: `open_questions` and an HLD's Derived Artifacts table (`src/spec/lint.ts`, line 496).
- Nothing in the archive folder for 1.x artifacts is read, numbered or written.
- HLD-0003 gives the reason: the CLI creates every artifact, so numbering, front matter and the derivation gates stay deterministic and an agent only fills the body.

## 2. Decision

- We will give each HLD one folder, holding the HLD file and its PRDs, FDDs, ADRs and tickets in `prds/`, `fdds/`, `adrs/` and `tickets/`.
- We will number each kind globally, across every HLD folder, so an ID resolves to one file.
- We will have the CLI compute every number; no agent picks one.
- We will have the CLI create every artifact file from the template of its type and fill its front matter.
- We will let an agent fill only the body; it never writes an artifact file or edits its front matter.
- We will have `kodi spec lint` reject any other front-matter shape, and `--fix` rewrite only what the CLI owns.

## 3. Consequences

| Consequence | Type (positive / negative / neutral) |
|---|---|
| An ID resolves to one file, whatever HLD folder holds it. | positive |
| Numbering and front matter stay deterministic. | positive |
| Front matter edited by hand fails lint, and a document with a lint error cannot leave `draft`. | positive |
| An agent changes links and the open-question count only through `kodi spec link`, `kodi spec index` and `kodi spec lint --fix`. | neutral |
| Changing the `hld` folder does not move what is already in the old one. | neutral |

## 4. Diagrams

### Other Diagrams

```mermaid
flowchart TD
    R["&lt;hld&gt;/ (paths.hld)"] --> F["0001-&lt;hld-slug&gt;/"]
    F --> H["hld-0001-&lt;hld-slug&gt;.md"]
    F --> P["prds/prd-0003-&lt;slug&gt;.md"]
    F --> D["fdds/fdd-0002-&lt;slug&gt;.md"]
    F --> A["adrs/adr-0007-&lt;slug&gt;.md"]
    F --> T["tickets/task-0012-&lt;slug&gt;.md"]
```

## 5. Open Questions

| # | Question | Owner | Due |
|---|---|---|---|
