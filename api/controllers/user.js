const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const Models = require("../models");
const Utils = require("../utils");
const Config = require("../config");
const Middlewares = require("../middlewares");

exports.user_signup = Middlewares.CatchAsync(async (req, res, next) => {
  const { email, password } = req.body;

  const existing = await Models.User.findOne({ email });
  if (existing) {
    return next(new Utils.AppError("User already exists", 409));
  }

  const hash = await bcrypt.hash(password, 10);

  const user = await Models.User.create({ email, password: hash });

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

  const token = jwt.sign(
    { email: user.email, userID: user._id, role: user.role },
    Config.jwtSecret,
    { expiresIn: "1h" }
  );

  return Utils.Response.send(res, Utils.Response.success({ token }));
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

  return Utils.Response.send(
    res,
    Utils.Response.success("User deleted successfully")
  );
});
