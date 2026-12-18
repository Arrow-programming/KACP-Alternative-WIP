# Community user storage API

An additive authenticated storage service for the KACP community application.
It does not alter Garage objects, Supabase rows, or the existing image upload
flow.

## Production API

Base URL:

`https://storage.64-130-34-143.sslip.io/api/v1/storage`

All data routes require `Authorization: Bearer <Supabase access token>`.
The service validates the ES256 token locally and derives the storage directory
from the verified `sub` claim. A caller cannot select another user's ID.

Routes:

- `GET /quota`
- `GET /objects`
- `PUT /objects/{path}`
- `GET /objects/{path}`
- `HEAD /objects/{path}`
- `DELETE /objects/{path}`

Limits:

- 10,000,000 bytes (10 MB) total per user
- 10,000,000 bytes per object
- 128 objects per user
- 2 GiB global free-space reserve

Passwords remain in Supabase Auth and are never sent to or stored by this API.
The included `client-user-storage.js` shows how the existing application can
pass its current Supabase session to the API.
