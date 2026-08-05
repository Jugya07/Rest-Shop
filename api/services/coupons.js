const Models = require("../models");
const Utils = require("../utils");

/**
 * Look up a coupon by code and check it's usable for the given subtotal.
 * Returns { coupon } on success or { error: AppError } describing why not, so
 * callers can either forward the error or ignore it (e.g. on a cart read).
 */
async function findValidCoupon(code, subtotal) {
  if (!code) return { coupon: null };

  const coupon = await Models.Coupon.findOne({ code: code.toUpperCase() });
  if (!coupon) {
    return { error: new Utils.AppError("Invalid coupon code", 404) };
  }
  if (!coupon.active) {
    return { error: new Utils.AppError("Coupon is not active", 400) };
  }
  if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
    return { error: new Utils.AppError("Coupon has expired", 400) };
  }
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) {
    return { error: new Utils.AppError("Coupon usage limit reached", 400) };
  }
  if (subtotal < coupon.minSubtotal) {
    return {
      error: new Utils.AppError(
        `A minimum subtotal of ${coupon.minSubtotal} is required for this coupon`,
        400
      ),
    };
  }
  return { coupon };
}

/**
 * Atomically record one redemption, guarding the usage limit so concurrent
 * checkouts can't push usedCount past usageLimit. Returns true on success.
 */
async function redeem(coupon) {
  const guard = { _id: coupon._id };
  if (coupon.usageLimit != null) {
    guard.usedCount = { $lt: coupon.usageLimit };
  }
  const result = await Models.Coupon.updateOne(guard, {
    $inc: { usedCount: 1 },
  });
  return result.modifiedCount === 1;
}

module.exports = { findValidCoupon, redeem };
