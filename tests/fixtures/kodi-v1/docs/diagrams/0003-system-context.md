---
name: System Context
description: ""
type: diagrams
---

# System Context

Actors and external systems around EPR. *Evidence: `docker-compose.yml`,
`docker-compose.e2e.yaml`, `app/services/*`, route tree.*

```mermaid
graph TB
    staff([Clinic Staff<br/>admin/doctor/nurse/receptionist])
    patient([Patient<br/>portal user])
    operator([Platform Operator])

    subgraph EPR["EPR Platform"]
        traefik[Traefik front door<br/>dev :8000 / e2e derived per worktree]
        fe[Next.js Frontend]
        be[FastAPI Backend]
    end

    pg[(PostgreSQL)]
    redis[(Redis<br/>sessions)]
    azure[Azure Text Analytics<br/>for Health - NLP]
    blob[Azure Blob Storage<br/>Azurite in dev/e2e]
    email[Email provider<br/>SMTP / MS Graph]

    staff --> traefik
    patient --> traefik
    operator --> traefik
    traefik --> fe
    traefik --> be
    be --> pg
    be --> redis
    be -.NLP annotation.-> azure
    be -.UPLOAD_STRATEGY=AZURE.-> blob
    be -.verification / invite / reset.-> email
```

- Staff, patients, and platform operators all reach the system through the single Traefik front
  door (the **dev** stack on `http://localhost:8000`; the **e2e** stack on a **per-worktree derived
  port**, printed by `scripts/e2e.sh` and exported as `E2E_BASE_URL` — see
  `docs/diagrams/container.md`). Traefik routes `/api/*` to the backend and everything else to the
  frontend. Both frontends call the API same-origin via the relative `/api` path, so in dev both
  `localhost:8000` and `127.0.0.1:8000` work, and in e2e the bundle is port-agnostic.
- The backend depends on PostgreSQL (data) and Redis (sessions) at runtime, and integrates with
  Azure NLP, Azure Blob storage, and an email provider. In the dev and e2e stacks Blob storage is
  served by an Azurite emulator (`UPLOAD_STRATEGY=AZURE`); Azure NLP and email stay
  optional/disabled.