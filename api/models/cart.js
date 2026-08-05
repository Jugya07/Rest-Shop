const mongoose = require("mongoose");

// A cart line stores only the product and quantity; prices are computed live
// from the catalog at read/checkout time, never stored on the cart.
const cartItemSchema = mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
  },
  { _id: false }
);

const cartSchema = mongoose.Schema(
  {
    // One cart per user.
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    items: {
      type: [cartItemSchema],
      default: [],
    },
    // Optional applied coupon code (re-validated on read and at checkout).
    couponCode: {
      type: String,
      default: null,
      uppercase: true,
      trim: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Cart", cartSchema);
