const rateLimit = require("express-rate-limit");
const Config = require("../config");

const windowMs = 15 * 60 * 1000; // 15 minutes

// Broad limiter applied to every request as a baseline abuse guard.
const apiLimiter = rateLimit({
  windowMs,
  max: Config.rateLimit.max,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { status: 429, msg: "Too many requests, please try again later" },
});

// Stricter limiter for authentication endpoints to slow brute-force attempts.
const authLimiter = rateLimit({
  windowMs,
  max: Config.rateLimit.authMax,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { status: 429, msg: "Too many attempts, please try again later" },
});

module.exports = { apiLimiter, authLimiter };
