# Kontia — Frontend

[![CI](https://github.com/TomasLlera/Contability-app-front/actions/workflows/ci.yml/badge.svg)](https://github.com/TomasLlera/Contability-app-front/actions/workflows/ci.yml)

> **Resumen en español.** Kontia es una app de gestión contable para comercios: proveedores y sus facturas, pagos, caja diaria con varios bancos, IVA, ventas y tarjetas, stock y reportes en Excel. Este repositorio es la interfaz web (React y Vite), pensada para usarse igual en el celular que en la computadora. Hoy la usa un comercio real todos los días; otro la usó y está en pausa. Tiene 191 tests automáticos con el backend simulado y un CI que corre lint, formato, tests y build en cada pull request.

Kontia is the web client of an accounting and cash-management app for small retail businesses. One shop uses it every day; a second one used it and is currently on pause. The REST API lives in its own repository: **[Contability-app-back](https://github.com/TomasLlera/Contability-app-back)** (Node.js, Express and MongoDB).

## Screenshots

Demo data only: the shop, its suppliers and every amount are made up. The app's interface is in Spanish.

**Daily cash register** — what came in, what is due today and what is left in cash and in each bank.

![Caja del Día on a desktop: opening cash balance, balance of two banks, income, two employees' registers, three supplier invoices waiting to be paid, three cash expenses already paid, and the closing totals on the right](docs/capturas/caja-del-dia.png)

**Supplier ledger** — every invoice with its payments, open balance and due date.

![Account of a supplier on a desktop: totals at the top and a table with paid, partially paid and pending invoices, a credit note, one invoice two days overdue and another due in three days](docs/capturas/cuenta-proveedor.png)

**Monthly IVA (VAT) summary on a phone** — one card per month, with the detail a tap away.

<img src="docs/capturas/iva-celular.png" width="300" alt="IVA summary on a phone: one card per month with sales and the resulting balance; November is open with its breakdown, and October has a balance in favor">

## The problem

A small shop usually tracks supplier invoices in one spreadsheet, the cash register in another, and taxes in a third. Whoever closes the day does it standing at the counter, often from a phone.

Kontia puts those records in one place, and this client is built around that moment: seeing what is due today, confirming it with one tap, and knowing how much money is left in cash and in each bank.

## Features

- **Daily cash register** (_Caja del Día_) — income, employees and suppliers per day; pending items confirmed one by one or in bulk, with an optional discount or a partial amount; live closing totals for cash and for each bank; upcoming due dates that can be paid early.
- **Supplier ledgers** — invoices, payments and credit notes with their open balance; a "focus" mode that highlights which payments cover an invoice; period and status filters; calendar view; Excel import with column mapping, and Excel export.
- **Quick entry** — load any movement from any screen, plus a global search (`Ctrl K`).
- **IVA (VAT)** — purchases imported from the tax authority's Excel file, sales, tax credits, and a monthly summary with manual adjustments.
- **Sales and cards** — daily system sales, card payments by type and employee, and a comparison between them.
- **Dashboard and charts** — due dates, monthly balances, and trends for accounts, cash register and stock.
- **Stock** — products, movements, low-stock alerts and bulk price updates.
- **Reminders** — pop-ups with checklists, scheduled per user.
- **Settings** — users and roles, audit log, integrity checks, backup and restore, alerts and exchange rates.
- **Responsive and accessible** — tables become cards on phones, 44 px touch targets, managed focus in dialogs, light and dark themes.

## Stack

| Piece | Why |
| --- | --- |
| **React 19 + Vite** | Component model for a stateful UI; instant dev server and a static build. |
| **Tailwind CSS 4** | One set of design tokens and breakpoints, with no separate stylesheet per screen. |
| **Axios** | Interceptors keep the session token, its refresh and the retry queue in a single file. |
| **Recharts** | Declarative charts that follow the theme. |
| **xlsx** | Reads the user's Excel file in the browser to preview and map columns before importing. |
| **lucide-react / react-hot-toast** | Icons and notifications. |
| **Vitest + Testing Library + MSW** | Tests use the screens the way a person does, against a simulated backend. |
| **ESLint + Prettier + GitHub Actions** | The same checks locally and on every pull request. |

## Architecture

A single-page app with no router: `App.jsx` owns the session, the navigation and the shared lists, and renders one view at a time. Views call the API only through `api.js`, which handles the token, its renewal and the idempotency keys that stop a double click from creating two records. Business rules live in the backend; the client computes only what it needs to show the day's closing totals before anything is saved. The layers, patterns, the full path of a payment, design decisions and known technical debt are in **[docs/ARQUITECTURA.md](docs/ARQUITECTURA.md)**, and the responsive layout rules in [docs/MOBILE.md](docs/MOBILE.md) (both in Spanish).

## Running it locally

**Requirements:** Node.js 20.19 or later and the [backend](https://github.com/TomasLlera/Contability-app-back) running on port 3001.

```bash
git clone https://github.com/TomasLlera/Contability-app-front.git
cd Contability-app-front
npm install
npm run dev            # http://localhost:5173
```

No configuration is needed in development: Vite proxies `/api` to `http://localhost:3001`. To point to another backend, copy [`.env.example`](.env.example) to `.env` and set `VITE_API_URL`. The value is baked in at build time.

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server. |
| `npm run build` / `preview` | Production build / serve that build locally. |
| `npm test` / `test:watch` | Full test suite / watch mode. |
| `npm run coverage` | Tests with a coverage report. |
| `npm run lint` | ESLint. |
| `npm run format` / `format:check` | Prettier write / check. |

## Tests and quality

- **191 tests in 15 files**, all passing. They cover the utilities (dates, formats, Excel parsing), the API client, and the critical paths: login, loading and confirming cash movements, closing the day, due dates, supplier ledgers, IVA and settings.
- The backend is simulated with MSW and every record is made up. A test that makes a request nobody simulated fails, so the suite can never reach a real server.
- **Coverage:** 44.6% of lines, 42.9% of statements, 37.7% of branches, 32.3% of functions. It is concentrated on the paths that move money; charts, stock and reports are the main gap.
- **ESLint:** 0 errors. Functions with cyclomatic complexity above 25 are reported as warnings (22 today, which is also the limit CI accepts) and tracked as technical debt.
- **CI:** the `verificar` job runs install, lint, format check, tests and build on every pull request and every push to `main`.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the branch, commit and pull request conventions.

## Author

**Tomás Llera** — [GitHub: TomasLlera](https://github.com/TomasLlera) · [LinkedIn: tomas-llera](https://www.linkedin.com/in/tomas-llera)
