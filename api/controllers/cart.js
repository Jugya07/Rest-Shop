const Models = require("../models");
const Utils = require("../utils");
const Middlewares = require("../middlewares");

// Fetch the caller's cart (creating an empty one if needed) with its products
// populated so lines can be priced live.
async function getCart(userID) {
  let cart = await Models.Cart.findOne({ user: userID }).populate(
    "items.product",
    "name price status productImg"
  );
  if (!cart) {
    cart = await Models.Cart.create({ user: userID, items: [] });
  }
  return cart;
}

// Shape a cart document into a priced view for the response.
function cartView(cart) {
  const { lines, subtotal } = Utils.priceCartItems(cart.items);
  return { count: lines.length, subtotal, items: lines };
}

function sendCart(res, cart, status = 200) {
  return Utils.Response.send(
    res,
    Utils.Response.success(cartView(cart), status)
  );
}

exports.cart_get = Middlewares.CatchAsync(async (req, res) => {
  const cart = await getCart(req.userData.userID);
  return sendCart(res, cart);
});

exports.cart_add_item = Middlewares.CatchAsync(async (req, res, next) => {
  const { productID, quantity = 1 } = req.body;

  const product = await Models.Product.findById(productID);
  if (!product) {
    return next(new Utils.AppError("Product does not exist", 404));
  }
  if (product.status !== "active") {
    return next(new Utils.AppError("Product is not available", 400));
  }
  // Stock is re-checked authoritatively at checkout, but reject obviously
  // out-of-stock products up front.
  if (product.stock.available < 1) {
    return next(new Utils.AppError("Product is out of stock", 409));
  }

  const cart = await getCart(req.userData.userID);
  const existing = cart.items.find(
    (item) => item.product && item.product._id.toString() === productID
  );
  if (existing) {
    existing.quantity += quantity;
  } else {
    cart.items.push({ product: productID, quantity });
  }
  await cart.save();

  await cart.populate("items.product", "name price status productImg");
  return sendCart(res, cart, 201);
});

exports.cart_update_item = Middlewares.CatchAsync(async (req, res, next) => {
  const { productID } = req.params;
  const { quantity } = req.body;

  const cart = await getCart(req.userData.userID);
  const item = cart.items.find(
    (entry) => entry.product && entry.product._id.toString() === productID
  );
  if (!item) {
    return next(new Utils.AppError("Item not in cart", 404));
  }
  item.quantity = quantity;
  await cart.save();

  await cart.populate("items.product", "name price status productImg");
  return sendCart(res, cart);
});

exports.cart_remove_item = Middlewares.CatchAsync(async (req, res) => {
  const { productID } = req.params;

  const cart = await getCart(req.userData.userID);
  cart.items = cart.items.filter(
    (entry) => !(entry.product && entry.product._id.toString() === productID)
  );
  await cart.save();

  await cart.populate("items.product", "name price status productImg");
  return sendCart(res, cart);
});

exports.cart_clear = Middlewares.CatchAsync(async (req, res) => {
  const cart = await getCart(req.userData.userID);
  cart.items = [];
  await cart.save();
  return sendCart(res, cart);
});
