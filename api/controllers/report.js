const Models = require("../models");
const Utils = require("../utils");
const Middlewares = require("../middlewares");

// Statuses that represent captured revenue (paid onward, excluding refunds).
const REVENUE_STATUSES = ["paid", "processing", "shipped", "delivered"];

exports.report_sales = Middlewares.CatchAsync(async (req, res) => {
  const match = { status: { $in: REVENUE_STATUSES } };

  // Optional ?from / ?to date range on order creation.
  if (req.query.from || req.query.to) {
    match.createdAt = {};
    if (req.query.from) match.createdAt.$gte = new Date(req.query.from);
    if (req.query.to) match.createdAt.$lte = new Date(req.query.to);
  }

  const [totals] = await Models.Order.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        revenue: { $sum: "$totals.grandTotal" },
        orders: { $sum: 1 },
      },
    },
  ]);

  const byStatus = await Models.Order.aggregate([
    { $group: { _id: "$status", count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);

  return Utils.Response.send(
    res,
    Utils.Response.success({
      revenue: totals ? Utils.round2(totals.revenue) : 0,
      orders: totals ? totals.orders : 0,
      averageOrderValue:
        totals && totals.orders
          ? Utils.round2(totals.revenue / totals.orders)
          : 0,
      ordersByStatus: byStatus.map((s) => ({ status: s._id, count: s.count })),
    })
  );
});

exports.report_inventory = Middlewares.CatchAsync(async (req, res) => {
  const [stats] = await Models.Product.aggregate([
    {
      $group: {
        _id: null,
        products: { $sum: 1 },
        stockValue: {
          $sum: { $multiply: ["$price", "$stock.available"] },
        },
        outOfStock: {
          $sum: { $cond: [{ $lte: ["$stock.available", 0] }, 1, 0] },
        },
        lowStock: {
          $sum: {
            $cond: [{ $lte: ["$stock.available", "$lowStockThreshold"] }, 1, 0],
          },
        },
      },
    },
  ]);

  return Utils.Response.send(
    res,
    Utils.Response.success({
      products: stats ? stats.products : 0,
      stockValue: stats ? Utils.round2(stats.stockValue) : 0,
      outOfStock: stats ? stats.outOfStock : 0,
      lowStock: stats ? stats.lowStock : 0,
    })
  );
});

exports.report_top_products = Middlewares.CatchAsync(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 5, 50);

  const top = await Models.Order.aggregate([
    { $match: { status: { $in: REVENUE_STATUSES } } },
    { $unwind: "$items" },
    {
      $group: {
        _id: "$items.product",
        name: { $first: "$items.name" },
        unitsSold: { $sum: "$items.quantity" },
        revenue: { $sum: "$items.lineTotal" },
      },
    },
    { $sort: { unitsSold: -1 } },
    { $limit: limit },
  ]);

  return Utils.Response.send(
    res,
    Utils.Response.success({
      products: top.map((p) => ({
        product: p._id,
        name: p.name,
        unitsSold: p.unitsSold,
        revenue: Utils.round2(p.revenue),
      })),
    })
  );
});

exports.audit_logs = Middlewares.CatchAsync(async (req, res) => {
  const { page, limit, skip } = Utils.getPagination(req.query);

  const [logs, total] = await Promise.all([
    Models.AuditLog.find().sort({ createdAt: -1 }).skip(skip).limit(limit),
    Models.AuditLog.countDocuments(),
  ]);

  return Utils.Response.send(
    res,
    Utils.Response.success({ count: logs.length, total, page, limit, logs })
  );
});
