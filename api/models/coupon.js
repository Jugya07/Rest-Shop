const mongoose = require("mongoose");

const couponSchema = mongoose.Schema(
  {
    // Stored and matched in upper case so codes are case-insensitive.
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ["percentage", "fixed"],
      required: true,
    },
    // percentage: 0–100; fixed: an absolute amount in the store currency.
    value: { type: Number, required: true, min: 0 },
    // Minimum cart subtotal required for the coupon to apply.
    minSubtotal: { type: Number, default: 0, min: 0 },
    expiresAt: { type: Date, default: null },
    // null = unlimited total redemptions.
    usageLimit: { type: Number, default: null, min: 0 },
    usedCount: { type: Number, default: 0, min: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Coupon", couponSchema);
