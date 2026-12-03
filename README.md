# Open Cinema

Open Cinema is an open-source cinema ticketing system built Mongolian-first: a customer app for
browsing films and booking seats, a web app for cinema admins and door staff, and the API behind
both. It runs with no external accounts, so you can clone it and have a working cinema in minutes;
real QPay payments, SMS/email codes, file storage and Apple Wallet switch on with a few keys.

Its signature feature is the **view from your seat**. Pick a seat on the live map and the hall tilts
into 3D, the camera flies to eye level, and a card tells you the real numbers: how far you are from
the screen, how much of your view it fills, and how far off-center you sit.

| Home                               | Film                               | Seat map                                  | View from your seat                                    |
| ---------------------------------- | ---------------------------------- | ----------------------------------------- | ------------------------------------------------------ |
| ![Home](docs/screenshots/home.jpg) | ![Film](docs/screenshots/film.jpg) | ![Seat map](docs/screenshots/seatmap.jpg) | ![View from your seat](docs/screenshots/seat-view.jpg) |

## Why you can trust a booking

- **A seat can be sold once.** One valid ticket per seat per showtime is a unique constraint in
  Postgres, not a check in application code. Concurrent buyers lose cleanly.
- **Holds are real.** Selecting seats holds them for 10 minutes; a hold is also a database row with a
  unique seat per showtime. The app shows the countdown and warns before you leave an open order for
  another showtime.
- **Pay twice, get one booking.** Booking creation is idempotent by key: a double tap or a retry
  returns the same booking and the same invoice.
- **Payments are confirmed by the server.** A booking is paid only when the provider's signed webhook
  (or the server's own status check) says so, never because the app says so.
- **Late payment is safe.** If a hold expired and someone else took the seat, the booking is marked
  failed, the payment is refunded and the app shows an explicit "seats lost" state.
- **Seats update live** through Server-Sent Events. A reconnecting client receives a full snapshot
  first, so stale colors never linger.
- **Ulaanbaatar time throughout.** Times are stored in UTC, and "which day is this showtime" and
  "is this ticket for today" are computed in `Asia/Ulaanbaatar`.

## Features

**Customer app** (Expo, iOS first, Android works)

- Films now showing and coming soon, by branch, with trailers, a trending row and showtimes by day
- Live seat map with standard, premium and wheelchair seats, straight or curved rows
- 3D view from the selected seat with distance, screen coverage and angle
- Buy as a guest (name, phone and email, no account) or log in with a one-time code by SMS or email
- QPay in the app: bank-app links and the QR open in an in-app sheet, and the order screen updates
  the moment the payment lands
- Coupons, and loyalty points earned on every paid order and spent at checkout
- An active-order bar on every screen while seats are held, with the time left
- QR ticket, Apple Wallet event ticket with the film's banner, add to calendar with a 30-minute
  reminder; loaded tickets stay readable offline
- Order confirmation, login code and cancellation emails, in light and dark
- Cinemas and contact page; Mongolian (default) and English

**Admin web** (Next.js, Mongolian)

- Branches; halls drawn in a seat editor with box-select, curved rows and a live 3D preview; halls
  can be retired without losing their history
- Films (with a TMDB import), managed genres, and a trending row that is automatic or hand-picked
- Showtimes by day with prices per seat type, coupons
- Sales reports, today's showtimes across branches with sold and admitted counts
- Scan history across branches: filter by branch, day and result, down to a single showtime
- Staff accounts per branch

**Staff web (PWA, same app)**

- Scan tickets from a phone browser: admitted, repeat, already used, wrong branch, wrong day
- Two-minute undo for a mistaken scan

**API** (Express + TypeScript)

- zod-validated requests, Drizzle ORM migrations, role checks on every route
- OTP rate limits, admin lockout, hashed refresh tokens with rotation
- Provider interfaces for messages (dev log or an SMS/email adapter), storage (local disk or
  Cloudflare R2) and payments: QPay through [byl.mn](https://byl.mn) with a signed webhook, or a
  mock for development (anyone can mark an order paid, so production refuses to start with it
  unless `ALLOW_MOCK_PAYMENTS=1`)

| Checkout                                   | Active order                                       | Hall editor                                            | Schedule                                         |
| ------------------------------------------ | -------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------ |
| ![Checkout](docs/screenshots/checkout.jpg) | ![Active order](docs/screenshots/active-order.jpg) | ![Hall editor](docs/screenshots/admin-hall-editor.jpg) | ![Schedule](docs/screenshots/admin-schedule.jpg) |

## Architecture

```
Expo app (customer) ──┐
                      ├──> Express API ──> PostgreSQL (any)
Next.js (admin+staff) ┘     (1 process)  │
                                         ├──> messages    dev log or SMS/email adapter
                                         ├──> storage     local disk or Cloudflare R2
                                         ├──> payments    QPay (byl.mn) or mock
                                         └──> passkit-generator  Apple Wallet .pkpass (optional)
```

| Folder        | Contents                                                   |
| ------------- | ---------------------------------------------------------- |
| `mobile-app/` | Customer app: Expo SDK 58, expo-router                     |
| `web-admin/`  | Admin and staff web app: Next.js                           |
| `backend/`    | API: Express, Drizzle, tests against a real Postgres       |
| `docs/`       | Design, deployment runbook, credentials guide, screenshots |
| `.github/`    | CI and release workflows, gitleaks config                  |

Each of `mobile-app/`, `backend/` and `web-admin/` is a standalone package: its own `package.json`,
`package-lock.json`, `node_modules`, `tsconfig.json`, `biome.json` and `.env`. The zod schemas, types
and seat/3D math that all three use live in `backend/src/shared/` and are copied unchanged to
`mobile-app/src/shared/` and `web-admin/lib/shared/`. Edit the backend copy, then run `npm run sync:shared`
at the repository root; CI fails (`npm run check:shared`) when the copies differ.

## Quick start

You need Node 24 and PostgreSQL 17 (local or remote). The mobile app also needs a Mac with Xcode
for the iOS simulator.

```bash
git clone https://github.com/roaziy/open-cinema-mn.git
cd open-cinema-mn
npm run install:all     # npm ci in backend/, web-admin/ and mobile-app/ (or npm ci in just one)
```

Start the backend first: the admin web and the mobile app both talk to it. Each service runs in
its own terminal.

### 1. Backend (API): `backend/`

```bash
# empty local databases (Postgres CLI); skip both if DATABASE_URL points elsewhere
createdb open_cinema_dev        # used by the API in development
createdb open_cinema_test       # used by backend tests (they wipe tables)

cd backend
cp .env.example .env            # defaults work locally: codes are logged, payments are mocked
npm run db:migrate              # create the tables
npm run db:seed                 # demo cinemas, films, an admin and two staff accounts
npm run dev                     # http://localhost:8080, restarts when you save a file or .env
```

Check it from another terminal: `curl http://localhost:8080/v1/health`. While
`MESSAGES_PROVIDER=dev`, login codes (SMS and email) are printed in this terminal instead of sent.

### 2. Admin and staff web: `web-admin/`

```bash
cd web-admin
cp .env.example .env
npm run dev                     # http://localhost:3000
```

- **Admin** (`/login`): `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` from `backend/.env`
  (development only; in production create the first admin with `npm run admin:create:prod` in
  `backend/`, see [`docs/deploy.md`](docs/deploy.md)).
- **Staff** ticket scanner (`/staff/login`): a seeded staff phone number; the code appears in the
  backend terminal.

### 3. Mobile app (customer): `mobile-app/`

```bash
cd mobile-app
cp .env.example .env
npx expo run:ios                # first time: builds the development app, installs it, starts Metro
npx expo start                  # afterwards: just start Metro
```

It is a development build, not Expo Go. A physical phone on the same Wi-Fi works without editing
`mobile-app/.env`: in development the app swaps `localhost` in `EXPO_PUBLIC_API_URL` for the dev
machine's LAN address. On iOS, allow "Local Network" access when asked.

For a standalone build on your own iPhone (no Metro), point `EXPO_PUBLIC_API_URL` at a deployed API
and run `npx expo run:ios --device --configuration Release`.

### From the repository root

`npm run dev:backend`, `npm run dev:admin` and `npm run dev:mobile` start each service without
`cd`.

## Operator scripts

Run in `backend/` (add `:prod` to run the built version on a server):

| Script                   | What it does                                                               |
| ------------------------ | -------------------------------------------------------------------------- |
| `npm run admin:create`   | Create an admin account                                                    |
| `npm run halls:create`   | Add ready-made halls (2D, 3D, IMAX, VIP, small) to a branch, seats painted |
| `npm run movies:update`  | Import or refresh films from TMDB (needs `TMDB_READ_TOKEN`)                |
| `npm run showtimes:week` | Fill the coming days with showings of the films now showing                |

## Checks

In each of `backend/`, `web-admin/` and `mobile-app/`:

```bash
npm run typecheck && npm run lint && npm test
```

Backend tests need `TEST_DATABASE_URL` (see `backend/.env.example`) and run against real Postgres.
After editing `backend/src/shared/`, run `npm run sync:shared` at the repository root.

## CI and releases

- **ci** (`.github/workflows/ci.yml`) runs on every pull request: it checks the shared copies, then
  typecheck, lint and tests for each package (backend tests against a Postgres service), builds the
  backend and starts it in production mode, builds the web admin, and runs gitleaks over the history.
- **release** (`.github/workflows/release.yml`) runs on every push to `main` (a merged pull
  request): the same ci first, then, only if it passes, it tags the next version and publishes the
  GitHub Release with notes generated from the merged pull requests. `feat:` bumps the minor,
  anything else the patch. Nothing is deployed.

## Self-hosting

Open Cinema needs a Node 24 host for the API (one process), any PostgreSQL the API can reach, and a
host that runs Next.js for the admin web. Every external service (QPay, file storage, login-code
messages, Apple Wallet) is optional.

- [`docs/deploy.md`](docs/deploy.md): how to run each part (build, migrate, a pm2 and reverse proxy
  example that is safe for Server-Sent Events, updates, rollback, backups)
- [`docs/credentials.md`](docs/credentials.md): app secrets and the optional services (including
  the `BYL_*` QPay keys and webhook), with how to verify and rotate them
- [`docs/design.md`](docs/design.md): product and architecture design

## Background

Open Cinema began as a university course project: the independent assignment for F.ITM309 Mobile
Technology. It is kept as a standalone open-source project.

## License

[MIT](LICENSE)

Film data and images imported by `movies:update` come from [TMDB](https://www.themoviedb.org).
This product uses the TMDB API but is not endorsed or certified by TMDB.
