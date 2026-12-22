# Storage API deployment

The API code, restricted Supabase lookup helper, [behavioral contract](../../services/storage-api/contract.md), and [OpenAPI description](../../services/storage-api/openapi-v2.json) are delivered together. The workflow checks the API and bundle on pull requests. Only a reviewed commit on `main` (or a manual workflow run from `main`) sends a bundle to the server. The receiver replaces the files, restarts the lookup helper when it changes, restarts the API, checks loopback health and public discovery, and restores the previous files if a check fails. The API uses the loopback helper for Supabase metadata and permission checks; its process remains blocked from external IPs. Deployment does not alter runtime credentials or stored user data.

The server's deployment key has a forced command and cannot open a shell or forward ports. The private key belongs in the `CLOVERCODE_API_DEPLOY_KEY` Actions secret, never in the repository. Set `CLOVERCODE_API_DEPLOY_HOST` to the server's address and `CLOVERCODE_API_DEPLOY_KNOWN_HOSTS` to its pinned SSH host-key line. The latter prevents a changed server identity from silently accepting a deployment.

The receiver is installed once by an administrator with `install-receiver.sh`. Changes to the receiver itself require a separate administrator install; an API deployment cannot change its own privileged command. The workflow does not expose deployment secrets to pull requests.

## Content kinds

Version-controlled kind definitions go in `services/storage-api/kinds/<kind>.json`. The filename becomes the URL segment in `/api/v2/content/{kind}`. Contract editors update the kind definition, the behavioral contract, the OpenAPI description, and the developer guide in the same pull request. A definition has the same shape accepted by `v2_policy.validate_definition`, for example:

```json
{
  "scope": "project",
  "public": true,
  "fields": {
    "body": { "type": "string", "required": true, "maxLength": 1000 }
  },
  "maxBytes": 2048,
  "maxPerUser": 100,
  "methods": ["GET", "POST", "PATCH", "DELETE"]
}
```

The deployment validates all definitions against the live policy in one transaction after the new API passes its health check. Repeating an unchanged definition does not bump its version. A definition can gain optional fields or change its method and size limits; existing fields, scope, and visibility cannot change in place. Removing a file does not erase an existing live kind or its records.
