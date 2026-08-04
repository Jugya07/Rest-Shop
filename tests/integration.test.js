// Raise the rate limits before the app (and its config) load, so the many
// requests these tests make aren't throttled.
process.env.RATE_LIMIT_MAX = "100000";
process.env.AUTH_RATE_LIMIT_MAX = "100000";

const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const app = require("../app");

jest.setTimeout(120000);

let mongod;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

afterEach(async () => {
  const { collections } = mongoose.connection;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
});

async function register(email, password = "password1") {
  await request(app).post("/users/signup").send({ email, password });
  const res = await request(app).post("/users/login").send({ email, password });
  return res.body.msg.token;
}

describe("integration: users", () => {
  it("persists a signup and never returns the password", async () => {
    const res = await request(app)
      .post("/users/signup")
      .send({ email: "a@example.com", password: "password1" });
    expect(res.status).toBe(201);
    expect(res.body.msg.email).toBe("a@example.com");
    expect(res.body.msg.password).toBeUndefined();

    const stored = await mongoose.connection
      .collection("users")
      .findOne({ email: "a@example.com" });
    expect(stored).not.toBeNull();
    expect(stored.password).not.toBe("password1"); // hashed
  });

  it("logs in with valid credentials and rejects bad ones", async () => {
    await request(app)
      .post("/users/signup")
      .send({ email: "b@example.com", password: "password1" });

    const ok = await request(app)
      .post("/users/login")
      .send({ email: "b@example.com", password: "password1" });
    expect(ok.status).toBe(200);
    expect(typeof ok.body.msg.token).toBe("string");

    const bad = await request(app)
      .post("/users/login")
      .send({ email: "b@example.com", password: "wrongpass" });
    expect(bad.status).toBe(401);
    expect(bad.body.msg).toBe("Invalid credentials");
  });
});

describe("integration: products", () => {
  it("creates, lists (paginated), and fetches a product", async () => {
    const token = await register("seller@example.com");

    for (let i = 1; i <= 3; i++) {
      const res = await request(app)
        .post("/products")
        .set("Authorization", `Bearer ${token}`)
        .field("name", `Item ${i}`)
        .field("price", String(i));
      expect(res.status).toBe(201);
    }

    const page1 = await request(app).get("/products?limit=2&page=1");
    expect(page1.status).toBe(200);
    expect(page1.body.msg.total).toBe(3);
    expect(page1.body.msg.count).toBe(2);
    expect(page1.body.msg.page).toBe(1);

    const id = page1.body.msg.products[0].id;
    const one = await request(app).get(`/products/${id}`);
    expect(one.status).toBe(200);
    expect(one.body.msg).toHaveProperty("createdAt");
  });

  it("requires auth to create a product", async () => {
    const res = await request(app)
      .post("/products")
      .field("name", "NoAuth")
      .field("price", "5");
    expect(res.status).toBe(401);
  });
});

describe("integration: orders and ownership", () => {
  async function createProduct(token) {
    const res = await request(app)
      .post("/products")
      .set("Authorization", `Bearer ${token}`)
      .field("name", "Widget")
      .field("price", "9.99");
    return res.body.msg.product._id;
  }

  it("places an order tied to the authenticated user", async () => {
    const token = await register("owner@example.com");
    const productId = await createProduct(token);

    const res = await request(app)
      .post("/orders")
      .set("Authorization", `Bearer ${token}`)
      .send({ productID: productId, quantity: 2 });
    expect(res.status).toBe(201);
    expect(res.body.msg.createdOrder.user).toBeDefined();
    expect(res.body.msg.createdOrder.quantity).toBe(2);
  });

  it("prevents a different user from reading or deleting the order", async () => {
    const ownerToken = await register("owner2@example.com");
    const intruderToken = await register("intruder@example.com");
    const productId = await createProduct(ownerToken);

    const created = await request(app)
      .post("/orders")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ productID: productId });
    const orderId = created.body.msg.createdOrder._id;

    const read = await request(app)
      .get(`/orders/${orderId}`)
      .set("Authorization", `Bearer ${intruderToken}`);
    expect(read.status).toBe(403);

    const del = await request(app)
      .delete(`/orders/${orderId}`)
      .set("Authorization", `Bearer ${intruderToken}`);
    expect(del.status).toBe(403);

    // Intruder's own order list is empty
    const list = await request(app)
      .get("/orders")
      .set("Authorization", `Bearer ${intruderToken}`);
    expect(list.body.msg.total).toBe(0);

    // Owner can delete their own order
    const ownerDel = await request(app)
      .delete(`/orders/${orderId}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(ownerDel.status).toBe(200);
  });
});
