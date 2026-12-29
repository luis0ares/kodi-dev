# Product Requirements (PRDs)

Forward-looking product specs — **what we're going to build next**. This tree is the
counterpart to the rest of `docs/`, which describes the system **as it is built today**.

| Tree | Answers | Tense |
|---|---|---|
| `docs/` (overview, backend, data-model…) | "How does it work today?" | present |
| `docs/adr/` | "Why did we decide X?" | past |
| **`docs/prd/`** | "What are we building next?" | future |
| Azure DevOps Boards (`EPR-V2` → `Issues`) | "What deferred *technical* work is queued?" | future (eng-driven) |

## Layout

All PRDs live directly in this folder, one file per PRD, numbered monotonically:

```
docs/prd/
  README.md                  # this index — tracks whether each PRD is addressed
  0000-product-vision.md     # the product vision (north star)
  0001-<slug>.md             # one PRD per feature
  0002-<slug>.md
  …
```

## Status index — is each PRD addressed?

This table is the single source of truth for whether a PRD has been addressed in the codebase.
`Addressed` reflects the PRD's `reconciliation` value: **❌ Not addressed** (`not-implemented`),
**🟡 Partially** (`partially-implemented`), **✅ Done** (`implemented`).

> **Current focus (2026-08-10): Phase 3 — the foundation of the clinical expansion.** PRDs
> **0010–0013** are `Approved` (product owner, 2026-08-10). They
> are authored as one set and are read together: **0010** configures *which metrics* a clinic
> records and which appear as summary tiles (staff and portal, independently); **0011** configures
> *which modules* a tenant has (platform-owned) and which of them reach patients (clinic-owned);
> **0012** stabilises the portal that must carry them; **0013** splits support-data ownership and
> gates what remains by its owning module. Phases 4–6 (measurement recording redesign, body
> composition, supplements, laboratory) and the parallel Calendly track get their PRDs in later
> cycles.
>
> **The foundation portfolio (0001–0009) is delivered.** Phase 1 closed 2026-07-23, Phase 2 closed
> 2026-08-07 ([`../plan/README.md`](../plan/README.md)). PRD **0001** closed last, on 2026-08-09:
> its FR-4 Twilio / SendGrid / Stripe / Calendly doubles are **transferred** to the slices that
> build those integrations — a standing team decision that had simply never been written down — so
> they are scope moved, not work owed. Further feature PRDs are authored in their own cycles by the
> `detail` agent (`/oplan`).

| PRD | Title | Status | Addressed? |
|---|---|---|---|
| [0000](0000-product-vision.md) | Product Vision | Approved | — (vision) |
| [0001](0001-testing-infrastructure.md) | Testing Infrastructure Expansion | Shipped | ✅ Done |
| [0002](0002-cicd-pipeline.md) | CI Pipeline | Shipped | ✅ Done |
| [0003](0003-security-hardening.md) | Security Hardening | Shipped | ✅ Done |
| [0004](0004-audit-logging-observability.md) | Audit Logging & Observability | Shipped | ✅ Done |
| [0005](0005-gdpr-compliance.md) | GDPR Compliance & Data Retention | Shipped | ✅ Done |
| [0006](0006-rbac-separation-of-duties.md) | RBAC & Separation of Duties (PHI Segregation) | Shipped | ✅ Done |
| [0007](0007-localization-foundation.md) | Localization Foundation (i18n + Locale-Aware Data + Generic Login Shell) | Shipped | ✅ Done |
| [0008](0008-single-tenant-suppression.md) | Tenant/Clinic Selector Suppression (Single-Clinic Principals) | Shipped | ✅ Done |
| [0009](0009-document-handling.md) | Document Handling (In-Platform Viewer, Upload Validation & Audited Deletion) | Shipped | ✅ Done |
| [0010](0010-clinical-metric-registry-and-panel-configuration.md) | Clinical Metric Registry & Panel Configuration | Approved | ❌ Not addressed |
| [0011](0011-module-entitlement-and-portal-visibility.md) | Module Entitlement & Portal Visibility | Approved | ❌ Not addressed |
| [0012](0012-patient-portal-stabilisation.md) | Patient-Portal Stabilisation | Approved | ❌ Not addressed |
| [0013](0013-support-data-ownership-and-module-gating.md) | Support-Data Ownership & Module Gating | Approved | ❌ Not addressed |

> **Regenerated from front-matter 2026-08-09.** This table had drifted badly from the files it
> indexes — 0004 read `Draft / ❌` against its own `implemented` front-matter, 0008 read `🟡`
> against its own `implemented`, and 0006 read `❌` months after the RBAC leg shipped. **Every row
> above is now derived from the target file's `status:` and `reconciliation:` values**, so the two
> layers cannot disagree. Keep it that way: add a row for every new `000N-*.md`, and re-derive
> **Status** / **Addressed?** from front-matter rather than editing them independently.

## Conventions

- **Numbering:** monotonic, never reused (same discipline as `docs/adr/`). `0000` is reserved
  for the product vision.
- **Status lifecycle:** `Draft → Approved → In Progress → Shipped → Superseded` (front-matter
  `status`).
- **Addressed tracking:** the front-matter `reconciliation` field
  (`not-implemented | partially-implemented | implemented`) drives the **Addressed?** column above.
- **Close the drift loop:** when a PRD reaches `Shipped`, update the affected `docs/` pages and
  mark it `implemented`. Decisions a PRD forces become ADRs in `docs/adr/`.

## How these get generated

Use the **`detail`** agent (`/oplan`) to turn a discussion into a PRD. It writes the file into this
folder with the next free number and keeps this README's status index up to date.
