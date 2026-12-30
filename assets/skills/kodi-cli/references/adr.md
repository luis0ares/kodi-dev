# ADR — Architecture Decision Record

WHY one specific technical decision was made. ADR is law: follow every `approved` ADR.

## When to create one

Only when the work forces a decision that binds code outside itself: a table shared
across modules, a new dependency, a new queue, a boundary change, a new external
service. Not for choices local to one feature.

When an `approved` ADR forbids what the story asks, create nothing. Quote the ADR line
to the human and stop.

## Types

| `type` | Use for | Sections |
|---|---|---|
| `lightweight` | An obvious choice, or little to compare | Context; Decision; Consequences; Diagrams; Open Questions |
| `full` | Several options were weighed | Context and Problem Statement; Decision Drivers; Considered Options; Decision Outcome; Pros and Cons of the Options; More Information; Diagrams; Open Questions |

The type is required and never changes after creation.

## Create

```bash
kodi spec new adr --type lightweight --name "Use the existing job queue" --from HLD-0001
kodi spec new adr --type full --name "Message broker" --from FDD-0002 --link-back
```

- `--from` is required: an HLD, PRD or FDD. The root HLD must be `approved`; a PRD or FDD
  named here may still be `draft`.
- `--link-back` adds the new ADR to `related_adrs` of each PRD or FDD in `--from`.
- The file lands in `adrs/` of the HLD's folder, in `draft`.

## Fill

- **Context:** facts, one per bullet. Not opinions.
- **Decision** (`lightweight`): one bullet per decision point, each starting with
  "We will".
- **Considered Options** (`full`): at least two. **Pros and Cons** has one block per
  option, in the same order. The chosen option must be one of them.
- **Consequences:** each one typed `positive`, `negative` or `neutral`.
- **Diagrams** are optional: the C4 level the decision changes (Level 1, 2 or 3).
- An ADR may raise open questions when it is created. It stays `draft` until they are
  resolved.

## Status

```bash
kodi spec lint ADR-0007 --fix
kodi spec set-status ADR-0007 review
```

- Approval is the human's, by answering the ADR's approval question; on `Approve` you
  run `kodi spec set-status ADR-0007 approved`.
- **An approved ADR is never edited.** A hook blocks it. To change a decision, replace
  the ADR.

## Replace a decision

1. Create the new ADR.
2. Name it as the replacement of the old one:

```bash
kodi spec supersede ADR-0007 --by ADR-0011
```

The old ADR records `superseded_by: ADR-0011` and stays `approved`. When the human
approves ADR-0011, the old one becomes `deprecated`. A PRD or an FDD is replaced the
same way.
