---
name: kodi-cli
description: >-
  How to drive the kodi CLI to create and manage every kodi artifact: HLDs, PRDs, FDDs,
  ADRs, tickets with their sub tasks, and pull requests, across the active provider
  (local / Azure DevOps). Use this whenever you need to create, fill, link, lint or
  change the status of an HLD, PRD, FDD or ADR; to create, list, update or transition a
  ticket or a sub task; to check whether an HLD is ready for tickets; or to open, edit,
  list or abandon a pull request. kodi is the sanctioned path: the CLI creates every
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
- **Only a human approves.** You may move an artifact from `draft` to `review`. You
  never set `approved` or a ticket's `Done`. You may name the replacement of an
  `approved` PRD, FDD or ADR (`kodi spec supersede`); the old one is deprecated when the
  human approves the new one.
- **Remote mutations are dry-run by default.** A create, update or delete against a
  remote provider prints the provider command and does nothing until you add `--yes`.
- **Go through `kodi`.** Raw `az repos pr` and `az boards` are denied by the project
  permissions.
- **`--json`** is available on most commands when you need machine-readable output.

## Which reference to read

All paths are relative to this skill's folder.

| You are about to | Read |
|---|---|
| Find where an artifact lives, resolve an ID, or understand the front matter | `references/layout-and-ids.md` |
| Change a status, check what blocks the next step, or resolve open questions | `references/lifecycle.md` |
| Create or fill an HLD, or check whether one is ready for tickets | `references/hld.md` |
| Create or fill a PRD, or choose its type | `references/prd.md` |
| Create or fill an FDD, or decide whether a PRD topic needs one | `references/fdd.md` |
| Create, fill or replace an ADR | `references/adr.md` |
| Create, start, update or hand off a ticket, or work with sub tasks | `references/tickets.md` |
| Run the project's checks | `references/gate.md` |
| Open, edit, list or abandon a pull request | `references/pull-requests.md` |
| List or open a design artifact | `references/design-artifacts.md` |

## The chain in one table

| Artifact | Comes from | Created when |
|---|---|---|
| HLD | The user story | `/kodi-plan` starts |
| PRD | An approved HLD, or a parent PRD | The HLD is `approved` |
| ADR | An HLD, PRD or FDD | The HLD is `approved` and a decision is forced |
| FDD | A PRD | A PRD topic needs more detail than a PRD holds |
| Ticket | PRDs and FDDs | The HLD and everything derived from it is `approved` with no open questions |

Every piece of work goes through an HLD, however small.
