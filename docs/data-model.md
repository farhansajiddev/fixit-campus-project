# Data model (group project)

Three main collections, plus a counter. These are changes from Assignment 3; the PHP-to-MongoDB mapping is in [Assignment 3's data-model mapping](https://github.com/farhansajiddev/campus-request-tracker/blob/main/assignment-3/docs/data-model-mapping.md).

```
users ──< requests.owner          (the reporter)
users ──< requests.assignee       (the technician, or null)
users >──< requests.affected[]    ("me too")
users ──< notifications.user
requests ──< notifications.request
requests ─┬─ photos[]             (embedded)
          └─ activity[]           (embedded timeline)
```

## users

| Field | Type | Notes |
|---|---|---|
| `name`, `email` | String | `email` unique, lower-case, campus pattern |
| `passwordHash` | String | bcrypt; `select: false`; never sent |
| `role` | `student` \| `technician` \| `staff` \| `admin` | **New:** two more roles |
| `active` | Boolean | **New:** deactivated users cannot log in, and their existing sessions stop at the next request |

## requests

| Field | Type | Notes |
|---|---|---|
| `code` | Number | REQ-1001, …; from the `counters` collection |
| `owner` | ObjectId → users | the reporter |
| `title`, `category`, `building`, `room`, `priority`, `safety`, `description`, `visitDate` | | As in Assignment 3 |
| `status` | `Open` \| `Assigned` \| `In progress` \| `Resolved` \| `Closed` | **New:** 5 steps instead of 3 |
| `isActive` | Boolean | Open, Assigned or In progress; set by a hook |
| `dueDate` | Date | Set by a hook from `createdAt` and the priority (the assigned rule) |
| `assignee` | ObjectId → users \| null | **New** |
| `affected` | [ObjectId → users] | **New:** "me too" |
| `affectedCount` | Number | **New:** stored so lists can sort by it |
| `photos` | [{ `file`, `mime`, `size`, `uploadedBy`, `at` }] | **New:** at most 3; files kept on disk under random names |
| `feedback` | { `rating` 1–5, `text`, `at` } | **New:** given by the reporter when closing |
| `resolvedAt`, `closedAt` | Date | `resolvedAt` drives on-time and resolution-time analytics |
| `reopenCount` | Number | **New:** reopen rate in analytics |
| `activity` | [{ `type`, `by`, `byName`, `byRole`, `text`, `from`, `to`, `at` }] | Types: created, edited, status, comment, assigned, photo, affected, feedback |

**Rules in the model:**

- A `pre("validate")` hook forces Urgent for safety hazards, sets `roomKey`, `isActive`, `priorityRank`, `affectedCount` and `dueDate`.
- A partial unique index on `{ building, category, roomKey }` where `isActive: true` means the database itself refuses a second active report of the same fault.

## notifications (new)

| Field | Type | Notes |
|---|---|---|
| `user` | ObjectId → users | Who receives it |
| `request`, `code` | ObjectId, String | Link and display text |
| `type` | `assigned` \| `status` \| `comment` \| `affected` \| `feedback` | – |
| `text`, `read` | String, Boolean | – |
| `createdAt` | Date | **TTL index:** removed after 60 days |

Index `{ user, read, createdAt }` serves the bell's "newest unread first" query.

## Why embed photos and activity?

Both belong to exactly one request, are always shown with it, and stay small: at most 3 photos, and a few dozen activity entries. Embedding means one read loads the whole detail page.

Notifications get their own collection, because each user reads them across many requests and they expire on their own.
