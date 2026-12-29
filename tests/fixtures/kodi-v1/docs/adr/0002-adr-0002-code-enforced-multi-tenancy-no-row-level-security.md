---
name: ADR 0002 — Code-enforced multi-tenancy (no Row-Level Security)
description: ""
type: adr
---

# ADR 0002 — Code-enforced multi-tenancy (no Row-Level Security)

**Status:** Accepted (observed in code) · **Confidence:** High

## Context
A single deployment serves many clinics. Tenant data must be isolated. Options included Postgres
Row-Level Security (RLS), separate schemas/databases per tenant, or application-level filtering.

## Decision
Enforce isolation **in application code**. Tenant-scoped tables carry a `tenant_id` column
(`TenantScopedMixin`). The staff JWT carries `tenant_id`; use cases receive it and repositories
filter `Model.tenant_id == tenant_id` directly. Child tables also carry `tenant_id`, avoiding
transitive joins. Cross-tenant access on a child resource raises `ResourceNotFound` (404), not
403, to avoid confirming existence. No Postgres RLS is used.

## Evidence
- `app/core/db.py:TenantScopedMixin` (`tenant_id` FK, `ON DELETE RESTRICT`, indexed).
- `backend/CLAUDE.md` "Tenant Isolation" section documents the rules.
- Migration `016_tenant_id_isolation.py`; association tables carry `tenant_id`
  (`app/models/user.py`).
- `backend/tests/integration/test_tenant_isolation.py`.

## Consequences
- (+) No dependency on DB-specific RLS; simple to reason about per query.
- (+) Composite uniqueness `(tenant_id, field)` allows the same email/username across tenants.
- (−) Isolation depends on every query remembering the filter — a missed `where` is a data leak.
  Mitigated by the "child tables carry tenant_id" rule and the defense-in-depth assertion.
- (−) No database-level backstop if application code is wrong. This is an accepted residual risk;
  enabling Postgres Row-Level Security is the recommended defense-in-depth hardening should a
  DB-level backstop later be wanted.