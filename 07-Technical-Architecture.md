# TaskFlow Enterprise — Technical Architecture

> **Document Status:** Reconstructed Project Specification (grounded in `server/server.js`, `server/src/app.js`, `server/src/config/*`, `server/src/middleware/*`, `client/src/App.jsx`, `client/src/context/*`, and `client/vite.config.js`).

## 1. High-Level MERN Architecture

```mermaid
flowchart LR
    Browser["React 18 SPA (Vite 6)"] -->|"JSON REST + HttpOnly Cookie"| Express["Express 4 API (/api/v1)"]
    Express -->|"CORS + Helmet + RateLimit"| Auth["JWT + Membership TokenVersion Middleware"]
    Auth -->|"Zod + Tenant-Scoped Controllers"| Perms["permissions.js (Company / Team / Project)"]
    Perms -->|"Mongoose 8 ODM"| Mongo[("MongoDB (Atlas / Local / In-Memory Fallback)")]
```

## 2. Backend Architecture (`server/`)

- **Entry & Lifecycle (`server/server.js`):** Connects to MongoDB via `connectDatabase()`, seeds if `USE_IN_MEMORY_DB=true` or `AUTO_SEED_IF_EMPTY=true`, starts HTTP listener on `PORT` (default `5000`), and registers `SIGINT`/`SIGTERM` graceful shutdown.
- **Middleware Pipeline (`server/src/app.js`):**
  1. `cors(corsOptions)` + `app.options('*', cors(corsOptions))` — explicit origin allowlist (`env.corsOrigins`) with `credentials: true`.
  2. `helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })`.
  3. `express.json({ limit: '1mb' })` + `cookieParser()`.
  4. `morgan('dev')` outside `NODE_ENV=test`.
  5. Route modules under `/api/v1/*`.
  6. `notFoundHandler` + centralized `errorHandler`.
- **Authentication & Tenant Context (`server/src/middleware/auth.js`):**
  - Verifies JWT (`{ sub, cid, tv, mtv, pm }`).
  - Validates `User.status === 'active'` and `User.tokenVersion === payload.tv`.
  - For workspace tokens (`pm !== true`), validates active `Company` (`status === 'active'`), active `CompanyMembership`, and `CompanyMembership.tokenVersion === payload.mtv` (so deactivating one company membership revokes only that company's sessions).
  - Loads active `TeamMembership` records onto `req.auth.teamMemberships`.
- **Database Configuration (`server/src/config/db.js` & `env.js`):**
  - Production mode requires `JWT_SECRET` at startup.
  - Supports persistent MongoDB (`MONGODB_URI` with `USE_IN_MEMORY_DB=false`) and ephemeral `mongodb-memory-server` (`USE_IN_MEMORY_DB=true`). Masks credentials in connection diagnostics.

## 3. Frontend Architecture (`client/`)

- **Bootstrap & Routing (`client/src/main.jsx`, `client/src/App.jsx`):** React 18 `StrictMode` mounting `ThemeProvider` → `ToastProvider` → `AuthProvider` → `BrowserRouter`. `ProtectedShell` enforces authentication, `mustChangePassword` redirect, platform/workspace isolation, and role gates.
- **API Client (`client/src/services/api.js` & `client/vite.config.js`):** Axios instance with `baseURL = import.meta.env.VITE_API_BASE_URL || '/api/v1'` and `withCredentials: true`. In local Vite dev, `/api` proxies to `http://localhost:5000`, so a local `client/.env` is not required unless targeting a non-proxied API host.
- **Overlay & Accessibility Management (`client/src/utils/overlayStack.js`):** Coordinates portal modals, drawers, and notification popovers with focus trapping, `inert` background isolation, topmost-only `Escape` dismissal, and focus restoration.
