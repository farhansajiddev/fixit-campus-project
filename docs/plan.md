# FixIt Campus: group project plan

**Base:** Assignment 3 (React + Express + MongoDB) of the Campus Request Tracker, idea #13.
**User problem (unchanged):** students report campus faults; facilities staff need to see what is late and get it fixed.

## What the group project adds

| # | Feature | Why it matters to the user problem |
|---|---|---|
| 1 | **Four roles:** student, technician, staff (coordinator), admin | Real facilities work is split between the person who assigns and the person who repairs |
| 2 | **Full lifecycle:** Open → Assigned → In progress → Resolved → Closed, plus Reopen | A fix is only finished when the reporter agrees it is fixed |
| 3 | **Assignment to technicians,** with a "My jobs" queue | Staff can share the work out; technicians see only what is theirs |
| 4 | **"Me too" (affected users)** instead of duplicate reports | The duplicate rule now turns repeat reports into a signal of how many people are affected |
| 5 | **Photo attachments** (up to 3 per request) | A photo of the fault saves a site visit |
| 6 | **In-app notifications** | Reporters learn about progress without checking every request |
| 7 | **Feedback rating** (1–5) when the reporter closes a request | Measures satisfaction, not only speed |
| 8 | **Analytics page** for staff and admin | On-time rate against the target dates, resolution time, workload, weekly trend |
| 9 | **Admin user management** | Create technician and staff accounts, change roles, deactivate accounts |
| 10 | **CSV export** of the filtered list | Reports for the facilities office |
| 11 | **Docker Compose + GitHub Actions CI** | One-command run; tests on every push |

The assigned rule from Assignments 1–3 stays: target days by priority (Urgent 1, High 3, Medium 7, Low 14), safety hazards are always Urgent, and only one active request per building + room + category.

## Work split (three equal workstreams)

Each member owns one workstream end to end (API, UI and tests for it) and should be able to explain the whole system.

| Workstream | Owner | Server | Client | Tests |
|---|---|---|---|---|
| **A. Accounts and access control** | Member 1 | Four roles, admin user management, deactivation, rate limits, role checks | Admin users page, role-aware navigation, login and register | Auth, role and admin tests |
| **B. Request workflow and data** | Member 2 | Lifecycle transitions, assignment, "me too", feedback, notifications | Request detail actions, assignment control, feedback form, notification bell, "My jobs" | Lifecycle, assignment, notification tests |
| **C. Media, analytics and delivery** | Member 3 | Photo upload and checks, analytics aggregation, CSV export | Photo upload and gallery, analytics page, responsive layout and accessibility | Photo, analytics and CSV tests; Docker, CI, seed data |

Suggested evidence for each member: one GitHub issue per feature in their workstream, their own commits or pull requests for it, and the matching section of the report.
