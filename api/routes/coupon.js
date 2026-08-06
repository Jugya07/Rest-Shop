const express = require("express");

const Middlewares = require("../middlewares");
const Controllers = require("../controllers");
const Utils = require("../utils");

const router = express.Router();

// Coupons are managed by admins; customers apply codes via the cart.
router.use(Middlewares.CheckAuth, Middlewares.Authorize("admin"));

router.get("/", Controllers.Coupon.coupon_get);
router.post(
  "/",
  Middlewares.Audit,
  Middlewares.Validate(Utils.Validators.couponCreate),
  Controllers.Coupon.coupon_post
);
router.get(
  "/:couponID",
  Middlewares.IdChecker("couponID"),
  Controllers.Coupon.coupon_get_one
);
router.patch(
  "/:couponID",
  Middlewares.IdChecker("couponID"),
  Middlewares.Audit,
  Middlewares.Validate(Utils.Validators.couponUpdate),
  Controllers.Coupon.coupon_update
);
router.delete(
  "/:couponID",
  Middlewares.IdChecker("couponID"),
  Middlewares.Audit,
  Controllers.Coupon.coupon_delete
);

module.exports = router;
