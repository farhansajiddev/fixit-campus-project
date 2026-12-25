# FixIt Campus REST API (group project)

Base URL: `http://localhost:5000/api`.

- **Success:** `{ "ok": true, "data": … }`, plus `meta` on lists.
- **Error:** `{ "ok": false, "error": "message", "fields": { … } }`.

**Authentication:** an `httpOnly`, `SameSite=Strict` cookie holding a 2-hour JWT, set at login. Every route except `/auth/register`, `/auth/login`, `/health` and `/meta` needs it.

**CSRF:** a change must be sent as JSON, or as multipart with `X-Requested-With: fetch` for photo uploads. A request whose `Origin` names another site gets 403.

## Roles

| Role | Can do |
|---|---|
| `student` | Report, edit or delete own Open requests, "me too", comment where involved, close own resolved requests with a rating, reopen |
| `technician` | Everything a student can, plus start and resolve jobs assigned to them, add photos to their jobs |
| `staff` | Assign, change any status, delete any request, analytics, CSV export, see who is affected |
| `admin` | Everything staff can, plus manage accounts |

## Status codes

| Code | Meaning here |
|---|---|
| 200 / 201 / 204 | OK / created (+ `Location`) / done with no body |
| 400 | Bad id, bad query option, malformed JSON |
| 401 | Not logged in, wrong password, expired session, or the account was deactivated while logged in |
| 403 | Not allowed for this role or user; cross-site request; deactivated account trying to log in |
| 404 | No such request, photo, notification or route |
| 409 | Conflict: duplicate active request, action not allowed from the current status, already affected, photo limit, technician still has jobs |
| 413 | Photo over 2 MB, or JSON body over 20 KB |
| 415 | Body is not JSON, or a "photo" whose bytes are not JPEG, PNG or WebP |
| 422 | Validation failed (see `fields`) |
| 429 | Too many login or register attempts |

## Auth

| Method | Path | Body | Success | Errors |
|---|---|---|---|---|
| POST | `/auth/register` | `{ name, email, password }` | 201 (always a student) | 409, 422, 429 |
| POST | `/auth/login` | `{ email, password }` | 200 + cookie | 401, 403, 422, 429 |
| POST | `/auth/logout` | `{}` | 204 | – |
| GET | `/auth/me` | – | 200 | 401 |

## Requests

| Method | Path | Who | Success | Errors |
|---|---|---|---|---|
| GET | `/requests` | logged in | 200 + `meta` | 400 |
| GET | `/requests/summary` | logged in | 200 | – |
| GET | `/requests/export.csv` | staff, admin | 200 `text/csv` | 400, 403 |
| GET | `/requests/:id` | logged in | 200 (with `photos`, `activity`) | 400, 404 |
| POST | `/requests` | logged in | 201 | 409, 415, 422 |
| PATCH | `/requests/:id` | reporter, while Open | 200 | 400, 403, 404, 409, 422 |
| DELETE | `/requests/:id` | reporter while Open; staff, admin | 204 | 403, 404 |
| POST | `/requests/:id/transitions` | see below | 200 | 403, 404, 409, 422 |
| POST | `/requests/:id/comments` | reporter, assignee, affected, staff, admin | 201 | 403, 422 |
| POST | `/requests/:id/affected` | anyone but the reporter, while active | 201 | 409 |
| DELETE | `/requests/:id/affected` | an affected user | 200 | 404 |
| POST | `/requests/:id/photos` | reporter, assignee, staff, admin; not Closed | 201 | 403, 409, 413, 415, 422 |
| GET | `/requests/:id/photos/:photoId` | logged in | 200 image | 404 |
| DELETE | `/requests/:id/photos/:photoId` | uploader, staff, admin | 204 | 403, 404 |

**List options** (also used by the CSV export):

| Option | Values |
|---|---|
| `q` | Text (title, description, room) or a code such as `REQ-1004` |
| `status` | One of the 5 statuses, or `active` (Open, Assigned, In progress) |
| `category`, `priority`, `building` | One of the fixed lists |
| `assignee` | `me`, `none` or a user id |
| `mine` | `true`: requests I reported |
| `involved` | `true`: requests I said affect me |
| `overdue` | `true`: active and past the target date |
| `sort` | `newest` (default), `oldest`, `priority`, `due`, `affected` |
| `page`, `limit` | Page from 1; limit 1–100 |

### Lifecycle: `POST /requests/:id/transitions`

```
Open ──assign──▶ Assigned ──start──▶ In progress ──resolve──▶ Resolved ──close──▶ Closed
  ▲                 │  ▲ (reassign)                               │
  │                 └──resolve────────────────────────────────────┤
  └──────────────────────────────── reopen (reason required) ─────┘
```

| Action | From | Who | Body |
|---|---|---|---|
| `assign` | Open, Assigned | staff, admin | `{ action, assigneeId, note? }`: assignee must be an active technician |
| `start` | Assigned | assignee, staff, admin | `{ action, note? }` |
| `resolve` | Assigned, In progress | assignee, staff, admin | `{ action, note? }` |
| `close` | Resolved | reporter, staff, admin | `{ action, rating?, feedback? }`: only the reporter may rate (1–5) |
| `reopen` | Resolved | reporter, staff, admin | `{ action, note }`: note of 5+ characters; clears the assignee |

An action from the wrong status gives **409**, and a user who may not take it gets **403**. Every change is added to the request's `activity` and sends notifications to its followers: the reporter, the assignee and affected users, but never the person who acted.

## Users

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/users/technicians` | staff, admin | Active technicians with `activeJobs` |
| GET | `/users?role=&q=` | admin | – |
| POST | `/users` | admin | `{ name, email, password, role }` → 201 |
| PATCH | `/users/:id` | admin | `{ role?, active? }`. You cannot change yourself (409). A technician with active jobs cannot be deactivated or moved to another role (409) |

## Notifications

| Method | Path | Notes |
|---|---|---|
| GET | `/notifications?limit=20` | Newest first, `meta.unread` |
| PATCH | `/notifications/:id/read` | Only your own. Someone else's id gives 404 |
| POST | `/notifications/read-all` | – |

Notifications expire after 60 days (a TTL index).

## Analytics: `GET /analytics?weeks=8` (staff, admin)

`weeks` must be 4–26. The response includes:

- `onTimeRate`: resolved before the end of the target day
- `averageResolutionDays`
- `reopenRate`
- `weekly` (created and resolved per week)
- `byCategory`
- `activeByPriority`
- `technicians`
- `satisfaction` (average and a 1–5 breakdown)
- `mostAffected` (top 5)

These are computed with one MongoDB aggregation (`$facet`, `$dateTrunc`).
