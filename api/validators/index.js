const { z } = require("zod");
const { ADMIN_SETTABLE_STATUSES } = require("../utils/orderStatus");

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Must be a valid id");

// Accept tags either as a real array (JSON body) or a comma-separated string
// (multipart form field), and normalise to a trimmed, non-empty string array.
const tags = z
  .union([z.array(z.string()), z.string()])
  .transform((value) =>
    (Array.isArray(value) ? value : value.split(","))
      .map((tag) => tag.trim())
      .filter(Boolean)
  )
  .optional();

const signup = z.object({
  email: z.email("A valid email is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

const login = z.object({
  email: z.email("A valid email is required"),
  password: z.string().min(1, "Password is required"),
});

const productCreate = z.object({
  name: z.string().trim().min(1, "Name is required"),
  price: z.coerce.number().positive("Price must be a positive number"),
  description: z.string().trim().optional(),
  category: objectId.optional(),
  brand: objectId.optional(),
  tags,
  status: z.enum(["active", "draft"]).optional(),
});

const productUpdate = z
  .object({
    name: z.string().trim().min(1, "Name is required"),
    price: z.coerce.number().positive("Price must be a positive number"),
    description: z.string().trim(),
    category: objectId,
    brand: objectId,
    tags,
    status: z.enum(["active", "draft"]),
  })
  .partial();

const categoryCreate = z.object({
  name: z.string().trim().min(1, "Name is required"),
  description: z.string().trim().optional(),
  parent: objectId.optional(),
});

const categoryUpdate = categoryCreate.partial();

const brandCreate = z.object({
  name: z.string().trim().min(1, "Name is required"),
  description: z.string().trim().optional(),
});

const brandUpdate = brandCreate.partial();

const cartAddItem = z.object({
  productID: objectId,
  quantity: z.coerce.number().int().positive().optional(),
});

const cartUpdateItem = z.object({
  quantity: z.coerce.number().int().positive("Quantity must be at least 1"),
});

const orderStatusUpdate = z.object({
  status: z.enum(ADMIN_SETTABLE_STATUSES),
});

module.exports = {
  signup,
  login,
  productCreate,
  productUpdate,
  categoryCreate,
  categoryUpdate,
  brandCreate,
  brandUpdate,
  cartAddItem,
  cartUpdateItem,
  orderStatusUpdate,
};
