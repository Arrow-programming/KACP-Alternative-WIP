# CloverCode storage API

This directory contains the API implementation. [`v2.py`](v2.py) starts the HTTP handler that serves V2 routes and the V1-compatible routes used by the current website. The machine-readable interface is [`openapi-v2.json`](openapi-v2.json), and the authoritative behavioral rules are in [`contract.md`](contract.md). The [developer guide](../../docs/clovercode-api-v2.md) explains how to call the API.

The V2 process serves production storage traffic. The website still uses compatibility routes for project storage and has not migrated every feature to V2.

## Components

- `community.py`: Supabase JWT validation, origin checks, per-user object routes, quotas, and legacy public image reads.
- `bridge.py`: wraps the V1 handler with the current object backend and a published-project read route.
- `v2.py`: composes V2 storage, project code, image, and community routes with the unchanged V1 HTTP routes. V1 and V2 object requests use the same storage instance.
- `v2_records.py`: adds V2 community and defined-content tables to a copy of V1's `index.sqlite`. Existing object rows remain in place; older Supabase social rows stay readable through the website fallback until backfill.
- `v2_policy.py`: live operator settings, per-user overrides, method switches, and versioned content definitions in a separate `policy.sqlite`.
- `v2_content.py`: bounded, operator-defined content records with fixed owner and project permission templates.
- `publication_lookup.py`: an isolated loopback helper for publication checks, constrained Supabase permission reads, and contributor acceptance. It runs as a separate private service with the outbound connection the API process lacks.
- `seaweed_s3_compat.py`: image S3 compatibility gateway and legacy image delivery. It runs as a separate service.

The proxy, systemd units, object backend, buckets, credentials, and runtime database are deployment dependencies. Image uploads use a separate signed-upload flow through `seaweed_s3_compat.py`; the V2 standby gateway and V2 API now enforce the same live policy for those writes.

## Existing HTTP routes

| Method | Route | Authentication |
| --- | --- | --- |
| GET | `/api/healthz` | None |
| GET | `/api/v1/storage/quota` | Supabase bearer token |
| GET | `/api/v1/storage/objects` | Supabase bearer token |
| PUT, GET, HEAD, DELETE | `/api/v1/storage/objects/{path}` | Supabase bearer token; path is relative to verified user |
| GET, HEAD | `/api/v1/storage/public/projects/{uuid}/code` | None; publication checked server-side |

The startup defaults come from the environment. The V2 policy database then controls total object and image bytes, object count, maximum object and image size, and a separate record count. `/quota` reports current effective limits. Existing data is not removed when a limit is lowered; writes that increase usage above it are rejected. Object reads return bytes and include an `ETag`.

## Configuration boundary

All trust and storage settings are supplied at runtime. Required settings include the Supabase JWT issuer, audience, key ID and public key coordinates, `BRIDGE_HOME`, `CREDENTIALS_DIRECTORY`, `PUBLICATION_LOOKUP_URL`, and `SEAWEED_S3_ENDPOINT` when using the Seaweed backend. The publication lookup has its own Supabase URL, publishable key, listen address, and allowed client address. Never commit populated environment files, credential directories, private keys, database files, or object data.

The bridge requires `SEAWEED_S3_ENDPOINT`. The image gateway requires `PUBLIC_S3_HOST` and `SEAWEED_S3_HOST`. V2 standby gateways also set `V2_POLICY_DB` so the historical signed S3 upload path cannot bypass live allocations. The policy database is private and backed up with the V2 index. Approved kind definitions are applied by the [restricted deployment action](../../ops/storage-api-deploy/README.md); other policy changes remain operator actions.

## Local checks

From the repository root:

```sh
python -m unittest discover -s services/storage-api/tests -v
python -m compileall -q services/storage-api
```

These checks exercise route composition, JWT verification, path validation, user separation, live policy changes, discovery ordering, and the signed image compatibility path. They do not establish full production parity. Signed-in social permission tests remain a cutover gate. Historical Supabase social rows remain available through read-only website fallback until backfill.
