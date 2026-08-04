const request = require("supertest");
const app = require("../app");

/**
 * Smoke tests: boot the app in-process (no DB connection) and hit the routes
 * that can be exercised without the database. These guard the wiring that the
 * Phase 0 blockers broke — module resolution, handler signatures, and the
 * auth middleware chain — so a broken require or missing `next` fails CI
 * instead of production.
 */
describe("smoke: app boots and routes are wired", () => {
  it("GET / returns the welcome payload", async () => {
    const res = await request(app).get("/");
    expect(res.status).toBe(200);
    expect(res.body.msg).toBe("Welcome to the API");
  });

  it("GET /orders is protected — rejects when no token is supplied", async () => {
    const res = await request(app).get("/orders");
    expect(res.status).toBe(400);
    expect(res.body.msg).toBe("Auth Failed");
  });

  it("DELETE /users/:id is protected — rejects when no token is supplied", async () => {
    const res = await request(app).delete(
      "/users/64b7f0f0f0f0f0f0f0f0f0f0"
    );
    expect(res.status).toBe(400);
    expect(res.body.msg).toBe("Auth Failed");
  });

  it("POST /users/signup rejects an empty body with 400", async () => {
    const res = await request(app).post("/users/signup").send({});
    expect(res.status).toBe(400);
    expect(res.body.msg).toBe("Invalid Fields");
  });

  it("unknown routes return 404", async () => {
    const res = await request(app).get("/does-not-exist");
    expect(res.status).toBe(404);
  });
});
