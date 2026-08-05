// The order lifecycle. "pending" is the initial state at checkout; payment,
// fulfillment, and cancellation move it forward. Terminal states can't change.
const ORDER_STATUSES = [
  "pending",
  "paid",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
];

// Statuses an admin may set via the status endpoint ("pending" is initial only).
const ADMIN_SETTABLE_STATUSES = [
  "paid",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
];

// Once an order reaches one of these it is done and cannot transition further.
const TERMINAL_STATUSES = ["delivered", "cancelled"];

module.exports = {
  ORDER_STATUSES,
  ADMIN_SETTABLE_STATUSES,
  TERMINAL_STATUSES,
};
