const Config = require("../config");

// Hand-written OpenAPI 3 description of the API, served as JSON at
// /openapi.json and rendered by Swagger UI at /docs.
const openapi = {
  openapi: "3.0.3",
  info: {
    title: "Rest-Shop API",
    version: "1.0.0",
    description:
      "REST API for products, orders, and users. Most write endpoints require a Bearer JWT obtained from POST /users/login.",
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
          200: { description: "Returns { token }" },
          400: { description: "Validation error" },
          401: { description: "Invalid credentials" },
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
        summary: "List products (paginated)",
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
        tags: ["Products"],
        summary: "Create a product",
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
        summary: "Update a product",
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
          404: { description: "Not found" },
        },
      },
      delete: {
        tags: ["Products"],
        summary: "Delete a product",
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
        },
      },
    },
    "/orders": {
      get: {
        tags: ["Orders"],
        summary: "List your orders (paginated)",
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
          200: { description: "Paginated list of the caller's orders" },
          401: { description: "Not authenticated" },
        },
      },
      post: {
        tags: ["Orders"],
        summary: "Place an order",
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
          201: { description: "Created" },
          400: { description: "Validation error" },
          401: { description: "Not authenticated" },
          404: { description: "Product not found" },
        },
      },
    },
    "/orders/{orderID}": {
      get: {
        tags: ["Orders"],
        summary: "Get one of your orders",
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
      delete: {
        tags: ["Orders"],
        summary: "Delete one of your orders",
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
          200: { description: "Deleted" },
          401: { description: "Not authenticated" },
          403: { description: "Not the order owner" },
          404: { description: "Not found" },
        },
      },
    },
  },
};

module.exports = openapi;
