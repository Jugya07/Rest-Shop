const rateLimit = require("express-rate-limit");

const windowMs = 15 * 60 * 1000; // 15 minutes

// Broad limiter applied to every request as a baseline abuse guard.
const apiLimiter = rateLimit({
  windowMs,
  max: Number(process.env.RATE_LIMIT_MAX) || 300,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { status: 429, msg: "Too many requests, please try again later" },
});

// Stricter limiter for authentication endpoints to slow brute-force attempts.
const authLimiter = rateLimit({
  windowMs,
  max: Number(process.env.AUTH_RATE_LIMIT_MAX) || 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { status: 429, msg: "Too many attempts, please try again later" },
});

module.exports = { apiLimiter, authLimiter };
