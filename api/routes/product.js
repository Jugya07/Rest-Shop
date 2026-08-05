const express = require("express");

const Middlewares = require("../middlewares");
const Controllers = require("../controllers");
const Utils = require("../utils");

const router = express.Router();

router.get("/", Controllers.Product.product_get);
router.post(
  "/",
  Middlewares.CheckAuth,
  Middlewares.Authorize("admin"),
  Utils.Multer.upload.single("productImg"),
  Middlewares.Validate(Utils.Validators.productCreate),
  Controllers.Product.product_post
);
router.get(
  "/:productID",
  Middlewares.IdChecker("productID"),
  Controllers.Product.product_get_description
);
router.patch(
  "/:productID",
  Middlewares.IdChecker("productID"),
  Middlewares.CheckAuth,
  Middlewares.Authorize("admin"),
  Middlewares.Validate(Utils.Validators.productUpdate),
  Controllers.Product.product_update
);
router.patch(
  "/:productID/stock",
  Middlewares.IdChecker("productID"),
  Middlewares.CheckAuth,
  Middlewares.Authorize("admin"),
  Middlewares.Validate(Utils.Validators.productStockUpdate),
  Controllers.Product.product_set_stock
);
router.delete(
  "/:productID",
  Middlewares.IdChecker("productID"),
  Middlewares.CheckAuth,
  Middlewares.Authorize("admin"),
  Controllers.Product.product_delete
);

module.exports = router;
