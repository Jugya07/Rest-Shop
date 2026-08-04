const Utils = require("../utils");
const Models = require("../models");
const Middlewares = require("../middlewares");

exports.order_get = Middlewares.CatchAsync(async (_req, res) => {
  const orders = await Models.Order.find();
  const result = {
    count: orders.length,
    orders: orders.map((doc) => {
      return {
        _id: doc._id,
        product: doc.product,
        quantity: doc.quantity,
        req: {
          type: "GET",
          url: `${process.env.BASE_URL}/orders/` + doc._id,
        },
      };
    }),
  };
  return Utils.Response.send(res, Utils.Response.success(result));
});

exports.order_post = Middlewares.CatchAsync(async (req, res, next) => {
  const { productID, quantity } = req.body;
  const product = await Models.Product.findById(productID);
  if (!product) {
    return next(new Utils.AppError("No Product with the id!", 404));
  }
  const order = await Models.Order.create({ quantity, product: productID });
  return Utils.Response.send(
    res,
    Utils.Response.success({ createdOrder: order }, 201)
  );
});

exports.order_get_description = Middlewares.CatchAsync(
  async (req, res, next) => {
    const { orderID } = req.params;
    const order = await Models.Order.findById({ _id: orderID });
    if (!order) {
      return next(new Utils.AppError("No order with the id!", 404));
    }
    return Utils.Response.send(
      res,
      Utils.Response.success({
        order,
        req: {
          type: "GET",
          url: `${process.env.BASE_URL}/orders/`,
        },
      })
    );
  }
);

exports.order_delete = Middlewares.CatchAsync(async (req, res) => {
  const { orderID } = req.params;
  await Models.Order.deleteOne({ _id: orderID });
  return Utils.Response.send(res, Utils.Response.success("Order deleted"));
});
