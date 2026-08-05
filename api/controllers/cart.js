const Models = require("../models");
const Utils = require("../utils");
const Services = require("../services");
const Middlewares = require("../middlewares");

const PRODUCT_FIELDS = "name price status productImg";

// Fetch the caller's cart (creating an empty one if needed) with its products
// populated so lines can be priced live.
async function getCart(userID) {
  let cart = await Models.Cart.findOne({ user: userID }).populate(
    "items.product",
    PRODUCT_FIELDS
  );
  if (!cart) {
    cart = await Models.Cart.create({ user: userID, items: [] });
  }
  return cart;
}

// Shape a cart into a priced view: live line prices, a re-validated coupon, and
// the full totals breakdown (subtotal, discount, tax, shipping, grandTotal).
async function cartView(cart) {
  const { lines, subtotal } = Utils.priceCartItems(cart.items);

  let appliedCoupon = null;
  let couponError = null;
  if (cart.couponCode) {
    const { coupon, error } = await Services.Coupons.findValidCoupon(
      cart.couponCode,
      subtotal
    );
    if (coupon) appliedCoupon = coupon;
    else couponError = error ? error.message : null;
  }

  return {
    count: lines.length,
    items: lines,
    couponCode: cart.couponCode || null,
    coupon: appliedCoupon
      ? {
          code: appliedCoupon.code,
          type: appliedCoupon.type,
          value: appliedCoupon.value,
        }
      : null,
    couponError,
    totals: Utils.computeTotals(subtotal, appliedCoupon),
  };
}

async function sendCart(res, cart, status = 200) {
  const view = await cartView(cart);
  return Utils.Response.send(res, Utils.Response.success(view, status));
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

  await cart.populate("items.product", PRODUCT_FIELDS);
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

  await cart.populate("items.product", PRODUCT_FIELDS);
  return sendCart(res, cart);
});

exports.cart_remove_item = Middlewares.CatchAsync(async (req, res) => {
  const { productID } = req.params;

  const cart = await getCart(req.userData.userID);
  cart.items = cart.items.filter(
    (entry) => !(entry.product && entry.product._id.toString() === productID)
  );
  await cart.save();

  await cart.populate("items.product", PRODUCT_FIELDS);
  return sendCart(res, cart);
});

exports.cart_clear = Middlewares.CatchAsync(async (req, res) => {
  const cart = await getCart(req.userData.userID);
  cart.items = [];
  cart.couponCode = null;
  await cart.save();
  return sendCart(res, cart);
});

exports.cart_apply_coupon = Middlewares.CatchAsync(async (req, res, next) => {
  const { code } = req.body;

  const cart = await getCart(req.userData.userID);
  const { subtotal } = Utils.priceCartItems(cart.items);

  const { coupon, error } = await Services.Coupons.findValidCoupon(
    code,
    subtotal
  );
  if (error) {
    return next(error);
  }

  cart.couponCode = coupon.code;
  await cart.save();

  await cart.populate("items.product", PRODUCT_FIELDS);
  return sendCart(res, cart);
});

exports.cart_remove_coupon = Middlewares.CatchAsync(async (req, res) => {
  const cart = await getCart(req.userData.userID);
  cart.couponCode = null;
  await cart.save();

  await cart.populate("items.product", PRODUCT_FIELDS);
  return sendCart(res, cart);
});
