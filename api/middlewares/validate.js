const Utils = require("../utils");

/**
 * Builds a middleware that validates a request section (`body` by default)
 * against a Zod schema. On success the parsed/coerced value replaces the raw
 * input; on failure it forwards a 400 AppError with the collected messages.
 */
function validate(schema, source = "body") {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const message = result.error.issues
        .map((issue) => issue.message)
        .join(", ");
      return next(new Utils.AppError(message, 400));
    }
    req[source] = result.data;
    return next();
  };
}

module.exports = validate;
