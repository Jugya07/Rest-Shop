const express = require("express");

const Middlewares = require("../middlewares");
const Controllers = require("../controllers");
const Utils = require("../utils");

const router = express.Router();

router.get("/", Controllers.Brand.brand_get);
router.get(
  "/:brandID",
  Middlewares.IdChecker("brandID"),
  Controllers.Brand.brand_get_one
);

// Catalog management is restricted to admins.
router.post(
  "/",
  Middlewares.CheckAuth,
  Middlewares.Authorize("admin"),
  Middlewares.Audit,
  Middlewares.Validate(Utils.Validators.brandCreate),
  Controllers.Brand.brand_post
);
router.patch(
  "/:brandID",
  Middlewares.IdChecker("brandID"),
  Middlewares.CheckAuth,
  Middlewares.Authorize("admin"),
  Middlewares.Audit,
  Middlewares.Validate(Utils.Validators.brandUpdate),
  Controllers.Brand.brand_update
);
router.delete(
  "/:brandID",
  Middlewares.IdChecker("brandID"),
  Middlewares.CheckAuth,
  Middlewares.Authorize("admin"),
  Middlewares.Audit,
  Controllers.Brand.brand_delete
);

module.exports = router;
