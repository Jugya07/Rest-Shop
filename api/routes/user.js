const express = require("express");
const Controllers = require("../controllers");
const Middlewares = require("../middlewares");
const Utils = require("../utils");
const router = express.Router();

const { authLimiter } = Middlewares.RateLimit;

router.post(
  "/signup",
  authLimiter,
  Middlewares.Validate(Utils.Validators.signup),
  Controllers.User.user_signup
);
router.post(
  "/login",
  authLimiter,
  Middlewares.Validate(Utils.Validators.login),
  Controllers.User.user_login
);
router.post(
  "/refresh",
  authLimiter,
  Middlewares.Validate(Utils.Validators.refreshToken),
  Controllers.User.user_refresh
);
router.post(
  "/logout",
  Middlewares.CheckAuth,
  Middlewares.Validate(Utils.Validators.refreshToken),
  Controllers.User.user_logout
);
router.post(
  "/verify-email",
  authLimiter,
  Middlewares.Validate(Utils.Validators.verifyEmail),
  Controllers.User.user_verify_email
);
router.post(
  "/forgot-password",
  authLimiter,
  Middlewares.Validate(Utils.Validators.forgotPassword),
  Controllers.User.user_forgot_password
);
router.post(
  "/reset-password",
  authLimiter,
  Middlewares.Validate(Utils.Validators.resetPassword),
  Controllers.User.user_reset_password
);

router.get("/me", Middlewares.CheckAuth, Controllers.User.user_get_me);
router.patch(
  "/me",
  Middlewares.CheckAuth,
  Middlewares.Validate(Utils.Validators.updateMe),
  Controllers.User.user_update_me
);

router.delete(
  "/:userID",
  Middlewares.IdChecker("userID"),
  Middlewares.CheckAuth,
  Controllers.User.user_delete
);

module.exports = router;
