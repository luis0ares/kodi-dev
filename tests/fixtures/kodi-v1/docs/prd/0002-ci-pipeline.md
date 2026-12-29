---
name: CI Pipeline
description: ""
type: prd
PRD: 2
title: CI Pipeline
status: Shipped
owner: Rafael D'Addio (Product Owner) + Luis Eduardo Soares (Technical Lead)
client: Martina Linarić (NutriMarLin)
created: 2026-06-21
sources:
  - 0000-product-vision.md
affects-docs:
  - ../../CLAUDE.md
related-adrs: []
reconciliation: implemented
---

# PRD 0002 — CI Pipeline

## 1. Problem Statement
There is **no CI** on the Azure DevOps repository. The former `.github/workflows/e2e.yml` (GitHub Actions Playwright) has been **removed** — its syntax does not apply to Azure Pipelines, so the pipeline is built from scratch. Today the backend `pytest` unit + integration suites, the frontend `vitest` unit suite, and the Playwright E2E pack all run **only locally**; nothing is linted, type-checked, or tested on a PR, there is no coverage gate, and regressions/coverage drops can merge unnoticed. Phase 1 needs every PR linted, type-checked, and tested with coverage gating enforced before merge, plus E2E validation — all as a new **Azure Pipelines** definition.

## 2. Solution & Goals
A new **Azure Pipelines CI** (`azure-pipelines.yml`) that gates merges on lint, type-check, the full backend suite + frontend unit suite with coverage, and Playwright E2E.
- Run the **backend** checks (`ruff` + `ty` + unit/integration with coverage) and the **frontend** checks (lint + `vitest --coverage`) **in parallel**.
- **Only after both pass**, run **Playwright E2E** against a stack provisioned by a **purpose-built Docker Compose** that the Azure agent brings up.
- **Fail the build when backend coverage < 80% or frontend coverage < 70%.**
- Upload backend + frontend coverage and the Playwright report as pipeline artifacts.
- **CI only — no CD.** No deploy job at this time.

## 3. User Stories
1. As a developer, I want PR checks to block merge when backend or frontend coverage drops below target so quality is enforced without manual policing.
2. As a developer, I want lint + type-check to run in CI so style/type errors are caught before review.
3. As a developer, I want backend unit + integration and frontend unit tests to run on every relevant PR so regressions are caught.
4. As a developer, I want backend and frontend checks to run in parallel and E2E to run only after both are green, so feedback is fast and E2E isn't wasted on a broken build.
5. As a reviewer, I want coverage and Playwright artifacts on the run so I can inspect results.
6. As a dev lead, I want E2E to run against a dedicated Docker Compose stack the pipeline spins up, so the E2E environment is reproducible on the Azure agent.

## 4. Functional Requirements
1. An Azure Pipelines definition (`azure-pipelines.yml`) triggers on PRs and pushes touching `backend/**` and `frontend/**`.
2. Two parallel jobs run first:
   - **backend**: `uv sync`, `uv run task ci` (`ty check` + `ruff check`), `ruff format --check`, and backend unit + integration via `pytest` with `pytest-cov`, with Postgres 16 + Redis available.
   - **frontend**: `pnpm install`, lint, and `pnpm test --coverage` (vitest).
3. A **coverage gate** fails the run if **backend < 80%** or **frontend < 70%**.
4. An **E2E job** runs **only after both the backend and frontend jobs succeed** (`dependsOn`). It brings up the application stack via a **purpose-built E2E Docker Compose** and runs Playwright (`pnpm test:e2e`) against it.
5. Backend + frontend coverage reports (XML/HTML) and the Playwright report are uploaded as pipeline artifacts.
6. The backend and frontend gates block merge independently; the E2E gate blocks merge after them.

## 5. Implementation Decisions
- **One new Azure Pipelines definition** (`azure-pipelines.yml`), built from scratch (no prior Azure pipeline exists). It invokes the existing commands — `uv run task ci`, `pytest` + `pytest-cov`, `pnpm test --coverage`, `pnpm test:e2e` — so the test/lint commands are the single seam and stay identical locally and in CI. **No app-code seam.**
- **Stage/job topology:** a `tests` stage with two **parallel** jobs (`backend`, `frontend`), then an `e2e` job (or stage) with `dependsOn: [backend, frontend]` so E2E runs only on an all-green build.
- **E2E environment via a new Docker Compose:** a **dedicated CI/E2E compose file is built from scratch** (the existing root `docker-compose.yml` is **not** reused for this — it is to be redone separately). This compose provisions the app stack the E2E pack needs — Postgres 16, Redis, backend (with `ENVIRONMENT=TEST` and the shortened `JWT_ACCESS_EXPIRATION` the session-persistence scenario requires), and frontend — so the Azure agent can bring it up reproducibly. Playwright targets the composed frontend via `E2E_BASE_URL`, then the report is collected as an artifact.
- **Postgres 16** is the dev/prod engine standard; the integration and E2E databases run on 16. No version-migration work is required.
- Coverage gating consumes the `pytest-cov` (backend) and vitest-coverage (frontend) outputs from [0001](0001-testing-infrastructure.md); CI enforces the thresholds, it does not define the tooling.
- The Playwright config's `["github"]` reporter is GitHub-Actions-specific and is replaced with the HTML (+ JUnit, for Azure test reporting) reporter as part of building this setup.
- **No CD.** No deploy job is in scope; deployment is deferred entirely (see §9). **No new ADR is required for the CI itself.**
- **Data model:** none.

## 6. Security & Compliance
CI secrets (`FERNET_KEY`, `JWT_SECRET`, etc.) come from **Azure Pipelines secret variables / variable groups**, never committed. A secret scan runs in CI (paired with [0003](0003-security-hardening.md)); any SAST findings are triaged before merge. Logs must not leak secrets. The CI database/stack must never use production data.

## 7. Testing Decisions
- **What good looks like:** the pipeline is validated by behaviour, not config inspection — a PR that deliberately drops backend or frontend coverage below target must fail the gate; a green build must run E2E and produce the coverage + Playwright artifacts; a failing backend or frontend job must prevent E2E from running.
- **Modules tested:** the pipeline itself plus the suites it invokes (owned by [0001](0001-testing-infrastructure.md)).
- **Prior art:** none in-repo for Azure Pipelines — this setup, including the E2E compose, is built from scratch. The local Playwright prerequisites (Postgres 16 + Redis + backend on :8000 + frontend on :8080) are the reference for the composed E2E environment.

## 8. Reconciliation with As-Built
**Exists:** backend `pytest` unit + integration suites; frontend `vitest` unit suite; Playwright E2E specs under `frontend/tests/e2e`; `taskipy` tasks (`ci`, `test`, `auhead`). All of these **run only locally** — there is **no CI**. The former `.github/workflows/e2e.yml` has been **removed**. **To build from scratch:** the entire Azure Pipelines CI — parallel backend + frontend lint/type-check/test jobs, coverage gating (backend ≥80%, frontend ≥70%), a sequenced E2E job, a dedicated E2E Docker Compose for the Azure agent, and coverage + report artifact uploads. ~~*Reconciliation: not-implemented.*~~

> **Reconciliation: implemented (delivered in Phase 0; marker corrected 2026-08-09).** The
> paragraph above describes the **pre-build** state; its trailing marker was never updated when
> the pipeline landed, so it contradicted this PRD's own front-matter (`status: Shipped`,
> `reconciliation: implemented`). Delivered by `#1158` (PR-gate pipeline) and `#1159` (E2E
> pipeline): [`azure/pull-request.az.yaml`](../../azure/pull-request.az.yaml) runs the backend and
> frontend jobs in parallel and **enforces both coverage floors from CI** —
> `pytest --cov=app --cov-fail-under=80` and `vitest run --coverage.thresholds.lines=70
> --coverage.thresholds.statements=70` — publishing both coverage sets plus the Playwright report
> as artifacts; [`azure/end-to-end.az.yaml`](../../azure/end-to-end.az.yaml) runs the E2E leg.
> **CI only, no CD**, as scoped. `fail_under` is deliberately **not** set in
> `backend/pyproject.toml` (`[tool.coverage.report]`) — the floor is enforced by the CI flag,
> which is this PRD's own decision, not a gap.

## 9. Out of Scope / Non-Goals
- The tests and coverage tooling themselves ([0001](0001-testing-infrastructure.md)).
- **CD / deployment of any kind** — no deploy job, no environment selection, no staging/prod mechanics. Deferred entirely.
- The root `docker-compose.yml` rework (a separate effort); this PRD only builds the dedicated E2E compose the pipeline consumes.
- Prod-like E2E compose realism and blue/green prod mechanics.

## 10. Risks & Open Questions
- **Docker-in-CI** is required both for integration tests (testcontainers) and for the composed E2E stack — ensure the Azure agent (hosted or self-hosted) supports Docker Compose, or wire Postgres/Redis as pipeline service resources.
- **E2E compose shape:** the new compose must reproduce the backend config the Playwright pack assumes (`ENVIRONMENT=TEST`, shortened `JWT_ACCESS_EXPIRATION` for the session-persistence scenario, Redis availability) — get this right so E2E is representative.
- **Parallel-then-gate wiring:** confirm `dependsOn` semantics so E2E is skipped (not silently passed) when either upstream job fails.

## 11. Rollout & Acceptance Criteria
- **MVP:** parallel backend + frontend lint/type-check/test jobs with coverage gates (backend ≥80%, frontend ≥70%) on PRs.
- **v1.1:** E2E job sequenced after both pass, running Playwright against the dedicated Docker Compose stack; coverage + Playwright artifacts uploaded.
- **Done when:** the Azure pipeline is green on PRs, runs backend and frontend checks in parallel, blocks merge below either coverage target, runs E2E only after both pass against the purpose-built composed stack, and uploads backend + frontend coverage + the Playwright report as artifacts.

## 12. Further Notes
Depends on [0001](0001-testing-infrastructure.md) for the suites/coverage tooling. CD (deployment) is out of scope for now and will be picked up as a separate, later concern once a target environment is chosen.
