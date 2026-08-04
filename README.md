# Rest-Shop API

A REST API for products, orders, and users, built with Node.js, Express, and MongoDB (Mongoose). Supports user signup/login with JWT auth, product management with image upload, and per-user orders.

## Features

- JWT authentication with hashed passwords (bcrypt)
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

| Variable              | Required | Description                                                              |
| --------------------- | -------- | ------------------------------------------------------------------------ |
| `MONGOURI`            | yes      | MongoDB connection string                                                |
| `JWT_SECRET`          | yes      | Secret used to sign JWTs                                                 |
| `BASE_URL`            | no       | Public base URL used in responses/docs (default `http://localhost:PORT`) |
| `PORT`                | no       | Port to listen on (default `4000`)                                       |
| `CORS_ORIGIN`         | no       | Comma-separated allowlist of origins; all allowed if unset               |
| `RATE_LIMIT_MAX`      | no       | Max requests per 15 min, global (default `300`)                          |
| `AUTH_RATE_LIMIT_MAX` | no       | Max requests per 15 min on auth routes (default `20`)                    |
| `LOG_LEVEL`           | no       | Pino log level (default `info`)                                          |

## API documentation

Interactive Swagger UI is served at **`/docs`**, and the raw OpenAPI spec at **`/openapi.json`**.

### Endpoints

| Method | Path                   | Auth   | Description                          |
| ------ | ---------------------- | ------ | ------------------------------------ |
| POST   | `/users/signup`        | –      | Register a user                      |
| POST   | `/users/login`         | –      | Log in, returns a JWT                |
| DELETE | `/users/:userID`       | Bearer | Delete your own account              |
| GET    | `/products`            | –      | List products (`?page`, `?limit`)    |
| POST   | `/products`            | Bearer | Create a product (multipart)         |
| GET    | `/products/:productID` | –      | Get a product                        |
| PATCH  | `/products/:productID` | Bearer | Update a product                     |
| DELETE | `/products/:productID` | Bearer | Delete a product                     |
| GET    | `/orders`              | Bearer | List your orders (`?page`, `?limit`) |
| POST   | `/orders`              | Bearer | Place an order                       |
| GET    | `/orders/:orderID`     | Bearer | Get one of your orders               |
| DELETE | `/orders/:orderID`     | Bearer | Delete one of your orders            |

Send the token as `Authorization: Bearer <token>`.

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
  utils/         # response envelope, logger, pagination, helpers
  validators/    # Zod schemas
app.js           # app wiring + server startup
scripts/         # smoke test
tests/           # Jest tests
```

**Report any bugs!**
