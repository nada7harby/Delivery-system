# QuickBite

A food-delivery platform frontend covering the whole order lifecycle across
three connected roles: the customer who orders, the driver who delivers, and
the admin who runs operations.

Built as a **frontend-only application**. All data is seeded mock data held in
Zustand stores and persisted to `localStorage`. There is no backend — see
[Production notes](#production-notes) for what a real deployment would need.

---

## Features

- **Marketplace** — 8 restaurants, 30+ dishes, search, category filters,
  sorting, infinite-scroll loading, favourites.
- **Cart and checkout** — one-restaurant-per-cart enforcement, three-step
  checkout with per-step validation, delivery fee and tax rules.
- **Live order tracking** — animated map simulation, status stepper, event
  timeline, driver card, delay alerts.
- **Smart driver assignment** — orders are scored against available drivers by
  distance, current load and rating; unanswered assignments time out and pass to
  the next best driver.
- **Delay and risk monitoring** — a background monitor flags late orders, stale
  driver locations and stuck statuses, and surfaces them to admins.
- **Admin operations** — analytics dashboard, order desk, restaurant CRUD, menu
  management, live tracking centre, demand heatmap, drivers and customers.
- **Dark mode**, toast notifications, and route-level code splitting.

---

## Roles

### Customer

Browse restaurants and dishes → add to cart → checkout → track the order live →
cancel (where the policy allows) → rate → reorder.

### Driver

Go online → receive an auto-assignment or claim an unassigned order → accept or
decline → move the order through pickup and delivery → capture proof of
delivery → see earnings derived from completed deliveries.

### Admin

Monitor KPIs and live activity → manage orders, assign or reassign drivers,
force a status or cancel with an override → manage restaurants and menus →
watch live tracking and the demand heatmap → manage drivers and customers.

---

## Tech stack

| Concern     | Choice                              |
| ----------- | ----------------------------------- |
| Framework   | React 19                            |
| Build       | Vite 8                              |
| Routing     | React Router 7 (lazy routes)        |
| State       | Zustand 5 with `persist`            |
| Styling     | Tailwind CSS 3                      |
| Animation   | Framer Motion 12                    |
| Icons       | FontAwesome 7                       |
| Forms       | react-hook-form + Yup               |
| HTTP        | Axios                               |
| Realtime    | socket.io-client (optional)         |
| Testing     | Vitest + jsdom                      |

---

## Installation

```bash
npm install
npm run dev
```

| Command             | Does                                    |
| ------------------- | --------------------------------------- |
| `npm run dev`       | Start the dev server                    |
| `npm run build`     | Production build into `dist/`           |
| `npm run preview`   | Serve the production build locally      |
| `npm run lint`      | ESLint across the project               |
| `npm test`          | Run the Vitest suite once               |
| `npm run test:watch`| Vitest in watch mode                    |

---

## Environment variables

Copy `.env.example` to `.env`. **Both variables may be left empty** — the app
then runs in frontend-only demo mode.

| Variable           | Empty behaviour                                        |
| ------------------ | ------------------------------------------------------ |
| `VITE_API_URL`     | No API calls are attempted; mock data is used.          |
| `VITE_SOCKET_URL`  | Realtime events stay in-process via a local event bus.  |

`.env` is git-ignored. Never commit real values.

---

## Demo accounts

Frontend demo credentials only — not a production authentication scheme.

| Role     | Email                     | Password  |
| -------- | ------------------------- | --------- |
| Customer | `customer@demo.com`       | `demo123` |
| Driver   | `driver@demo.com`         | `demo123` |
| Admin    | `admin@demo.com`          | `demo123` |
| Driver 2 | `maria.driver@demo.com`   | `demo123` |
| Driver 3 | `james.driver@demo.com`   | `demo123` |

Public registration only ever creates **customer** accounts. Driver and admin
accounts are provisioned, never self-served.

---

## Application architecture

```
UI (pages, components)
  ↓
Zustand stores (domain logic + persistence)
  ↓
services/ (apiClient, socket)  ·  constants/ (seed data)
```

```
src/
├── routes/       AppRouter (lazy routes), ProtectedRoute
├── layouts/      CustomerLayout, DashboardLayout
├── pages/        customer · driver · admin · auth
├── components/   Shared UI: Button, Card, Modal, Stepper, maps, ErrorBoundary
├── store/        auth · cart · orders · drivers · tracking
│                 marketplace · wishlist · heatmap · app
├── constants/    marketplaceData · mockData · orderStatus · roles
│                 businessConfig
├── services/     apiClient (axios) · socket · adminMarketplaceApi
└── utils/        assignment · earnings · formatters · icons
```

Every persisted store carries a `version` and a `migrate` function, so a stale
`localStorage` from an older build is re-seeded rather than crashing the app.

---

## Order lifecycle

```
pending → confirmed → preparing → ready → picked_up → on_the_way → delivered
                                                                 ↘ cancelled
```

Transitions are validated centrally by `canTransition()` in
`src/constants/orderStatus.js` — steps cannot be skipped.

**Cancellation policy** (customer): allowed while `pending` or `confirmed`;
allowed at `preparing` with explicit acknowledgement; refused afterwards. Admins
can override at any stage.

**Refunds** (simulated): 100% at `pending`, 80% at `confirmed`, 50% at
`preparing`, 0% after.

**Assignment**: `score = distance×0.5 + activeOrders×0.3 − rating×0.2` (lowest
wins). A driver has 15 seconds to respond before the order passes on. Retries are
bounded — after 6 attempts the order parks in `awaiting_driver` and stays
claimable rather than retrying forever.

---

## Mock data architecture

All seed data lives in `src/constants/` and is deterministic — no random values
in business data, so charts and analytics stay stable between renders.

- `marketplaceData.js` — restaurants (with real coordinates, opening hours,
  delivery fees, minimum orders) and the **single** product catalogue. Every
  product carries a `restaurantId`.
- `mockData.js` — drivers (each linked to a user account via `userId`) and
  delivery zones.
- `roles.js` — user accounts, role definitions, role home routes, demo accounts.
- `businessConfig.js` — tax rate, delivery fees, commission, delay thresholds
  and refund policy in one place.

Orders take their pickup point from the restaurant that was actually ordered
from, so driver distance, ETA, live tracking and the heatmap all measure from
the correct location.

---

## Screenshots

_Add screenshots here._

- `docs/screenshots/customer-restaurants.png`
- `docs/screenshots/customer-tracking.png`
- `docs/screenshots/driver-dashboard.png`
- `docs/screenshots/admin-dashboard.png`
- `docs/screenshots/admin-live-tracking.png`

---

## Production notes

This is a frontend. The following must move server-side before any real
deployment:

| Area              | Why it cannot stay in the browser                        |
| ----------------- | -------------------------------------------------------- |
| **Authentication**| Passwords currently sit in seed data; needs real auth + tokens. |
| **Authorisation** | Route guards are cosmetic — permissions must be enforced server-side. |
| **Orders**        | Order state must be authoritative and shared between users. |
| **Payments**      | No gateway is integrated; payment status is simulated.    |
| **Realtime**      | Driver locations and status updates need an actual socket server. |
| **Notifications** | Push/email delivery requires a backend service.           |
| **Uploads**       | Images are stored as base64 data URLs; needs object storage. |
| **Analytics**     | Reporting should be queried, not computed from local state. |
