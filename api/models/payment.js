const mongoose = require("mongoose");
const Config = require("../config");

const refundSchema = mongoose.Schema(
  {
    amount: { type: Number, required: true },
    reason: { type: String },
    refundId: { type: String },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const paymentSchema = mongoose.Schema(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    provider: { type: String, default: Config.payment.provider },
    // Gateway payment-intent id; unique so a webhook maps to exactly one record.
    intentId: { type: String, required: true, unique: true },
    clientSecret: { type: String },
    amount: { type: Number, required: true },
    currency: { type: String, default: Config.currency },
    status: {
      type: String,
      enum: ["requires_payment", "succeeded", "failed", "refunded"],
      default: "requires_payment",
    },
    refunds: { type: [refundSchema], default: [] },
  },
  { timestamps: true }
);

// Never leak the client secret in API responses.
paymentSchema.set("toJSON", {
  transform: (_doc, ret) => {
    delete ret.clientSecret;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("Payment", paymentSchema);
