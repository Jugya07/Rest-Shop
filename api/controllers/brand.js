const Models = require("../models");
const Utils = require("../utils");
const Middlewares = require("../middlewares");

exports.brand_get = Middlewares.CatchAsync(async (req, res) => {
  const { page, limit, skip } = Utils.getPagination(req.query);

  const [brands, total] = await Promise.all([
    Models.Brand.find().skip(skip).limit(limit),
    Models.Brand.countDocuments(),
  ]);

  return Utils.Response.send(
    res,
    Utils.Response.success({ count: brands.length, total, page, limit, brands })
  );
});

exports.brand_get_one = Middlewares.CatchAsync(async (req, res, next) => {
  const { brandID } = req.params;
  const brand = await Models.Brand.findById(brandID);
  if (!brand) {
    return next(new Utils.AppError("No brand found with the id", 404));
  }
  return Utils.Response.send(res, Utils.Response.success(brand));
});

exports.brand_post = Middlewares.CatchAsync(async (req, res) => {
  const { name, description } = req.body;

  const brand = await Models.Brand.create({
    name,
    slug: Utils.slugify(name),
    description,
  });

  return Utils.Response.send(res, Utils.Response.success(brand, 201));
});

exports.brand_update = Middlewares.CatchAsync(async (req, res, next) => {
  const { brandID } = req.params;
  const update = { ...req.body };

  if (update.name) {
    update.slug = Utils.slugify(update.name);
  }

  const brand = await Models.Brand.findByIdAndUpdate(brandID, update, {
    new: true,
    runValidators: true,
  });
  if (!brand) {
    return next(new Utils.AppError("No brand found with the id", 404));
  }
  return Utils.Response.send(res, Utils.Response.success(brand));
});

exports.brand_delete = Middlewares.CatchAsync(async (req, res, next) => {
  const { brandID } = req.params;

  const brand = await Models.Brand.findByIdAndDelete(brandID);
  if (!brand) {
    return next(new Utils.AppError("No brand found with the id", 404));
  }

  // Detach the brand from any products that referenced it.
  await Models.Product.updateMany(
    { brand: brandID },
    { $set: { brand: null } }
  );

  return Utils.Response.send(
    res,
    Utils.Response.success("Brand deleted successfully")
  );
});
