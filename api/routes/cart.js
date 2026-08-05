const express = require("express");

const Middlewares = require("../middlewares");
const Controllers = require("../controllers");
const Utils = require("../utils");

const router = express.Router();

// Every cart route operates on the authenticated user's own cart.
router.use(Middlewares.CheckAuth);

router.get("/", Controllers.Cart.cart_get);
router.delete("/", Controllers.Cart.cart_clear);

router.post(
  "/coupon",
  Middlewares.Validate(Utils.Validators.cartCoupon),
  Controllers.Cart.cart_apply_coupon
);
router.delete("/coupon", Controllers.Cart.cart_remove_coupon);

router.post(
  "/items",
  Middlewares.Validate(Utils.Validators.cartAddItem),
  Controllers.Cart.cart_add_item
);
router.patch(
  "/items/:productID",
  Middlewares.IdChecker("productID"),
  Middlewares.Validate(Utils.Validators.cartUpdateItem),
  Controllers.Cart.cart_update_item
);
router.delete(
  "/items/:productID",
  Middlewares.IdChecker("productID"),
  Controllers.Cart.cart_remove_item
);

module.exports = router;
