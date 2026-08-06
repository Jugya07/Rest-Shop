const express = require("express");

const Middlewares = require("../middlewares");
const Controllers = require("../controllers");
const Utils = require("../utils");

const router = express.Router();

// The wishlist is always the authenticated user's own.
router.use(Middlewares.CheckAuth);

router.get("/", Controllers.Wishlist.wishlist_get);
router.post(
  "/items",
  Middlewares.Validate(Utils.Validators.wishlistItem),
  Controllers.Wishlist.wishlist_add
);
router.delete(
  "/items/:productID",
  Middlewares.IdChecker("productID"),
  Controllers.Wishlist.wishlist_remove
);

module.exports = router;
