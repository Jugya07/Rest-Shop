const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const Models = require("../models");
const Utils = require("../utils");
const Config = require("../config");
const Services = require("../services");
const Middlewares = require("../middlewares");

const DAY_MS = 24 * 60 * 60 * 1000;

function signAccessToken(user) {
  return jwt.sign(
    { email: user.email, userID: user._id, role: user.role },
    Config.jwtSecret,
    { expiresIn: Config.auth.accessTtl }
  );
}

// Mint an opaque refresh token, store only its hash, and return the raw token.
async function issueRefreshToken(user) {
  const { token, hash } = Utils.Tokens.generateToken();
  await Models.RefreshToken.create({
    user: user._id,
    tokenHash: hash,
    expiresAt: new Date(Date.now() + Config.auth.refreshTtlDays * DAY_MS),
  });
  return token;
}

exports.user_signup = Middlewares.CatchAsync(async (req, res, next) => {
  const { email, password, name } = req.body;

  const existing = await Models.User.findOne({ email });
  if (existing) {
    return next(new Utils.AppError("User already exists", 409));
  }

  const hash = await bcrypt.hash(password, 10);
  const { token, hash: verifyHash } = Utils.Tokens.generateToken();

  const user = await Models.User.create({
    email,
    password: hash,
    name,
    verifyTokenHash: verifyHash,
    verifyExpires: new Date(Date.now() + Config.auth.verifyTtlHours * 3600000),
  });

  // Deliver the verification link (mock email; token surfaced in meta so
  // dev/tests can complete the flow).
  await Services.Notifications.sendEmail({
    to: email,
    subject: "Verify your email",
    text: `Confirm your account: ${Config.baseUrl}/verify-email?token=${token}`,
    meta: { type: "email_verification", token },
  });

  return Utils.Response.send(res, Utils.Response.success(user, 201));
});

exports.user_login = Middlewares.CatchAsync(async (req, res, next) => {
  const { email, password } = req.body;

  const user = await Models.User.findOne({ email });
  // Use one generic message for both cases so responses don't reveal which
  // emails are registered.
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return next(new Utils.AppError("Invalid credentials", 401));
  }

  const token = signAccessToken(user);
  const refreshToken = await issueRefreshToken(user);

  return Utils.Response.send(
    res,
    Utils.Response.success({ token, refreshToken })
  );
});

// Exchange a valid refresh token for a fresh access token.
exports.user_refresh = Middlewares.CatchAsync(async (req, res, next) => {
  const { refreshToken } = req.body;
  const tokenHash = Utils.Tokens.hashToken(refreshToken);

  const stored = await Models.RefreshToken.findOne({ tokenHash });
  if (!stored || stored.revoked || stored.expiresAt.getTime() < Date.now()) {
    return next(new Utils.AppError("Invalid or expired refresh token", 401));
  }

  const user = await Models.User.findById(stored.user);
  if (!user) {
    return next(new Utils.AppError("Invalid or expired refresh token", 401));
  }

  return Utils.Response.send(
    res,
    Utils.Response.success({ token: signAccessToken(user) })
  );
});

// Revoke a refresh token (logout). Requires the caller to own it.
exports.user_logout = Middlewares.CatchAsync(async (req, res) => {
  const { refreshToken } = req.body;
  const tokenHash = Utils.Tokens.hashToken(refreshToken);

  await Models.RefreshToken.updateOne(
    { tokenHash, user: req.userData.userID },
    { $set: { revoked: true } }
  );

  return Utils.Response.send(res, Utils.Response.success("Logged out"));
});

exports.user_verify_email = Middlewares.CatchAsync(async (req, res, next) => {
  const { token } = req.body;
  const verifyTokenHash = Utils.Tokens.hashToken(token);

  const user = await Models.User.findOne({
    verifyTokenHash,
    verifyExpires: { $gt: new Date() },
  });
  if (!user) {
    return next(
      new Utils.AppError("Invalid or expired verification token", 400)
    );
  }

  user.emailVerified = true;
  user.verifyTokenHash = null;
  user.verifyExpires = null;
  await user.save();

  return Utils.Response.send(
    res,
    Utils.Response.success("Email verified successfully")
  );
});

// Always responds 200 so it can't be used to probe which emails are registered.
exports.user_forgot_password = Middlewares.CatchAsync(async (req, res) => {
  const { email } = req.body;
  const user = await Models.User.findOne({ email });

  if (user) {
    const { token, hash } = Utils.Tokens.generateToken();
    user.resetTokenHash = hash;
    user.resetExpires = new Date(
      Date.now() + Config.auth.resetTtlMinutes * 60000
    );
    await user.save();

    await Services.Notifications.sendEmail({
      to: email,
      subject: "Reset your password",
      text: `Reset your password: ${Config.baseUrl}/reset-password?token=${token}`,
      meta: { type: "password_reset", token },
    });
  }

  return Utils.Response.send(
    res,
    Utils.Response.success("If that account exists, a reset link has been sent")
  );
});

exports.user_reset_password = Middlewares.CatchAsync(async (req, res, next) => {
  const { token, password } = req.body;
  const resetTokenHash = Utils.Tokens.hashToken(token);

  const user = await Models.User.findOne({
    resetTokenHash,
    resetExpires: { $gt: new Date() },
  });
  if (!user) {
    return next(new Utils.AppError("Invalid or expired reset token", 400));
  }

  user.password = await bcrypt.hash(password, 10);
  user.resetTokenHash = null;
  user.resetExpires = null;
  await user.save();

  // Force re-login everywhere after a password change.
  await Models.RefreshToken.updateMany(
    { user: user._id },
    { $set: { revoked: true } }
  );

  return Utils.Response.send(
    res,
    Utils.Response.success("Password reset successfully")
  );
});

exports.user_get_me = Middlewares.CatchAsync(async (req, res, next) => {
  const user = await Models.User.findById(req.userData.userID);
  if (!user) {
    return next(new Utils.AppError("No Such User exists", 404));
  }
  return Utils.Response.send(res, Utils.Response.success(user));
});

exports.user_update_me = Middlewares.CatchAsync(async (req, res, next) => {
  const user = await Models.User.findByIdAndUpdate(
    req.userData.userID,
    { $set: req.body },
    { new: true, runValidators: true }
  );
  if (!user) {
    return next(new Utils.AppError("No Such User exists", 404));
  }
  return Utils.Response.send(res, Utils.Response.success(user));
});

exports.user_delete = Middlewares.CatchAsync(async (req, res, next) => {
  const { userID } = req.params;

  // A user may only delete their own account.
  if (req.userData.userID !== userID) {
    return next(new Utils.AppError("Not authorized", 403));
  }

  const user = await Models.User.findOneAndDelete({ _id: userID });
  if (!user) {
    return next(new Utils.AppError("No Such User exists", 404));
  }

  // Clean up the user's refresh tokens.
  await Models.RefreshToken.deleteMany({ user: userID });

  return Utils.Response.send(
    res,
    Utils.Response.success("User deleted successfully")
  );
});
