const express = require("express");

const Middlewares = require("../middlewares");
const Controllers = require("../controllers");
const Utils = require("../utils");

const router = express.Router();

// Owner edits their own review.
router.patch(
  "/:reviewID",
  Middlewares.IdChecker("reviewID"),
  Middlewares.CheckAuth,
  Middlewares.Validate(Utils.Validators.reviewUpdate),
  Controllers.Review.review_update
);

// Owner or admin deletes.
router.delete(
  "/:reviewID",
  Middlewares.IdChecker("reviewID"),
  Middlewares.CheckAuth,
  Controllers.Review.review_delete
);

// Admin moderation.
router.patch(
  "/:reviewID/status",
  Middlewares.IdChecker("reviewID"),
  Middlewares.CheckAuth,
  Middlewares.Authorize("admin"),
  Middlewares.Audit,
  Middlewares.Validate(Utils.Validators.reviewStatus),
  Controllers.Review.review_set_status
);

module.exports = router;
