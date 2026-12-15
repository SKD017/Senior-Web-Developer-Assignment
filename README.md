# School ERP — Attendance Correction Workflow

A multi-tenant School ERP web application implementing an end-to-end **Attendance Correction Workflow** with strict server-side school isolation, role-based access control (RBAC), teacher class-assignment enforcement, atomic decision transitions, an immutable audit log, responsive UI (desktop & mobile), Swagger/OpenAPI 3.0 documentation, and automated integration & concurrency tests.

---

## Tech Stack & Rationale

The assignment notes that Laravel + MySQL are preferred and another stack is acceptable when explained. This solution uses **TypeScript + Express + React (Vite) + SQLite (`node:sqlite`)**:

- **Zero-setup evaluation**: Built-in Node.js `node:sqlite` requires no external database daemon or native compilation. Cloning and running `npm install && npm run db:seed && npm test` works out of the box.
- **End-to-end type safety**: Shared TypeScript contracts (`src/shared/types.ts`) and Zod request validation (`src/server/routes/*.ts`) eliminate API/UI drift.
- **ACID & concurrency guarantees**: SQLite `BEGIN IMMEDIATE` transactions combined with an atomic conditional state transition (`UPDATE ... WHERE id = ? AND school_id = ? AND status = 'PENDING'`) provide the same single-winner concurrency guarantees as `SELECT ... FOR UPDATE` / optimistic locking in MySQL 8+.
- **Direct portability to MySQL/PostgreSQL**: All SQL queries use standard parameterized ANSI SQL and a thin repository/service layer (`src/server/services/`).

---

## Quick Start

### Prerequisites
- **Node.js `>= 22.13.0`** (uses built-in `node:sqlite`)
- **npm**

### Setup & Seed
```bash
npm install
npm run db:seed
```

### Run in Development (API + React Vite Dev Server)
```bash
npm run dev
```
- **Web App**: `http://localhost:5173`
- **API Server**: `http://localhost:3001`
- **Swagger UI**: `http://localhost:3001/api-docs` (also proxied at `http://localhost:5173/api-docs`)
- **OpenAPI JSON**: `http://localhost:3001/api-docs.json`

### Build & Run Production Bundle
```bash
npm run build
npm start
```
Serves both the built React client and the REST API + Swagger UI from `http://localhost:3001`.

### Run Automated Tests & Typecheck
```bash
npm run typecheck
npm test
```

---

## Seeded Sample Accounts

Two fictional schools are seeded (`Oakridge Academy` and `Riverview High`). All accounts share the password **`Password123!`** (and the Sign-In page also provides one-click demo login buttons).

| School | Role | Name | Email | Assigned Scope |
| :--- | :--- | :--- | :--- | :--- |
| Oakridge Academy (`OAK`) | `PRINCIPAL` | Priya Sharma | `principal.oakridge@schoolerp.test` | All Oakridge classes |
| Oakridge Academy (`OAK`) | `TEACHER` | Aarav Mehta | `teacher.oak.5a@schoolerp.test` | Grade 5-A only |
| Oakridge Academy (`OAK`) | `TEACHER` | Neha Kapoor | `teacher.oak.5b@schoolerp.test` | Grade 5-B only |
| Riverview High (`RIV`) | `PRINCIPAL` | David Chen | `principal.riverview@schoolerp.test` | All Riverview classes |
| Riverview High (`RIV`) | `TEACHER` | Elena Rostova | `teacher.riv.6a@schoolerp.test` | Grade 6-A only |

---

## Data Model

Defined in [`src/server/db/schema.ts`](src/server/db/schema.ts):

1. **`schools`**: Tenant boundary (`id`, `name`, `code`).
2. **`users`**: Scoped to `school_id`, with `role IN ('TEACHER', 'PRINCIPAL')` and bcrypt-hashed password.
3. **`classes`** & **`class_teachers`**: Classes belong to a school; `class_teachers` maps which teachers are assigned to which classes.
4. **`students`**: Enrolled in a `class_id` and `school_id`.
5. **`attendance_records`**: Submitted attendance entries (`PRESENT`, `ABSENT`, `LATE`, `EXCUSED`), unique per `(student_id, attendance_date)`.
6. **`attendance_correction_requests`**:
   - Stores `school_id`, `attendance_record_id`, `class_id`, `student_id`, `requested_by_id`, `requested_at`, `original_status`, `proposed_status`, `reason`, `status` (`PENDING` | `APPROVED` | `REJECTED`), `decided_by_id`, `decided_at`, `decision_note`, and `version`.
   - Partial unique index `idx_one_pending_per_attendance` guarantees at most one `PENDING` request per attendance entry at any time.
7. **`attendance_audit_logs`**:
   - Immutable append-only audit trail recording `REQUEST_CREATED`, `REQUEST_APPROVED`, and `REQUEST_REJECTED` with `actor_id`, `actor_role`, `from_status`, `to_status`, `note`, and `created_at`.

---

## Permission Checks (Server-Side Enforcement)

Every API endpoint derives identity from the verified JWT (`Authorization: Bearer` or `httpOnly` cookie) and re-loads the user's `school_id` and `role` from the database on each request:

| Action | Teacher (Assigned Class) | Teacher (Unassigned Class) | Principal (Own School) | Any User (Other School) |
| :--- | :---: | :---: | :---: | :---: |
| View class attendance | Allowed | `403 FORBIDDEN_CLASS` | Allowed | `403 FORBIDDEN_SCHOOL` |
| Submit correction request | Allowed | `403 FORBIDDEN_CLASS` | `403 FORBIDDEN_ROLE` | `403 FORBIDDEN_SCHOOL` |
| View correction queue | Own classes only | `403 FORBIDDEN_CLASS` | All school requests | `403 FORBIDDEN_SCHOOL` |
| Approve / Reject request | `403 FORBIDDEN_ROLE` | `403 FORBIDDEN_ROLE` | Allowed | `403 FORBIDDEN_SCHOOL` |

---

## Workflow & Data Integrity

In [`src/server/services/correctionService.ts`](src/server/services/correctionService.ts):

- **Atomic decision transaction (`decideCorrectionRequest`)**:
  1. Opens a `BEGIN IMMEDIATE` transaction (serializing concurrent writers).
  2. Verifies the request exists (`404`) and belongs to the principal's `school_id` (`403`).
  3. Executes an atomic conditional update:
     ```sql
     UPDATE attendance_correction_requests
     SET status = ?, decided_by_id = ?, decided_at = ?, decision_note = ?, version = version + 1
     WHERE id = ? AND school_id = ? AND status = 'PENDING'
     ```
  4. If `changes === 0`, the request was already decided (repeated or competing decision) — the transaction aborts and returns `409 Conflict` (`ALREADY_DECIDED`).
  5. Inserts **one** decision record into `attendance_audit_logs`.
  6. If `APPROVE`, updates `attendance_records.status` to `proposed_status`. If `REJECT`, leaves `attendance_records` untouched.

---

## API & Swagger Documentation

Interactive Swagger UI is available at **`/api-docs`** (and raw OpenAPI 3.0.3 JSON at **`/api-docs.json`**).

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service health check |
| `GET` | `/api/auth/demo-accounts` | List seeded sample accounts |
| `POST` | `/api/auth/login` | Authenticate (sets `httpOnly` cookie + returns Bearer JWT) |
| `POST` | `/api/auth/logout` | Clear session cookie |
| `GET` | `/api/auth/me` | Current authenticated user |
| `GET` | `/api/classes` | Classes accessible to the user |
| `GET` | `/api/classes/:classId/attendance` | Submitted attendance for a class (optional `?date=YYYY-MM-DD`) |
| `GET` | `/api/corrections` | Correction requests scoped by school & role (optional `?status=`) |
| `POST` | `/api/corrections` | Teacher submits a correction request |
| `GET` | `/api/corrections/:id/audit` | Request details + immutable audit trail |
| `POST` | `/api/corrections/:id/decide` | Principal approves or rejects a pending request |

---

## Automated Tests

Located in [`src/tests/workflow.test.ts`](src/tests/workflow.test.ts) (`node:test` + Supertest against an isolated in-memory SQLite database):

- Unauthenticated access (`401`) and OpenAPI spec availability
- Cross-school isolation for teachers and principals (`403 FORBIDDEN_SCHOOL`)
- Same-school unassigned-class isolation for teachers (`403 FORBIDDEN_CLASS`)
- Role enforcement (`403 FORBIDDEN_ROLE`)
- End-to-end approval flow (attendance updated + 2 audit entries)
- End-to-end rejection flow (attendance left unchanged)
- Repeated decision guard (`409 ALREADY_DECIDED`, single audit record)
- Competing concurrent decisions via `Promise.all` (exactly one `200` and one `409`, consistent final state)

---

## Key Trade-offs & Unfinished Items

### Trade-offs
1. **SQLite (`node:sqlite`) vs. MySQL**: Chosen for zero-config local evaluation and deterministic in-memory integration tests. Switching to MySQL/PostgreSQL would only require swapping the connection/transaction helper and using `SELECT ... FOR UPDATE` alongside the same `WHERE status = 'PENDING'` guard.
2. **Dual Cookie + Bearer JWT Auth**: The browser UI uses an `httpOnly` cookie (`SameSite=Lax`), while Swagger UI and API clients can use `Authorization: Bearer <token>`. A stateless JWT means immediate revocation on logout would require a token blocklist in Redis/DB.
3. **Seeded Attendance vs. Full Attendance Taking**: Focused strictly on the correction workflow for already-submitted attendance entries rather than building a full daily roll-call submission UI.

### Unfinished Items / Production Next Steps
- End-to-end browser tests (Playwright) for responsive mobile/desktop UI verification.
- Pagination and date-range search on the Principal queue for high-volume schools.
- Email/in-app notifications to teachers when a principal approves or rejects their request.
- Rate limiting and CSRF token enforcement for cookie-based mutations in production.
