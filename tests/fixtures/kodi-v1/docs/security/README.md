# Security reports

Per-slice security reports written by the **`security`** agent (`.claude/agents/security.md`).

The `build-orchestrator` runs the `security` agent twice per slice, and each run appends to the
slice's report file, `docs/security/<ticket>.md`:

- **`## Guidance`** (slice start) — threat model, the project security rules that apply, secure-coding
  requirements for the slice, and the checklist the verification pass will enforce.
- **`## Verification — <date>`** (slice end) — SAST on the diff, dependency CVE + staleness audit,
  Docker image scan, secrets scan, backdoor/supply-chain checks, a severity-ranked findings table, and
  a **SHIP / BLOCK** verdict.

The verification pass is a **hard gate**: a slice does not complete while any **Critical or High**
finding is open. These reports are committed as the project's security audit trail.
