const Models = require("../models");
const Utils = require("../utils");
const Middlewares = require("../middlewares");

// Recompute a product's aggregate rating from its approved reviews.
async function recomputeProductRating(productID) {
  const [stats] = await Models.Review.aggregate([
    { $match: { product: productID, status: "approved" } },
    {
      $group: {
        _id: "$product",
        average: { $avg: "$rating" },
        count: { $sum: 1 },
      },
    },
  ]);

  await Models.Product.findByIdAndUpdate(productID, {
    ratingAverage: stats ? Utils.round2(stats.average) : 0,
    ratingCount: stats ? stats.count : 0,
  });
}

exports.review_list = Middlewares.CatchAsync(async (req, res) => {
  const { productID } = req.params;
  const { page, limit, skip } = Utils.getPagination(req.query);

  const filter = { product: productID, status: "approved" };
  const [reviews, total] = await Promise.all([
    Models.Review.find(filter)
      .populate("user", "name")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Models.Review.countDocuments(filter),
  ]);

  return Utils.Response.send(
    res,
    Utils.Response.success({
      count: reviews.length,
      total,
      page,
      limit,
      reviews,
    })
  );
});

exports.review_create = Middlewares.CatchAsync(async (req, res, next) => {
  const { productID } = req.params;
  const { rating, body } = req.body;

  const product = await Models.Product.findById(productID);
  if (!product) {
    return next(new Utils.AppError("No product found with the id", 404));
  }

  const already = await Models.Review.exists({
    product: productID,
    user: req.userData.userID,
  });
  if (already) {
    return next(
      new Utils.AppError("You have already reviewed this product", 409)
    );
  }

  // Mark as a verified purchase if the user has a non-cancelled order for it.
  const purchased = await Models.Order.exists({
    user: req.userData.userID,
    "items.product": productID,
    status: { $ne: "cancelled" },
  });

  const review = await Models.Review.create({
    product: productID,
    user: req.userData.userID,
    rating,
    body,
    verifiedPurchase: Boolean(purchased),
  });

  await recomputeProductRating(product._id);

  return Utils.Response.send(res, Utils.Response.success(review, 201));
});

exports.review_update = Middlewares.CatchAsync(async (req, res, next) => {
  const { reviewID } = req.params;

  const review = await Models.Review.findById(reviewID);
  if (!review) {
    return next(new Utils.AppError("No review found with the id", 404));
  }
  if (review.user.toString() !== req.userData.userID) {
    return next(new Utils.AppError("Not authorized", 403));
  }

  if (req.body.rating !== undefined) review.rating = req.body.rating;
  if (req.body.body !== undefined) review.body = req.body.body;
  await review.save();

  await recomputeProductRating(review.product);

  return Utils.Response.send(res, Utils.Response.success(review));
});

exports.review_delete = Middlewares.CatchAsync(async (req, res, next) => {
  const { reviewID } = req.params;

  const review = await Models.Review.findById(reviewID);
  if (!review) {
    return next(new Utils.AppError("No review found with the id", 404));
  }
  // Owners delete their own; admins delete any.
  const isOwner = review.user.toString() === req.userData.userID;
  if (!isOwner && req.userData.role !== "admin") {
    return next(new Utils.AppError("Not authorized", 403));
  }

  await review.deleteOne();
  await recomputeProductRating(review.product);

  return Utils.Response.send(
    res,
    Utils.Response.success("Review deleted successfully")
  );
});

// Admin moderation: approve or reject a review (rejected reviews are hidden and
// drop out of the aggregate).
exports.review_set_status = Middlewares.CatchAsync(async (req, res, next) => {
  const { reviewID } = req.params;
  const { status } = req.body;

  const review = await Models.Review.findByIdAndUpdate(
    reviewID,
    { status },
    { new: true }
  );
  if (!review) {
    return next(new Utils.AppError("No review found with the id", 404));
  }

  await recomputeProductRating(review.product);

  return Utils.Response.send(res, Utils.Response.success(review));
});
