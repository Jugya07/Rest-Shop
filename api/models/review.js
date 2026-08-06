const mongoose = require("mongoose");

const reviewSchema = mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    rating: { type: Number, required: true, min: 1, max: 5 },
    body: { type: String, trim: true },
    // True when the reviewer has an order containing this product.
    verifiedPurchase: { type: Boolean, default: false },
    // Moderation: approved reviews count toward the public aggregate.
    status: {
      type: String,
      enum: ["approved", "rejected"],
      default: "approved",
    },
  },
  { timestamps: true }
);

// One review per user per product.
reviewSchema.index({ product: 1, user: 1 }, { unique: true });

module.exports = mongoose.model("Review", reviewSchema);
