# Rest-Shop API

A REST API for a product catalog, shopping cart, and orders, built with Node.js, Express, and MongoDB (Mongoose). Supports user signup/login with JWT auth, role-based catalog management, categories and brands, product search/filtering with image upload, a per-user cart, and cart checkout into multi-line orders with a status lifecycle.

## Features

- JWT authentication with hashed passwords (bcrypt); short-lived access tokens plus revocable refresh tokens
- Account flows: email verification, password reset, and a `GET`/`PATCH /users/me` profile — with transactional email via a pluggable (mock) notifier
- Role-based access control (customer/admin); catalog writes are admin-only
- Product catalog with categories, brands, tags, slugs, and draft/active status
- Product search, price/category/brand filtering, and sorting
- Per-user shopping cart with live pricing and subtotal
- Inventory tracking with stock reservation at checkout to prevent overselling, plus a low-stock filter
- Checkout into multi-line orders with price snapshots and a status lifecycle (pending → paid → processing → shipped → delivered, plus cancelled/refunded)
- Coupons (percentage/fixed, with minimums, expiry, and usage limits), plus configurable tax and shipping applied at checkout
- Payments via a pluggable gateway (mock provider included): payment intents, signature-verified idempotent webhooks, and admin refunds
- Product reviews & ratings (one per user, verified-purchase flag, admin moderation) with a maintained rating aggregate, plus per-user wishlists
- Admin reporting (sales, inventory, best-sellers) and an audit log of admin mutations
- Request validation (Zod) and centralized error handling with accurate HTTP status codes
- Per-user order ownership and authorization
- Security: Helmet, CORS allowlist, rate limiting, NoSQL-injection sanitization
- Structured logging (Pino), graceful shutdown, and environment validation
- Paginated list endpoints and model timestamps
- Interactive API docs (Swagger UI)

## Prerequisites

- Node.js 20+
- pnpm (`corepack enable` will provide it)
- A running MongoDB instance

## Getting started

```bash
git clone https://github.com/Jugya07/Rest-Shop.git
cd Rest-Shop
pnpm install

# configure environment
cp .env.dummy .env   # then edit the values

pnpm start           # starts the server (default http://localhost:4000)
```

On boot the app validates required environment variables, connects to MongoDB, then listens. It exits with a clear message if a required variable is missing or the database is unreachable.

## Environment variables

| Variable                     | Required | Description                                                              |
| ---------------------------- | -------- | ------------------------------------------------------------------------ |
| `MONGOURI`                   | yes      | MongoDB connection string                                                |
| `JWT_SECRET`                 | yes      | Secret used to sign JWTs                                                 |
| `BASE_URL`                   | no       | Public base URL used in responses/docs (default `http://localhost:PORT`) |
| `PORT`                       | no       | Port to listen on (default `4000`)                                       |
| `CORS_ORIGIN`                | no       | Comma-separated allowlist of origins; all allowed if unset               |
| `RATE_LIMIT_MAX`             | no       | Max requests per 15 min, global (default `300`)                          |
| `AUTH_RATE_LIMIT_MAX`        | no       | Max requests per 15 min on auth routes (default `20`)                    |
| `LOG_LEVEL`                  | no       | Pino log level (default `info`)                                          |
| `ACCESS_TOKEN_TTL`           | no       | Access-token lifetime (default `15m`)                                    |
| `REFRESH_TOKEN_TTL_DAYS`     | no       | Refresh-token lifetime in days (default `7`)                             |
| `EMAIL_VERIFY_TTL_HOURS`     | no       | Email-verification link lifetime (default `24`)                          |
| `PASSWORD_RESET_TTL_MINUTES` | no       | Password-reset link lifetime (default `60`)                              |
| `CURRENCY`                   | no       | Currency code for payments (default `usd`)                               |
| `TAX_RATE`                   | no       | Flat tax percentage applied at checkout (default `0`)                    |
| `SHIPPING_FEE`               | no       | Flat shipping fee added at checkout (default `0`)                        |
| `SHIPPING_FREE_OVER`         | no       | Free shipping when discounted subtotal reaches this (default `0` = off)  |
| `PAYMENT_PROVIDER`           | no       | Payment gateway adapter (default `mock`)                                 |
| `PAYMENT_WEBHOOK_SECRET`     | no       | Secret the payment webhook checks (default `whsec_test`)                 |

## API documentation

Interactive Swagger UI is served at **`/docs`**, and the raw OpenAPI spec at **`/openapi.json`**.

### Endpoints

| Method | Path                           | Auth   | Description                            |
| ------ | ------------------------------ | ------ | -------------------------------------- |
| POST   | `/users/signup`                | –      | Register a user (sends a verify email) |
| POST   | `/users/login`                 | –      | Log in, returns access + refresh token |
| POST   | `/users/refresh`               | –      | Exchange a refresh token for access    |
| POST   | `/users/logout`                | Bearer | Revoke a refresh token                 |
| POST   | `/users/verify-email`          | –      | Verify email with a token              |
| POST   | `/users/forgot-password`       | –      | Request a password-reset email         |
| POST   | `/users/reset-password`        | –      | Set a new password with a token        |
| GET    | `/users/me`                    | Bearer | Get your profile                       |
| PATCH  | `/users/me`                    | Bearer | Update your profile (name, phone)      |
| DELETE | `/users/:userID`               | Bearer | Delete your own account                |
| GET    | `/products`                    | –      | List/search products (see below)       |
| POST   | `/products`                    | Admin  | Create a product (multipart)           |
| GET    | `/products/:productID`         | –      | Get a product                          |
| PATCH  | `/products/:productID`         | Admin  | Update a product                       |
| PATCH  | `/products/:productID/stock`   | Admin  | Set available stock                    |
| DELETE | `/products/:productID`         | Admin  | Delete a product                       |
| GET    | `/categories`                  | –      | List categories (`?parent`)            |
| POST   | `/categories`                  | Admin  | Create a category                      |
| GET    | `/categories/:categoryID`      | –      | Get a category                         |
| PATCH  | `/categories/:categoryID`      | Admin  | Update a category                      |
| DELETE | `/categories/:categoryID`      | Admin  | Delete a category                      |
| GET    | `/brands`                      | –      | List brands                            |
| POST   | `/brands`                      | Admin  | Create a brand                         |
| GET    | `/brands/:brandID`             | –      | Get a brand                            |
| PATCH  | `/brands/:brandID`             | Admin  | Update a brand                         |
| DELETE | `/brands/:brandID`             | Admin  | Delete a brand                         |
| GET    | `/cart`                        | Bearer | Get your cart (priced, with subtotal)  |
| POST   | `/cart/items`                  | Bearer | Add an item (merges quantity)          |
| PATCH  | `/cart/items/:productID`       | Bearer | Set an item's quantity                 |
| DELETE | `/cart/items/:productID`       | Bearer | Remove an item                         |
| DELETE | `/cart`                        | Bearer | Empty the cart                         |
| POST   | `/cart/coupon`                 | Bearer | Apply a coupon code                    |
| DELETE | `/cart/coupon`                 | Bearer | Remove the applied coupon              |
| GET    | `/coupons`                     | Admin  | List coupons                           |
| POST   | `/coupons`                     | Admin  | Create a coupon                        |
| GET    | `/coupons/:couponID`           | Admin  | Get a coupon                           |
| PATCH  | `/coupons/:couponID`           | Admin  | Update a coupon                        |
| DELETE | `/coupons/:couponID`           | Admin  | Delete a coupon                        |
| GET    | `/orders`                      | Bearer | List orders (`?scope=all` for admin)   |
| POST   | `/orders`                      | Bearer | Checkout — order from your cart        |
| GET    | `/orders/:orderID`             | Bearer | Get an order (owner or admin)          |
| PATCH  | `/orders/:orderID/status`      | Admin  | Update order status                    |
| POST   | `/orders/:orderID/cancel`      | Bearer | Cancel your own pending order          |
| POST   | `/payments`                    | Bearer | Create a payment intent for an order   |
| POST   | `/payments/webhook`            | –      | Gateway callback (signature-verified)  |
| GET    | `/payments/:paymentID`         | Bearer | Get a payment (owner or admin)         |
| POST   | `/payments/:paymentID/refund`  | Admin  | Refund a succeeded payment             |
| GET    | `/products/:productID/reviews` | –      | List approved reviews                  |
| POST   | `/products/:productID/reviews` | Bearer | Review a product (one per user)        |
| PATCH  | `/reviews/:reviewID`           | Bearer | Update your own review                 |
| DELETE | `/reviews/:reviewID`           | Bearer | Delete a review (author or admin)      |
| PATCH  | `/reviews/:reviewID/status`    | Admin  | Moderate a review                      |
| GET    | `/wishlist`                    | Bearer | Get your wishlist                      |
| POST   | `/wishlist/items`              | Bearer | Add a product to your wishlist         |
| DELETE | `/wishlist/items/:productID`   | Bearer | Remove a product from your wishlist    |
| GET    | `/admin/reports/sales`         | Admin  | Sales report (`?from`, `?to`)          |
| GET    | `/admin/reports/inventory`     | Admin  | Inventory report                       |
| GET    | `/admin/reports/top-products`  | Admin  | Best-selling products                  |
| GET    | `/admin/audit-logs`            | Admin  | List admin action audit logs           |

Send the token as `Authorization: Bearer <token>`.

**Auth & accounts:** `POST /users/login` returns a short-lived `token` (access) and a `refreshToken`. Send the access token as `Authorization: Bearer <token>`; when it expires, get a new one from `POST /users/refresh`. `POST /users/logout` revokes a refresh token. Signup emails a verification link (`POST /users/verify-email`); `POST /users/forgot-password` → `POST /users/reset-password` handles resets (and revokes existing refresh tokens). Emails are delivered through a mock notifier (`api/services/notifications.js`) — swap it for a real provider with the same `sendEmail` interface.

**Ordering flow:** add products to the cart (`POST /cart/items`), then check out with `POST /orders`, which snapshots current prices into a new `pending` order and empties the cart. Admins move orders through the lifecycle via `PATCH /orders/:orderID/status`; owners can cancel while still `pending`.

**Discounts, tax & shipping:** apply a coupon with `POST /cart/coupon`; the cart and the resulting order carry a full `totals` breakdown (`subtotal`, `discount`, `tax`, `shipping`, `grandTotal`). Tax (`TAX_RATE`) and shipping (`SHIPPING_FEE`, free over `SHIPPING_FREE_OVER`) are flat and configurable; coupons are admin-managed under `/coupons`.

**Reviews & wishlist:** each user can leave one review per product (`POST /products/:id/reviews`); it's flagged a verified purchase if they have a non-cancelled order for it, and the product's `ratingAverage`/`ratingCount` are recomputed from approved reviews. Admins moderate via `PATCH /reviews/:id/status`. Wishlists are per-user (`/wishlist`). Admins get `/admin/reports/*` (sales, inventory, best-sellers), and every admin mutation is recorded in `/admin/audit-logs`.

**Payment flow:** create a payment intent with `POST /payments` for a pending order and complete it with the returned `clientSecret` via the gateway. The gateway then calls `POST /payments/webhook` (verified against `PAYMENT_WEBHOOK_SECRET`): `payment.succeeded` marks the order `paid`, `payment.failed` cancels it and releases stock. Admins refund with `POST /payments/:paymentID/refund`; a full refund marks the order `refunded` and returns any held stock. Only a mock provider ships today — swap `api/services/payments.js` for a real Stripe/Razorpay adapter with the same interface.

**Product listing** supports `?page`, `?limit`, `?search`, `?category=<id>`, `?brand=<id>`, `?minPrice`, `?maxPrice`, `?status=active|draft|all` (default `active`), `?sort=newest|oldest|price_asc|price_desc|name`, and `?lowStock=true` (products at/below their threshold).

**Inventory:** each product tracks `stock.available` (sellable) and `stock.reserved` (held by pending orders). Set the initial `stock` when creating a product; adjust later via `PATCH /products/:productID/stock`. Checkout atomically moves units from available to reserved and refuses to oversell; cancelling a pending order returns them to available, and delivery consumes them.

### Roles

Signup always creates a `customer`. Managing the catalog (products, categories, brands) requires an `admin`. Provision the first admin with:

```bash
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=supersecret pnpm seed:admin
```

This creates the admin (or promotes the user if the email already exists). The role is embedded in the JWT at login, so re-login after a role change.

## Testing

```bash
pnpm test              # Jest + Supertest (no database required)
./scripts/smoke.sh     # end-to-end curl walkthrough against a running server
```

## Docker

```bash
docker build -t rest-shop .
docker run --rm -p 4000:4000 --env-file .env rest-shop
```

## Project structure

```
api/
  config/        # environment loading + validation
  controllers/   # route handlers
  docs/          # OpenAPI spec
  middlewares/   # auth, validation, error handling, rate limiting
  models/        # Mongoose schemas
  routes/        # Express routers
  services/      # domain logic (inventory, payments, coupons, notifications)
  utils/         # response envelope, logger, pagination, helpers
  validators/    # Zod schemas
app.js           # app wiring + server startup
scripts/         # smoke test + admin seed
tests/           # Jest tests
```

**Report any bugs!**
