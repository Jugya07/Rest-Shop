const express = require("express");

const Middlewares = require("../middlewares");
const Controllers = require("../controllers");
const Utils = require("../utils");

const router = express.Router();

router.get("/", Controllers.Category.category_get);
router.get(
  "/:categoryID",
  Middlewares.IdChecker("categoryID"),
  Controllers.Category.category_get_one
);

// Catalog management is restricted to admins.
router.post(
  "/",
  Middlewares.CheckAuth,
  Middlewares.Authorize("admin"),
  Middlewares.Audit,
  Middlewares.Validate(Utils.Validators.categoryCreate),
  Controllers.Category.category_post
);
router.patch(
  "/:categoryID",
  Middlewares.IdChecker("categoryID"),
  Middlewares.CheckAuth,
  Middlewares.Authorize("admin"),
  Middlewares.Audit,
  Middlewares.Validate(Utils.Validators.categoryUpdate),
  Controllers.Category.category_update
);
router.delete(
  "/:categoryID",
  Middlewares.IdChecker("categoryID"),
  Middlewares.CheckAuth,
  Middlewares.Authorize("admin"),
  Middlewares.Audit,
  Controllers.Category.category_delete
);

module.exports = router;
