---
name: Phase 0 — Shipped Baseline (Delivered Foundation)
description: ""
type: plan
---

# Phase 0 — Shipped Baseline (Delivered Foundation)

> **Status:** ✅ Done · **Retrospective — seeds no tickets.**
> This phase records the delivered foundation the rest of the roadmap builds on: the
> pre-PRD platform (core clinical domains), the binding architecture decisions
> (ADRs 0001–0014), and the one PRD already shipped (0002, CI Pipeline). `/tickets`
> does **not** run against Phase 0.

## Goal / theme

Establish that this is a **brownfield** program: a mature, pre-production platform is
already built and its architecture is ADR-governed. Phase 0 is the "you are here"
baseline — it is the delivered value Phase 1 hardens and Phase 2 extends.

## Included PRD(s)

- **[PRD 0002 — CI Pipeline](../prd/0002-cicd-pipeline.md)** — Shipped · ✅ Done.
  A from-scratch **Azure Pipelines** CI: parallel backend (`ruff` + `ty` + pytest with
  coverage) and frontend (lint + `vitest --coverage`) jobs, a coverage gate (backend
  ≥80% / frontend ≥70%), then a sequenced Playwright E2E job against a purpose-built
  Docker Compose stack, with coverage + report artifacts. **CI only — no CD.**

## Delivered foundation (pre-PRD, no ticket needed)

The built platform this plan assumes as given (per the ADR registry `../adr/` and `../diagrams/`):

- **17 use-case domains** live under `app/use_cases/<domain>/` with matching models,
  repositories, routes, and schemas, mirrored on the frontend as typed services + hooks:
  auth, user, tenant, platform, department, patient, patient_link, allergy, condition,
  medical_note, measurement, medication, active_ingredient, drug, document, questionnaire,
  support.
- **Three-audience cookie auth** (staff / platform / portal) dispatched by JWT `kind`.
- **Encrypted document storage** + tokenized download *(the app-level Fernet envelope was
  later removed by ADR 0018 / KODI-1202 — documents now rest under Azure SSE-CMK; the
  tokenized download survives)*; **Redis opaque rotating sessions**;
  **code-enforced multi-tenancy**; **Snowflake IDs** serialized as strings.
- A working **backend `pytest`** unit + integration suite (testcontainers + `fakeredis`),
  a **frontend `vitest`** unit suite, and a **Playwright E2E** pack (~10 specs).

## Governing ADRs (existing — binding, delivered)

All are recorded and enforced; no new ADR is authored in Phase 0.

| ADR | Decision |
|---|---|
| 0001 | Clean Architecture layering (routes → use cases → repositories → models) |
| 0002 | Code-enforced multi-tenancy (no RLS) |
| 0003 | Redis-backed opaque, rotating refresh sessions |
| 0004 | Unified cookie auth, dispatched by JWT `kind` |
| 0005 | Snowflake IDs as primary keys (string-serialized in DTOs) |
| 0006 | Encrypted document storage + tokenized download *(since superseded by ADR 0018 — envelope removed, tokenized download carried forward)* |
| 0007 | Two-phase staff login (pre-auth → tenant select) |
| 0008 | Portal accounts + patient links (multi-clinic) |
| 0009 | Canonical `fastapi-clean-arch` structure is binding |
| 0010 | Decommission the staff `root` role (platform user is sole superuser) |
| 0011 | Invitation-only staff onboarding + credentials |
| 0012 | CSRF enforcement (double-submit) + declared exemptions |
| 0013 | Authentication-event logging (structured security stream) |
| 0014 | Account lockout on repeated failed logins |

> Note: ADRs 0012–0014 record decisions already evidenced in code and partly overlap
> Phase-1 PRD 0003's scope (CSRF, auth-event logging, lockout). They are counted here as
> *delivered decisions*; the *remaining enforcement/wiring* those PRDs still call for
> belongs to Phase 1.

## Key deliverables (delivered)

- The Azure Pipelines CI definition gating every PR on lint, type-check, backend +
  frontend tests with coverage, then E2E — with artifacts (PRD 0002).
- The built clinical platform and its ADR-governed architecture (above).

## Acceptance signals (already met — for reference)

- The per-area gates from the project DoD are green and reproducible:
  - **Backend:** `make gate-backend` → `cd backend && uv run task ci && uv run task test`
    (`ty check ./app && ruff check ./app`; then `ruff format` + `compileall` + `pytest
    --cov=app`), backend coverage **≥80%** (currently ~90%).
  - **Frontend:** `make gate-frontend` → `cd frontend && pnpm exec tsc --noEmit && pnpm
    lint && pnpm test`, frontend coverage **≥70%** (currently ~92% over the logic layer).
  - **E2E:** `make gate-e2e` / `make gate-e2e-headless` → `scripts/e2e.sh` (ephemeral
    `epr-e2e` stack behind Traefik `:7001`).
  - **Secret scan:** `make gate-secrets` → gitleaks over working tree + full history.
- PRD 0002 "Done when": the pipeline runs backend/frontend in parallel, blocks merge below
  either coverage target, runs E2E only after both pass, and uploads coverage + Playwright
  artifacts.

## Dependencies

- None inbound. Phase 0 is the root of the roadmap; Phases 1 and 2 depend on it (and on the
  test/CI harness it provides).

## Ticket-seeding notes

- **None.** Phase 0 is retrospective and seeds no `/tickets` work. It exists so later phases
  have an explicit, ADR-anchored baseline to build against and so no delivered PRD (0002) is
  left unmapped.
