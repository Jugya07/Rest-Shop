const jwt = require("jsonwebtoken");
const Utils = require("../utils");
const Config = require("../config");
const CatchAsync = require("./catchAsync");

const checkAuth = CatchAsync(async (req, _res, next) => {
  if (!req.headers.authorization) {
    return next(new Utils.AppError("Auth Failed", 401));
  }
  const token = req.headers.authorization.split(" ")[1];
  const decoded = await jwt.verify(token, Config.jwtSecret);
  req.userData = decoded;
  next();
});

module.exports = checkAuth;
