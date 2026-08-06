const express = require("express");

const Middlewares = require("../middlewares");
const Controllers = require("../controllers");
const Utils = require("../utils");

const router = express.Router();

// Gateway callback — unauthenticated, verified by signature inside the handler.
router.post("/webhook", Controllers.Payment.payment_webhook);

// Create a payment intent for one of your pending orders.
router.post(
  "/",
  Middlewares.CheckAuth,
  Middlewares.Validate(Utils.Validators.paymentCreate),
  Controllers.Payment.payment_create
);

router.get(
  "/:paymentID",
  Middlewares.IdChecker("paymentID"),
  Middlewares.CheckAuth,
  Controllers.Payment.payment_get
);

// Admins refund a succeeded payment.
router.post(
  "/:paymentID/refund",
  Middlewares.IdChecker("paymentID"),
  Middlewares.CheckAuth,
  Middlewares.Authorize("admin"),
  Middlewares.Audit,
  Middlewares.Validate(Utils.Validators.paymentRefund),
  Controllers.Payment.payment_refund
);

module.exports = router;
