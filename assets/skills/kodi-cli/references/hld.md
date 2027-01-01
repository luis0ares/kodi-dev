# HLD — High-Level Design

The root of every planning. It describes a feature or a module at a high level and is
the document PRDs, ADRs and FDDs originate from. It replaces the old plan. Its ID
identifies the whole planning: `/kodi-clarify` and `/kodi-tasks` both take it.

## Types

| `type` | Use for |
|---|---|
| `feature` | One feature |
| `module` | A module: a group of related features |

Both types have the same sections.

## Create

```bash
kodi spec new hld --type feature --name "Notification preferences"
kodi spec new hld --type module --name "Billing" --slug billing
```

Creates `<hld>/<NNNN>-<slug>/hld-<NNNN>-<slug>.md` in `draft` and prints the ID and
path. The type cannot be changed afterwards.

## Fill

| Section | What goes in |
|---|---|
| Overview | What, for whom, why: one line each |
| Background and Problem | Facts about the current situation, one per bullet. Start with the owner's story, quoted verbatim |
| Goals and Non-Goals | Outcomes with `G-NN` IDs; what is explicitly out |
| Proposed Solution | The capabilities delivered. No implementation detail |
| High-Level Architecture | Components (new or existing) and how they interact |
| External Dependencies and Integrations | Systems, services and teams relied on |
| Key Decisions | Decisions made or pending, and each document in force this work corrects, replaces or deprecates, with the reason; mark the ones that need an ADR |
| Non-Functional Considerations | Performance, security, scalability, availability, compliance |
| Assumptions and Constraints | Unverified beliefs; fixed limits with their type |
| Risks | Risk, likelihood, impact, mitigation |
| Derived Artifacts | The PRDs, ADRs and FDDs you expect. Fill artifact, type and name; **leave ID empty** |
| Diagrams | Optional. C4 Level 1 (`C4Context`) and Level 2 (`C4Container`), plus any Mermaid |
| Open Questions | Everything still unknown |

- **Derived Artifacts is the plan for what comes next.** The real links (`derived_from`)
  are the truth: `kodi spec lint <HLD-ID> --fix` rewrites this table from them, filling
  IDs and adding unplanned rows, and keeps the planned rows that have no ID yet.
- Keep it high level. Requirements belong in PRDs, behaviour in FDDs, decisions in ADRs.

## Approve

The HLD can be approved only with **zero open questions**. Only the human approves, by
answering its approval question (the `kodi-cli` skill, "The approval question"); on
`Approve` you run the command:

```bash
kodi spec lint HLD-0001 --fix
kodi spec get HLD-0001                   # open_questions must be 0
kodi spec set-status HLD-0001 approved   # only after the human's Approve
```

Until then no PRD, ADR or FDD can be created from it.

## Ready for tickets

```bash
kodi spec ready HLD-0001
```

See `references/lifecycle.md`.

## Follow-ups

Small changes and leftovers are never built without an HLD. Gather them in one HLD in
`draft` (one capability per follow-up) and let it follow the normal flow.
