---
name: ADR 0005 — Snowflake IDs as primary keys
description: ""
type: adr
---

# ADR 0005 — Snowflake IDs as primary keys

**Status:** Accepted (observed in code) · **Confidence:** High

## Context
Primary keys needed to be unique, non-guessable-ish, and safely generable without a central
sequence — useful in a multi-tenant system and for future distribution.

## Decision
Use **Snowflake IDs** (64-bit, time-ordered) as the `id` for all domain tables, generated in the
application (`generate_snowflake_id`) rather than by a DB sequence. Columns are `BIGINT`.

## Evidence
- `app/core/db.py:BaseMixin` — `id: BigInteger primary_key default=generate_snowflake_id`.
- `app/lib/types.py:generate_snowflake_id`; `snowflake-id` dependency in `pyproject.toml`.
- `INSTANCE_ID` config bounded to `0..1023` (`core/config/base.py`) — the worker/instance bits.

## Consequences
- (+) Roughly time-sortable, globally unique IDs without DB round-trips or sequence contention.
- (+) Harder to enumerate than small serial integers.
- (−) Requires a unique `INSTANCE_ID` per running instance to avoid collisions; a shared default
  (1023) across many instances would be a risk to manage at deploy time.
- (−) 64-bit IDs are larger than serial ints in indexes/payloads (negligible here).