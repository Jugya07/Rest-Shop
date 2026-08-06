const Utils = require("../utils");
const Models = require("../models");
const Config = require("../config");
const Services = require("../services");
const Middlewares = require("../middlewares");

exports.order_get = Middlewares.CatchAsync(async (req, res) => {
  const { page, limit, skip } = Utils.getPagination(req.query);

  // Admins may list every order with ?scope=all; otherwise callers see only
  // their own.
  const isAdmin = req.userData.role === "admin";
  const filter =
    isAdmin && req.query.scope === "all" ? {} : { user: req.userData.userID };

  const [orders, total] = await Promise.all([
    Models.Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Models.Order.countDocuments(filter),
  ]);

  const result = {
    count: orders.length,
    total,
    page,
    limit,
    orders: orders.map((doc) => ({
      _id: doc._id,
      status: doc.status,
      totals: doc.totals,
      itemCount: doc.items.length,
      createdAt: doc.createdAt,
      req: {
        type: "GET",
        url: `${Config.baseUrl}/orders/` + doc._id,
      },
    })),
  };
  return Utils.Response.send(res, Utils.Response.success(result));
});

// Checkout: turn the caller's current cart into an order, snapshotting prices,
// then empty the cart.
exports.order_post = Middlewares.CatchAsync(async (req, res, next) => {
  const cart = await Models.Cart.findOne({
    user: req.userData.userID,
  }).populate("items.product", "name price status");

  if (!cart || cart.items.length === 0) {
    return next(new Utils.AppError("Cart is empty", 400));
  }

  // Refuse checkout if any line's product has gone missing or inactive, rather
  // than silently dropping it.
  for (const item of cart.items) {
    if (!item.product) {
      return next(
        new Utils.AppError("A product in your cart is no longer available", 409)
      );
    }
    if (item.product.status !== "active") {
      return next(
        new Utils.AppError(`"${item.product.name}" is no longer available`, 409)
      );
    }
  }

  const { lines, subtotal } = Utils.priceCartItems(cart.items);

  // Re-validate any applied coupon against the final subtotal before charging.
  const { coupon, error: couponError } = await Services.Coupons.findValidCoupon(
    cart.couponCode,
    subtotal
  );
  if (couponError) {
    return next(couponError);
  }

  const totals = Utils.computeTotals(subtotal, coupon);

  // Reserve stock before creating the order so we never oversell. This is
  // atomic per product; on any shortfall it rolls itself back.
  const stockError = await Services.Inventory.reserveStock(lines);
  if (stockError) {
    return next(stockError);
  }

  // Record the coupon redemption (guarded against its usage limit). If it lost
  // a race for the last use, undo the reservation and reject.
  if (coupon) {
    const redeemed = await Services.Coupons.redeem(coupon);
    if (!redeemed) {
      await Services.Inventory.releaseStock(lines);
      return next(new Utils.AppError("Coupon is no longer available", 409));
    }
  }

  let order;
  try {
    order = await Models.Order.create({
      user: req.userData.userID,
      items: lines,
      totals,
      couponCode: coupon ? coupon.code : null,
      status: "pending",
      statusHistory: [{ status: "pending" }],
    });
  } catch (err) {
    // Don't leave stock reserved for an order that failed to persist.
    await Services.Inventory.releaseStock(lines);
    throw err;
  }

  cart.items = [];
  cart.couponCode = null;
  await cart.save();

  // Order confirmation email (best-effort — never fail checkout over email).
  try {
    await Services.Notifications.sendEmail({
      to: req.userData.email,
      subject: "Order confirmation",
      text: `Your order ${order._id} was placed. Total: ${order.totals.grandTotal}.`,
      meta: { type: "order_confirmation", orderId: String(order._id) },
    });
  } catch (err) {
    Utils.Logger.error(err, "Failed to send order confirmation email");
  }

  return Utils.Response.send(
    res,
    Utils.Response.success({ createdOrder: order }, 201)
  );
});

exports.order_get_description = Middlewares.CatchAsync(
  async (req, res, next) => {
    const { orderID } = req.params;
    const order = await Models.Order.findById(orderID);
    if (!order) {
      return next(new Utils.AppError("No order with the id!", 404));
    }
    const isOwner = order.user.toString() === req.userData.userID;
    if (!isOwner && req.userData.role !== "admin") {
      return next(new Utils.AppError("Not authorized", 403));
    }
    return Utils.Response.send(res, Utils.Response.success({ order }));
  }
);

// Admin-driven lifecycle transition (payment, fulfillment, etc.).
exports.order_update_status = Middlewares.CatchAsync(async (req, res, next) => {
  const { orderID } = req.params;
  const { status } = req.body;

  const order = await Models.Order.findById(orderID);
  if (!order) {
    return next(new Utils.AppError("No order with the id!", 404));
  }
  if (Utils.OrderStatus.TERMINAL_STATUSES.includes(order.status)) {
    return next(new Utils.AppError(`Order is already ${order.status}`, 409));
  }

  // Settle the reservation as the order reaches a terminal state: cancelled
  // returns units to sale, delivered consumes them.
  if (status === "cancelled") {
    await Services.Inventory.releaseStock(order.items);
  } else if (status === "delivered") {
    await Services.Inventory.consumeStock(order.items);
  }

  order.status = status;
  order.statusHistory.push({ status });
  await order.save();

  return Utils.Response.send(res, Utils.Response.success({ order }));
});

// Owner cancellation, only allowed while the order is still pending.
exports.order_cancel = Middlewares.CatchAsync(async (req, res, next) => {
  const { orderID } = req.params;

  const order = await Models.Order.findById(orderID);
  if (!order) {
    return next(new Utils.AppError("No order with the id!", 404));
  }
  if (order.user.toString() !== req.userData.userID) {
    return next(new Utils.AppError("Not authorized", 403));
  }
  if (order.status !== "pending") {
    return next(
      new Utils.AppError("Only pending orders can be cancelled", 409)
    );
  }

  // A pending order still holds its reserved stock; return it to sale.
  await Services.Inventory.releaseStock(order.items);

  order.status = "cancelled";
  order.statusHistory.push({ status: "cancelled" });
  await order.save();

  return Utils.Response.send(res, Utils.Response.success({ order }));
});
