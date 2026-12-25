# FixIt Campus: Web Engineering group project

**Idea #13: Campus Management Request Tracker**, extended from Assignment 3 (React + Express + MongoDB).

Students report campus faults. Facilities staff assign them to technicians and watch what is late. Technicians fix them, and the reporter confirms the fix and rates it.

The project keeps the core user problem and the assigned rule from Assignments 1–3. It adds:

- four roles and a full repair lifecycle
- assignment, "me too" reports, photos, notifications and feedback
- an analytics page and admin account management
- CSV export, Docker, CI and 58 automated tests

| | |
|---|---|
| Plan and work split | [`docs/plan.md`](docs/plan.md) |
| REST API | [`docs/api.md`](docs/api.md) |
| Data model | [`docs/data-model.md`](docs/data-model.md) |
| Earlier stages | [Assignment 1](https://github.com/farhansajiddev/campus-request-tracker), [Assignment 2](https://github.com/farhansajiddev/campus-request-tracker/tree/main/assignment-2), [Assignment 3](https://github.com/farhansajiddev/campus-request-tracker/tree/main/assignment-3) (in the `campus-request-tracker` repo) |

## Team

| Member | Workstream |
|---|---|
| Muhammad Arsalan Khan (454350) | A. Accounts and access control |
| Farhan Sajid (504286) | B. Request workflow and data |
| Shiv Kumar (520777) | C. Media, analytics and delivery |

See [`docs/plan.md`](docs/plan.md) for what each workstream covers.

## Assigned rule

- **Target response time by priority:** Urgent 1 day, High 3, Medium 7, Low 14. Active requests past their target are **overdue**, and analytics reports the **on-time rate** against these targets.
- **Safety hazards are always Urgent.** This is enforced in validation and in a Mongoose hook.
- **One active request per building + room + category.** A second report gets 409 with a **"Me too"** option, and a partial unique index in MongoDB backs the rule up.

## Features

| Feature | Who | Where |
|---|---|---|
| Report a fault, with up to 3 photos | Everyone | Dashboard form |
| "Me too": add yourself to an existing report instead of a duplicate | Everyone except the reporter | Duplicate warning; request page |
| Lifecycle: **Open → Assigned → In progress → Resolved → Closed**, plus reopen with a reason | Staff assign; technicians start and resolve; reporters close or reopen | Request page, "Next step" panel |
| Assign to a technician, with each technician's current workload shown | Staff, admin | Request page |
| "My jobs" queue, soonest target first | Technicians | `/my-jobs` |
| 1–5 star rating and feedback when closing | The reporter | Request page |
| In-app notifications (assigned, status, comment, me too), checked every 30 s | Everyone | Bell in the header |
| Activity timeline and comments | Reporter, assignee, affected users, staff | Request page |
| Search, filters (status, category, priority, building, assignee, overdue, mine) and sort (including "most affected"), with pages | Everyone | Dashboard |
| Analytics: on-time rate, resolution time, satisfaction, reopen rate, weekly chart, by category, by priority, by technician, most affected | Staff, admin | `/analytics` |
| CSV export of the filtered list (formula-injection safe) | Staff, admin | Dashboard; analytics |
| Account management: create accounts with any role, change roles, deactivate | Admin | `/admin/users` |

## Setup and run

### Quickest on Windows: one click

1. Download the repo (Code → **Download ZIP**, then extract it) or `git clone` it.
2. Double-click **`run-windows.bat`** in the project folder.

The script installs Node.js and MongoDB with `winget` if they are missing, creates `server/.env` with a random secret, installs packages, loads the demo data on the first run, builds the website and opens http://localhost:5000. Keep its window open while you use the app; press Ctrl+C to stop. To reload the demo data, delete `server/.seeded` and run it again. After changing client code, delete `client/dist` so it is rebuilt.

### Option A: two terminals (development)

You need **Node.js 20+** and **MongoDB**, either local Community Server or a free Atlas cluster.

```bash
git clone https://github.com/farhansajiddev/fixit-campus-project.git
cd fixit-campus-project/server
npm install
cp .env.example .env          # Windows: copy .env.example .env
```

In `.env`, set `JWT_SECRET` to a long random value. You can generate one with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

If you use Atlas, also set `MONGODB_URI` to your connection string. Then:

```bash
npm run seed                  # 8 demo accounts and 26 requests with 8 weeks of history
npm run dev                   # API on http://localhost:5000
```

In a second terminal:

```bash
cd fixit-campus-project/client
npm install
npm run dev                   # http://localhost:5173 (forwards /api to port 5000)
```

### Option B: one server

Run `npm run build` in `client/`, then `npm start` in `server/`, and open http://localhost:5000.

### Option C: Docker Compose

```bash
cd fixit-campus-project
cp .env.example .env                              # set JWT_SECRET
docker compose up --build -d
docker compose exec app node scripts/seed.js      # demo data
```

Open http://localhost:5000. The Compose file runs MongoDB 7 and the app, with named volumes for the database and the uploaded photos.

### Demo accounts

These are seeded test data only. The password for all of them is `Campus@123`.

| Email | Role | Try this |
|---|---|---|
| `farhan.sajid@campus.edu.pk` | Student | Report a fault with a photo; close REQ-1027 with a rating once it is resolved |
| `ayesha.khan@campus.edu.pk` | Student | Report the same fault again and press "Me too" |
| `bilal.tech@campus.edu.pk` | Technician | My jobs → start and resolve a job, add a photo |
| `usman.tech@campus.edu.pk` | Technician | Has different jobs; cannot touch Bilal's |
| `facilities@campus.edu.pk` | Staff | Assign requests, analytics, CSV export |
| `admin@campus.edu.pk` | Admin | Users page: add a technician, deactivate a student |

Logins are limited to 10 attempts per 15 minutes per IP address. Restart the server to reset the limit during a demo.

## Tests

```bash
cd server && npm test     # 50 API tests (uses MONGODB_URI_TEST, wiped each run)
cd client && npm test     # 8 component and helper tests (Vitest + Testing Library)
```

| File | Workstream | Covers |
|---|---|---|
| `server/tests/accounts.test.js` | A | Login, register, role checks, admin user management, deactivation, logout, cross-site block |
| `server/tests/workflow.test.js` | B | Filters, create, duplicate rule, "me too", every lifecycle step and the wrong-role and wrong-status cases, feedback, reopen, comments, notifications |
| `server/tests/media-analytics.test.js` | C | Photo upload, type and size checks, limits, permissions, analytics figures, CSV export and formula escaping, summary, error codes |
| `client/src/__tests__/*` | C | Request card, badges, loading/empty/error states, helpers |

The GitHub Actions workflow `.github/workflows/ci.yml` runs both test suites and the client build on every push and pull request.

## Architecture

```
React (Vite) ── fetch, JSON, httpOnly cookie ──▶ Express API ── Mongoose ──▶ MongoDB
   pages, components, contexts                    routes → middleware → models
   role-aware UI (buttons from permissions)       auth, role checks, validation,
   notification polling every 30 s                rules, notifications, analytics
                                                   photos on disk (uploads/)
```

The server works out a `permissions` object for each request and each user: `canEdit`, `actions`, `canJoin` and so on. The client uses it only to decide which buttons to show; **every route checks permissions again** on the server.

## Security

| Concern | Measure |
|---|---|
| Passwords | bcrypt (12 rounds); never returned |
| Sessions | JWT in an `httpOnly`, `SameSite=Strict` cookie (2 h); `Secure` in production; user reloaded on every request, so deactivation and role changes apply at once |
| CSRF | SameSite cookie; JSON-only changes; uploads need `X-Requested-With`; foreign `Origin` refused |
| Access control | Role and ownership checks in every route; the admin cannot lock themselves out; technicians with active jobs cannot be removed |
| Input | Server validation with per-field 422 messages, then Mongoose validators; 20 KB JSON limit |
| Uploads | 2 MB and 3-file limits; real type checked from the file's bytes; random file names; served only through an authenticated route with `nosniff` |
| CSV | Every cell quoted; cells starting `= + - @` are prefixed so spreadsheets do not run them |
| Brute force | Login and register rate limit (429) |
| Headers and errors | `helmet`; generic 500 messages, details only in the server log |
| Secrets | `.env` is ignored by Git; only `.env.example` is committed |

## Accessibility

- Semantic landmarks, labelled fields, and server errors linked with `aria-describedby`.
- Status and role shown as words, not only colour.
- Charts have an `aria-label` summary and a hidden data table.
- Keyboard: the notification panel and lightbox close with Escape; star ratings and the action selector are real radio buttons.
- Mobile-first layout tested at 390, 820 and 1280 px with no sideways scrolling.

## Screenshots

| Student dashboard | Staff assigning a technician | Technician: resolved with photo |
|---|---|---|
| ![](screenshots/01-student-dashboard.png) | ![](screenshots/06-staff-assign.png) | ![](screenshots/08-technician-resolved.png) |

| Duplicate → "Me too" | Closing with a rating | Notifications |
|---|---|---|
| ![](screenshots/04-duplicate-me-too.png) | ![](screenshots/09-student-close-rating.png) | ![](screenshots/02-notifications.png) |

| Analytics | Admin users | Mobile |
|---|---|---|
| ![](screenshots/12-analytics.png) | ![](screenshots/13-admin-users.png) | ![](screenshots/15-mobile.png) |

Everything else is in [`screenshots/`](screenshots/).

## Project structure

```
fixit-campus-project/
├── .github/workflows/ci.yml
├── server/
│   ├── src/
│   │   ├── app.js · server.js · config.js · constants.js · db.js
│   │   ├── models/        User, Request (photos, activity), Notification, Counter
│   │   ├── routes/        auth, requests, users, notifications, analytics
│   │   ├── middleware/    auth (cookie, roles), security (JSON, uploads, Origin), errors
│   │   └── utils/         validate, permissions, serialize, notify, files, csv, dates
│   ├── scripts/seed.js
│   └── tests/             accounts, workflow, media-analytics (+ helpers)
├── client/src/
│   ├── pages/             Dashboard, RequestDetail, MyJobs, Analytics, Users, Login/Register
│   ├── components/        RequestForm, WorkflowPanel, PhotoPanel, NotificationBell, Charts, …
│   ├── context/ · lib/ · __tests__/
├── docs/                  plan, api, data-model
├── Dockerfile · docker-compose.yml · .env.example
└── screenshots/
```

## Attribution and AI disclosure

- **AI assistance:** Claude (Anthropic) was used to help write and review the code, tests and documentation. Each team member must be able to explain their workstream and the whole system.
- **Libraries:**
  - React, React Router, Vite, Vitest, Testing Library
  - Express, Mongoose, bcryptjs, jsonwebtoken, cookie-parser, helmet, express-rate-limit, multer, dotenv, Supertest
- The CSS carries over from Assignments 1–3. No UI framework or template is used.
- All people, records and photos in the seed data and screenshots are invented.
