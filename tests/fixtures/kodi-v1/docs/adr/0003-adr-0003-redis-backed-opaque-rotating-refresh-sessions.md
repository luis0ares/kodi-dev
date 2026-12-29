---
name: ADR 0003 — Redis-backed opaque, rotating refresh sessions
description: ""
type: adr
---

# ADR 0003 — Redis-backed opaque, rotating refresh sessions

**Status:** Accepted (observed in code) · **Confidence:** High

## Context
Stateless JWT refresh tokens cannot be revoked before expiry and are hard to rotate safely. The
platform needs revocable sessions, single-use refresh, and "log out everywhere".

## Decision
Use **short-lived access JWTs** plus an **opaque refresh handle (UUID)** that keys a session
record stored in Redis. Refresh **rotates** the UUID atomically via a Lua script (delete old,
set new), keeps the old UUID in a 60s grace window, enforces an absolute timeout and a max
rotation count, and maintains a per-user reverse index for bulk revocation. A `SessionStore`
Protocol has a `RedisSessionStore` (prod) and an `InMemorySessionStore` (tests).

## Evidence
- `app/services/session_store.py` (`_ROTATION_LUA`, `_GRACE_TTL_SECONDS=60`,
  `_MAX_ROTATIONS=1000`, `_user_index_key`, `rotate`, `revoke_all_for_user`).
- `app/api/routes/auth_unified.py` (`/v1/auth/refresh`, `/logout`).
- Pre-auth markers (`issue_pre_auth`/`consume_pre_auth`) back ADR 0007.
- Tests: `test_unified_refresh`, `test_revoke_all_sessions`, `test_pre_auth_replay`,
  `test_session_store`.

## Consequences
- (+) Sessions are revocable; refresh is single-use; "logout all" is supported (used on password
  reset).
- (+) Grace window absorbs concurrent-refresh races (e.g. multiple tabs).
- (−) Redis is now a hard runtime dependency and a single point of failure for auth.
- (−) More moving parts (Lua, indexes, grace keys) than stateless JWT refresh.