<!--
CONTRACT EDITORS: When changing this contract, update the developer API guide
(docs/clovercode-api-v2.md) to match. The storage operator implements changes
to the running API separately.
-->

# CloverCode API contract, version 2

Status: V2 serves production storage traffic. The deployed website still uses V1-compatible project storage paths. This contract specifies project, image, and community routes for the frontend migration; a route is available only after the storage operator deploys its implementation. Migration requirements remain to be completed.

This repository contains the website, API contract, and usage guide, but no API implementation or server deployment workflow. Contract changes are proposals for the storage operator to review and implement. Merging a contract change does not deploy API code, change live policy, or register a content kind.

## Boundary

Supabase remains the authority for accounts, sessions, user IDs, project IDs and owners, publication state, project titles/tags, usernames, roles, and contributor membership. These are the small records needed for authentication, authorization, and discovery. The CloverCode backend becomes the authority for project code, images, profile bios, comments, votes, favorites, subscriptions, reports, and notifications. A project row may retain a code locator, thumbnail URL, and legacy vote count, but not source code or social record bodies. The server must compute total counts; browsers cannot supply them.

V2 records belong in indexed transactional tables alongside V1's object index. The object-count cap applies to stored code and images; it must **not** cap comments, votes, or other records. Social and defined-content records have a separate per-user cap. The effective object quota and count are returned by V2 and can be configured independently of record limits. No browser receives object-store credentials. Live policy settings are stored separately from the object index and take effect without an API restart.

All V2 URLs below are relative to the storage API origin. All IDs are UUIDs. Dates are UTC ISO 8601 strings. JSON responses use `Content-Type: application/json`. A response body is required except on `204` and `304`.

## Authentication and authorization

- Protected calls use `Authorization: Bearer <Supabase access_token>`. The server validates signature, issuer, audience, expiry, and subject. It derives actor ID from `sub`; request bodies never choose actor, owner, reporter, recipient, or moderator IDs.
- Anonymous reads are limited to published project content and public counts. The backend checks current publication state against Supabase. Private project reads require the owner or a current contributor. Project source writes require the owner or a contributor with write permission; project deletion requires the owner.
- Comment creation and voting require a published project. A comment author may edit it. Its author or a moderator may delete it. Comment voting on one's own comment and project voting on one's own project are forbidden, matching current UI/policy intent. A reply must target a comment in the same project and inherit its category.
- The backend checks roles and contributor membership server-side for every protected operation, including invitation and moderation actions. A Supabase RLS policy on an old table does not authorize a V2 call. If this lookup is unavailable, private reads and writes fail closed with `503 permission_unavailable`.
- `GET` may include a bearer token to return viewer-specific state. Without one, `viewerVote`, `viewerVoted`, and `viewerFavorite` are `null` rather than falsely reporting a signed-in state.
- CORS permits the production web origin and configured development origins only. It permits `Authorization`, `Content-Type`, and `Idempotency-Key`, with `GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS` as appropriate. CORS is never an authorization mechanism.

## Request rules

`Idempotency-Key` is required on `POST` writes, except short-lived signed URL creation, and accepted on other writes. It is a caller-generated UUID, scoped to the authenticated actor, method, and path for at least 24 hours. Repeating the same key and body returns the original result; reusing the key with a different body returns `409 idempotency_conflict`. `PUT` and `DELETE` relationship operations are idempotent even without a key. The backend commits a record and its local indexes/counts in one transaction. Resource-creating `POST` calls return `201` with a `Location` header; successful `PUT`/`PATCH` returns `200`; successful `DELETE` returns `204` unless a resulting count is returned.

Collection reads accept `limit` (default 30, maximum 100) and opaque `cursor`; responses contain `items` and `nextCursor` (`null` at end). Ordering is `createdAt,id` for comments and descending `createdAt,id` for other feeds. A cursor encodes the sort tuple so new rows do not shift an in-progress scan. Invalid cursor: `400 invalid_cursor`.

Error shape: `{ "error": { "code": "string", "message": "safe public text", "requestId": "string" } }`. Standard statuses are `400` invalid input, `401` missing/invalid token, `403` insufficient permission, `404` absent or undisclosable resource, `409` conflict, `413` payload too large, `429` rate limited, and `503` dependent authority unavailable. Private-resource denial uses `404` when existence must not leak. `429` includes `Retry-After`. The service must enforce rate limits per actor and IP; exact thresholds are deployment policy, not browser constants.

## Object storage and health

The V2 process exposes the existing storage capabilities on its own routes. These are part of the single V2 API, not a separate service:

| Method and path | Request | Success | Rule |
| --- | --- | --- | --- |
| `GET /api/healthz` | None | `200 {status:"ok"}` | Liveness only; does not imply Supabase or object-store readiness. |
| `GET /api/v2/storage/quota` | Bearer | `200 {quotaBytes,usedBytes,remainingBytes,objectCount,maxObjects,maxObjectBytes}` | Values describe the caller's combined code/object and avatar/thumbnail allocation. Record rows are excluded. |
| `GET /api/v2/storage/objects?limit=&cursor=` | Bearer | `200 {items,nextCursor}` | Lists only the caller's objects; each item is `{path,size,modified,etag}`. |
| `GET /api/v2/storage/object?path=` | Bearer; optional `If-None-Match` | `200` object bytes and `ETag`, or `304` | Only the caller's namespace. `path` is a canonical relative UTF-8 path. |
| `HEAD /api/v2/storage/object?path=` | Bearer | `200` headers, no body | Same authorization and headers as GET. |
| `PUT /api/v2/storage/object?path=` | Bearer; byte stream, `Content-Length`, `Content-Type`; optional `If-Match` | `201` new object or `200` replacement; `{object:{path,size,modified,etag}}` | Atomic replacement; reject stale `If-Match` with `412`. Enforce the returned quota and object limits. |
| `DELETE /api/v2/storage/object?path=` | Bearer | `204` | Deletes only the caller's object. A repeated delete remains `204`. |

The server derives the namespace from the JWT. It rejects absolute paths, empty segments, traversal, backslashes, encoded separators, and normalized aliases that could cross namespaces. It never lists another user's private objects. A `PUT` counts against the quota once even if project code is also accessible through `/projects/{projectId}/code`; those routes address the same stored bytes. Project code is keyed to the project and charged to its owner even when a contributor edits it. Public avatars and thumbnails are charged to their owner's same allocation. Existing V1 paths are translated to the same objects inside the V2 process during the compatibility window. Stage startup defaults are 100 MB/user, 25 MB/private object, and 4,096 objects/user; the live policy database takes precedence, and `/quota` returns effective values.

## Project content and media

| Method and path | Request | Success | Rule |
| --- | --- | --- | --- |
| `GET /api/v2/projects/{projectId}/code` | Optional bearer | `200` project code JSON, `ETag` | Published: public. Private: owner or contributor. Never accept client publication flag. |
| `PUT /api/v2/projects/{projectId}/code` | Bearer; existing code JSON, `Content-Type: application/json`; `If-Match` for an existing revision | `200 {revision,etag}` | Project must exist in Supabase and actor may edit. Reject stale `If-Match` with `412`; enforce the owner's live private-object size limit. |
| `DELETE /api/v2/projects/{projectId}/code` | Bearer | `204` | Owner or internal deletion job. Normal project deletion is coordinated with Supabase metadata deletion and retried after partial failure. |
| `POST /api/v2/images/uploads` | Bearer; `{kind,contentType,size}` | `200 {uploadUrl,key,publicUrl,expiresAt}` | `kind` is `thumbnails` or `avatars`; JPEG, PNG, or WebP; live image limit defaults to 500,000 bytes and cannot exceed 1 MB. URL expires within 60 seconds; its key is server-generated under the actor's namespace. `uploadUrl` points back to this API origin. |
| `PUT /api/v2/images/uploads/{uploadId}` | Short-lived upload ticket; raw image bytes with matching length and MIME type | `200 {key,publicUrl}` | Ticket is single-use, actor-bound, and expires within 60 seconds. V2 streams bytes to the object backend; browser never calls its private gateway. |
| `GET /api/v2/images/{kind}/{ownerId}/{fileName}` | None | `200` image bytes, `Content-Type`, `ETag` | Only validated public thumbnail/avatar keys; no bucket listing or arbitrary paths. |
| `HEAD /api/v2/images/{kind}/{ownerId}/{fileName}` | None | `200` image headers | Same public validation as GET. |

The existing `/api/v1/storage/objects/projects/{id}/code.json` and `/api/v1/storage/public/projects/{id}/code` remain available as compatibility paths served by the V2 process during browser migration. V2 uses V1's `index.sqlite` for existing object pointers and adds its record tables there without copying object rows. For that specific V1 project-code path, V2 must resolve the project owner and contributor permission before reading or writing; treating the contributor's user namespace as project ownership would split the code into different objects. The new project route must also read existing V1 objects without changing project IDs or the JSON code format (`pjs` or `multifile`). Existing inline code in Supabase remains readable until separately backfilled. Current public image URLs remain valid through a proxy alias on the same V2 API; no image copy is required merely to change the URL. Avatar ownership is checked before a returned URL is saved as the profile pointer.

**Project creation order:** the browser generates a UUID and creates a Supabase `projects` row in a non-public, `pending` state first, then uploads code, then marks the row `ready`. Public discovery and publication ignore pending rows. If this schema change is not available, keep the current V1 create flow until an equivalent server-side finalize operation is implemented. V2 must not authorize a source write solely because a caller guesses a UUID. For an existing project, metadata and code changes are separate commits; a failed second step must be retried or reconciled, not reported as a wholly successful save.

## Operator-defined content

The prebuilt `/api/v2/content/{kind}` routes serve bounded record types registered on the service. CloverCode API contract editors can propose kinds in pull requests, describing a user or project scope, public visibility, typed fields, maximum serialized bytes, maximum active records per user, and an allowed subset of standard methods. The server assigns IDs, owners, definition versions, and timestamps. Types cannot supply executable code, arbitrary SQL, or custom authorization rules. An existing type can gain optional fields without restart; changing its scope, visibility, or existing field rules requires a new kind and a migration.

Contract editors describe proposed kinds in this contract and explain their use in the developer guide. The storage operator reviews each proposal, registers approved definitions on the service, and confirms the live behavior. A repository edit or merge alone does not register a kind or change production behavior.

| Method and path | Rule |
| --- | --- |
| `GET /api/v2/content/{kind}?ownerId=&projectId=&limit=&cursor=` | List a user's or project's visible records, newest first. Private user records require their owner; project records check current Supabase permissions. |
| `POST /api/v2/content/{kind}` | Bearer, `Idempotency-Key`, `{data,projectId?}`. The actor is the owner. Project scope requires current edit permission. Returns `201`, record, and `Location`. |
| `GET /api/v2/content/{kind}/{id}` | Returns visible record and `ETag`; `If-None-Match` may return `304`. |
| `PATCH /api/v2/content/{kind}/{id}` | Bearer, `{data}` with changed fields, and matching `If-Match`; returns updated record and `ETag`. |
| `DELETE /api/v2/content/{kind}/{id}` | Bearer and matching `If-Match`; soft deletes the record and returns `204`. |

The live policy can turn each kind's methods on or off, as well as the whole `content` route family. Field rules are strict: unregistered fields and wrong types return `400`. Record byte and per-user count limits also apply. This mechanism covers ordinary structured content; notifications, judging, and other workflows still need explicit API logic.

## Comments and votes

| Method and path | Request | Success |
| --- | --- | --- |
| `GET /api/v2/projects/{projectId}/comments?category=&limit=&cursor=` | `category`: `questions`, `help`, `tips`, `thanks`, or `tips_thanks` (the union of the last two) | `200` page of `Comment` |
| `GET /api/v2/comments/{commentId}` | optional bearer; no query parameters | `200 Comment` when the project is readable; `404` for a missing, deleted, or inaccessible comment |
| `POST /api/v2/projects/{projectId}/comments` | `{body,category,parentId?}` | `201 Comment` |
| `PATCH /api/v2/comments/{commentId}` | `{body}` | `200 Comment` |
| `PUT /api/v2/comments/{commentId}/pin` | owner bearer; `{pinned:boolean}` | `200 Comment` |
| `DELETE /api/v2/comments/{commentId}` | no body | `204` |
| `GET /api/v2/projects/{projectId}/vote` | optional bearer | `200 {count,viewerVoted}` |
| `PUT /api/v2/projects/{projectId}/vote` | bearer | `200 {count,viewerVoted:true}` |
| `DELETE /api/v2/projects/{projectId}/vote` | bearer | `200 {count,viewerVoted:false}` |
| `PUT /api/v2/comments/{commentId}/vote` | bearer; `{value:1}` or `{value:-1}` | `200 {upvotes,downvotes,viewerVote}` |
| `DELETE /api/v2/comments/{commentId}/vote` | bearer | `200 {upvotes,downvotes,viewerVote:null}` |

`Comment` is `{id,projectId,authorId,parentId,category,body,upvotes,downvotes,viewerVote,isPinned,pinnedAt,createdAt,updatedAt}`. `parentId`, `viewerVote`, and `pinnedAt` may be null. `body` is 1–5000 characters after trimming and must contain non-whitespace text. The server assigns ID, author, timestamps, and counts. It enforces same-project parent and category. Deleting a comment tombstones its body and author display in public reads, and recursively hides replies, while retaining a moderation audit record. Legacy hard-deletion behavior must be reconciled during backfill. Vote uniqueness is enforced by a database key `(target,userId)`, not merely by UI state. Counts cannot go below zero.

The existing project page joins usernames/avatars from `profiles`; V2 returns IDs and content, and the browser may hydrate profile display fields from Supabase. Notification previews can use the `commentId` and an optional short excerpt returned by V2, not a separate Supabase comment-body query. Project discovery combines public Supabase metadata and legacy vote counts with V2 vote rows before sorting and paging. Profile cards may add V2 vote increments to the Supabase count. No browser-supplied count is authoritative.

## Favorites, subscriptions, and profile content

| Method and path | Request | Success |
| --- | --- | --- |
| `GET /api/v2/projects/{projectId}/favorite` | bearer | `200 {viewerFavorite}` |
| `PUT /api/v2/projects/{projectId}/favorite` | bearer | `200 {viewerFavorite:true}` |
| `DELETE /api/v2/projects/{projectId}/favorite` | bearer | `200 {viewerFavorite:false}` |
| `GET /api/v2/me/favorites?limit=&cursor=` | bearer | `200` page of `{projectId,createdAt}` |
| `GET /api/v2/profiles/{profileId}/subscription` | optional bearer | `200 {subscriberCount,viewerSubscribed}` |
| `PUT /api/v2/profiles/{profileId}/subscription` | bearer | `200 {subscriberCount,viewerSubscribed:true}` |
| `DELETE /api/v2/profiles/{profileId}/subscription` | bearer | `200 {subscriberCount,viewerSubscribed:false}` |
| `GET /api/v2/me/subscriptions?limit=&cursor=` | bearer | `200` page of `{profileId,createdAt}` |
| `GET /api/v2/profiles/{profileId}/subscribers?limit=&cursor=` | profile owner bearer | `200` page of `{userId,createdAt}` |
| `GET /api/v2/profiles/{profileId}/content` | optional bearer | `200 {bio}` |
| `PUT /api/v2/me/profile-content` | bearer; `{bio}` | `200 {bio}` |
| `GET /api/v2/profiles/{profileId}/posts?limit=&cursor=` | optional bearer | `200` page of `{id,authorId,body,createdAt}` |
| `POST /api/v2/me/profile-posts` | bearer; `{body}` | `201 {id,authorId,body,createdAt}` |
| `DELETE /api/v2/me/profile-posts/{postId}` | bearer, own post | `204` |

The server rejects self-subscription. Favorite and subscription lists expose only the caller's relationships. The browser fetches project/profile display metadata by returned IDs from Supabase. `bio` is bounded to 2,000 characters; it moves to V2 because it is user-authored content. `username`, `avatar_url`, and role remain in Supabase. The avatar bytes live in object storage.

## Notifications and contributor invitations

| Method and path | Request | Success |
| --- | --- | --- |
| `GET /api/v2/me/notifications?limit=&cursor=` | bearer | `200` page of `Notification` |
| `GET /api/v2/me/notifications/unread-count` | bearer | `200 {count}` |
| `PUT /api/v2/me/notifications/{notificationId}/read` | bearer | `200 {id,readAt}` |
| `POST /api/v2/me/notifications/mark-read` | bearer; `{excludeInvites:true}` | `200 {updatedCount}` |
| `POST /api/v2/projects/{projectId}/invitations` | bearer; `{recipientId}` | `201 Notification` |
| `POST /api/v2/projects/{projectId}/notify-published` | published project owner bearer; `{}` | `200 {notifiedCount}` |
| `POST /api/v2/me/invitations/{notificationId}/respond` | bearer; `{accept:boolean}` | `200 {notificationId,accepted,readAt}` |

`Notification` is `{id,recipientId,actorId,projectId,commentId,profilePostId,notificationType,createdAt,readAt}` with optional `commentExcerpt`, `commentCategory`, and `profilePostExcerpt`. `notificationType` includes `comment`, `reply`, `mention`, `contributor_invite`, `new_program`, and `profile_post`. The project, comment, and profile-post IDs are nullable according to event type. Notification creation from content writes is a server-side event in the same local transaction/outbox; it is never an unauthenticated browser insert. Deduplicate by recipient and source event ID. `PUT /read` affects only the caller's notification. `mark-read` leaves pending invitations unread when `excludeInvites` is true. Responding to an invitation requires that exact recipient and a still-valid invitation; acceptance inserts the Supabase `project_contributors` membership once, then marks the invitation read. A failed Supabase membership write must leave the invitation retryable. After a successful accept, private code access must recognize membership immediately.

## Reports and moderation

| Method and path | Request | Success |
| --- | --- | --- |
| `POST /api/v2/reports` | bearer; `{targetType,targetId,reason,notes}` | `201 Report` |
| `GET /api/v2/mod/reports?status=&limit=&cursor=` | moderator bearer | `200` page of `Report` |
| `POST /api/v2/mod/reports/{reportId}/resolve` | moderator bearer; `{resolution}` | `200 Report` |

`Report` is `{id,reporterId,targetType,targetId,reason,notes,status,createdAt,resolvedBy,resolvedAt,resolution}`. In the moderator-only list, a comment report also includes `comment: {id,projectId,authorId,parentId,category,body,createdAt,updatedAt,deletedAt} | null`. This includes removed comments so moderators can review the reported content and see whether it has already been removed. `comment` is null only if the target record is missing. `targetType` starts with `program`, `user`, and `comment`; the target must exist or the request fails. `reason` is 1–100 characters; `notes` up to 5,000. Reporter and moderator IDs/timestamps are server-derived. Reports and moderation history are private to moderators. Hiding a project remains a Supabase `projects.is_published` change performed by authorized moderation code; public code/comments stop immediately after the publication check observes it. Moderators remove active V2 comments through `DELETE /api/v2/comments/{commentId}`; resolving a report does not implicitly remove its target.

## Migration and consistency requirements

1. Export the **live** Supabase schema first. Checked-in migrations omit or lag some production tables; notably the checked-in notification constraint lists only `comment`, `reply`, and `mention`, while current UI creates `contributor_invite` notifications. Confirm actual constraints and RLS before backfill.
2. Backfill each domain with original IDs, authors, timestamps, parent links, vote state, and read state. Compare counts and representative reads, including private visibility. Do not infer a missing private record from the publishable key's limited view.
3. Test V2 in staging, then route the existing API and both S3 hostnames to the second instance after the one-way sync drains and the final index is seeded. Only one database accepts production object writes. V1-compatible routes support the older website until its V2 release. The new website writes new social content to V2 and reads historical Supabase rows through a read-only fallback. No browser release may write one social action to both stores. Notification generation must have exactly one active owner.
4. During the rollback window, journal every accepted V2 write and replay it to the old path before reverting the website flag or restoring the V1 release. A failed Supabase pointer update must be retried and visible to operators. A stale or dangling pointer is not a successful write.
5. Retire old Supabase social-table writes only after V2 writes and recovery have been verified. Preserve the old rows for fallback reads until an administrator export permits private-content backfill. Keep Auth, roles, project directory, and contributor membership. The live service and deployed website are unchanged by this contract.

## Required contract tests before cutover

- Anonymous/public and owner/contributor/private project reads, including immediately after unpublish or contributor removal.
- Invalid/expired JWT, forged actor/owner/role fields, cross-user favorite and notification access, and permission lookup outage.
- Parallel duplicate votes/subscriptions, idempotent retries, and consistent counters under concurrent writes.
- Comment reply-parent validation, cursor pagination while new comments arrive, author edit, moderator delete, and notification deduplication.
- Invitation accept retry when Supabase membership insert fails; no read marker until membership exists.
- Code revision conflict, project create/finalize failure, V1 object read through the V2 compatibility route, quota/list/GET/HEAD/PUT/DELETE parity, image upload/download through V2, signed ticket expiry/content/size validation, and backup restore with stable IDs.
