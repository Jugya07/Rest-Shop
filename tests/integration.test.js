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

// Signup only ever creates customers, so promote in the DB before logging in
// to get a token that carries the admin role.
async function registerAdmin(email, password = "password1") {
  await request(app).post("/users/signup").send({ email, password });
  await mongoose.connection
    .collection("users")
    .updateOne({ email }, { $set: { role: "admin" } });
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
    expect(res.body.msg.role).toBe("customer");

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

describe("integration: role-based access", () => {
  it("lets an admin create a product but forbids a customer", async () => {
    const adminToken = await registerAdmin("admin@example.com");
    const customerToken = await register("shopper@example.com");

    const allowed = await request(app)
      .post("/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .field("name", "Admin Item")
      .field("price", "10");
    expect(allowed.status).toBe(201);

    const forbidden = await request(app)
      .post("/products")
      .set("Authorization", `Bearer ${customerToken}`)
      .field("name", "Nope")
      .field("price", "10");
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.msg).toBe("Not authorized");
  });
});

describe("integration: catalog (categories and brands)", () => {
  it("creates categories/brands and attaches them to products", async () => {
    const adminToken = await registerAdmin("catalog@example.com");

    const category = await request(app)
      .post("/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Electronics", description: "Gadgets" });
    expect(category.status).toBe(201);
    expect(category.body.msg.slug).toBe("electronics");
    const categoryId = category.body.msg._id;

    const brand = await request(app)
      .post("/brands")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Acme" });
    expect(brand.status).toBe(201);
    expect(brand.body.msg.slug).toBe("acme");
    const brandId = brand.body.msg._id;

    const product = await request(app)
      .post("/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .field("name", "Phone")
      .field("price", "500")
      .field("category", categoryId)
      .field("brand", brandId);
    expect(product.status).toBe(201);

    const productId = product.body.msg.product._id;
    const fetched = await request(app).get(`/products/${productId}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.msg.category.name).toBe("Electronics");
    expect(fetched.body.msg.brand.name).toBe("Acme");
    expect(fetched.body.msg.slug).toBe("phone");
  });

  it("rejects a product that references a non-existent category", async () => {
    const adminToken = await registerAdmin("catalog2@example.com");
    const res = await request(app)
      .post("/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .field("name", "Orphan")
      .field("price", "5")
      .field("category", "64b7f0f0f0f0f0f0f0f0f0f0");
    expect(res.status).toBe(400);
    expect(res.body.msg).toBe("Category does not exist");
  });

  it("requires admin auth to create a category", async () => {
    const customerToken = await register("cust@example.com");
    const noAuth = await request(app).post("/categories").send({ name: "X" });
    expect(noAuth.status).toBe(401);

    const asCustomer = await request(app)
      .post("/categories")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ name: "X" });
    expect(asCustomer.status).toBe(403);
  });
});

describe("integration: products", () => {
  it("creates, lists (paginated), and fetches a product", async () => {
    const token = await registerAdmin("seller@example.com");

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

  it("searches, filters by price, and hides draft products", async () => {
    const token = await registerAdmin("merch@example.com");

    const make = (name, price, status = "active") =>
      request(app)
        .post("/products")
        .set("Authorization", `Bearer ${token}`)
        .field("name", name)
        .field("price", String(price))
        .field("status", status);

    await make("Red Shoes", 50);
    await make("Blue Shoes", 150);
    await make("Green Hat", 20);
    await make("Secret Item", 999, "draft");

    const search = await request(app).get("/products?search=shoes");
    expect(search.body.msg.total).toBe(2);

    const priced = await request(app).get("/products?minPrice=40&maxPrice=100");
    expect(priced.body.msg.total).toBe(1);
    expect(priced.body.msg.products[0].name).toBe("Red Shoes");

    // Drafts are hidden from the default listing.
    const activeOnly = await request(app).get("/products");
    expect(activeOnly.body.msg.total).toBe(3);

    const withDrafts = await request(app).get("/products?status=all");
    expect(withDrafts.body.msg.total).toBe(4);

    const sorted = await request(app).get("/products?sort=price_asc");
    const prices = sorted.body.msg.products.map((p) => p.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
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
  async function createProduct(adminToken) {
    const res = await request(app)
      .post("/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .field("name", "Widget")
      .field("price", "9.99");
    return res.body.msg.product._id;
  }

  it("places an order tied to the authenticated user", async () => {
    const adminToken = await registerAdmin("owneradmin@example.com");
    const customerToken = await register("owner@example.com");
    const productId = await createProduct(adminToken);

    const res = await request(app)
      .post("/orders")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productID: productId, quantity: 2 });
    expect(res.status).toBe(201);
    expect(res.body.msg.createdOrder.user).toBeDefined();
    expect(res.body.msg.createdOrder.quantity).toBe(2);
  });

  it("prevents a different user from reading or deleting the order", async () => {
    const adminToken = await registerAdmin("owneradmin2@example.com");
    const ownerToken = await register("owner2@example.com");
    const intruderToken = await register("intruder@example.com");
    const productId = await createProduct(adminToken);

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
