const Config = require("../config");

// Round to 2 decimal places to avoid floating-point noise in money math.
function round2(value) {
  return Math.round(value * 100) / 100;
}

/**
 * Turn cart items (with their `product` reference populated) into priced order
 * lines plus a subtotal. Prices are read live from the product, so a cart is
 * always re-priced against the current catalog. Items whose product no longer
 * exists are dropped.
 */
function priceCartItems(items) {
  const lines = items
    .filter((item) => item.product)
    .map((item) => {
      const unitPrice = item.product.price;
      const quantity = item.quantity;
      return {
        product: item.product._id,
        name: item.product.name,
        unitPrice,
        quantity,
        lineTotal: round2(unitPrice * quantity),
      };
    });

  const subtotal = round2(lines.reduce((sum, line) => sum + line.lineTotal, 0));
  return { lines, subtotal };
}

// Compute the discount a coupon grants against a subtotal. Never exceeds the
// subtotal itself.
function couponDiscount(coupon, subtotal) {
  if (!coupon) return 0;
  const raw =
    coupon.type === "percentage"
      ? (subtotal * coupon.value) / 100
      : coupon.value;
  return round2(Math.min(raw, subtotal));
}

/**
 * Build the full money breakdown for a subtotal, applying (in order) a coupon
 * discount, a flat tax rate on the discounted amount, and a shipping fee.
 * Tax and shipping come from Config so they're configurable per deployment.
 */
function computeTotals(subtotal, coupon) {
  const discount = couponDiscount(coupon, subtotal);
  const taxable = round2(subtotal - discount);
  const tax = round2((taxable * Config.taxRate) / 100);

  let shipping = 0;
  const { fee, freeOver } = Config.shipping;
  if (fee > 0 && !(freeOver > 0 && taxable >= freeOver)) {
    shipping = fee;
  }

  const grandTotal = round2(taxable + tax + shipping);
  return { subtotal: round2(subtotal), discount, tax, shipping, grandTotal };
}

module.exports = { round2, priceCartItems, couponDiscount, computeTotals };
