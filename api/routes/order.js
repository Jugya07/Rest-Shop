const express = require("express");
const Middlewares = require("../middlewares");
const Controllers = require("../controllers");
const Utils = require("../utils");
const router = express.Router();

router.get("/", Middlewares.CheckAuth, Controllers.Order.order_get);

// Checkout: build an order from the caller's cart.
router.post("/", Middlewares.CheckAuth, Controllers.Order.order_post);

router.get(
  "/:orderID",
  Middlewares.IdChecker("orderID"),
  Middlewares.CheckAuth,
  Controllers.Order.order_get_description
);

// Admins advance an order through its lifecycle.
router.patch(
  "/:orderID/status",
  Middlewares.IdChecker("orderID"),
  Middlewares.CheckAuth,
  Middlewares.Authorize("admin"),
  Middlewares.Audit,
  Middlewares.Validate(Utils.Validators.orderStatusUpdate),
  Controllers.Order.order_update_status
);

// Owners cancel their own still-pending orders.
router.post(
  "/:orderID/cancel",
  Middlewares.IdChecker("orderID"),
  Middlewares.CheckAuth,
  Controllers.Order.order_cancel
);

module.exports = router;
