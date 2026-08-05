const Models = require("../models");
const Utils = require("../utils");
const Middlewares = require("../middlewares");

exports.coupon_get = Middlewares.CatchAsync(async (req, res) => {
  const { page, limit, skip } = Utils.getPagination(req.query);

  const [coupons, total] = await Promise.all([
    Models.Coupon.find().sort({ createdAt: -1 }).skip(skip).limit(limit),
    Models.Coupon.countDocuments(),
  ]);

  return Utils.Response.send(
    res,
    Utils.Response.success({
      count: coupons.length,
      total,
      page,
      limit,
      coupons,
    })
  );
});

exports.coupon_get_one = Middlewares.CatchAsync(async (req, res, next) => {
  const { couponID } = req.params;
  const coupon = await Models.Coupon.findById(couponID);
  if (!coupon) {
    return next(new Utils.AppError("No coupon found with the id", 404));
  }
  return Utils.Response.send(res, Utils.Response.success(coupon));
});

exports.coupon_post = Middlewares.CatchAsync(async (req, res, next) => {
  if (req.body.type === "percentage" && req.body.value > 100) {
    return next(
      new Utils.AppError("A percentage coupon cannot exceed 100", 400)
    );
  }
  // Duplicate codes surface as a 409 via the centralized error handler.
  const coupon = await Models.Coupon.create(req.body);
  return Utils.Response.send(res, Utils.Response.success(coupon, 201));
});

exports.coupon_update = Middlewares.CatchAsync(async (req, res, next) => {
  const { couponID } = req.params;

  if (req.body.type === "percentage" && req.body.value > 100) {
    return next(
      new Utils.AppError("A percentage coupon cannot exceed 100", 400)
    );
  }

  const coupon = await Models.Coupon.findByIdAndUpdate(couponID, req.body, {
    new: true,
    runValidators: true,
  });
  if (!coupon) {
    return next(new Utils.AppError("No coupon found with the id", 404));
  }
  return Utils.Response.send(res, Utils.Response.success(coupon));
});

exports.coupon_delete = Middlewares.CatchAsync(async (req, res, next) => {
  const { couponID } = req.params;
  const coupon = await Models.Coupon.findByIdAndDelete(couponID);
  if (!coupon) {
    return next(new Utils.AppError("No coupon found with the id", 404));
  }
  return Utils.Response.send(
    res,
    Utils.Response.success("Coupon deleted successfully")
  );
});
