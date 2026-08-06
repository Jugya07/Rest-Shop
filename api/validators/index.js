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
  name: z.string().trim().min(1).optional(),
});

const login = z.object({
  email: z.email("A valid email is required"),
  password: z.string().min(1, "Password is required"),
});

const refreshToken = z.object({
  refreshToken: z.string().min(1, "A refresh token is required"),
});

const verifyEmail = z.object({
  token: z.string().min(1, "A token is required"),
});

const forgotPassword = z.object({
  email: z.email("A valid email is required"),
});

const resetPassword = z.object({
  token: z.string().min(1, "A token is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

const updateMe = z
  .object({
    name: z.string().trim().min(1),
    phone: z.string().trim().min(1),
  })
  .partial();

const nonNegativeInt = z.coerce
  .number()
  .int()
  .nonnegative("Must be zero or a positive whole number");

const productCreate = z.object({
  name: z.string().trim().min(1, "Name is required"),
  price: z.coerce.number().positive("Price must be a positive number"),
  description: z.string().trim().optional(),
  category: objectId.optional(),
  brand: objectId.optional(),
  tags,
  status: z.enum(["active", "draft"]).optional(),
  stock: nonNegativeInt.optional(),
  lowStockThreshold: nonNegativeInt.optional(),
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
    lowStockThreshold: nonNegativeInt,
  })
  .partial();

// Stock is adjusted through its own endpoint, not the generic product update,
// so the reserved count is never overwritten.
const productStockUpdate = z.object({
  available: nonNegativeInt,
});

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

const paymentCreate = z.object({
  orderID: objectId,
});

const paymentRefund = z.object({
  amount: z.coerce.number().positive("Amount must be positive").optional(),
  reason: z.string().trim().optional(),
});

const couponCreate = z.object({
  code: z.string().trim().min(1, "Code is required"),
  type: z.enum(["percentage", "fixed"]),
  value: z.coerce.number().positive("Value must be a positive number"),
  minSubtotal: nonNegativeInt.optional(),
  expiresAt: z.coerce.date().optional(),
  usageLimit: nonNegativeInt.optional(),
  active: z.coerce.boolean().optional(),
});

const couponUpdate = couponCreate.partial();

const cartCoupon = z.object({
  code: z.string().trim().min(1, "Coupon code is required"),
});

const reviewCreate = z.object({
  rating: z.coerce.number().int().min(1, "Rating must be 1-5").max(5),
  body: z.string().trim().optional(),
});

const reviewUpdate = z
  .object({
    rating: z.coerce.number().int().min(1, "Rating must be 1-5").max(5),
    body: z.string().trim(),
  })
  .partial();

const reviewStatus = z.object({
  status: z.enum(["approved", "rejected"]),
});

const wishlistItem = z.object({
  productID: objectId,
});

module.exports = {
  signup,
  login,
  refreshToken,
  verifyEmail,
  forgotPassword,
  resetPassword,
  updateMe,
  productCreate,
  productUpdate,
  productStockUpdate,
  categoryCreate,
  categoryUpdate,
  brandCreate,
  brandUpdate,
  cartAddItem,
  cartUpdateItem,
  orderStatusUpdate,
  paymentCreate,
  paymentRefund,
  couponCreate,
  couponUpdate,
  cartCoupon,
  reviewCreate,
  reviewUpdate,
  reviewStatus,
  wishlistItem,
};
