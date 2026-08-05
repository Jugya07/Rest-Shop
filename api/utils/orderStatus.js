// The order lifecycle. "pending" is the initial state at checkout; payment,
// fulfillment, and cancellation move it forward. Terminal states can't change.
const ORDER_STATUSES = [
  "pending",
  "paid",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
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
// "refunded" is reached only through the refund endpoint, not the status
// endpoint, so it is intentionally absent from ADMIN_SETTABLE_STATUSES.
const TERMINAL_STATUSES = ["delivered", "cancelled", "refunded"];

// Order statuses that still hold a stock reservation (units neither returned
// to sale nor consumed). Refunding one of these releases the reservation.
const RESERVATION_HOLDING_STATUSES = [
  "pending",
  "paid",
  "processing",
  "shipped",
];

module.exports = {
  ORDER_STATUSES,
  ADMIN_SETTABLE_STATUSES,
  TERMINAL_STATUSES,
  RESERVATION_HOLDING_STATUSES,
};
