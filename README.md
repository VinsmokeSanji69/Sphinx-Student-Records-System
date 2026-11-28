<p align="center">
  <img src="docs/assets/banner.svg" alt="Sphinx Highschool Student Records System" width="100%">
</p>

# Sphinx Highschool Student Records System

A modern, database-driven student administration platform built with React, Express.js, and PostgreSQL.

<p>
  <img alt="JavaScript" src="https://img.shields.io/badge/JavaScript-ES2023-14243C?logo=javascript&logoColor=F7DF1E">
  <img alt="React 19" src="https://img.shields.io/badge/React-19.2-315BCD?logo=react&logoColor=white">
  <img alt="Express 5" src="https://img.shields.io/badge/Express-5.2-14243C?logo=express&logoColor=white">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-Database-315BCD?logo=postgresql&logoColor=white">
  <img alt="Tests passing" src="https://img.shields.io/badge/tests-49%20passing-1E7D55">
</p>

> This project is intended for controlled local academic demonstration. It does not yet include the authentication, authorization, transport security, and operational controls required for unrestricted public deployment.

## Contents

- [Overview](#overview)
- [Features](#features)
- [Screenshots](#screenshots)
- [Technology stack](#technology-stack)
- [System architecture](#system-architecture)
- [Academic JavaScript requirements](#academic-javascript-requirements)
- [Design patterns](#design-patterns)
- [Database design](#database-design)
- [Getting started](#getting-started)
- [API reference](#api-reference)
- [Testing and quality assurance](#testing-and-quality-assurance)
- [Security and known limitations](#security-and-known-limitations)

## Overview

Sphinx Highschool Student Records System centralizes enrollment, class assignment, student record maintenance, and historical activity tracking in one responsive interface. It is designed for school administrators who need a clear view of enrollment and dependable CRUD workflows without managing disconnected spreadsheets.

The project is a final academic JavaScript implementation that demonstrates core language concepts, REST API design, relational data integrity, transactions, and explicit Factory and Singleton patterns. React renders the administration experience, Express exposes validated API endpoints, and PostgreSQL remains the durable source of truth.

The interface emphasizes consistent feedback, accessible forms and dialogs, responsive behavior, empty/error/loading states, and preservation of activity history when a student record is deleted.

## Features

### Dashboard

- On-refresh statistics derived from PostgreSQL rather than hard-coded values.
- Enrollment distribution across all configured grade levels.
- Adviser allocation and available-teacher summary.
- Section-level enrollment breakdown.
- Recent enrollments and recent activity history.

### Student records

- Complete create, read, update, and delete workflows.
- Server-side search, grade/section/adviser filters, allowlisted sorting, and pagination.
- Detailed student record dialog and guarded edit/delete actions.
- Transactional updates with relationship and conflict validation.

### Student enrollment

- Database-driven grade, section, and adviser choices.
- Automatic selection of an existing section adviser.
- Optional email with client- and server-side validation.
- Transactional persistence of the student and enrollment activity.
- Clear handling of stale or conflicting adviser assignments.

### Activity log

- Persistent enrollment, update, and deletion events.
- Search, event-type filtering, inclusive date-range filtering, and pagination.
- Historical student snapshots and changed-field metadata.
- Permanent record identifiers and preserved history after student deletion.

### UI and accessibility

- Custom navy, blue, gold, and neutral academic design system.
- Responsive layouts verified from 320px through 1920px.
- Labeled forms, keyboard-operable controls, focus-managed dialogs, and live notifications.
- Purpose-built loading, error, empty, success, and confirmation states.
- Reduced-motion support for users who request it.

## Screenshots

All screenshots below were captured from the real application against a disposable isolated database containing only fictional demonstration identities and reserved `example.test` / `.example` addresses.

### Dashboard

![Database-driven dashboard](docs/screenshots/dashboard.png)

| Student records | Enrollment |
| --- | --- |
| ![Student records with fictional data](docs/screenshots/student-records.png) | ![Student enrollment form](docs/screenshots/enrollment.png) |

| Activity history | Student details |
| --- | --- |
| ![Persistent activity log](docs/screenshots/activity-log.png) | ![Student detail dialog](docs/screenshots/student-details.png) |

### Mobile layout

<p align="center">
  <img src="docs/screenshots/mobile-student-records.png" alt="Student records at a 390 pixel mobile viewport" width="390">
</p>

## Technology stack

| Layer | Technology | Verified version / role |
| --- | --- | --- |
| Frontend | React, React DOM | 19.2.8 |
| Build tooling | Vite | 8.2.2 |
| Language | JavaScript | ES modules in the client; CommonJS in the server |
| Backend | Node.js, Express | Express 5.2.1 |
| Database | PostgreSQL via `pg` | `pg` 8.23.0 |
| Styling | Custom CSS | Responsive design tokens and component styles |
| Integration | REST API | JSON over HTTP on localhost by default |
| Testing | Node.js test runner | 49 automated frontend/backend tests |

## System architecture

```mermaid
flowchart LR
  UI[React frontend] --> API[API service]
  API --> Routes[Express routes]
  Routes --> Controllers[Controllers]
  Controllers --> Validation[Input and query validation]

  Validation -->|student reads and mutations| StudentService[Student service]
  Controllers -->|dashboard reads| DashboardService[Dashboard service]
  Controllers -->|activity reads| Singleton[ActivityLogManager Singleton]

  StudentService -->|read queries| Pool[Shared PostgreSQL pool]
  DashboardService -->|aggregate reads| Pool
  Singleton -->|activity reads| Pool

  StudentService -->|enroll, update, delete| Transaction[PostgreSQL transaction client]
  Transaction --> Factory[ActivityFactory Simple Factory]
  Factory --> Singleton
  Singleton -->|activity insert on same transaction| Transaction

  Pool --> DB[(PostgreSQL)]
  Transaction --> DB
```

Normal reads query PostgreSQL through the relevant service and shared pool. Student mutations use one transaction for both the student change and its activity record. The Factory creates event data only for mutation workflows; ordinary database reads do not pass through it.

## Academic JavaScript requirements

| Concept | Verified implementation | Feature | Purpose |
| --- | --- | --- | --- |
| Arrays | `navigationItems`, form option derivation, result mapping | Navigation, grade/section choices, activity output | Represents ordered collections and transforms API data. [Source](client/src/config/navigation.js) |
| Objects | Student form state, API payloads, activity snapshots | CRUD and historical records | Groups named values into domain records. [Source](client/src/utils/studentForm.js) |
| Functions | Validation, API requests, services, React components | All modules | Encapsulates reusable behavior and workflow steps. [Source](server/validation/studentValidation.js) |
| Factory Pattern | `ActivityFactory.create(type, context)` | Enrollment, update, deletion history | Centralizes validated creation of activity products. [Source](server/factories/ActivityFactory.js) |
| JavaScript basics | `const`, `let`, template strings, conditionals, loops | Query building and UI behavior | Applies variables and control flow to application logic. [Source](server/services/ActivityLogManager.js) |
| Singleton Pattern | `ActivityLogManager.getInstance()` | Activity persistence and queries | Reuses one manager and the existing pool within a Node.js process. [Source](server/services/ActivityLogManager.js) |

## Design patterns

### ActivityFactory — Simple Factory

`ActivityFactory` is a **Simple Factory**, not the GoF Factory Method pattern. Its centralized `create()` method validates a student context and chooses a product shape through type-specific branches.

```js
const activity = ActivityFactory.create(
  ActivityFactory.TYPES.STUDENT_ENROLLED,
  { student: studentActivityContext(student) }
);
```

The implementation lives in [`server/factories/ActivityFactory.js`](server/factories/ActivityFactory.js). Each call returns an independent object for enrollment, update, or deletion, including a stable student snapshot.

### ActivityLogManager — process-scoped Singleton

`ActivityLogManager` uses a module-scoped shared instance, a private construction token, controlled construction, and `getInstance()`:

```js
const CONSTRUCTION_TOKEN = Symbol('ActivityLogManager construction token');
let sharedInstance;

static getInstance() {
  if (!sharedInstance) {
    sharedInstance = new ActivityLogManager(CONSTRUCTION_TOKEN);
  }
  return sharedInstance;
}
```

Strict identity tests confirm repeated calls return the same manager. The manager reuses the existing PostgreSQL pool, while mutation code supplies its active transaction client to `record()`. The Singleton boundary is one Node.js process/module graph—not all servers globally. PostgreSQL, not the in-memory instance, provides durable shared history.

During enrollment, editing, and deletion, the student service performs the record mutation, asks the Factory for the correct activity object, and passes that object plus the same transaction client to the Singleton manager. Either both writes commit or both roll back.

## Database design

```mermaid
erDiagram
  SECTIONS ||--o| TEACHERS : "assigned to"
  SECTIONS ||--o{ STUDENTS : contains
  TEACHERS ||--o{ STUDENTS : advises
  STUDENTS o|--o{ ACTIVITY_LOGS : "referenced until deletion"

  SECTIONS {
    serial id PK
    varchar grade_level
    varchar name UK
  }
  TEACHERS {
    serial id PK
    varchar name UK
    varchar email
    int assigned_section_id FK,UK
  }
  STUDENTS {
    serial id PK
    varchar name
    int section_id FK
    int adviser_id FK
    varchar email
    date date_enrolled
  }
  ACTIVITY_LOGS {
    bigserial id PK
    varchar activity_type
    int student_id FK
    int student_record_id
    jsonb student_snapshot
    timestamptz created_at
  }
  SCHEMA_MIGRATIONS {
    varchar version PK
    timestamptz applied_at
  }
```

- Each table has a stable primary key; foreign keys protect student, section, teacher, and activity relationships.
- `teachers.assigned_section_id` is unique, so one section cannot have multiple advisers.
- The composite student adviser/section foreign key requires the selected adviser to be assigned to the selected section.
- `activity_logs.student_record_id` permanently records the original student ID; JSONB stores the historical display snapshot.
- `activity_logs.student_id` uses `ON DELETE SET NULL`, preserving history after the live student row is removed.
- Student mutations and activity inserts share one PostgreSQL transaction.
- [`server/db/schema.sql`](server/db/schema.sql) initializes a fresh database with fictional teachers and no students. [`server/db/migrations/`](server/db/migrations/) is for upgrading the older pre-normalized schema; do not run both initialization and legacy migrations against the same fresh database.

## Project structure

```text
.
├── client/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── config/
│   │   ├── pages/
│   │   ├── services/
│   │   └── utils/
│   ├── test/
│   ├── .env.example
│   └── package.json
├── server/
│   ├── config/
│   ├── controllers/
│   ├── db/
│   │   ├── migrations/
│   │   └── schema.sql
│   ├── factories/
│   ├── routes/
│   ├── scripts/
│   ├── services/
│   ├── test/
│   ├── validation/
│   ├── .env.example
│   └── package.json
├── docs/
│   ├── assets/
│   └── screenshots/
├── .gitignore
└── README.md
```

## Getting started

### Prerequisites

- Git
- Node.js `^20.19.0` or `>=22.12.0` (required by the installed Vite version)
- npm
- PostgreSQL with permission to create a database

### 1. Clone and install

```bash
git clone https://github.com/VinsmokeSanji69/Sphinx-Student-Records-System.git
cd Sphinx-Student-Records-System

cd server
npm ci
cd ../client
npm ci
```

### 2. Create a fresh database

Create an empty database with PostgreSQL tooling or your database administration UI:

```sql
CREATE DATABASE sphinx_student_records;
```

Fresh installations use `server/db/schema.sql` through `npm run db:init`. The files in `server/db/migrations/` are retained only for upgrading a compatible older database and should not be applied after fresh initialization.

### 3. Configure the backend

From `server/`, copy the safe example:

```powershell
Copy-Item .env.example .env
```

```bash
cp .env.example .env
```

Set `DB_NAME=sphinx_student_records`, your PostgreSQL username, and your local password in `server/.env`, then initialize:

```bash
npm run db:init
```

Expected fresh counts are 12 sections, 12 fictional teachers, 0 students, and 0 activities.

### 4. Configure the frontend

From `client/`, copy its example file:

```powershell
Copy-Item .env.example .env
```

```bash
cp .env.example .env
```

The default `VITE_API_BASE_URL=http://localhost:5000/api` matches the local backend.

### 5. Start both services

Backend terminal:

```bash
cd server
npm run dev
```

Frontend terminal:

```bash
cd client
npm run dev
```

Open `http://localhost:5173`. The backend listens on `127.0.0.1:5000` by default.

## Environment variables

### Server

| Variable | Required | Safe example | Purpose |
| --- | --- | --- | --- |
| `PORT` | No | `5000` | Express HTTP port. |
| `HOST` | No | `127.0.0.1` | Bind address; localhost is the safe default. |
| `CLIENT_ORIGINS` | No | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated browser origins allowed by CORS. |
| `DB_HOST` | Yes | `localhost` | PostgreSQL host. |
| `DB_PORT` | Yes | `5432` | PostgreSQL port. |
| `DB_NAME` | Yes | `sphinx_student_records` | Application database. |
| `DB_USER` | Yes | `your_database_user` | PostgreSQL user. |
| `DB_PASSWORD` | Yes | `your_database_password` | PostgreSQL password; never commit it. |
| `DB_ADMIN_NAME` | No | `postgres` | Admin database used only by the fresh-install verifier. |
| `VERIFY_DB_NAME` | For verifier | `sphinx_records_publication_test` | Disposable database; must end in `_publication_test`. |

### Client

| Variable | Required | Safe example | Purpose |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | No | `http://localhost:5000/api` | Browser-visible API base URL. |

Every `VITE_` value is bundled into browser code. Never place database credentials or other secrets in client environment variables.

## API reference

| Method | Endpoint | Description | Supported query parameters |
| --- | --- | --- | --- |
| `GET` | `/api/dashboard/overview` | Dashboard summaries, distributions, and recent records. | — |
| `GET` | `/api/students` | Legacy full list when no query is supplied; paginated list when query parameters are present. | `page`, `limit`, `search`, `grade_level`, `section`, `adviser`, `sort`, `direction` |
| `GET` | `/api/students/:id` | One complete student record. | — |
| `POST` | `/api/students` | Enroll a student and create activity history transactionally. | JSON body |
| `PUT` | `/api/students/:id` | Update a student; identical input is a no-op. | JSON body |
| `DELETE` | `/api/students/:id` | Delete a student while preserving activity snapshots. | — |
| `GET` | `/api/teachers` | Teachers and their current section assignments. | — |
| `GET` | `/api/sections` | Configured grade/section choices. | — |
| `GET` | `/api/activities` | Searchable, filterable activity history. | `page`, `limit`, `search`, `type`, `start_date`, `end_date` |
| `GET` | `/api/activities/summary` | Enrollment/update/deletion activity totals. | — |

Student create/update bodies use fictional values in examples:

```json
{
  "name": "Mara Ellison",
  "grade_level": "Grade 10",
  "section": "St. Michael",
  "adviser": "Ms. Aurelia North",
  "email": "mara.ellison@example.test"
}
```

`sort` accepts `id`, `name`, `grade_level`, `section`, `adviser`, `email`, or `date_enrolled`; `direction` accepts `asc` or `desc`. Activity `type` accepts `STUDENT_ENROLLED`, `STUDENT_UPDATED`, or `STUDENT_DELETED`. Limits are capped at 100.

## Testing and quality assurance

Run from the indicated package directory:

```bash
# server/
npm test

# client/
npm test
npm run lint
npm run build
```

To verify the schema against a newly created disposable database, configure the normal server database credentials and run:

```powershell
$env:VERIFY_DB_NAME = 'sphinx_records_publication_test'
npm run db:verify-fresh
```

```bash
VERIFY_DB_NAME=sphinx_records_publication_test npm run db:verify-fresh
```

The verifier refuses the configured application database, refuses an existing target, requires the `_publication_test` suffix, and removes only the database it created.

### Verified results — November 28, 2026

| Check | Result |
| --- | --- |
| Backend Node.js tests | 35/35 passed |
| Frontend Node.js tests | 14/14 passed |
| ESLint | Passed |
| Vite production build | Passed (44 modules transformed) |
| Fresh sanitized schema | Passed: 12 sections, 12 teachers, 0 students, 0 activities, 2 migration markers |
| Isolated browser workflow | Passed in Microsoft Edge with fictional data |
| Browser console errors / runtime exceptions | 0 / 0 in the final Task 12 audit |
| Responsive review | 320px–1920px |

Database-mutating automated tests derive a separate `*_task3_test` database and refuse to run when it matches the configured live database. Browser E2E verification additionally requires Microsoft Edge and an isolated prepared database; the published screenshots are evidence of that workflow, while the machine-specific private harness is intentionally excluded.

## Security and known limitations

This repository is publicly available for educational and portfolio purposes. The application is designed for controlled local academic demonstration and is not currently suitable for unrestricted public deployment.

- Authentication is not implemented.
- Authorization and user roles are not implemented.
- Activity records do not identify authenticated actors.
- TLS and production rate limiting are not configured.
- Real-world screen-reader testing remains unverified.
- Browser verification was primarily performed using Microsoft Edge.
- Multi-process deployment has not been tested.
- CORS restricts browser origins but is not authentication or authorization.
- The backend defaults to localhost to reduce accidental network exposure.

Never load real student or staff records into a public demonstration database. Keep `.env` files, dumps, backups, private reports, and test artifacts outside version control.

## Future enhancements

- Secure administrator authentication and session management.
- Role-based access control.
- Authenticated actor attribution in activity records.
- Reporting and CSV export.
- Automated, encrypted database backups and tested restoration.
- Production deployment hardening, TLS, rate limiting, and monitoring.
- Expanded cross-browser, screen-reader, and accessibility testing.

## Contributor

- [VinsmokeSanji69](https://github.com/VinsmokeSanji69) — project owner and developer.

## License

No repository-level `LICENSE` file has been applied. Public visibility allows people to view the source but does not, by itself, grant permission to copy, modify, or redistribute the complete project. A software license should be added only after the owner confirms the intended terms and has the rights to license every included component.
