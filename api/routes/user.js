require("dotenv").config();

const express = require("express");
const Controllers = require("../controllers");
const Middlewares = require("../middlewares");
const Utils = require("../utils");
const router = express.Router();

router.post(
  "/signup",
  Middlewares.RateLimit.authLimiter,
  Middlewares.Validate(Utils.Validators.signup),
  Controllers.User.user_signup
);
router.post(
  "/login",
  Middlewares.RateLimit.authLimiter,
  Middlewares.Validate(Utils.Validators.login),
  Controllers.User.user_login
);
router.delete(
  "/:userID",
  Middlewares.IdChecker("userID"),
  Middlewares.CheckAuth,
  Controllers.User.user_delete
);

module.exports = router;
