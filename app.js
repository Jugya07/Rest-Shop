const mongoose = require("mongoose");
const express = require("express");
const pinoHttp = require("pino-http");
const cors = require("cors");
const helmet = require("helmet");
const mongoSanitize = require("express-mongo-sanitize");
const swaggerUi = require("swagger-ui-express");

const Config = require("./api/config");
const Routes = require("./api/routes");
const Middlewares = require("./api/middlewares");
const Utils = require("./api/utils");
const openapiSpec = require("./api/docs/openapi");

const app = express();
const logger = Utils.Logger;

// API docs — mounted before the global helmet so Swagger UI can use its own
// relaxed CSP without weakening security headers on the rest of the app.
app.get("/openapi.json", (_req, res) => res.json(openapiSpec));
app.use(
  "/docs",
  helmet({ contentSecurityPolicy: false }),
  swaggerUi.serve,
  swaggerUi.setup(openapiSpec, { customSiteTitle: "Rest-Shop API" })
);

//Middlewares
app
  .use(cors(Config.corsOrigins.length ? { origin: Config.corsOrigins } : {}))
  .use(helmet())
  .use(Middlewares.RateLimit.apiLimiter)
  .use(pinoHttp({ logger }))
  .use("/uploads", express.static("uploads"))
  .use(express.json())
  .use(express.urlencoded({ extended: true }))
  .use(mongoSanitize());

//checkRoute
app.get("/", (_req, res) => {
  return res.json(Utils.Response.success("Welcome to the API"));
});

//Routes
app.use("/products", Routes.Product);
app.use("/categories", Routes.Category);
app.use("/brands", Routes.Brand);
app.use("/cart", Routes.Cart);
app.use("/coupons", Routes.Coupon);
app.use("/orders", Routes.Order);
app.use("/payments", Routes.Payment);
app.use("/wishlist", Routes.Wishlist);
app.use("/reviews", Routes.Review);
app.use("/admin", Routes.Admin);
app.use("/users", Routes.User);

// Error Handlers
app.use(Middlewares.Error.errorLogger).use(Middlewares.Error.errorHandler);

//Mongoose + server startup — connect first, then listen.
async function start() {
  mongoose.set("strictQuery", false);
  try {
    await mongoose.connect(Config.mongoUri, { serverSelectionTimeoutMS: 5000 });
    logger.info("DB Connected");
  } catch (err) {
    logger.error(err, "Failed to connect to MongoDB");
    process.exit(1);
  }

  const server = app.listen(Config.port, () => {
    logger.info(`Server is running on port ${Config.port}`);
  });

  // Graceful shutdown: stop accepting new connections, close the DB, exit.
  const shutdown = (signal) => {
    logger.info(`${signal} received, shutting down gracefully`);
    server.close(() => {
      mongoose.connection.close(false).finally(() => process.exit(0));
    });
    // Don't hang forever if a connection refuses to drain.
    setTimeout(() => process.exit(1), 10000).unref();
  };

  ["SIGTERM", "SIGINT"].forEach((signal) =>
    process.on(signal, () => shutdown(signal))
  );
}

// Only boot the server when run directly (`node app.js`), so the app can be
// imported by tests without opening a DB connection or a listening socket.
if (require.main === module) {
  start();
}

module.exports = app;
