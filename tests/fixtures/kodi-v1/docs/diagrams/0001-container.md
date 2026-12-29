---
name: Container Architecture
description: ""
type: diagrams
---

# Container Architecture

Docker Compose services and their runtime relationships. *Evidence: `docker-compose.yml`,
`docker-compose.e2e.yaml`, `backend/Dockerfile`, `backend/docker-entrypoint.sh`.*

```mermaid
graph LR
    browser([Browser / Playwright])

    subgraph compose["Docker Compose (dev: epr-v2 / e2e: epr-e2e-&lt;derived&gt;)"]
        traefik[traefik :80<br/>traefik:v3.3<br/>only host-published port]
        fe[frontend<br/>Next.js :8080]
        be[backend serve<br/>FastAPI :8000<br/>non-root]
        migrate[[migrate one-shot<br/>alembic upgrade head]]
        azinit[[azurite-init one-shot<br/>az storage container create]]
        db[(db<br/>postgres:16)]
        rd[(redis<br/>redis:7)]
        az[(azurite<br/>azure-storage/azurite:3.35.0)]
    end

    browser -->|dev 127.0.0.1:8000 / e2e 127.0.0.1:derived| traefik
    traefik -->|/api PathPrefix prio=100| be
    traefik -->|/ catch-all prio=1| fe
    be --> db
    be --> rd
    be -->|UPLOAD_STRATEGY=AZURE| az

    migrate -. upgrades .-> db
    azinit -. creates `documents` container .-> az
    be -. depends_on completed .-> migrate
    be -. depends_on completed .-> azinit
    be -. depends_on healthy .-> db
    be -. depends_on healthy .-> rd
    azinit -. depends_on healthy .-> az
    migrate -. depends_on healthy .-> db
    fe -. depends_on .-> be
    traefik -. depends_on .-> fe
    traefik -. depends_on .-> be
```

Notes:
- **Traefik is the single front door** and the only service publishing a host port (loopback-only:
  **dev** `127.0.0.1:8000 → :80`, **e2e** `127.0.0.1:<derived> → :80`, the port coming from
  `scripts/e2e-env.sh`). It routes by label: `/api` →
  backend (priority 100), everything else → frontend (priority 1). It reads the Docker socket
  **read-only** to discover routes; it never writes it.
- **The dev frontend calls the API same-origin** via the relative `NEXT_PUBLIC_API_BASE_URL=/api`
  baked at build time, so it reaches the backend through whichever host the browser is on
  (`localhost:8000` or `127.0.0.1:8000`) and the `Secure; SameSite=Strict` auth cookies are sent on
  both. (**The e2e frontend does exactly the same** — `docker-compose.e2e.yaml` passes the relative
  `NEXT_PUBLIC_API_BASE_URL: /api`, so the bundle carries no host and no port and stays same-origin
  whichever derived port Traefik is published on. An absolute base would both bake one worktree's
  port into the image and make `127.0.0.1` a cross-site origin. The e2e image tag is per-worktree
  for a different reason — source provenance, so a neighbouring checkout's build cannot occupy this
  worktree's tag.)
- **Backend, frontend, db, redis, and azurite are network-only** — none is reachable from the host.
- **Two one-shots gate the API.** `migrate` brings the schema to head (`alembic upgrade head`);
  `azurite-init` idempotently creates the `documents` blob container that the
  `AzureBlobStorageStrategy` expects but does not auto-create. The `backend` (`serve`) waits on
  **both** via `service_completed_successfully`, plus `db`/`redis` health, before starting.
- **One backend image, two roles.** `backend/Dockerfile` builds a single uv/Python-3.14 image whose
  entrypoint allow-list (`migrate` | `serve`) selects the role; it runs as a non-root `appuser`.
- **Documents use Azure Blob via Azurite** (`UPLOAD_STRATEGY=AZURE`) — the prod-like path, exercised
  in dev and e2e alike. `azurite` has a `node` TCP healthcheck on the blob port (10000).
- **Two stacks, same shape.** `docker-compose.yml` (project `epr-v2`) keeps named dev volumes
  (`pgdata`, `redisdata`, `azuritedata`). `docker-compose.e2e.yaml` (project
  `epr-e2e-<slug>-<digest>`, derived per worktree) has **no
  named volumes and no data bind mounts at all** — Postgres, Redis, and Azurite live in throwaway
  container layers, so every e2e run starts from an empty database brought to schema solely by the
  `migrate` one-shot.
- No production topology is committed; this is the development/e2e topology.
