const mongoose = require("mongoose");

const productSchema = mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
    },
    price: {
      type: Number,
      required: true,
    },
    description: {
      type: String,
    },
    productImg: {
      type: String,
      required: false,
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      default: null,
    },
    brand: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Brand",
      default: null,
    },
    tags: {
      type: [String],
      default: [],
    },
    // Draft products are hidden from the public listing until published.
    status: {
      type: String,
      enum: ["active", "draft"],
      default: "active",
    },
    // Inventory. `available` is the sellable count; `reserved` is held by
    // pending orders. Both are adjusted through atomic $inc updates, never by
    // reading-then-writing, so concurrent checkouts can't oversell.
    stock: {
      available: { type: Number, default: 0, min: 0 },
      reserved: { type: Number, default: 0, min: 0 },
    },
    // When `available` falls to or below this, the product is "low stock".
    lowStockThreshold: { type: Number, default: 0, min: 0 },
    // Aggregate of approved reviews, maintained when reviews change.
    ratingAverage: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Support case-insensitive text search over name and description.
productSchema.index({ name: "text", description: "text" });

module.exports = mongoose.model("Product", productSchema);
