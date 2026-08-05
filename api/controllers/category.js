const Models = require("../models");
const Utils = require("../utils");
const Middlewares = require("../middlewares");

exports.category_get = Middlewares.CatchAsync(async (req, res) => {
  const { page, limit, skip } = Utils.getPagination(req.query);

  const filter = {};
  if (req.query.parent) {
    filter.parent = req.query.parent;
  }

  const [categories, total] = await Promise.all([
    Models.Category.find(filter)
      .populate("parent", "name slug")
      .skip(skip)
      .limit(limit),
    Models.Category.countDocuments(filter),
  ]);

  return Utils.Response.send(
    res,
    Utils.Response.success({
      count: categories.length,
      total,
      page,
      limit,
      categories,
    })
  );
});

exports.category_get_one = Middlewares.CatchAsync(async (req, res, next) => {
  const { categoryID } = req.params;
  const category = await Models.Category.findById(categoryID).populate(
    "parent",
    "name slug"
  );
  if (!category) {
    return next(new Utils.AppError("No category found with the id", 404));
  }
  return Utils.Response.send(res, Utils.Response.success(category));
});

exports.category_post = Middlewares.CatchAsync(async (req, res, next) => {
  const { name, description, parent } = req.body;

  if (parent) {
    const parentExists = await Models.Category.exists({ _id: parent });
    if (!parentExists) {
      return next(new Utils.AppError("Parent category does not exist", 400));
    }
  }

  const category = await Models.Category.create({
    name,
    slug: Utils.slugify(name),
    description,
    parent: parent || null,
  });

  return Utils.Response.send(res, Utils.Response.success(category, 201));
});

exports.category_update = Middlewares.CatchAsync(async (req, res, next) => {
  const { categoryID } = req.params;
  const update = { ...req.body };

  if (update.name) {
    update.slug = Utils.slugify(update.name);
  }
  if (update.parent) {
    if (update.parent === categoryID) {
      return next(
        new Utils.AppError("A category cannot be its own parent", 400)
      );
    }
    const parentExists = await Models.Category.exists({ _id: update.parent });
    if (!parentExists) {
      return next(new Utils.AppError("Parent category does not exist", 400));
    }
  }

  const category = await Models.Category.findByIdAndUpdate(categoryID, update, {
    new: true,
    runValidators: true,
  });
  if (!category) {
    return next(new Utils.AppError("No category found with the id", 404));
  }
  return Utils.Response.send(res, Utils.Response.success(category));
});

exports.category_delete = Middlewares.CatchAsync(async (req, res, next) => {
  const { categoryID } = req.params;

  // Refuse to orphan sub-categories; the caller must reparent them first.
  const childCount = await Models.Category.countDocuments({
    parent: categoryID,
  });
  if (childCount > 0) {
    return next(
      new Utils.AppError(
        "Cannot delete a category that has sub-categories",
        409
      )
    );
  }

  const category = await Models.Category.findByIdAndDelete(categoryID);
  if (!category) {
    return next(new Utils.AppError("No category found with the id", 404));
  }

  // Detach the category from any products that referenced it.
  await Models.Product.updateMany(
    { category: categoryID },
    { $set: { category: null } }
  );

  return Utils.Response.send(
    res,
    Utils.Response.success("Category deleted successfully")
  );
});
