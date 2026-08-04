const { z } = require("zod");

const objectId = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Must be a valid id");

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
});

const orderCreate = z.object({
  productID: objectId,
  quantity: z.coerce.number().int().positive().optional(),
});

module.exports = { signup, login, productCreate, orderCreate };
