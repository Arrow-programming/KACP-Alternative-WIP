# CloverCode storage API

This guide describes the V2 API contract. The base URL is `https://storage.clovercode.org`. All paths below are relative to that URL. A route is available only after the storage operator deploys its implementation.

After a merge to `main`, GitHub Actions publishes the [API contract](https://clovercode.org/contracts/storage-api/contract.md) and [this guide](https://clovercode.org/docs/clovercode-api-v2.md) as static files. Publication does not change the running API.

The deployed website still uses V1-compatible project code routes. V2 image and community routes are documented here for the planned frontend migration. Existing Supabase social data is not automatically copied into V2 record tables.

## Authentication and request conventions

- Protected requests send `Authorization: Bearer <Supabase session access_token>`. Use the signed-in user's access token, not a Supabase publishable key. The API derives the user from the token and checks current project permissions where relevant.
- Public project code and public image reads do not require a token. A private project code read requires an owner or contributor token.
- Send JSON request bodies with `Content-Type: application/json`. Binary object and image uploads send their bytes as the body. Uploads require `Content-Length`.
- IDs are canonical UUIDs. Timestamps in JSON are UTC ISO 8601 strings.
- Collection responses use `{ "items": [...], "nextCursor": null }`. Pass the returned `nextCursor` back as `cursor` to fetch the next page. `limit` defaults to 30 and accepts 1–100.
- `POST` operations that create community or defined-content records require a new UUID in `Idempotency-Key`. Retry the same request with the same key. Reusing a key for a different request returns `409`.
- `ETag` is a quoted revision string. For project code and defined content, send the last `ETag` in `If-Match` when changing an existing item. A stale revision returns `412`.
- CORS permits configured website and development origins. Origin checks do not replace bearer authentication.

Errors from V2 routes have this form:

```json
{"error":{"code":"unauthorized","message":"Bearer access token required","requestId":"..."}}
```

Handle status codes rather than matching message text: `400` invalid request, `401` missing or invalid token, `403` forbidden, `404` missing or hidden resource, `405` disabled or unsupported method, `409` conflict, `411` missing length, `412` stale revision, `413` size or quota exceeded, and `503` unavailable dependency. An operator can change limits and disable methods without restarting the API.

## Project discovery and vote counts

`GET /api/v2/discovery/projects?page=1&sort=hot&term=&searchType=project&category=all` returns `{items,total}` with 12 published projects per page. `sort` is `hot`, `recent`, `votes`, `oldest`, or `title`; `searchType` is `project`, `author`, or `tag`; `category` is `all`, `regular`, or `contests`. Search and sorting are applied before paging. Each project's `vote_count` combines the older Supabase count with V2 votes, including in the hot score.

Optional `range` filtering accepts `date` with ISO dates in `rangeStart` and `rangeEnd`, `age` with `minute`, `hour`, `day`, `week`, `month`, or `year` in `rangeStart`, and `votes` with inclusive nonnegative counts in both bounds. `none` and `length` leave results unfiltered; the current site has no length filter implementation. Vote filtering uses the combined count before paging.

For project cards already selected through Supabase, `GET /api/v2/projects/vote-additions?ids={commaSeparatedProjectIds}` returns `{additions:{projectId:count}}`. Add each returned count to that project's Supabase `vote_count`. The request accepts up to 100 IDs. Both routes are public and return `Cache-Control: no-store`.

## Project code

Supabase remains the authority for project IDs, owners, publication state, and contributor rights. Code bytes live in storage. The code body is the existing JSON object with `format: "pjs"` or `format: "multifile"`; V2 does not define a new editor file format.

| Method | Path | Result | Access |
| --- | --- | --- | --- |
| `GET` or `HEAD` | `/api/v2/projects/{projectId}/code` | Code JSON and `ETag` | Public if published; otherwise owner or contributor |
| `PUT` | `/api/v2/projects/{projectId}/code` | `200 {"revision":"...","etag":"\"...\""}` | Owner or contributor who may edit |
| `DELETE` | `/api/v2/projects/{projectId}/code` | `204` | Project owner |

For an existing object, `PUT` requires `If-Match` with the current `ETag`. For a new object, omit `If-Match`. A `GET` with a matching `If-None-Match` returns `304`. Keep project metadata creation and publication in Supabase; these code routes do not create a project row.

```js
const base = 'https://storage.clovercode.org';
const path = `/api/v2/projects/${projectId}/code`;
const headers = {
  Authorization: `Bearer ${session.access_token}`,
  'Content-Type': 'application/json',
};
if (previousEtag) headers['If-Match'] = previousEtag;
const response = await fetch(base + path, {
  method: 'PUT',
  headers,
  body: JSON.stringify(code),
});
if (!response.ok) throw new Error(`Code save failed: ${response.status}`);
const nextEtag = response.headers.get('ETag');
```

The current website uses `PUT /api/v1/storage/objects/projects/{projectId}/code.json` for saves, the same path for private reads, and `GET /api/v1/storage/public/projects/{projectId}/code` for published reads. These compatibility routes remain served during frontend migration. Published and unpublished projects whose code still exists only inline in Supabase need the website's existing fallback until they are migrated.

## Images

Use the API upload flow for avatars and thumbnails; browsers do not need object-store credentials.

| Method | Path | Body or result |
| --- | --- | --- |
| `POST` | `/api/v2/images/uploads` | Bearer and `{ "kind": "thumbnails", "contentType": "image/webp", "size": 12345 }`; returns `uploadUrl`, `key`, `publicUrl`, `expiresAt` |
| `PUT` | Returned `uploadUrl` | Raw image bytes and matching `Content-Type`; returns `key`, `publicUrl` |
| `GET` or `HEAD` | `/api/v2/images/{kind}/{ownerId}/{fileName}` | Public image bytes, MIME type, `ETag` |

`kind` is `thumbnails` or `avatars`; accepted MIME types are JPEG, PNG, and WebP. The upload URL contains a short-lived, single-use ticket. Upload the exact number of bytes declared to `POST`, within 60 seconds. The service validates the file signature. Save the returned `publicUrl` in the appropriate project or profile metadata after the upload succeeds. The image limit and each user's total storage allocation are operator-configurable.

## Private objects and quota

These routes are for caller-owned objects. Project code should use the project-specific route above so owner and contributor permissions are checked.

| Method | Path | Result |
| --- | --- | --- |
| `GET` | `/api/v2/storage/quota` | `quotaBytes`, `usedBytes`, `remainingBytes`, `objectCount`, `maxObjects`, `maxObjectBytes` |
| `GET` | `/api/v2/storage/objects?limit=30&cursor=...` | Caller-owned object page |
| `GET` or `HEAD` | `/api/v2/storage/object?path={encodedRelativePath}` | Raw bytes and `ETag` |
| `PUT` | `/api/v2/storage/object?path={encodedRelativePath}` | `201` if new, `200` if replaced; `{ "object": { ... } }` |
| `DELETE` | `/api/v2/storage/object?path={encodedRelativePath}` | `204`, including if already absent |

Encode the relative path once with `encodeURIComponent`. Paths cannot be absolute or traverse directories. `GET` accepts `If-None-Match`; `PUT` accepts optional `If-Match`. The quota counts stored objects and images, not comments or other record rows. Read the quota response instead of hard-coding size or object-count limits.

## Community records

All write routes in this section require a bearer token. `POST` routes also require a UUID `Idempotency-Key`. Public reads use current Supabase project/profile visibility; viewer-specific fields require a token. A page contains V2 records; do not assume it includes pre-migration Supabase rows.

### Comments and votes

| Method | Path | Request or result |
| --- | --- | --- |
| `GET` | `/api/v2/projects/{projectId}/comments?category=&limit=&cursor=` | Page of comments; categories: `questions`, `help`, `tips`, `thanks`, or read-only `tips_thanks` union |
| `GET` | `/api/v2/comments/{commentId}` | Fetch one V2 comment by ID without a project ID. Public on published projects; on unpublished projects, only the owner or a contributor can read it with a bearer token. Missing, deleted, or inaccessible comments return `404`. Legacy Supabase comments still use Supabase reads. |
| `POST` | `/api/v2/projects/{projectId}/comments` | `{ "body": "...", "category": "questions", "parentId": null }`; `parentId` may be omitted |
| `PATCH` | `/api/v2/comments/{commentId}` | `{ "body": "..." }`; author only |
| `DELETE` | `/api/v2/comments/{commentId}` | `204`; author or moderator |
| `PUT` | `/api/v2/comments/{commentId}/pin` | `{ "pinned": true }`; project owner |
| `PUT` / `DELETE` | `/api/v2/comments/{commentId}/vote` | `PUT` body `{ "value": 1 }` or `{ "value": -1 }`; returns vote counts |
| `GET` / `PUT` / `DELETE` | `/api/v2/projects/{projectId}/vote` | Returns `{ "count": 0, "viewerVoted": false }` |

Comments can be created only on published projects. A reply must use its parent's project and category. A user cannot vote on their own project or comment. V2 project vote counts include existing Supabase votes; a legacy Supabase vote cannot yet be removed through the V2 `DELETE` route.

### Favorites, subscriptions, and profiles

| Method | Path | Request or result |
| --- | --- | --- |
| `GET` / `PUT` / `DELETE` | `/api/v2/projects/{projectId}/favorite` | `{ "viewerFavorite": true/false }` |
| `GET` | `/api/v2/me/favorites?limit=&cursor=` | Page of project IDs and creation times |
| `GET` / `PUT` / `DELETE` | `/api/v2/profiles/{profileId}/subscription` | `subscriberCount`, `viewerSubscribed` |
| `GET` | `/api/v2/me/subscriptions?limit=&cursor=` | Page of profile IDs and creation times |
| `GET` | `/api/v2/profiles/{profileId}/subscribers?limit=&cursor=` | Subscriber page; profile owner only |
| `GET` | `/api/v2/profiles/{profileId}/content` | `{ "bio": "...", "hasContent": true/false }` |
| `PUT` | `/api/v2/me/profile-content` | `{ "bio": "..." }`; returns saved bio |
| `GET` | `/api/v2/profiles/{profileId}/posts?limit=&cursor=` | Page of posts |
| `POST` | `/api/v2/me/profile-posts` | `{ "body": "..." }`; returns created post |
| `DELETE` | `/api/v2/me/profile-posts/{postId}` | `204`; own post only |

Profile IDs, usernames, roles, and profile discovery stay in Supabase. V2 holds the bio and new profile posts. Subscription counts include existing Supabase subscriptions; a legacy subscription cannot yet be removed through the V2 `DELETE` route.

### Notifications, invitations, and reports

| Method | Path | Request or result |
| --- | --- | --- |
| `GET` | `/api/v2/me/notifications?limit=&cursor=` | Caller notification page |
| `GET` | `/api/v2/me/notifications/unread-count` | `{ "count": 0 }` |
| `PUT` | `/api/v2/me/notifications/{notificationId}/read` | Marks one as read |
| `POST` | `/api/v2/me/notifications/mark-read` | `{ "excludeInvites": true }`; returns `updatedCount` |
| `POST` | `/api/v2/projects/{projectId}/invitations` | `{ "recipientId": "UUID" }`; owner only |
| `POST` | `/api/v2/me/invitations/{notificationId}/respond` | `{ "accept": true/false }` |
| `POST` | `/api/v2/projects/{projectId}/notify-published` | `{}`; published project owner only |
| `POST` | `/api/v2/reports` | `{ "targetType": "program|user|comment", "targetId": "UUID", "reason": "...", "notes": "..." }` |
| `GET` | `/api/v2/mod/reports?status=&limit=&cursor=` | Moderator only; status `resolved` or `unresolved` |
| `POST` | `/api/v2/mod/reports/{reportId}/resolve` | `{ "resolution": "..." }`; moderator only |

For comment reports, the moderator-only report list includes the reported comment's body, author ID, project ID, category, and removal status in `comment`. Moderators can remove a live V2 comment with `DELETE /api/v2/comments/{commentId}` and then resolve the report. Removed comments remain visible in the report list for review.

`notes` is optional on a report. Publication notification is a separate call after publication metadata changes; it does not publish the project itself.

## Additional content types

> **For API doc editors:** When adding or changing a content kind, update the [API contract](../contracts/storage-api/contract.md) and this guide together.

The service can register bounded user- or project-scoped content kinds without a code release. A kind defines typed fields, size and per-user limits, visibility, and permitted methods. CloverCode API contract editors may propose new kinds and compatible updates in pull requests. The public API still accepts only kinds that have been registered on the service; a browser request cannot define one.

Describe the proposed kind and its fields in the contract, and explain how to use it in this guide. The storage operator reviews and registers approved definitions on the service. A pull request or merge does not change the live API or register a kind.

| Method | Path | Request or result |
| --- | --- | --- |
| `GET` | `/api/v2/content/{kind}?ownerId=&projectId=&limit=&cursor=` | Visible record page; user kinds use `ownerId`, project kinds require `projectId` |
| `POST` | `/api/v2/content/{kind}` | Bearer, UUID `Idempotency-Key`, `{ "data": { ... }, "projectId": "UUID" }` for project-scoped kinds; `201` |
| `GET` or `HEAD` | `/api/v2/content/{kind}/{id}` | Record and `ETag` |
| `PATCH` | `/api/v2/content/{kind}/{id}` | `{ "data": { ... } }` and matching `If-Match` |
| `DELETE` | `/api/v2/content/{kind}/{id}` | Matching `If-Match`; `204` |

Registered methods and visibility differ by kind. The server returns `404` for an unknown kind and `405` for a disabled method. Content record limits are separate from object storage quota.

## Migration boundaries

1. Keep existing V1-compatible project storage calls working until the website adopts the project-specific V2 route.
2. Move one frontend feature at a time to V2 and verify its read, create/update, and delete behavior before removing the Supabase write path for that feature.
3. Preserve reads of old Supabase rows until backfill is complete. V2 does not automatically merge old comments, favorites, posts, notifications, or reports into its collection pages.
4. Supabase remains the source for authentication and the small project/profile records that determine ownership, publication, and discovery. Do not put a service-role key or object-store credentials in the website.
