const Models = require("../models");
const Utils = require("../utils");
const Config = require("../config");
const Middlewares = require("../middlewares");

exports.product_get = Middlewares.CatchAsync(async (req, res) => {
  const { page, limit, skip } = Utils.getPagination(req.query);

  const [products, total] = await Promise.all([
    Models.Product.find()
      .select("name price _id productImg")
      .skip(skip)
      .limit(limit),
    Models.Product.countDocuments(),
  ]);

  const response = {
    count: products.length,
    total,
    page,
    limit,
    products: products.map((doc) => {
      return {
        name: doc.name,
        price: doc.price,
        id: doc._id,
        productImg: doc.productImg,
        request: {
          type: "GET",
          url: `${Config.baseUrl}/products/` + doc._id,
        },
      };
    }),
  };

  return Utils.Response.send(res, Utils.Response.success(response));
});

exports.product_post = Middlewares.CatchAsync(async (req, res) => {
  const { name, price } = req.body;
  const productImg = req.file ? req.file.path : undefined;

  const product = await Models.Product.create({ name, price, productImg });

  const newProduct = {
    product,
    req: {
      type: "GET",
      url: `${Config.baseUrl}/products/` + product._id,
    },
  };

  return Utils.Response.send(res, Utils.Response.success(newProduct, 201));
});

exports.product_get_description = Middlewares.CatchAsync(
  async (req, res, next) => {
    const { productID } = req.params;

    const product = await Models.Product.findById(productID);
    if (!product) {
      return next(
        new Utils.AppError("No valid entry found with the ID", 404)
      );
    }
    return Utils.Response.send(res, Utils.Response.success(product));
  }
);

exports.product_update = Middlewares.CatchAsync(async (req, res, next) => {
  const { productID } = req.params;
  const product = await Models.Product.findById(productID);
  if (!product) {
    return next(new Utils.AppError("No product found with the id!", 404));
  }
  await Models.Product.updateOne({ _id: productID }, { $set: req.body });
  return Utils.Response.send(
    res,
    Utils.Response.success({
      req: {
        type: "GET",
        url: `${Config.baseUrl}/products/` + productID,
      },
    })
  );
});

exports.product_delete = Middlewares.CatchAsync(async (req, res) => {
  const { productID } = req.params;
  await Models.Product.deleteOne({ _id: productID });
  return Utils.Response.send(
    res,
    Utils.Response.success({
      req: {
        type: "POST",
        url: `${Config.baseUrl}/products/`,
        body: {
          name: "String",
          price: "Number",
        },
      },
    })
  );
});
