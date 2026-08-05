const Models = require("../models");
const Utils = require("../utils");
const Config = require("../config");
const Services = require("../services");
const Middlewares = require("../middlewares");

// Sum of refunds already recorded on a payment.
function refundedTotal(payment) {
  return payment.refunds.reduce((sum, r) => sum + r.amount, 0);
}

// Create (or return an existing) payment intent for a pending order.
exports.payment_create = Middlewares.CatchAsync(async (req, res, next) => {
  const { orderID } = req.body;

  const order = await Models.Order.findById(orderID);
  if (!order) {
    return next(new Utils.AppError("No order with the id!", 404));
  }
  if (order.user.toString() !== req.userData.userID) {
    return next(new Utils.AppError("Not authorized", 403));
  }
  if (order.status !== "pending") {
    return next(new Utils.AppError("Order is not awaiting payment", 409));
  }

  // Idempotent: reuse an open intent instead of creating duplicates.
  const existing = await Models.Payment.findOne({
    order: order._id,
    status: "requires_payment",
  });
  if (existing) {
    return Utils.Response.send(
      res,
      Utils.Response.success({
        payment: existing,
        clientSecret: existing.clientSecret,
      })
    );
  }

  const intent = Services.Payments.createIntent({
    amount: order.totals.grandTotal,
    currency: Config.currency,
    orderId: order._id,
  });

  const payment = await Models.Payment.create({
    order: order._id,
    user: req.userData.userID,
    provider: Config.payment.provider,
    intentId: intent.intentId,
    clientSecret: intent.clientSecret,
    amount: intent.amount,
    currency: intent.currency,
    status: "requires_payment",
  });

  // Return the client secret once, here — it is stripped from serialized
  // payments everywhere else.
  return Utils.Response.send(
    res,
    Utils.Response.success({ payment, clientSecret: intent.clientSecret }, 201)
  );
});

// Gateway callback. Unauthenticated but signature-verified. Idempotent: a
// replayed event for an already-settled payment is acknowledged with no change.
exports.payment_webhook = Middlewares.CatchAsync(async (req, res, next) => {
  const signature = req.headers["x-webhook-signature"];
  const event = Services.Payments.constructWebhookEvent(req.body, signature);
  if (!event) {
    return next(new Utils.AppError("Invalid webhook signature", 400));
  }

  const payment = await Models.Payment.findOne({ intentId: event.intentId });
  if (!payment) {
    return next(new Utils.AppError("Unknown payment intent", 404));
  }

  // Already settled — acknowledge without re-applying.
  if (payment.status !== "requires_payment") {
    return Utils.Response.send(res, Utils.Response.success({ received: true }));
  }

  const order = await Models.Order.findById(payment.order);

  if (event.type === "payment.succeeded") {
    payment.status = "succeeded";
    await payment.save();
    if (order && order.status === "pending") {
      order.status = "paid";
      order.statusHistory.push({ status: "paid" });
      await order.save();
    }
  } else if (event.type === "payment.failed") {
    payment.status = "failed";
    await payment.save();
    // A failed payment frees the stock the pending order was holding.
    if (order && order.status === "pending") {
      await Services.Inventory.releaseStock(order.items);
      order.status = "cancelled";
      order.statusHistory.push({ status: "cancelled" });
      await order.save();
    }
  } else {
    return next(new Utils.AppError("Unsupported event type", 400));
  }

  return Utils.Response.send(res, Utils.Response.success({ received: true }));
});

exports.payment_get = Middlewares.CatchAsync(async (req, res, next) => {
  const { paymentID } = req.params;
  const payment = await Models.Payment.findById(paymentID);
  if (!payment) {
    return next(new Utils.AppError("No payment with the id!", 404));
  }
  const isOwner = payment.user.toString() === req.userData.userID;
  if (!isOwner && req.userData.role !== "admin") {
    return next(new Utils.AppError("Not authorized", 403));
  }
  return Utils.Response.send(res, Utils.Response.success({ payment }));
});

// Admin refund. Supports partial refunds up to the payment amount; a full
// refund marks the payment refunded and refunds the order (releasing any stock
// it was still holding).
exports.payment_refund = Middlewares.CatchAsync(async (req, res, next) => {
  const { paymentID } = req.params;
  const { amount, reason } = req.body;

  const payment = await Models.Payment.findById(paymentID);
  if (!payment) {
    return next(new Utils.AppError("No payment with the id!", 404));
  }
  if (payment.status !== "succeeded") {
    return next(
      new Utils.AppError("Only succeeded payments can be refunded", 409)
    );
  }

  const remaining = payment.amount - refundedTotal(payment);
  const refundAmount = amount ?? remaining;
  if (refundAmount <= 0 || refundAmount > remaining) {
    return next(
      new Utils.AppError("Refund amount exceeds the refundable balance", 400)
    );
  }

  const result = await Services.Payments.refund({
    intentId: payment.intentId,
    amount: refundAmount,
  });

  payment.refunds.push({
    amount: refundAmount,
    reason,
    refundId: result.refundId,
  });

  const fullyRefunded = refundedTotal(payment) >= payment.amount - 1e-9; // float tolerance
  if (fullyRefunded) {
    payment.status = "refunded";
  }
  await payment.save();

  // Reflect a full refund on the order and free any held stock.
  if (fullyRefunded) {
    const order = await Models.Order.findById(payment.order);
    if (order && order.status !== "refunded") {
      if (
        Utils.OrderStatus.RESERVATION_HOLDING_STATUSES.includes(order.status)
      ) {
        await Services.Inventory.releaseStock(order.items);
      }
      order.status = "refunded";
      order.statusHistory.push({ status: "refunded" });
      await order.save();
    }
  }

  return Utils.Response.send(res, Utils.Response.success({ payment }));
});
