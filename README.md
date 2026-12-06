# Phamatrico

Phamatrico is a cloud pharmacy management system for wholesale and retail pharmacies. It covers stock in packs and pieces, sales, purchases, the cashbook, customer and supplier ledgers, and a dashboard. It is a full rebuild of the legacy single-page app (kept in `legacy/` for reference) as a multi-tenant web app.

**Stack:** Next.js 16 (App Router, server actions), React 19, TypeScript, Tailwind CSS v4, PostgreSQL 17 with Drizzle ORM.

## Quick start

You need Node 20 or later and Docker (or any PostgreSQL 15+ server).

```bash
npm install
cp .env.example .env.local        # set DATABASE_URL if you don't use the bundled database
npm run db:up                     # starts PostgreSQL on localhost:5433
npm run db:migrate                # creates the tables
npm run admin:create -- --email you@company.com --name "Your Name"   # first platform admin
npm run dev                       # http://localhost:3000
```

Add the same email to `PLATFORM_ADMIN_EMAILS` in `.env.local`, restart, and sign in with the one-time password the command printed. Change it from the user menu.

## Onboarding pharmacies

Nobody can create their own account: there is no public sign-up. You onboard each pharmacy from the platform console:

1. Open **Platform admin console → Add pharmacy**. Enter the pharmacy's name, the administrator's name and email, and the plan, and choose whether to load the 3,363-item catalogue.
2. Phamatrico creates the pharmacy with the default roles (Administrator, Accountant, Sales, Stores), a CASH IN HAND cashbook, a CASH CUSTOMER (NR) walk-in customer and a sales rep.
3. You get a one-time **setup link**, valid for 7 days. If email is configured it is sent automatically; you can always copy it or send it on WhatsApp. The administrator opens it and sets their own password.
4. The pharmacy's administrator adds their staff under **Setups → Users & roles**.

If a link expires, open the pharmacy in the console and press **Setup link** next to the user. Each pharmacy's data is fully separated from every other pharmacy's.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm run db:up` | Start the PostgreSQL container (`docker-compose.yml`) |
| `npm run db:generate` | Create a migration after you edit `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations (also runs automatically before each Railway deploy) |
| `npm run db:backup` | Write a compressed database dump to `backups/` (keeps the newest 30) |
| `npm run admin:create` | Create the first platform admin on a fresh server |

## Modules

- **Dashboard:** sales, purchase and analysis reports. Compare any period with the previous one, filter by customer group, category, salesperson or supplier, and see the P&L.
- **Inventory:** items, stock manager with the price formula, stock entry (receipts and issues), stock take, batches and expiry, the movement ledger, and valuation.
- **Sales:** quotations, cash invoices, sales invoices, credit notes and delivery notes. Includes FIFO batch issuing with expiry checks, credit-limit checks and printable A4 documents.
- **Purchases:** suppliers, supplier invoices (batch splits, weighted-average cost) and goods returned.
- **Cashbook:** receipts and payments with allocation to invoices, cashbook accounts, expenses and post-dated cheques.
- **Ledgers:** customer and supplier journals, statements, and ageing.
- **Platform console (`/platform`):** for the company that runs Phamatrico. It lists every pharmacy with its owner, plan, users, usage, 30-day sales and last sign-in, and shows pharmacies added per month. You add new pharmacies here. From a pharmacy's page you can send a new setup link to any user, set its plan and internal notes, suspend or reactivate it (suspension signs all its users out and blocks sign-in, but keeps the data), and disable or enable individual users.
- **Setups:** company profile and logo, invoice appearance, sales reps, users and roles (access hours and per-screen permissions), period lock, and clearing posted records (this downloads a backup first).

## Platform admins

The console is open only to the emails in `PLATFORM_ADMIN_EMAILS` in `.env.local`, separated by commas, for example `PLATFORM_ADMIN_EMAILS=owner@yourcompany.com`. No screen in the app can grant this access. A platform admin signs in normally, then opens **Platform admin console** from the user menu. Restart the server after changing the list.

## Brand

The palette is Brown `#3B2418` (ink, sidebar, logo tile), Cream `#F2E8DA` (background) and Baby Blue `#8EC5FF` (buttons and highlights, always with brown text). Links and other small blue text use `#2C68AD`, a deeper blue that stays readable on cream. The tokens live in `src/app/globals.css`, with a matching dark theme. The logo kit is in `brand/` (SVG) and `brand/png/`.

## Going live

### Environment variables

| Variable | Required | What it is |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `APP_URL` | yes in production | The public address, e.g. `https://app.phamatrico.com`. Password and setup links are built from it. |
| `PLATFORM_ADMIN_EMAILS` | yes | Comma-separated emails allowed into the platform console |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | recommended | Outgoing email for setup and password-reset links. Without them, links are shown in the console to copy, and "Forgot password" cannot reach users. |

### Deploying on Railway

`railway.json` is included: Railway builds with `npm run build`, runs the migrations before each deploy, starts with `npm start` and checks `/api/health`.

1. Create a project with a **PostgreSQL** database and a service from this repository.
2. On the service, set `DATABASE_URL` to the database's connection string (reference variable `${{Postgres.DATABASE_URL}}`), plus `APP_URL`, `PLATFORM_ADMIN_EMAILS` and the SMTP variables.
3. Generate a domain (or attach your own), and set `APP_URL` to it.
4. Create the first platform admin once, from your machine against the production database: `DATABASE_URL=<public connection string> npm run admin:create -- --email … --name …`.

### Backups

- **Hosted database:** turn on the provider's scheduled backups. On Railway, open the database's **Backups** tab and set a daily schedule. Test a restore once before go-live.
- **Extra copy:** `npm run db:backup` with `DATABASE_URL` pointing at production writes a dump you can keep off-site.
- **Before clearing posted records:** the app also downloads a JSON backup.

### Security built in

- Passwords are hashed with bcrypt. Sessions are stored on the server and use HttpOnly, SameSite cookies, which are Secure in production.
- After 5 wrong passwords for an email, or 30 from one address, sign-in is locked for 15 minutes.
- Password and setup links work once and expire: 60 minutes for resets, 7 days for setup. Using one signs the user out everywhere.
- "Forgot password" answers the same whether or not an account exists.
- Responses carry security headers (no framing, nosniff, a referrer policy, and HSTS in production).

## How it works

- **Auth:** email and password (bcrypt). Sessions are stored server-side; the browser only holds a token in the `pm_session` cookie, which lasts 7 days. Roles control which screens a user sees and the hours they can sign in (Africa/Nairobi time).
- **Posting:** documents start as drafts. Posting asks for a user's credentials, and the poster's name is recorded. Only posted documents affect stock, balances and reports. Dates on or before the locked period are refused.
- **Stock:** the ledger is kept in pieces, and quantities are entered per pack (W) or per piece (P). Stock is issued FIFO by batch and expiry, and a batch is usable to the end of its expiry month. Cost is the weighted average per piece.
- **Numbering:** each organization has its own counters, and numbers are never reused (CINV…, SINV…, GR…, RCP…, and so on).

## Project layout

```
src/
  app/(auth)/        login, forgot / reset password
  app/(app)/         every screen behind sign-in (dashboard, inventory, sales, purchases, cashbook, …)
  app/platform/      owner console: pharmacies, onboarding, suspension
  app/print/         A4 print views
  components/        shell, dialogs, pickers, charts, tables
  db/                Drizzle schema, connection, catalogue seed
  lib/               auth, permissions, stock, posting, balances, numbering, formatting
  proxy.ts           redirects to /login when there is no session
drizzle/             SQL migrations
scripts/             migrate, backup, create-admin
brand/               logo kit (SVG + PNG)
legacy/              the original single-page app
```
