require("dotenv").config();

// Treat Jest runs as "test" even if NODE_ENV wasn't set explicitly, so tests
// can import the app without a real database or secret configured.
const isTest =
  process.env.NODE_ENV === "test" || Boolean(process.env.JEST_WORKER_ID);

// Fail fast with a clear message instead of surfacing a confusing error deep
// inside a request when a required variable is missing.
function required(name) {
  const value = process.env[name];
  if (!value) {
    if (isTest) return "";
    console.error(`Missing required environment variable: ${name}`);
    process.exit(1);
  }
  return value;
}

const port = Number(process.env.PORT) || 4000;

const config = {
  env: process.env.NODE_ENV || "development",
  isTest,
  port,
  baseUrl: process.env.BASE_URL || `http://localhost:${port}`,
  mongoUri: required("MONGOURI"),
  jwtSecret: isTest
    ? process.env.JWT_SECRET || "test-secret"
    : required("JWT_SECRET"),
  corsOrigins: (process.env.CORS_ORIGIN || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  rateLimit: {
    max: Number(process.env.RATE_LIMIT_MAX) || 300,
    authMax: Number(process.env.AUTH_RATE_LIMIT_MAX) || 20,
  },
  logLevel: process.env.LOG_LEVEL || (isTest ? "silent" : "info"),
  auth: {
    // Short-lived access token; long-lived refresh token (days). Verification
    // and password-reset links expire in hours/minutes respectively.
    accessTtl: process.env.ACCESS_TOKEN_TTL || "15m",
    refreshTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS) || 7,
    verifyTtlHours: Number(process.env.EMAIL_VERIFY_TTL_HOURS) || 24,
    resetTtlMinutes: Number(process.env.PASSWORD_RESET_TTL_MINUTES) || 60,
  },
  currency: process.env.CURRENCY || "usd",
  // Flat tax rate as a percentage (e.g. 8 = 8%), applied to the discounted
  // subtotal at checkout. Per-region tax can replace this later.
  taxRate: Number(process.env.TAX_RATE) || 0,
  shipping: {
    // Flat shipping fee added at checkout (0 = free shipping).
    fee: Number(process.env.SHIPPING_FEE) || 0,
    // If > 0, orders whose discounted subtotal reaches this ship free.
    freeOver: Number(process.env.SHIPPING_FREE_OVER) || 0,
  },
  payment: {
    // Which gateway adapter to use. Only "mock" ships today; a real adapter
    // (Stripe/Razorpay) would expose the same interface.
    provider: process.env.PAYMENT_PROVIDER || "mock",
    // Shared secret the webhook endpoint checks. Set a strong value in prod.
    webhookSecret: process.env.PAYMENT_WEBHOOK_SECRET || "whsec_test",
  },
};

module.exports = config;
