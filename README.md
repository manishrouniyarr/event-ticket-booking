# Stubs: event ticket booking

Stubs is my submission for Incubyte's Event Ticket Booking TDD kata. Users register, browse and search upcoming events, book tickets and cancel their bookings. Admins create, edit and delete events and add seats to them.

- **Backend:** Express 5 and TypeScript, PostgreSQL through `pg` with hand-written SQL, JWT auth, Zod validation, Vitest and Supertest.
- **Frontend:** React 19 and TypeScript, Tailwind CSS 4, React Router, Vite, Vitest and Testing Library.

**Live demo:** https://event-ticket-booking-theta-lake.vercel.app

The demo runs on free tiers. The API (Render) sleeps after 15 idle minutes, so the first request can take about a minute. The free Render database expires 30 days after it was created (around 11 January 2027), after which the demo stops working. Running it locally, as described below, always works.

![Upcoming events, signed in as a regular user](docs/screenshots/events.png)

## Requirements

- **Node.js 22.22.2 or later on 22.x, 24.15.0 or later on 24.x, or 26 and later.** The limit comes from the frontend's dependencies: `jsdom` and `w3c-xmlserializer` require `^22.22.2 || ^24.15.0 || >=26.0.0`, and `react-router` requires `>=22.22.0`. Vitest doesn't support Node 23 or 25. On Node 22.14, `npm install` prints `EBADENGINE` warnings and the frontend tooling may not run.
- **PostgreSQL.** CI tests against PostgreSQL 16. The app has also been run locally against Homebrew's PostgreSQL 15.

Check your versions with `node -v` and `psql --version`.

## Run it locally

Every command block starts in the repository root (the folder that contains `backend/` and `frontend/`).

**1. Create the two databases.** `ticketing` holds app data. `ticketing_test` is used only by the backend tests and is emptied before every test.

```bash
createdb ticketing
createdb ticketing_test
```

**2. Create the backend config.**

```bash
cd backend
cp .env.example .env
```

The default database URLs connect as user `postgres` with password `postgres`. Homebrew's PostgreSQL on macOS creates a role named after your Mac user instead, and the backend fails with `role "postgres" does not exist`. To switch both URLs to your user on macOS:

```bash
cd backend
sed -i '' "s#postgres:postgres@#$(whoami)@#g" .env
grep DATABASE_URL .env
```

**3. Start the API** in its own terminal. `migrate` creates the tables. `seed` adds the admin account and seven demo events, and is safe to run again. The API is ready when it prints `API listening on http://localhost:4000`.

```bash
cd backend
npm install
npm run migrate
npm run seed
npm run dev
```

**4. Start the frontend** in a second terminal, then open http://localhost:5173. Vite forwards `/api` requests to the API on port 4000.

```bash
cd frontend
npm install
npm run dev
```

The seeded admin is `admin@example.com` with password `Admin@12345`; both come from `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env`. Registering always creates a regular user, so nobody can make themselves an admin.

## Run the tests

Backend, 103 integration tests against `ticketing_test`:

```bash
cd backend
npm test
```

Frontend, 21 unit and component tests:

```bash
cd frontend
npm test
```

Both suites with coverage. This writes [docs/TEST_REPORT.md](docs/TEST_REPORT.md) from Vitest's JSON output:

```bash
node scripts/test-report.mjs
```

At the last run all 124 tests passed, and backend statement coverage was 95.9%.

The backend tests send real HTTP requests through `createApp()` into a real PostgreSQL database, which is truncated before each test. The booking rules depend on transactions, row locks and constraints, and an in-memory fake wouldn't reproduce those.

GitHub Actions (`.github/workflows/ci.yml`) runs typecheck, both test suites and both builds on every push and pull request, with the backend tests running against a PostgreSQL 16 service container.

## Production build

```bash
cd backend
npm run build
npm start
```

`npm start` runs `dist/server.js`, which applies any pending migrations before it starts listening.

```bash
cd frontend
npm run build
```

This writes static files to `frontend/dist`. If the frontend is served from a different origin than the API, build it with `VITE_API_URL` set to the API's URL, and set `CORS_ORIGIN` on the API to the frontend's URL.

## Deployment

- **Frontend:** Vercel, with Root Directory `frontend` and no `VITE_API_URL`. `frontend/vercel.json` has two rewrites. `/api/*` is proxied to the Render API, and every other path goes to `index.html`, so routes like `/bookings` load on refresh.
- **How the frontend reaches the API:** the browser calls `/api/...` on the Vercel domain, and Vercel forwards the request to Render. Because the browser only talks to one origin, no CORS setup is needed. This is the same arrangement as local development, where Vite forwards `/api` to port 4000.
- **API and database:** Render web service (Root Directory `backend`, build `npm ci && npm run build`, start `npm start`) with a Render PostgreSQL database. Environment: `DATABASE_URL` (the database's internal URL), `JWT_SECRET` and `NODE_VERSION=24`. Migrations run when the server starts; the demo data was added with `npm run seed`.
- **Cold starts:** the free Render service sleeps after 15 idle minutes, so the first request after a pause can take up to a minute while Vercel waits for Render to wake.

## How booking and cancellation work

Both live in `BookingService` (`backend/src/modules/bookings/booking.service.ts`). Each runs inside a single database transaction (`withTransaction` in `backend/src/db/transaction.ts`), so if any check fails or throws, the transaction rolls back and nothing is saved.

### Booking locks the event row

`POST /api/events/:id/book` calls `BookingService.book()`:

1. Validate `tickets` before touching the database. It must be a whole number of at least 1, and a string like `"2"` is rejected (400 `INVALID_TICKET_COUNT`).
2. `BookingRepository.lockEvent()` runs `SELECT … FROM events WHERE id = $1 FOR UPDATE`.
3. Check that the event exists (404), hasn't started (409 `EVENT_ALREADY_STARTED`) and has enough seats (409 `NOT_ENOUGH_SEATS`).
4. `changeSeats(-tickets)` decrements `seats_available`.
5. `insert()` stores the booking. `total_price` is calculated in SQL as `ticket_price * tickets`, using exact `NUMERIC` from the locked row.
6. Commit, which releases the lock.

**Why the lock matters.** Without `FOR UPDATE`, two requests for the last seat can both read “1 seat left” and pass the availability check before either updates the row. With the lock, the second request waits until the first commits, then reads zero seats and gets a 409. The `CHECK (seats_available >= 0)` constraint is a backstop. Without the lock, PostgreSQL still rejects an update that would make the seat count negative, but the losing request returns a 500.

The test `sells the last seat exactly once when many users race for it` (`backend/tests/bookings.book.test.ts`) sends 10 simultaneous requests for a one-seat event and expects one 201 and nine 409s. It fails if `FOR UPDATE` is removed.

Every rejection happens before step 4. The failure tests check that seats and the bookings table are unchanged afterwards, and `keeps the original total on the booking after the admin changes the price` checks that the stored total doesn't change when an admin edits the price later.

### Cancellation restores seats exactly once

`POST /api/bookings/:id/cancel` calls `BookingService.cancel()`:

1. `BookingRepository.lockBooking()` runs `SELECT … FROM bookings b JOIN events e … WHERE b.id = $1 FOR UPDATE OF b`, which locks the booking row only.
2. Check that the booking exists (404), belongs to the caller (403, admins included, because the brief says only the user who made it), is still `confirmed` (409 `BOOKING_ALREADY_CANCELLED`), and that its event hasn't started (409 `EVENT_ALREADY_STARTED`).
3. `markCancelled()` sets `status = 'cancelled'` and `cancelled_at`.
4. `changeSeats(+tickets)` returns the tickets to the event.
5. Commit.

The status check in step 2 and the seat change in step 4 both happen while the booking row is locked. A second cancel request, whether it arrives later or at the same moment, waits for that lock, then sees `cancelled` and stops at step 2 before it can touch seats. Two tests cover this in `backend/tests/bookings.cancel.test.ts`: `rejects a second cancellation with 409 and does not return seats twice`, and `returns seats only once when the same booking is cancelled concurrently`, which sends five cancels at once and expects one 200 and four 409s.

Booking and cancelling can't deadlock each other. Booking locks the event row and then inserts a new booking row. Cancelling locks an existing booking row and then updates the event row. Booking never waits for an existing booking row, so the two can't end up waiting on each other.

### Other rules

| Rule | Where it's enforced |
|---|---|
| Unique event code | A `UNIQUE` constraint on `events.code`. Codes are upper-cased first, so `abc-1` and `ABC-1` clash. The Postgres error (`23505`) becomes a 409 `DUPLICATE_EVENT_CODE`, which also covers two admins creating the same code at once. |
| Seats only change through bookings | `PUT /api/events/:id` rejects `seatsAvailable`. Seats change only through booking, cancelling and `add-seats`, which runs a single `UPDATE … SET seats_available = seats_available + $2`. |
| Booked events can't be deleted | `bookings.event_id` is `ON DELETE RESTRICT`. Deleting an event that has bookings returns 409 `EVENT_HAS_BOOKINGS`, so booking records are kept. |
| "Now" is injectable | `createApp({ db, clock })` takes a `Clock`, so start-time checks use one source of the current time. |

## API reference

Every endpoint except register and login needs an `Authorization: Bearer <token>` header. Errors have the shape `{ "error": { "code": "NOT_ENOUGH_SEATS", "message": "Only 3 seats are available" } }`.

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

Categories are `concert`, `conference`, `sports`, `theatre`, `comedy` and `other`. Dates are ISO 8601. Search also accepts `YYYY-MM-DD`, and a plain `to` date covers that whole day in UTC.

Status codes: 400 for invalid input, 401 for a missing or invalid token, 403 for the wrong role or someone else's booking, 404 when not found, and 409 when the request is valid but the current state doesn't allow it.

| Error code | When |
|---|---|
| `VALIDATION_ERROR` | A field is missing or invalid; the message names the field |
| `INVALID_TICKET_COUNT` | `tickets` isn't a whole number of at least 1 |
| `NOT_ENOUGH_SEATS` | More tickets requested than are left, or the event is sold out |
| `EVENT_ALREADY_STARTED` | Booking or cancelling after the event's start time |
| `BOOKING_ALREADY_CANCELLED` | Cancelling a booking that's already cancelled |
| `DUPLICATE_EVENT_CODE` | Creating an event, or changing its code, to a code that's taken |
| `EVENT_HAS_BOOKINGS` | Deleting an event that has bookings |
| `EMAIL_TAKEN`, `INVALID_CREDENTIALS` | Register and login failures |

## Project structure

```
backend/
  migrations/              SQL files, applied in order and recorded in schema_migrations
  src/
    app.ts                 createApp(): builds repositories, services and routes
    server.ts              runs migrations, then starts the HTTP server
    clock.ts, config.ts, errors.ts, validation.ts, params.ts
    db/                    pool, migration runner, withTransaction, seed script
    middleware/            requireAuth, requireAdmin, error handler
    modules/
      auth/                AuthService (register, login), TokenService (JWT), routes
      users/               UserRepository
      events/              Zod schemas, EventRepository (SQL), EventService, routes
      bookings/            BookingRepository, BookingService (transactions), routes
  tests/                   integration tests, one file per behaviour, plus fixtures
frontend/
  src/
    api/                   fetch client (token, ApiError), one function per endpoint, types
    auth/                  AuthContext, route guards
    components/            TicketCard, BookingDialog, Dialog, ConfirmDialog, Layout, UI primitives
    pages/                 sign-in and register, Events (search and book), My bookings, Manage events
    lib/                   availability rule, formatting, useLoader
docs/                      TEST_REPORT.md, screenshots
scripts/                   test-report.mjs
prompts/                   AI chat history
```

Routes translate HTTP requests into service calls, services hold the business rules, and repositories hold the SQL. Everything is passed in through constructors in `createApp()`, so the tests use the same app the server runs.

## Screenshots

These are manual captures of the app running locally.

| Sign in | Register |
|---|---|
| <img src="docs/screenshots/sign-in.png" alt="Sign-in form" width="480"> | <img src="docs/screenshots/register.png" alt="Registration form" width="480"> |

**Booking two tickets.** The dialog shows the per-ticket price and the running total.

![Booking dialog with two tickets selected](docs/screenshots/booking-dialog.png)

**Manage events (admin).** The table view on desktop. On screens narrower than 640 px the same events are shown as cards.

![Manage events table on desktop](docs/screenshots/admin-desktop.png)

## Commit history

Each backend behaviour has a `test(...): … (red)` commit with failing tests, followed by a `feat(...): … (green)` commit that makes them pass, plus `refactor(...)` commits where useful. The red commit messages say why the tests failed, usually a 404 because the endpoint didn't exist yet. Tests written after the code to pin down existing behaviour are labelled as characterisation tests.

## My AI Usage

### Tools

- **ChatGPT (OpenAI)** helped me estimate the timeline, plan the TDD workflow, troubleshoot local setup on my Mac, and review the README.
- **Claude (Anthropic, Claude Opus 5.5)** created the repository and wrote the initial backend, React frontend, and tests. It ran the app and test suites in its Linux workspace, made the Git commits, and later prepared patches for the mobile admin layout and booking wording. I applied the patches and verified the changes on my Mac.

### How I worked with them

I chose the stack (TypeScript, Express, PostgreSQL, React, Tailwind) and asked Claude to work in small test-first steps, committing each failing test before the code that made it pass. I specified the cases I wanted tested: concurrent requests for the last seat, duplicate cancellation, past events, duplicate event codes, invalid ticket counts, failed bookings leaving seats unchanged, and booking totals staying the same after a price change.

In that session, Claude:

- Set up the backend and a test harness that runs against a real PostgreSQL database.
- For each backend behaviour (auth, events, search, booking, My bookings, cancellation, add-seats), wrote the failing tests first, confirmed they failed for the expected reason, and then wrote the implementation.
- Designed the row locking, and checked the race test by removing `FOR UPDATE` and confirming the test then failed.
- Built the React frontend, writing tests first for the availability rule, API client, booking dialog and session expiry, and fixed layout problems it found in screenshots.
- Wrote `scripts/test-report.mjs` and drafted this README.
- Later, as I tested on my Mac, fixed the Manage events layout on phones and changed the booking wording from "Paid" to "Booking total".
- When the backend tests failed on my Mac with `role "postgres" does not exist`, found that the global test setup didn't load `backend/.env`. The fix was a one-line `dotenv` import in `backend/vitest.config.ts`.
- Gave me step-by-step instructions for deploying to Render and Vercel, including a `frontend/vercel.json` rewrite for client-side routes, which I extended with an `/api` proxy rule to Render. I created the services, set the environment variables, seeded the live database and tested the live site myself.

Every commit Claude helped with ends with the trailer `Co-authored-by: Claude <AI@users.noreply.github.com>`.

### What I checked myself

I ran Stubs locally on my Mac and tested it as both a customer and an admin. As a customer, I selected two ₹599 tickets and checked that the confirmation showed “Booking total ₹1,198.”

I also booked one ticket for Hamlet and saw availability drop from four seats to three. After cancelling it from My Bookings, I checked that the card showed “Cancelled” and “Seats released” and that the Cancel button was gone. I went back to Events and confirmed that Hamlet was back to four seats.

As an admin, I noticed that the Manage Events table cut off the price and action buttons at 393 px. After applying Claude’s mobile layout patch, I tested the new cards by adding five seats to Stand-up Night, which was sold out. In Chrome DevTools, I saw the `add-seats` POST return 200, followed by a GET for the updated event list. The card then showed five seats left.

### Reflection

I used ChatGPT to plan the work and identify cases worth testing, such as two people trying to book the last seat and someone trying to cancel a booking twice. I gave Claude those cases and asked it to keep the failing tests and the changes that made them pass in separate commits. Claude wrote the initial backend, tests, and React screens. I ran the app on my Mac, checked the flows against the brief, and verified the mobile fix.

The Add seats flow was the one I understood best after testing it myself. I followed both requests in DevTools, then found `api.addSeats` and `reload()` in the code. The POST returns the updated event used in the success banner. The follow-up GET refreshes the list that the cards display. Seeing both requests made it easier to explain where the new seat count came from.

Next time, I’d run each milestone locally before moving on and check mobile alongside desktop. I found the clipped admin controls as soon as I tried using the page at phone width.

### Chat history

- [ChatGPT — planning, local troubleshooting, testing, and README review](https://chatgpt.com/share/6b1c3b11-85cc-83ea-8f0c-9f7ade1ff551)
- [Claude — implementation, tests, and project updates](https://claude.ai/share/09e3c8ab-83a6-4e03-8074-4c7617c03714)

Both links are also listed in [prompts/README.md](prompts/README.md).