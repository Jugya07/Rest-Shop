const crypto = require("crypto");
const Config = require("../config");

// Mock payment gateway. This is a drop-in stand-in for a real provider: a
// Stripe or Razorpay adapter would expose the same three functions and be
// selected via Config.payment.provider. No network calls are made here.

// Create a payment intent for an amount. Returns the intent the client would
// use (via clientSecret) to complete payment out-of-band.
function createIntent({ amount, currency, orderId }) {
  const intentId = `pi_mock_${crypto.randomBytes(12).toString("hex")}`;
  return {
    intentId,
    clientSecret: `${intentId}_secret_${crypto.randomBytes(8).toString("hex")}`,
    status: "requires_payment",
    amount,
    currency,
    orderId: String(orderId),
  };
}

// Verify an incoming webhook and return its event, or null if the signature is
// invalid. Real gateways verify a signature over the raw request body; the mock
// compares a shared secret. Expected event shape:
//   { intentId, type: "payment.succeeded" | "payment.failed" }
function constructWebhookEvent(body, signature) {
  if (!signature || signature !== Config.payment.webhookSecret) {
    return null;
  }
  return body;
}

// Issue a refund against a prior intent.
async function refund({ intentId, amount }) {
  return {
    refundId: `re_mock_${crypto.randomBytes(10).toString("hex")}`,
    intentId,
    amount,
    status: "succeeded",
  };
}

module.exports = { createIntent, constructWebhookEvent, refund };
