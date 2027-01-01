# Layout, IDs and front matter

## Where artifacts live

`<hld>/` is the `hld` path named by `paths` in `.claude/kodi-dev.yaml` (default
`docs/hld`). Each HLD owns one folder; everything derived from it lives inside.

```text
<hld>/
└── 0001-<hld-slug>/
    ├── hld-0001-<hld-slug>.md
    ├── prds/prd-0003-<slug>.md
    ├── fdds/fdd-0002-<slug>.md
    ├── adrs/adr-0007-<slug>.md
    └── tickets/task-0012-<slug>.md
```

`paths` holds only two entries: `design` (design artifacts) and `hld`. A folder under
`docs/kodi-v1/` (`docs/kodi-v1/prd`, `docs/kodi-v1/adr`, `docs/kodi-v1/tickets`, …) is what
`kodi upgrade` moved there from the 1.x layout: history, read-only, never a place to
write.

## IDs

| Kind | ID | Example file |
|---|---|---|
| HLD | `HLD-NNNN` | `hld-0001-<slug>.md` |
| PRD | `PRD-NNNN` | `prds/prd-0003-<slug>.md` |
| FDD | `FDD-NNNN` | `fdds/fdd-0002-<slug>.md` |
| ADR | `ADR-NNNN` | `adrs/adr-0007-<slug>.md` |
| Ticket | `TASK-NNNN` | `tickets/task-0012-<slug>.md` |

- **Numbering restarted in kodi 2**, from `0001` for every kind. Old numbers under
  `docs/kodi-v1/` do not count and are never reused as references.
- **Numbering is global per kind.** There is one `ADR-0007` in the whole project, whatever
  HLD folder it sits in. Never compute a number yourself.
- **Always refer to an artifact by its ID.** Resolve an ID to its path with the CLI.
- **IDs inside a document** (`FR-01`, `NFR-01`, `US-01`, `BR-01`, `UC-01`, `ST-01`) are
  unique within that document only. Cite them as `PRD-0003#FR-02`.

```bash
kodi spec get PRD-0003            # path and front matter of one artifact, and what its approval changes
kodi spec get PRD-0003 --json
kodi spec list                    # every artifact: ID, type, status, open questions, name
kodi spec list prd --status draft
kodi spec next-id adr             # the ID the next ADR would get; creates nothing
```

## Front matter

Written and maintained by the CLI. Read it; never edit it.

| Field | In | Meaning |
|---|---|---|
| `id` | all | The artifact's ID |
| `slug` | all | kebab-case; part of the file name |
| `name` | all | Human-readable name |
| `artifact` | all | `hld`, `prd`, `fdd`, `adr` or `ticket` |
| `type` | all | The variant; it decides the sections (see each artifact's reference) |
| `status` | all | Documents: `draft`, `review`, `approved`, `amended`, `superseded`, `deprecated` (HLD: `draft`, `approved`). Tickets: `Pending`, `In progress`, `To review`, `Done` (absent from the file with Azure DevOps, where Boards holds it) |
| `author` | all | `Full Name <email>` |
| `created` | all | `YYYY-MM-DD HH:MM (UTC±HH:MM)` |
| `approved_by` | all but Azure DevOps tickets | `Full Name <email>` of the git user who ran the approval after the human's answer; only on an `approved`, `amended`, `superseded` or `deprecated` document or a `Done` local ticket; removed when an HLD is reopened |
| `approved_at` | all but Azure DevOps tickets | When it was approved, in the format of `created`; written and removed with `approved_by` |
| `open_questions` | all | Number of filled rows in the Open Questions section |
| `derived_from` | prd, fdd, adr, ticket | IDs this artifact originates from |
| `related_adrs` | prd, fdd, ticket | ADRs that bind this artifact |
| `depends_on` | ticket | Tickets that must be `Done` before this one starts |
| `azure` | ticket | What only Azure DevOps knows: `work_item` (the issue on Boards; Azure boards only) and `pr` (the pull request, once there is one) |
| `superseded_by` | prd, fdd, adr | The artifact of the same kind that replaces this one; this one becomes `superseded` when that one is approved. Empty until a replacement is named |
| `supersedes` | prd, fdd, adr | The artifacts this one replaces, with the corrections taken along; absent when there is none |
| `amended_by` | prd, fdd, adr | The artifacts that correct this one, approved or waiting; absent when there is none |
| `amends` | prd, fdd, adr | The one artifact this one corrects; absent when it corrects none |
| `deprecated_reason` | prd, fdd, adr | Why it stopped being true; only on a `deprecated` artifact |

## Changing links

```bash
kodi spec link FDD-0002 --from PRD-0003        # add to derived_from
kodi spec link PRD-0003 --adr ADR-0007         # add to related_adrs
kodi spec link PRD-0003 --adr ADR-0007 --remove
```

Every ID must already exist. A link to an artifact of the wrong kind is refused, and so is
any change to the links of an ADR in force.

`kodi spec supersede` and `kodi spec amend` write the links between a document and the one
that replaces or corrects it, on both files. See `references/lifecycle.md`.
