const Utils = require("../utils");

/**
 * Builds a middleware that only lets through requests whose authenticated user
 * has one of the given roles. Must run after CheckAuth, which populates
 * `req.userData` (including the role baked into the JWT at login time).
 */
function authorize(...roles) {
  return (req, _res, next) => {
    if (!req.userData || !roles.includes(req.userData.role)) {
      return next(new Utils.AppError("Not authorized", 403));
    }
    return next();
  };
}

module.exports = authorize;
