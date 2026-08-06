const crypto = require("crypto");
const Models = require("../models");
const Utils = require("../utils");
const Config = require("../config");
const Middlewares = require("../middlewares");

// Fields the list endpoint is allowed to sort by, mapped to Mongo sort specs.
const SORT_OPTIONS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  price_asc: { price: 1 },
  price_desc: { price: -1 },
  name: { name: 1 },
};

// Produce a slug that is unique across products by appending a short random
// suffix when the name-derived slug is already taken.
async function uniqueProductSlug(name) {
  const base = Utils.slugify(name);
  const exists = await Models.Product.exists({ slug: base });
  return exists ? `${base}-${crypto.randomBytes(3).toString("hex")}` : base;
}

exports.product_get = Middlewares.CatchAsync(async (req, res) => {
  const { page, limit, skip } = Utils.getPagination(req.query);
  const {
    search,
    category,
    brand,
    minPrice,
    maxPrice,
    status,
    sort,
    lowStock,
  } = req.query;

  const filter = {};

  // Admin/reporting helper: only products at or below their low-stock threshold.
  if (lowStock === "true") {
    filter.$expr = { $lte: ["$stock.available", "$lowStockThreshold"] };
  }

  // Public listing shows active products only; pass ?status=draft|all to widen.
  if (status === "all") {
    // no status constraint
  } else if (status === "draft" || status === "active") {
    filter.status = status;
  } else {
    filter.status = "active";
  }

  if (search) {
    filter.name = { $regex: String(search).trim(), $options: "i" };
  }
  if (category) filter.category = category;
  if (brand) filter.brand = brand;

  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.price = {};
    if (minPrice !== undefined) filter.price.$gte = Number(minPrice);
    if (maxPrice !== undefined) filter.price.$lte = Number(maxPrice);
  }

  const sortSpec = SORT_OPTIONS[sort] || SORT_OPTIONS.newest;

  const [products, total] = await Promise.all([
    Models.Product.find(filter)
      .select(
        "name price _id productImg slug status category brand tags stock lowStockThreshold ratingAverage ratingCount"
      )
      .populate("category", "name slug")
      .populate("brand", "name slug")
      .sort(sortSpec)
      .skip(skip)
      .limit(limit),
    Models.Product.countDocuments(filter),
  ]);

  const response = {
    count: products.length,
    total,
    page,
    limit,
    products: products.map((doc) => ({
      id: doc._id,
      name: doc.name,
      slug: doc.slug,
      price: doc.price,
      status: doc.status,
      productImg: doc.productImg,
      category: doc.category,
      brand: doc.brand,
      tags: doc.tags,
      stock: doc.stock,
      ratingAverage: doc.ratingAverage,
      ratingCount: doc.ratingCount,
      request: {
        type: "GET",
        url: `${Config.baseUrl}/products/` + doc._id,
      },
    })),
  };

  return Utils.Response.send(res, Utils.Response.success(response));
});

exports.product_post = Middlewares.CatchAsync(async (req, res, next) => {
  const {
    name,
    price,
    description,
    category,
    brand,
    tags,
    status,
    stock,
    lowStockThreshold,
  } = req.body;
  const productImg = req.file ? req.file.path : undefined;

  if (category && !(await Models.Category.exists({ _id: category }))) {
    return next(new Utils.AppError("Category does not exist", 400));
  }
  if (brand && !(await Models.Brand.exists({ _id: brand }))) {
    return next(new Utils.AppError("Brand does not exist", 400));
  }

  const product = await Models.Product.create({
    name,
    slug: await uniqueProductSlug(name),
    price,
    description,
    productImg,
    category: category || null,
    brand: brand || null,
    tags,
    status,
    stock: { available: stock ?? 0, reserved: 0 },
    lowStockThreshold,
  });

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

    const product = await Models.Product.findById(productID)
      .populate("category", "name slug")
      .populate("brand", "name slug");
    if (!product) {
      return next(new Utils.AppError("No valid entry found with the ID", 404));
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

  const update = { ...req.body };

  if (
    update.category &&
    !(await Models.Category.exists({ _id: update.category }))
  ) {
    return next(new Utils.AppError("Category does not exist", 400));
  }
  if (update.brand && !(await Models.Brand.exists({ _id: update.brand }))) {
    return next(new Utils.AppError("Brand does not exist", 400));
  }
  if (update.name) {
    update.slug = await uniqueProductSlug(update.name);
  }

  if (Object.keys(update).length === 0) {
    return next(new Utils.AppError("No fields provided to update", 400));
  }

  await Models.Product.updateOne({ _id: productID }, { $set: update });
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

// Admin restock: set the absolute available quantity, leaving reserved (held by
// pending orders) untouched. Uses a dot-path $set so the reserved count and its
// concurrent $inc updates are never clobbered.
exports.product_set_stock = Middlewares.CatchAsync(async (req, res, next) => {
  const { productID } = req.params;
  const { available } = req.body;

  const result = await Models.Product.findByIdAndUpdate(
    productID,
    { $set: { "stock.available": available } },
    { new: true }
  );
  if (!result) {
    return next(new Utils.AppError("No product found with the id!", 404));
  }

  return Utils.Response.send(
    res,
    Utils.Response.success({ id: result._id, stock: result.stock })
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
