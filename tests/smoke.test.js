const request = require("supertest");
const app = require("../app");

/**
 * Smoke tests: boot the app in-process (no DB connection) and hit the routes
 * that can be exercised without the database — routing, the auth middleware
 * chain, and request validation. These guard the wiring so a broken require,
 * a missing guard, or a validation regression fails CI instead of production.
 */
describe("smoke: app boots and routes are wired", () => {
  it("GET / returns the welcome payload", async () => {
    const res = await request(app).get("/");
    expect(res.status).toBe(200);
    expect(res.body.msg).toBe("Welcome to the API");
  });

  it("responses carry rate-limit headers", async () => {
    const res = await request(app).get("/");
    expect(res.headers["ratelimit-policy"]).toBeDefined();
  });

  it("GET /orders is protected — 401 when no token is supplied", async () => {
    const res = await request(app).get("/orders");
    expect(res.status).toBe(401);
    expect(res.body.msg).toBe("Auth Failed");
  });

  it("DELETE /users/:id is protected — 401 when no token is supplied", async () => {
    const res = await request(app).delete("/users/64b7f0f0f0f0f0f0f0f0f0f0");
    expect(res.status).toBe(401);
    expect(res.body.msg).toBe("Auth Failed");
  });

  it("POST /categories is protected — 401 when no token is supplied", async () => {
    const res = await request(app).post("/categories").send({ name: "X" });
    expect(res.status).toBe(401);
    expect(res.body.msg).toBe("Auth Failed");
  });

  it("GET /cart is protected — 401 when no token is supplied", async () => {
    const res = await request(app).get("/cart");
    expect(res.status).toBe(401);
    expect(res.body.msg).toBe("Auth Failed");
  });

  it("POST /payments is protected — 401 when no token is supplied", async () => {
    const res = await request(app).post("/payments").send({});
    expect(res.status).toBe(401);
    expect(res.body.msg).toBe("Auth Failed");
  });

  it("POST /payments/webhook with a bad signature → 400", async () => {
    const res = await request(app)
      .post("/payments/webhook")
      .set("x-webhook-signature", "nope")
      .send({ intentId: "pi_x", type: "payment.succeeded" });
    expect(res.status).toBe(400);
  });

  it("unknown routes return 404", async () => {
    const res = await request(app).get("/does-not-exist");
    expect(res.status).toBe(404);
  });
});

describe("smoke: request validation", () => {
  it("rejects signup with an empty body", async () => {
    const res = await request(app).post("/users/signup").send({});
    expect(res.status).toBe(400);
    expect(typeof res.body.msg).toBe("string");
    expect(res.body.msg.length).toBeGreaterThan(0);
  });

  it("rejects signup with an invalid email and short password", async () => {
    const res = await request(app)
      .post("/users/signup")
      .send({ email: "not-an-email", password: "123" });
    expect(res.status).toBe(400);
    expect(res.body.msg).toMatch(/email/i);
  });

  it("rejects login with a missing password", async () => {
    const res = await request(app)
      .post("/users/login")
      .send({ email: "user@example.com" });
    expect(res.status).toBe(400);
  });

  it("rejects a refresh with a missing token", async () => {
    const res = await request(app).post("/users/refresh").send({});
    expect(res.status).toBe(400);
  });

  it("GET /users/me is protected — 401 when no token is supplied", async () => {
    const res = await request(app).get("/users/me");
    expect(res.status).toBe(401);
    expect(res.body.msg).toBe("Auth Failed");
  });

  it("GET /wishlist is protected — 401 when no token is supplied", async () => {
    const res = await request(app).get("/wishlist");
    expect(res.status).toBe(401);
    expect(res.body.msg).toBe("Auth Failed");
  });

  it("GET /admin/reports/sales is protected — 401 when no token is supplied", async () => {
    const res = await request(app).get("/admin/reports/sales");
    expect(res.status).toBe(401);
    expect(res.body.msg).toBe("Auth Failed");
  });

  it("error responses carry a matching status field and message", async () => {
    const res = await request(app).post("/users/signup").send({});
    expect(res.body.status).toBe(400);
    expect(res.body).toHaveProperty("msg");
  });
});

describe("smoke: API docs", () => {
  it("serves the OpenAPI spec as JSON", async () => {
    const res = await request(app).get("/openapi.json");
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe("3.0.3");
    expect(res.body.info.title).toBe("Rest-Shop API");
  });

  it("serves Swagger UI at /docs", async () => {
    const res = await request(app).get("/docs/");
    expect(res.status).toBe(200);
    expect(res.text).toMatch(/swagger-ui/i);
  });
});
