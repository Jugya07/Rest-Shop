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

module.exports = { round2, priceCartItems };
