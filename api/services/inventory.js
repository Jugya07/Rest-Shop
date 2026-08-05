const Models = require("../models");
const Utils = require("../utils");

// Each function operates on order/cart lines shaped { product, name, quantity }.

/**
 * Atomically reserve stock for every line: move units from `available` to
 * `reserved`. Each product is updated with a guarded $inc, so two concurrent
 * checkouts can't both take the last unit. If any line can't be satisfied,
 * everything reserved so far is rolled back and an AppError is returned
 * (returned, not thrown, so the caller can forward it to `next`).
 *
 * Returns null on success.
 */
async function reserveStock(lines) {
  const done = [];
  for (const line of lines) {
    const result = await Models.Product.updateOne(
      { _id: line.product, "stock.available": { $gte: line.quantity } },
      {
        $inc: {
          "stock.available": -line.quantity,
          "stock.reserved": line.quantity,
        },
      }
    );
    if (result.modifiedCount === 0) {
      await releaseStock(done);
      return new Utils.AppError(`Insufficient stock for "${line.name}"`, 409);
    }
    done.push(line);
  }
  return null;
}

/**
 * Return reserved units to `available` (e.g. a pending order is cancelled).
 */
async function releaseStock(lines) {
  await Promise.all(
    lines.map((line) =>
      Models.Product.updateOne(
        { _id: line.product },
        {
          $inc: {
            "stock.available": line.quantity,
            "stock.reserved": -line.quantity,
          },
        }
      )
    )
  );
}

/**
 * Drop the reservation without returning units to `available` — the goods have
 * left inventory (order delivered).
 */
async function consumeStock(lines) {
  await Promise.all(
    lines.map((line) =>
      Models.Product.updateOne(
        { _id: line.product },
        { $inc: { "stock.reserved": -line.quantity } }
      )
    )
  );
}

module.exports = { reserveStock, releaseStock, consumeStock };
