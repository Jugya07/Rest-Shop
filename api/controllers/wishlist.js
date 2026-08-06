const Models = require("../models");
const Utils = require("../utils");
const Middlewares = require("../middlewares");

async function getWishlist(userID) {
  let wishlist = await Models.Wishlist.findOne({ user: userID }).populate(
    "products",
    "name price productImg slug status"
  );
  if (!wishlist) {
    wishlist = await Models.Wishlist.create({ user: userID, products: [] });
  }
  return wishlist;
}

exports.wishlist_get = Middlewares.CatchAsync(async (req, res) => {
  const wishlist = await getWishlist(req.userData.userID);
  return Utils.Response.send(
    res,
    Utils.Response.success({
      count: wishlist.products.length,
      products: wishlist.products,
    })
  );
});

exports.wishlist_add = Middlewares.CatchAsync(async (req, res, next) => {
  const { productID } = req.body;

  const product = await Models.Product.exists({ _id: productID });
  if (!product) {
    return next(new Utils.AppError("Product does not exist", 404));
  }

  // $addToSet keeps the list free of duplicates.
  const wishlist = await Models.Wishlist.findOneAndUpdate(
    { user: req.userData.userID },
    { $addToSet: { products: productID } },
    { new: true, upsert: true }
  ).populate("products", "name price productImg slug status");

  return Utils.Response.send(
    res,
    Utils.Response.success(
      { count: wishlist.products.length, products: wishlist.products },
      201
    )
  );
});

exports.wishlist_remove = Middlewares.CatchAsync(async (req, res) => {
  const { productID } = req.params;

  const wishlist = await Models.Wishlist.findOneAndUpdate(
    { user: req.userData.userID },
    { $pull: { products: productID } },
    { new: true, upsert: true }
  ).populate("products", "name price productImg slug status");

  return Utils.Response.send(
    res,
    Utils.Response.success({
      count: wishlist.products.length,
      products: wishlist.products,
    })
  );
});
