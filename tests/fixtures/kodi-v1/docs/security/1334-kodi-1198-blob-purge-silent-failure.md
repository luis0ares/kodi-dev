---
name: KODI-1198 — Governed erasure stamps `completed_at` on a silently-failed
  blob purge
description: ""
type: security
---

# KODI-1198 — Governed erasure stamps `completed_at` on a silently-failed blob purge

- **Severity:** Medium (not a hard-gate blocker; no Critical/High in this slice)
- **Status:** Confirmed, verify-pass finding on branch `kodi-1198-governed-erasure-pipeline`
- **Owning surface:** backend
- **Ticket this touches:** KODI-1198 (governed erasure pipeline) · ADR 0015 (Data
  retention & governed erasure, Decisions 4 & 5)

## Where

- `backend/app/services/document_storage.py:85-96` —
  `AzureBlobStorageStrategy.delete_file` wraps the blob delete in
  `try: … except Exception: pass` (swallows **every** error, and does not even log).
- Consumed by `backend/app/use_cases/patient/delete_patient.py:94-118` — the governed
  erasure pipeline iterates `storage_ids` calling `self._storage.delete_file(...)`,
  then unconditionally stamps `completed_at = datetime.now(UTC)` and writes the
  `patient_deletion_log` row attesting the erasure completed.

(The disk strategy at `document_storage.py:55-60` only swallows `FileNotFoundError`,
which is the correct idempotent behaviour; the defect is specific to the Azure path,
which is the production storage backend per `UPLOAD_STRATEGY=AZURE`.)

## The breach

ADR 0015 makes `completed_at` the attestation that the out-of-DB encrypted document
blobs were purged before the erasure is recorded as finished. Because
`AzureBlobStorageStrategy.delete_file` returns `None` (success) on **any** failure —
network error, auth/permission failure, throttling, a transient 5xx — a genuine
blob-purge failure is invisible to the pipeline. The pipeline then:

1. cascade-deletes the `documents` rows (destroying the `storage_id` → blob mapping and
   the wrapped per-file key), and
2. stamps `completed_at` and writes the surviving `patient_deletion_log` row claiming a
   completed erasure.

Result: an orphaned encrypted blob can remain in Azure Blob storage while the system of
record attests the subject was fully erased, with **no log line** recording that the
purge failed. The re-runnable guarantee in the pipeline's own comment
(`delete_patient.py:90-92`) does not hold for this failure mode — nothing raises, so the
transaction commits and there is no signal to re-run.

## Impact

- **Governance / GDPR attestation integrity:** `completed_at` can be false; the deletion
  log is the accountability artifact and it silently over-claims.
- **Observability:** an infrastructure purge failure produces zero telemetry.
- **Mitigating factor (why Medium, not High):** document blobs are Fernet-encrypted with
  a per-file key wrapped under `DOCUMENTS_ENCRYPTION_KEY` and stored on the (now
  cascade-deleted) `documents` row. Destroying that row crypto-shreds the file key, so
  the orphaned blob is ciphertext whose key is gone — actual PII readability risk is low.
  The defect is the false, unobservable "completed" attestation, not live PII exposure.

## Remediation direction

- Make `AzureBlobStorageStrategy.delete_file` propagate real failures: swallow only the
  idempotent not-found case (blob already absent), mirroring the disk strategy's
  `FileNotFoundError` handling; let all other exceptions raise.
- In `DeletePatientUseCase.execute`, only stamp `completed_at` when every
  `delete_file` succeeded. On a genuine purge failure, let the transaction roll back
  (patient survives, `patient_deletion_log` not written, or written with `completed_at`
  left NULL) so the documented re-runnable state is actually reachable, and emit a
  `retention.*` failure log so the obligation is observable.
- Consider ordering: today blobs are purged before the DB commit, so a post-purge
  rollback leaves a surviving patient with `documents` rows pointing at already-deleted
  blobs (broken downloads). Sequencing the blob purge to a point where its failure and
  the DB outcome are consistent would close both this and the correctness gap.

## Cross-references

- ADR 0015 — `docs/adr/0015-data-retention-and-erasure.md` (Decisions 4 & 5)
- `backend/app/use_cases/patient/delete_patient.py`
- `backend/app/services/document_storage.py`
- `backend/app/models/patient_deletion_log.py` (`completed_at` semantics)
- Pre-existing: the exception-swallowing code predates KODI-1198; this slice is the
  first consumer that makes the silent failure governance-significant.
