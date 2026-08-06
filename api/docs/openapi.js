const Config = require("../config");

// Hand-written OpenAPI 3 description of the API, served as JSON at
// /openapi.json and rendered by Swagger UI at /docs.
const openapi = {
  openapi: "3.0.3",
  info: {
    title: "Rest-Shop API",
    version: "1.0.0",
    description:
      "REST API for products, categories, brands, inventory, a per-user cart, coupons, orders, payments, reviews, wishlists, and user accounts, plus admin reports. Auth uses short-lived access tokens from POST /users/login plus refresh tokens (POST /users/refresh); accounts support email verification and password reset. Catalog, stock, coupon, and review moderation require an admin role, and admin mutations are recorded in an audit log. Carts can apply coupon codes; checkout reserves stock and computes totals (discount, tax, shipping), then payment is confirmed by webhook and admins can refund.",
  },
  servers: [{ url: Config.baseUrl }],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
    schemas: {
      Envelope: {
        type: "object",
        properties: {
          status: { type: "integer", example: 200 },
          msg: {},
        },
      },
      Error: {
        type: "object",
        properties: {
          status: { type: "integer", example: 400 },
          msg: { type: "string", example: "Invalid field" },
        },
      },
      Credentials: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: {
            type: "string",
            format: "email",
            example: "user@example.com",
          },
          password: { type: "string", minLength: 8, example: "supersecret" },
        },
      },
      CategoryInput: {
        type: "object",
        required: ["name"],
        properties: {
          name: { type: "string", example: "Electronics" },
          description: { type: "string", example: "Phones, laptops, and more" },
          parent: {
            type: "string",
            description: "Parent category id (for sub-categories)",
          },
        },
      },
      BrandInput: {
        type: "object",
        required: ["name"],
        properties: {
          name: { type: "string", example: "Acme" },
          description: { type: "string", example: "Acme Corp products" },
        },
      },
      CouponInput: {
        type: "object",
        required: ["code", "type", "value"],
        properties: {
          code: { type: "string", example: "SAVE10" },
          type: { type: "string", enum: ["percentage", "fixed"] },
          value: { type: "number", example: 10 },
          minSubtotal: { type: "number", example: 50 },
          expiresAt: { type: "string", format: "date-time" },
          usageLimit: { type: "integer", example: 100 },
          active: { type: "boolean", example: true },
        },
      },
    },
  },
  paths: {
    "/users/signup": {
      post: {
        tags: ["Users"],
        summary: "Register a new user",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/Credentials" },
            },
          },
        },
        responses: {
          201: { description: "Created (no password in response)" },
          400: { description: "Validation error" },
          409: { description: "Email already registered" },
        },
      },
    },
    "/users/login": {
      post: {
        tags: ["Users"],
        summary: "Log in and receive a JWT",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/Credentials" },
            },
          },
        },
        responses: {
          200: { description: "Returns { token, refreshToken }" },
          400: { description: "Validation error" },
          401: { description: "Invalid credentials" },
        },
      },
    },
    "/users/refresh": {
      post: {
        tags: ["Users"],
        summary: "Exchange a refresh token for a new access token",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["refreshToken"],
                properties: { refreshToken: { type: "string" } },
              },
            },
          },
        },
        responses: {
          200: { description: "Returns { token }" },
          400: { description: "Validation error" },
          401: { description: "Invalid or expired refresh token" },
        },
      },
    },
    "/users/logout": {
      post: {
        tags: ["Users"],
        summary: "Revoke a refresh token",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["refreshToken"],
                properties: { refreshToken: { type: "string" } },
              },
            },
          },
        },
        responses: {
          200: { description: "Logged out" },
          401: { description: "Not authenticated" },
        },
      },
    },
    "/users/verify-email": {
      post: {
        tags: ["Users"],
        summary: "Verify an email address with a token",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["token"],
                properties: { token: { type: "string" } },
              },
            },
          },
        },
        responses: {
          200: { description: "Email verified" },
          400: { description: "Invalid or expired token" },
        },
      },
    },
    "/users/forgot-password": {
      post: {
        tags: ["Users"],
        summary: "Request a password-reset email",
        description:
          "Always responds 200 (never reveals whether the email is registered).",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email"],
                properties: {
                  email: { type: "string", format: "email" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Reset link sent if the account exists" },
        },
      },
    },
    "/users/reset-password": {
      post: {
        tags: ["Users"],
        summary: "Set a new password with a reset token",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["token", "password"],
                properties: {
                  token: { type: "string" },
                  password: { type: "string", minLength: 8 },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Password reset (existing sessions revoked)" },
          400: { description: "Invalid or expired token" },
        },
      },
    },
    "/users/me": {
      get: {
        tags: ["Users"],
        summary: "Get your profile",
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "The authenticated user" },
          401: { description: "Not authenticated" },
        },
      },
      patch: {
        tags: ["Users"],
        summary: "Update your profile (name, phone)",
        security: [{ bearerAuth: [] }],
        requestBody: {
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  phone: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Updated user" },
          401: { description: "Not authenticated" },
        },
      },
    },
    "/users/{userID}": {
      delete: {
        tags: ["Users"],
        summary: "Delete your own account",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "userID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Deleted" },
          401: { description: "Not authenticated" },
          403: { description: "Not the account owner" },
          404: { description: "User not found" },
        },
      },
    },
    "/products": {
      get: {
        tags: ["Products"],
        summary: "List products (paginated, searchable, filterable)",
        parameters: [
          {
            name: "page",
            in: "query",
            schema: { type: "integer", default: 1 },
          },
          {
            name: "limit",
            in: "query",
            schema: { type: "integer", default: 20, maximum: 100 },
          },
          {
            name: "search",
            in: "query",
            description: "Case-insensitive match on product name",
            schema: { type: "string" },
          },
          {
            name: "category",
            in: "query",
            description: "Filter by category id",
            schema: { type: "string" },
          },
          {
            name: "brand",
            in: "query",
            description: "Filter by brand id",
            schema: { type: "string" },
          },
          { name: "minPrice", in: "query", schema: { type: "number" } },
          { name: "maxPrice", in: "query", schema: { type: "number" } },
          {
            name: "status",
            in: "query",
            description: "Defaults to active; use draft or all",
            schema: { type: "string", enum: ["active", "draft", "all"] },
          },
          {
            name: "sort",
            in: "query",
            schema: {
              type: "string",
              enum: ["newest", "oldest", "price_asc", "price_desc", "name"],
              default: "newest",
            },
          },
          {
            name: "lowStock",
            in: "query",
            description:
              "true → only products at/below their low-stock threshold",
            schema: { type: "boolean" },
          },
        ],
        responses: {
          200: { description: "Paginated list (each product includes stock)" },
        },
      },
      post: {
        tags: ["Products"],
        summary: "Create a product (admin only)",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                required: ["name", "price"],
                properties: {
                  name: { type: "string" },
                  price: { type: "number" },
                  description: { type: "string" },
                  category: { type: "string", description: "Category id" },
                  brand: { type: "string", description: "Brand id" },
                  tags: {
                    type: "string",
                    description: "Comma-separated tags",
                  },
                  status: { type: "string", enum: ["active", "draft"] },
                  stock: {
                    type: "integer",
                    minimum: 0,
                    description: "Initial available quantity",
                  },
                  lowStockThreshold: { type: "integer", minimum: 0 },
                  productImg: { type: "string", format: "binary" },
                },
              },
            },
          },
        },
        responses: {
          201: { description: "Created" },
          400: { description: "Validation error" },
          401: { description: "Not authenticated" },
          403: { description: "Not an admin" },
        },
      },
    },
    "/products/{productID}/stock": {
      patch: {
        tags: ["Products"],
        summary: "Set a product's available stock (admin only)",
        description:
          "Sets the absolute available quantity; reserved units (held by pending orders) are left untouched.",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "productID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["available"],
                properties: {
                  available: { type: "integer", minimum: 0 },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Updated stock" },
          400: { description: "Validation error" },
          401: { description: "Not authenticated" },
          403: { description: "Not an admin" },
          404: { description: "Not found" },
        },
      },
    },
    "/products/{productID}": {
      get: {
        tags: ["Products"],
        summary: "Get a product",
        parameters: [
          {
            name: "productID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Product" },
          404: { description: "Not found" },
        },
      },
      patch: {
        tags: ["Products"],
        summary: "Update a product (admin only)",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "productID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Updated" },
          401: { description: "Not authenticated" },
          403: { description: "Not an admin" },
          404: { description: "Not found" },
        },
      },
      delete: {
        tags: ["Products"],
        summary: "Delete a product (admin only)",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "productID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Deleted" },
          401: { description: "Not authenticated" },
          403: { description: "Not an admin" },
        },
      },
    },
    "/categories": {
      get: {
        tags: ["Categories"],
        summary: "List categories (paginated)",
        parameters: [
          {
            name: "page",
            in: "query",
            schema: { type: "integer", default: 1 },
          },
          {
            name: "limit",
            in: "query",
            schema: { type: "integer", default: 20, maximum: 100 },
          },
          {
            name: "parent",
            in: "query",
            description: "Filter by parent category id",
            schema: { type: "string" },
          },
        ],
        responses: { 200: { description: "Paginated list" } },
      },
      post: {
        tags: ["Categories"],
        summary: "Create a category (admin only)",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CategoryInput" },
            },
          },
        },
        responses: {
          201: { description: "Created" },
          400: { description: "Validation error" },
          401: { description: "Not authenticated" },
          403: { description: "Not an admin" },
          409: { description: "Category name already exists" },
        },
      },
    },
    "/categories/{categoryID}": {
      get: {
        tags: ["Categories"],
        summary: "Get a category",
        parameters: [
          {
            name: "categoryID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Category" },
          404: { description: "Not found" },
        },
      },
      patch: {
        tags: ["Categories"],
        summary: "Update a category (admin only)",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "categoryID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CategoryInput" },
            },
          },
        },
        responses: {
          200: { description: "Updated" },
          401: { description: "Not authenticated" },
          403: { description: "Not an admin" },
          404: { description: "Not found" },
        },
      },
      delete: {
        tags: ["Categories"],
        summary: "Delete a category (admin only)",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "categoryID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Deleted" },
          401: { description: "Not authenticated" },
          403: { description: "Not an admin" },
          404: { description: "Not found" },
          409: { description: "Has sub-categories" },
        },
      },
    },
    "/brands": {
      get: {
        tags: ["Brands"],
        summary: "List brands (paginated)",
        parameters: [
          {
            name: "page",
            in: "query",
            schema: { type: "integer", default: 1 },
          },
          {
            name: "limit",
            in: "query",
            schema: { type: "integer", default: 20, maximum: 100 },
          },
        ],
        responses: { 200: { description: "Paginated list" } },
      },
      post: {
        tags: ["Brands"],
        summary: "Create a brand (admin only)",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/BrandInput" },
            },
          },
        },
        responses: {
          201: { description: "Created" },
          400: { description: "Validation error" },
          401: { description: "Not authenticated" },
          403: { description: "Not an admin" },
          409: { description: "Brand name already exists" },
        },
      },
    },
    "/brands/{brandID}": {
      get: {
        tags: ["Brands"],
        summary: "Get a brand",
        parameters: [
          {
            name: "brandID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Brand" },
          404: { description: "Not found" },
        },
      },
      patch: {
        tags: ["Brands"],
        summary: "Update a brand (admin only)",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "brandID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/BrandInput" },
            },
          },
        },
        responses: {
          200: { description: "Updated" },
          401: { description: "Not authenticated" },
          403: { description: "Not an admin" },
          404: { description: "Not found" },
        },
      },
      delete: {
        tags: ["Brands"],
        summary: "Delete a brand (admin only)",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "brandID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Deleted" },
          401: { description: "Not authenticated" },
          403: { description: "Not an admin" },
          404: { description: "Not found" },
        },
      },
    },
    "/cart": {
      get: {
        tags: ["Cart"],
        summary: "Get your cart (priced, with subtotal)",
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "The caller's cart" },
          401: { description: "Not authenticated" },
        },
      },
      delete: {
        tags: ["Cart"],
        summary: "Empty your cart",
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "Cleared cart" },
          401: { description: "Not authenticated" },
        },
      },
    },
    "/cart/items": {
      post: {
        tags: ["Cart"],
        summary: "Add an item (quantity merges if already present)",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["productID"],
                properties: {
                  productID: { type: "string" },
                  quantity: { type: "integer", minimum: 1, default: 1 },
                },
              },
            },
          },
        },
        responses: {
          201: { description: "Updated cart" },
          400: { description: "Product not available / validation error" },
          401: { description: "Not authenticated" },
          404: { description: "Product not found" },
        },
      },
    },
    "/cart/items/{productID}": {
      patch: {
        tags: ["Cart"],
        summary: "Set the quantity of a cart item",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "productID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["quantity"],
                properties: {
                  quantity: { type: "integer", minimum: 1 },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Updated cart" },
          401: { description: "Not authenticated" },
          404: { description: "Item not in cart" },
        },
      },
      delete: {
        tags: ["Cart"],
        summary: "Remove a cart item",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "productID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Updated cart" },
          401: { description: "Not authenticated" },
        },
      },
    },
    "/cart/coupon": {
      post: {
        tags: ["Cart"],
        summary: "Apply a coupon code to your cart",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["code"],
                properties: { code: { type: "string" } },
              },
            },
          },
        },
        responses: {
          200: { description: "Cart with the discount applied" },
          400: { description: "Coupon not valid for this cart" },
          401: { description: "Not authenticated" },
          404: { description: "Unknown coupon code" },
        },
      },
      delete: {
        tags: ["Cart"],
        summary: "Remove the applied coupon",
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "Updated cart" },
          401: { description: "Not authenticated" },
        },
      },
    },
    "/coupons": {
      get: {
        tags: ["Coupons"],
        summary: "List coupons (admin only, paginated)",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "page",
            in: "query",
            schema: { type: "integer", default: 1 },
          },
          {
            name: "limit",
            in: "query",
            schema: { type: "integer", default: 20, maximum: 100 },
          },
        ],
        responses: {
          200: { description: "Paginated list" },
          401: { description: "Not authenticated" },
          403: { description: "Not an admin" },
        },
      },
      post: {
        tags: ["Coupons"],
        summary: "Create a coupon (admin only)",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CouponInput" },
            },
          },
        },
        responses: {
          201: { description: "Created" },
          400: { description: "Validation error" },
          401: { description: "Not authenticated" },
          403: { description: "Not an admin" },
          409: { description: "Code already exists" },
        },
      },
    },
    "/coupons/{couponID}": {
      get: {
        tags: ["Coupons"],
        summary: "Get a coupon (admin only)",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "couponID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Coupon" },
          403: { description: "Not an admin" },
          404: { description: "Not found" },
        },
      },
      patch: {
        tags: ["Coupons"],
        summary: "Update a coupon (admin only)",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "couponID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CouponInput" },
            },
          },
        },
        responses: {
          200: { description: "Updated" },
          403: { description: "Not an admin" },
          404: { description: "Not found" },
        },
      },
      delete: {
        tags: ["Coupons"],
        summary: "Delete a coupon (admin only)",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "couponID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Deleted" },
          403: { description: "Not an admin" },
          404: { description: "Not found" },
        },
      },
    },
    "/orders": {
      get: {
        tags: ["Orders"],
        summary: "List orders (your own; admins can pass ?scope=all)",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "page",
            in: "query",
            schema: { type: "integer", default: 1 },
          },
          {
            name: "limit",
            in: "query",
            schema: { type: "integer", default: 20, maximum: 100 },
          },
          {
            name: "scope",
            in: "query",
            description: "Admins only: 'all' lists every order",
            schema: { type: "string", enum: ["all"] },
          },
        ],
        responses: {
          200: { description: "Paginated list of orders" },
          401: { description: "Not authenticated" },
        },
      },
      post: {
        tags: ["Orders"],
        summary: "Checkout — create an order from your cart",
        description:
          "Snapshots current prices of the cart's items into a new pending order, reserves stock, then empties the cart. Takes no body.",
        security: [{ bearerAuth: [] }],
        responses: {
          201: { description: "Created order" },
          400: { description: "Cart is empty" },
          401: { description: "Not authenticated" },
          409: {
            description: "A cart product is unavailable or out of stock",
          },
        },
      },
    },
    "/orders/{orderID}": {
      get: {
        tags: ["Orders"],
        summary: "Get an order (owner or admin)",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "orderID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Order" },
          401: { description: "Not authenticated" },
          403: { description: "Not the order owner" },
          404: { description: "Not found" },
        },
      },
    },
    "/orders/{orderID}/status": {
      patch: {
        tags: ["Orders"],
        summary: "Update order status (admin only)",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "orderID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["status"],
                properties: {
                  status: {
                    type: "string",
                    enum: [
                      "paid",
                      "processing",
                      "shipped",
                      "delivered",
                      "cancelled",
                    ],
                  },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Updated order" },
          401: { description: "Not authenticated" },
          403: { description: "Not an admin" },
          404: { description: "Not found" },
          409: { description: "Order is in a terminal state" },
        },
      },
    },
    "/orders/{orderID}/cancel": {
      post: {
        tags: ["Orders"],
        summary: "Cancel your own pending order",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "orderID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Cancelled order" },
          401: { description: "Not authenticated" },
          403: { description: "Not the order owner" },
          404: { description: "Not found" },
          409: { description: "Order is not pending" },
        },
      },
    },
    "/payments": {
      post: {
        tags: ["Payments"],
        summary: "Create a payment intent for a pending order",
        description:
          "Returns a clientSecret (once) the client uses to complete payment with the gateway. Reuses an open intent if one already exists for the order.",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["orderID"],
                properties: { orderID: { type: "string" } },
              },
            },
          },
        },
        responses: {
          201: { description: "Payment intent created" },
          200: { description: "Existing open intent returned" },
          401: { description: "Not authenticated" },
          403: { description: "Not the order owner" },
          404: { description: "Order not found" },
          409: { description: "Order is not awaiting payment" },
        },
      },
    },
    "/payments/webhook": {
      post: {
        tags: ["Payments"],
        summary: "Gateway webhook (signature-verified, no auth)",
        description:
          "Called by the payment gateway. Requires an x-webhook-signature header matching the configured secret. On payment.succeeded the order becomes paid; on payment.failed it is cancelled and stock released. Idempotent.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["intentId", "type"],
                properties: {
                  intentId: { type: "string" },
                  type: {
                    type: "string",
                    enum: ["payment.succeeded", "payment.failed"],
                  },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Acknowledged" },
          400: { description: "Invalid signature or event type" },
          404: { description: "Unknown payment intent" },
        },
      },
    },
    "/payments/{paymentID}": {
      get: {
        tags: ["Payments"],
        summary: "Get a payment (owner or admin)",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "paymentID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Payment" },
          401: { description: "Not authenticated" },
          403: { description: "Not the payer" },
          404: { description: "Not found" },
        },
      },
    },
    "/payments/{paymentID}/refund": {
      post: {
        tags: ["Payments"],
        summary: "Refund a succeeded payment (admin only)",
        description:
          "Full or partial refund. A full refund marks the payment and order refunded and releases any stock the order still held.",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "paymentID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  amount: {
                    type: "number",
                    description: "Defaults to the full refundable balance",
                  },
                  reason: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Refunded payment" },
          400: { description: "Amount exceeds refundable balance" },
          401: { description: "Not authenticated" },
          403: { description: "Not an admin" },
          404: { description: "Not found" },
          409: { description: "Payment has not succeeded" },
        },
      },
    },
    "/products/{productID}/reviews": {
      get: {
        tags: ["Reviews"],
        summary: "List approved reviews for a product (paginated)",
        parameters: [
          {
            name: "productID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: { 200: { description: "Paginated list" } },
      },
      post: {
        tags: ["Reviews"],
        summary: "Review a product (one per user; flags verified purchase)",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "productID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["rating"],
                properties: {
                  rating: { type: "integer", minimum: 1, maximum: 5 },
                  body: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          201: { description: "Created" },
          400: { description: "Validation error" },
          401: { description: "Not authenticated" },
          404: { description: "Product not found" },
          409: { description: "Already reviewed by this user" },
        },
      },
    },
    "/reviews/{reviewID}": {
      patch: {
        tags: ["Reviews"],
        summary: "Update your own review",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "reviewID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Updated" },
          403: { description: "Not the author" },
          404: { description: "Not found" },
        },
      },
      delete: {
        tags: ["Reviews"],
        summary: "Delete a review (author or admin)",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "reviewID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Deleted" },
          403: { description: "Not authorized" },
          404: { description: "Not found" },
        },
      },
    },
    "/reviews/{reviewID}/status": {
      patch: {
        tags: ["Reviews"],
        summary: "Moderate a review (admin only)",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "reviewID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["status"],
                properties: {
                  status: { type: "string", enum: ["approved", "rejected"] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Updated" },
          403: { description: "Not an admin" },
          404: { description: "Not found" },
        },
      },
    },
    "/wishlist": {
      get: {
        tags: ["Wishlist"],
        summary: "Get your wishlist",
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "The caller's wishlist" },
          401: { description: "Not authenticated" },
        },
      },
    },
    "/wishlist/items": {
      post: {
        tags: ["Wishlist"],
        summary: "Add a product to your wishlist",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["productID"],
                properties: { productID: { type: "string" } },
              },
            },
          },
        },
        responses: {
          201: { description: "Updated wishlist" },
          401: { description: "Not authenticated" },
          404: { description: "Product not found" },
        },
      },
    },
    "/wishlist/items/{productID}": {
      delete: {
        tags: ["Wishlist"],
        summary: "Remove a product from your wishlist",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "productID",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Updated wishlist" },
          401: { description: "Not authenticated" },
        },
      },
    },
    "/admin/reports/sales": {
      get: {
        tags: ["Admin"],
        summary: "Sales report (admin only)",
        description: "Revenue and order counts; optional ?from and ?to dates.",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "from",
            in: "query",
            schema: { type: "string", format: "date-time" },
          },
          {
            name: "to",
            in: "query",
            schema: { type: "string", format: "date-time" },
          },
        ],
        responses: {
          200: { description: "Sales summary" },
          403: { description: "Not an admin" },
        },
      },
    },
    "/admin/reports/inventory": {
      get: {
        tags: ["Admin"],
        summary: "Inventory report (admin only)",
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "Inventory summary" },
          403: { description: "Not an admin" },
        },
      },
    },
    "/admin/reports/top-products": {
      get: {
        tags: ["Admin"],
        summary: "Best-selling products (admin only)",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "limit",
            in: "query",
            schema: { type: "integer", default: 5, maximum: 50 },
          },
        ],
        responses: {
          200: { description: "Top products by units sold" },
          403: { description: "Not an admin" },
        },
      },
    },
    "/admin/audit-logs": {
      get: {
        tags: ["Admin"],
        summary: "List admin action audit logs (admin only, paginated)",
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "Paginated audit log" },
          403: { description: "Not an admin" },
        },
      },
    },
  },
};

module.exports = openapi;
