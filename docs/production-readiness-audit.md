# Rest-Shop API — Production Readiness Audit

> Static review of committed source (`api/`, `app.js`, config) — **2026-08-04**
> Presentation version: [`production-readiness-audit.html`](./production-readiness-audit.html)

## Verdict: **NOT production ready** — overall score **32 / 100**

The architecture is well-organized, but the code as committed **will not boot on a Linux
host**, and several core endpoints are broken or unauthenticated.

| Category | Score |
|---|---|
| Will it run / correctness | 15 |
| Security | 25 |
| Reliability & error handling | 35 |
| Tooling / tests / CI | 20 |
| Code structure | 70 |
| Docs & API surface | 30 |

**Finding counts:** 6 blockers · 8 security · 5 reliability · 5 tooling/DX (24 total)

---

## B · Blockers — won't run in production

| ID | Finding | Location | Fix |
|----|---------|----------|-----|
| **B-1** | Case-mismatched `require()` paths: routes import `../controllers`/`../models` but folders are `Controllers/`/`Models/`. Works on macOS (case-insensitive), throws `Cannot find module` on Linux/Docker — **server never boots.** | `routes/*.js`, `Controllers/*.js` | Rename folders lowercase + match every import; pick one casing convention repo-wide. |
| **B-2** | JWT secret name mismatch: code reads `process.env.JWT_KEY`, `.env.dummy` documents `JWT_SECRET`. Secret ends up `undefined` → `jwt.sign()` throws; login and all auth fail. | `Controllers/user.js:44`, `middlewares/checkAuth.js:12`, `.env.dummy:2` | Settle on `JWT_SECRET` across code + env; validate it at boot. |
| **B-3** | `POST /products` rejects every request: `typeof name !== String` compares `"string"` to the String constructor (always true). Also destructures `productImg` off `req.file` (Multer sets `req.file.path`/`.filename`). | `Controllers/product.js` | Use `typeof name !== "string"`/`"number"`; read `req.file.path`; move to schema validation. |
| **B-4** | `next` called but not in handler signature (e.g. `order_get(_req, res)`) → `ReferenceError: next is not defined` when the error branch runs. | `order_get`, `order_post`, `order_get_description`, `product_get_description` | Add `next` to each signature (CatchAsync already passes it). |
| **B-5** | Undefined `id` variable in `product_update` response URL (param is `productID`) → `ReferenceError` after the DB write. | `Controllers/product.js · product_update` | Reference `productID`. |
| **B-6** | `mongoose.Types.ObjectId()` called without `new` in `order_post` — throws in current Mongoose (`product_post` uses `new` correctly). | `Controllers/order.js · order_post` | Drop manual `_id`; let the schema default it. |

## S · Security & auth gaps

| ID | Sev | Finding | Location | Fix |
|----|-----|---------|----------|-----|
| **S-1** | Critical | `DELETE /users/:userID` has **no auth** — anyone can delete any account. | `routes/user.js` | Require auth; authorize self/admin only. |
| **S-2** | Critical | NoSQL injection on login/signup: `findOne({ email })` trusts raw body; `{"email":{"$gt":""}}` bypasses auth. | `Controllers/user.js` | Add `express-mongo-sanitize`; assert string types. |
| **S-3** | High | No ownership authorization — any authenticated user can mutate any product/order; orders aren't linked to a user. | `Controllers/product.js`, `Controllers/order.js`, `Models/order.js` | Add `user` ref to order; check ownership/role before mutating. |
| **S-4** | High | Signup returns the full user doc, password hash included. | `Controllers/user.js · user_signup` | `toJSON` transform or `.select("-password")`. |
| **S-5** | Medium | Login messages leak which emails exist (user enumeration). | `Controllers/user.js · user_login` | One generic `401 Invalid credentials`. |
| **S-6** | Medium | No rate limiting on auth endpoints (brute-force/credential stuffing). | `app.js`, `routes/user.js` | `express-rate-limit` (strict on auth, loose global). |
| **S-7** | Medium | CORS open to every origin (`cors()` with no options). | `app.js:17` | Explicit `origin` allowlist from env. |
| **S-8** | Low | JWT failures become 500 instead of 401; no password policy (any non-empty password accepted). | `middlewares/checkAuth.js`, `Controllers/user.js` | Map JWT errors → 401; enforce min-length password. |

## R · Reliability & correctness

| ID | Sev | Finding | Location | Fix |
|----|-----|---------|----------|-----|
| **R-1** | High | HTTP status lives in the body, not the response: `Response.success(x, 201)` still sends HTTP 200 via bare `res.json()`. | `utils/response.js`, all controllers | `res.status(code).json(payload)`. |
| **R-2** | High | Fragile error handler: thrown objects aren't `Error` instances so real errors collapse to 500; `res.status(err.status)` throws when status is undefined; Mongoose `CastError`/`ValidationError`/`11000` unhandled. | `middlewares/error.js` | `AppError extends Error`, default status, explicit branches for Mongoose/JWT errors. |
| **R-3** | Medium | Server listens even when the DB connection fails; deprecated callback connect. | `app.js:36-54` | `await mongoose.connect(...)` then `listen`; exit non-zero on failure. |
| **R-4** | Medium | No config validation or graceful shutdown (env read ad-hoc; no SIGTERM/SIGINT). | `app.js` | Validated `config.js`; close server + Mongoose on shutdown signals. |
| **R-5** | Low | List endpoints return 400/404 when empty; `find()` returns whole collection with no pagination. | `Controllers/order.js`, `Controllers/product.js` | Return `200 {count:0, items:[]}`; add `?page`/`?limit`. |

## D · Production tooling & developer experience

| ID | Sev | Finding | Location | Fix |
|----|-----|---------|----------|-----|
| **D-1** | High | Zero automated tests, no CI. | (none) | Jest + Supertest against `mongodb-memory-server`; GitHub Actions: install → lint → test. |
| **D-2** | High | Uploads written to local `./uploads` — ephemeral on PaaS/containers; folder not created on boot. | `utils/multer.js`, `app.js:20` | Stream to S3-compatible storage; persist the URL. |
| **D-3** | Medium | No ESLint/Prettier, no Dockerfile/.dockerignore, no OpenAPI/Swagger docs. | (missing configs) | Add ESLint + Prettier, multi-stage Dockerfile, OpenAPI at `/docs`. |
| **D-4** | Low | Repo hygiene: `.DS_Store` committed; redundant `body-parser` dep; `.gitignore` lists tracked `pnpm-lock.yaml`; no `timestamps` on models; no `/health` route or structured logging; no `/api/v1` versioning. | `.gitignore`, `package.json`, `Models/*.js`, `app.js` | Untrack/ignore `.DS_Store`; remove `body-parser`; add `{timestamps:true}`, `/health`, Pino logging, API versioning. |

---

## What's already right (strengths)

- Clean modular layout (routes / controllers / models / middlewares / utils with barrel `index.js`).
- Passwords hashed with bcrypt (cost 10).
- Helmet enabled for security headers.
- Centralized async wrapper (`CatchAsync`) removes repetitive try/catch.
- Reusable ObjectId validator middleware.
- Multer constraints — 3 MB cap + PNG/JPEG mime filter.
- Unique, regex-validated email field.
- Committed lockfile (`pnpm-lock.yaml`) for reproducible installs.

---

## Remediation roadmap

**Phase 0 — Make it boot & stop the bleeding (~½ day, unblocks everything)**
- Fix folder casing + imports (B-1); align JWT env name (B-2).
- Repair `POST /products`, `next` params, undefined `id`, `ObjectId()` call (B-3…B-6).
- Add auth to `DELETE /users/:id` (S-1); add `express-mongo-sanitize` (S-2).
- One Supertest smoke test booting the app and hitting every route.

**Phase 1 — Correctness & security hardening (~2 days)**
- `AppError` + status-aware error handler; correct HTTP codes (R-1, R-2).
- Request validation (Zod/Joi) replacing hand-rolled `typeof` checks.
- Ownership authorization + `user` ref on orders (S-3); strip password, generic auth errors, rate limiting, CORS allowlist, password policy (S-4…S-8).

**Phase 2 — Operability (~1–2 days)**
- Validated config module; connect-then-listen; graceful shutdown (R-3, R-4).
- Pino structured logging with request IDs; real `/health` endpoint.
- Pagination + sane empty-list responses (R-5); `timestamps` on models.

**Phase 3 — Ship-ready tooling (~2–3 days)**
- Jest + Supertest suite & GitHub Actions CI (D-1).
- S3 uploads (D-2); multi-stage Dockerfile; ESLint + Prettier (D-3).
- OpenAPI docs at `/docs`; `/api/v1` versioning; repo hygiene (D-4).
