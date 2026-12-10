# Stubs: Event Ticket Booking System

A full-stack ticket booking app built for the Incubyte TDD kata. Users sign up, browse and search upcoming events, book tickets and cancel their bookings. Admins create, edit and delete events and release extra seats.

- **Backend:** Node.js, TypeScript, Express 5, PostgreSQL, JWT, Zod, Vitest + Supertest
- **Frontend:** React 19, TypeScript, Tailwind CSS 4, React Router, Vite, Vitest + Testing Library

![Upcoming events](docs/screenshots/03-events.png)

## Contents

- [Features](#features)
- [Getting started](#getting-started)
- [Running the tests](#running-the-tests)
- [API reference](#api-reference)
- [How the business rules are enforced](#how-the-business-rules-are-enforced)
- [Project structure](#project-structure)
- [Screenshots](#screenshots)
- [Test report](#test-report)
- [My AI Usage](#my-ai-usage)

## Features

**Everyone (signed in)**
- Register and sign in; the session is a JWT.
- See all upcoming events, soonest first.
- Search by name, venue or city, category, date range and price range (filters combine).
- Book one or more tickets. The Book button is disabled when an event is sold out or has started.
- My bookings: every booking with what was paid, and a Cancel button while cancelling is still allowed.

**Admins**
- Create, edit and delete events.
- Add seats to an event.

## Getting started

### Prerequisites

- Node.js 22 or newer
- PostgreSQL 14 or newer, running locally

### 1. Create the databases

```bash
createdb ticketing        # app data
createdb ticketing_test   # used only by the backend tests (wiped on every run)
```

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env      # edit DATABASE_URL / TEST_DATABASE_URL / JWT_SECRET if needed
npm run migrate           # creates the tables
npm run seed              # creates the admin account and demo events (safe to re-run)
npm run dev               # API on http://localhost:4000
```

### 3. Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev               # app on http://localhost:5173 (proxies /api to :4000)
```

Open http://localhost:5173 and either create an account or sign in as the seeded admin:

| Role  | Email               | Password      |
|-------|---------------------|---------------|
| Admin | `admin@example.com` | `Admin@12345` |

The admin comes from `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env`. Self-registration always creates a regular user, so nobody can sign themselves up as an admin.

### Production build

```bash
cd backend && npm run build && npm start      # serves dist/server.js, runs pending migrations on boot
cd frontend && npm run build                  # static files in frontend/dist
```

If the frontend is hosted separately from the API, set `VITE_API_URL` (e.g. `https://api.example.com`) when building, and `CORS_ORIGIN` on the API to the frontend's URL.

## Running the tests

```bash
cd backend && npm test          # 103 integration tests against ticketing_test
cd frontend && npm test         # 21 unit and component tests
node scripts/test-report.mjs    # runs both with coverage and writes docs/TEST_REPORT.md
```

GitHub Actions (`.github/workflows/ci.yml`) runs the same checks on every push and pull request: typecheck, both test suites (the backend against a PostgreSQL 16 service container) and both production builds.

The backend tests are integration tests: each one goes through the real HTTP layer into a real PostgreSQL database, which is truncated before every test. That's deliberate: the important rules (no overselling, unique codes, seats restored exactly once) depend on transactions, locks and constraints that an in-memory fake would not reproduce.

## API reference

All endpoints except register and login need `Authorization: Bearer <token>`. Errors always look like `{ "error": { "code": "NOT_ENOUGH_SEATS", "message": "Only 3 seats are available" } }`.

| Method | Path | Who | Body | Success |
|---|---|---|---|---|
| POST | `/api/auth/register` | anyone | `{ name, email, password }` | 201 `{ user, token }` |
| POST | `/api/auth/login` | anyone | `{ email, password }` | 200 `{ user, token }` |
| GET | `/api/events` | user | | 200 `{ events }`, upcoming only |
| GET | `/api/events/search` | user | query: `name`, `venue`, `category`, `from`, `to`, `minPrice`, `maxPrice` | 200 `{ events }` |
| POST | `/api/events` | admin | `{ code, name, venue, category, startsAt, ticketPrice, seatsAvailable }` | 201 `{ event }` |
| PUT | `/api/events/:id` | admin | any event fields except `seatsAvailable` | 200 `{ event }` |
| DELETE | `/api/events/:id` | admin | | 204 |
| POST | `/api/events/:id/book` | user | `{ tickets }` | 201 `{ booking }` |
| POST | `/api/events/:id/add-seats` | admin | `{ seats }` | 200 `{ event }` |
| GET | `/api/bookings/me` | user | | 200 `{ bookings }`, newest first, with event details |
| POST | `/api/bookings/:id/cancel` | booking owner | | 200 `{ booking }` |

Categories: `concert`, `conference`, `sports`, `theatre`, `comedy`, `other`. Dates are ISO 8601; search also accepts `YYYY-MM-DD`, and a plain `to` date covers that whole day (UTC).

**Status codes:** 400 invalid input, 401 missing or invalid token, 403 wrong role or not your booking, 404 not found, 409 the request is valid but the current state doesn't allow it.

| Error code | When |
|---|---|
| `VALIDATION_ERROR` | A field is missing or invalid (the message names the field) |
| `INVALID_TICKET_COUNT` | `tickets` is not a whole number of at least 1 |
| `NOT_ENOUGH_SEATS` | More tickets requested than seats left, or sold out |
| `EVENT_ALREADY_STARTED` | Booking or cancelling after the event's start time |
| `BOOKING_ALREADY_CANCELLED` | Cancelling a booking a second time |
| `DUPLICATE_EVENT_CODE` | Creating or renaming an event to a code that is taken |
| `EVENT_HAS_BOOKINGS` | Deleting an event that has bookings |
| `EMAIL_TAKEN`, `INVALID_CREDENTIALS` | Register and login failures |

## How the business rules are enforced

| Rule | How |
|---|---|
| **Unique event code** | A `UNIQUE` constraint on `events.code`. Codes are upper-cased first, so `abc-1` and `ABC-1` clash. The Postgres unique-violation error is mapped to a 409. Relying on the constraint, not a "SELECT then INSERT" check, means two simultaneous requests can't both succeed. |
| **Ticket count** | Zod requires an integer ≥ 1 (strings like `"2"` are rejected). Checking that it doesn't exceed the seats left happens inside the booking transaction. |
| **No overselling** | Booking runs in one transaction: `SELECT … FOR UPDATE` locks the event row, then the rules are checked, seats are decremented and the booking is inserted. Concurrent bookings queue on the lock. `CHECK (seats_available >= 0)` is a last line of defence. A test fires 10 simultaneous requests at the last seat and expects exactly one success; it fails if `FOR UPDATE` is removed. |
| **Failed bookings change nothing** | Every rule is checked before any write, and any error rolls the transaction back. Each failure test also asserts that seats and booking rows are unchanged. |
| **No past events** | Booking is refused when `startsAt <= now`. "Now" comes from an injected `Clock`, so the rule is easy to test. |
| **Booking record** | Each booking stores user, event, tickets, `total_price`, `booked_at`, `status` and `cancelled_at`. The total is `ticket_price * tickets`, computed in SQL with exact `NUMERIC`, so a later price change never alters it (tested). |
| **Cancellation** | Owner only (admins get 403 too, per the brief), and only before the event starts. The booking row is locked (`FOR UPDATE OF b`), so five simultaneous cancels of one booking give one 200 and four 409s, and seats are returned exactly once (tested). |
| **Seat counter integrity** | `seatsAvailable` can't be edited through `PUT`. Only booking, cancelling and `add-seats` (an atomic `seats = seats + n`) change it. |
| **Booking history is kept** | `bookings.event_id` is `ON DELETE RESTRICT`, so an event with bookings can't be deleted (409 `EVENT_HAS_BOOKINGS`). |

## Project structure

```
backend/
  migrations/              SQL migrations, applied in order and tracked in schema_migrations
  src/
    app.ts                 composition root: wires repositories → services → routes
    server.ts              runs migrations, starts the HTTP server
    clock.ts, config.ts, errors.ts, validation.ts, params.ts
    db/                    pool, migration runner, transaction helper, seed script
    middleware/            requireAuth / requireAdmin, error handler
    modules/
      auth/                AuthService (register, login), TokenService (JWT), routes
      users/               UserRepository
      events/              schemas (Zod), EventRepository (SQL), EventService, routes
      bookings/            BookingRepository, BookingService (transactions), routes
  tests/                   integration tests (one file per behaviour) + fixtures
frontend/
  src/
    api/                   fetch client (token, ApiError), one function per endpoint, types
    auth/                  AuthContext, route guards
    components/            TicketCard, BookingDialog, Dialog, ConfirmDialog, Layout, UI primitives
    pages/                 Login/Register, Events (search + book), My bookings, Admin
    lib/                   availability rule, formatting, data-loading hook
docs/                      TEST_REPORT.md, screenshots
scripts/                   test-report.mjs, screenshots.py
prompts/                   AI chat history exports
```

Each backend layer has one job. Routes translate HTTP to and from service calls, services hold the business rules, and repositories hold all the SQL. Dependencies are passed in through constructors, so tests run the same `createApp()` the server uses.

## Screenshots

Captured from the running app with `scripts/screenshots.py` (Playwright).

| | |
|---|---|
| ![Sign in](docs/screenshots/01-login.png) Sign in | ![Register](docs/screenshots/02-register.png) Register |
| ![Events](docs/screenshots/03-events.png) Upcoming events (sold-out event disabled) | ![Search](docs/screenshots/04-search.png) Search by venue |
| ![Book](docs/screenshots/05-book-dialog.png) Choosing tickets | ![Validation](docs/screenshots/06-book-validation.png) Asking for more than are left |
| ![My bookings](docs/screenshots/07-my-bookings.png) My bookings, one cancelled | ![Cancel](docs/screenshots/08-cancel-confirm.png) Confirming a cancellation |
| ![Admin](docs/screenshots/09-admin.png) Manage events | ![Duplicate code](docs/screenshots/10-admin-duplicate-code.png) Duplicate event code rejected |
| ![Add seats](docs/screenshots/11-admin-add-seats.png) Adding seats | ![Mobile](docs/screenshots/12-mobile-events.png) Mobile |

## Test report

[docs/TEST_REPORT.md](docs/TEST_REPORT.md) is generated from a real run by `node scripts/test-report.mjs`. At the last run, all 124 tests passed (103 backend, 21 frontend), with backend statement coverage of 95.9%.

Development followed Red → Green → Refactor, and the commit history shows it: each backend behaviour has a `test(...): … (red)` commit with failing specs, followed by a `feat(...): … (green)` commit, and `refactor(...)` commits where useful. The red commit messages say why the tests failed, which was usually a 404 because the endpoint didn't exist yet. Tests added after the code, to pin behaviour down, are labelled as characterisation tests.

## My AI Usage

### Tools I used

- **ChatGPT (OpenAI):** initial planning, including estimating the timeline and outlining the TDD workflow before I started building.
- **Claude (Anthropic), Claude Opus 5.5 in the Claude app:** implementation. Claude worked in a sandboxed Linux workspace where it could run commands, so it created the repository, wrote code, ran the tests and the app, and made the commits.

### How I used them

<!-- TODO (Manish): adjust or expand this section so it describes exactly how you directed the work. -->

I gave Claude the original assessment brief as the source of truth, chose the stack (TypeScript, Express, PostgreSQL, React, Tailwind), and asked it to work in small test-first increments with the red and green steps committed separately. In that session, Claude:

- Set up the repository, the backend project and a PostgreSQL-backed integration test harness.
- For each backend behaviour (register, login, create/list/search/update/delete events, booking, my bookings, cancellation, add-seats), wrote the failing tests first, ran them to confirm they failed for the expected reason, committed them, then wrote the implementation and committed it once the tests passed.
- Designed the concurrency handling (row locks, transactions, constraints) and checked that the concurrency test catches a real race by temporarily removing the lock and watching it fail.
- Built the React frontend, with test-first specs for the availability rule, API client, booking dialog and session expiry, then reviewed real screenshots and fixed the layout problems they showed.
- Wrote the test-report and screenshot scripts, captured the screenshots, and drafted this README.

Every commit Claude helped with has the trailer `Co-authored-by: Claude <AI@users.noreply.github.com>`.

<!-- TODO (Manish): add anything you did yourself: code you reviewed or changed by hand, decisions you made, bugs you caught, and where you used ChatGPT's plan. -->

### Reflection

<!-- TODO (Manish): write your own reflection on how AI affected your workflow, what worked, what you double-checked, and what you would do differently. -->

### Chat history

The complete, unedited AI chat history for this assessment is in [`prompts/`](prompts/).
