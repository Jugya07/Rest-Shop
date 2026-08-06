const Models = require("../models");
const Utils = require("../utils");

/**
 * Record an admin-authorized mutation once the response is sent. Must run after
 * CheckAuth (so req.userData exists); only successful (2xx) requests are logged.
 * Failures to write the audit record never affect the response.
 */
function audit(req, res, next) {
  res.on("finish", () => {
    if (res.statusCode >= 400 || !req.userData) return;
    Models.AuditLog.create({
      actor: req.userData.userID,
      actorEmail: req.userData.email,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
    }).catch((err) => Utils.Logger.error(err, "Failed to write audit log"));
  });
  return next();
}

module.exports = audit;
