const Utils = require("../utils");

/**
 * Maps any thrown/forwarded error to a client-safe { status, msg } pair.
 * Known operational errors (AppError, Mongoose, JWT) get accurate status
 * codes; anything else falls back to a generic 500.
 */
function normalize(err) {
  if (err instanceof Utils.AppError) {
    return { status: err.statusCode, msg: err.message };
  }

  // Malformed Mongo ObjectId, e.g. GET /products/not-an-id
  if (err && err.name === "CastError") {
    return { status: 400, msg: `Invalid ${err.path}` };
  }

  // Schema validation failures
  if (err && err.name === "ValidationError" && err.errors) {
    const msg = Object.values(err.errors)
      .map((e) => e.message)
      .join(", ");
    return { status: 400, msg };
  }

  // Duplicate unique key (e.g. email already registered)
  if (err && err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || "field";
    return { status: 409, msg: `Duplicate value for ${field}` };
  }

  // Invalid / expired JWT from jwt.verify
  if (err && err.name === "JsonWebTokenError") {
    return { status: 401, msg: "Invalid token" };
  }
  if (err && err.name === "TokenExpiredError") {
    return { status: 401, msg: "Token expired" };
  }

  // Legacy plain { status, msg } objects
  if (err && typeof err === "object" && err.status && err.msg) {
    return { status: err.status, msg: err.msg };
  }

  return { status: 500, msg: "Internal Server Error" };
}

function errorLogger(err, _req, _res, next) {
  const { status, msg } = normalize(err);
  if (status >= 500) {
    Utils.Logger.error(err);
  } else {
    Utils.Logger.warn(`Error -> Code: ${status} | Message: ${msg}`);
  }
  next(err);
}

function errorHandler(err, _req, res, _next) {
  const { status, msg } = normalize(err);
  res.status(status).json(Utils.Response.error(msg, status));
}

module.exports = { errorHandler, errorLogger };
