require("dotenv").config();

const mongoose = require("mongoose");
const express = require("express");
const morgan = require("morgan");
const cors = require("cors");
const helmet = require("helmet");
const mongoSanitize = require("express-mongo-sanitize");

const Routes = require("./api/routes");
const Middlewares = require("./api/middlewares");
const Utils = require("./api/utils");

const app = express();

// Restrict CORS to an allowlist when CORS_ORIGIN is set (comma-separated);
// otherwise allow all origins (convenient for local development).
const allowedOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

//Middlewares
app
  .use(cors(allowedOrigins.length ? { origin: allowedOrigins } : {}))
  .use(helmet())
  .use(Middlewares.RateLimit.apiLimiter)
  .use(morgan("dev"))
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
app.use("/orders", Routes.Order);
app.use("/users", Routes.User);

// Error Handlers
app.use(Middlewares.Error.errorLogger).use(Middlewares.Error.errorHandler);

//Mongoose + server startup — connect first, then listen.
async function start() {
  mongoose.set("strictQuery", false);
  try {
    await mongoose.connect(process.env.MONGOURI, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log("DB Connected");
  } catch (err) {
    console.log(err);
    process.exit(1);
  }

  app.listen(process.env.PORT || 4000, () => {
    console.log("Server is running");
  });
}

// Only boot the server when run directly (`node app.js`), so the app can be
// imported by tests without opening a DB connection or a listening socket.
if (require.main === module) {
  start();
}

module.exports = app;
