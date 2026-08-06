// Raise the rate limits before the app (and its config) load, so the many
// requests these tests make aren't throttled.
process.env.RATE_LIMIT_MAX = "100000";
process.env.AUTH_RATE_LIMIT_MAX = "100000";

const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const app = require("../app");
// Config is a plain mutable object; the tax/shipping suite tweaks it at runtime.
const Config = require("../api/config");
// Mock email outbox — account flows deliver tokens through it.
const Notifications = require("../api/services/notifications");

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

async function createProduct(
  adminToken,
  name = "Widget",
  price = "9.99",
  stock = 100
) {
  const res = await request(app)
    .post("/products")
    .set("Authorization", `Bearer ${adminToken}`)
    .field("name", name)
    .field("price", price)
    .field("stock", String(stock));
  return res.body.msg.product._id;
}

describe("integration: cart", () => {
  it("adds items, merges quantities, and computes a subtotal", async () => {
    const adminToken = await registerAdmin("cartadmin@example.com");
    const customerToken = await register("cartuser@example.com");
    const a = await createProduct(adminToken, "Mug", "5");
    const b = await createProduct(adminToken, "Plate", "10");

    await request(app)
      .post("/cart/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productID: a, quantity: 2 });
    // Adding the same product again merges into the existing line.
    await request(app)
      .post("/cart/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productID: a, quantity: 1 });
    await request(app)
      .post("/cart/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productID: b, quantity: 1 });

    const cart = await request(app)
      .get("/cart")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(cart.status).toBe(200);
    expect(cart.body.msg.count).toBe(2);
    // (5 * 3) + (10 * 1) = 25
    expect(cart.body.msg.totals.subtotal).toBe(25);
    expect(cart.body.msg.totals.grandTotal).toBe(25);

    // Update and remove.
    const updated = await request(app)
      .patch(`/cart/items/${a}`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ quantity: 1 });
    expect(updated.body.msg.totals.subtotal).toBe(15);

    const removed = await request(app)
      .delete(`/cart/items/${b}`)
      .set("Authorization", `Bearer ${customerToken}`);
    expect(removed.body.msg.count).toBe(1);
    expect(removed.body.msg.totals.subtotal).toBe(5);
  });

  it("rejects adding a non-existent product", async () => {
    const customerToken = await register("cartuser2@example.com");
    const res = await request(app)
      .post("/cart/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productID: "64b7f0f0f0f0f0f0f0f0f0f0", quantity: 1 });
    expect(res.status).toBe(404);
  });
});

describe("integration: checkout and order lifecycle", () => {
  async function cartCheckout(customerToken, productId, quantity = 1) {
    await request(app)
      .post("/cart/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productID: productId, quantity });
    return request(app)
      .post("/orders")
      .set("Authorization", `Bearer ${customerToken}`);
  }

  it("checks out the cart into a multi-line order and empties the cart", async () => {
    const adminToken = await registerAdmin("coadmin@example.com");
    const customerToken = await register("cocust@example.com");
    const productId = await createProduct(adminToken, "Widget", "9.99");

    const res = await cartCheckout(customerToken, productId, 2);
    expect(res.status).toBe(201);
    const order = res.body.msg.createdOrder;
    expect(order.user).toBeDefined();
    expect(order.status).toBe("pending");
    expect(order.items).toHaveLength(1);
    expect(order.items[0].quantity).toBe(2);
    expect(order.items[0].unitPrice).toBe(9.99);
    expect(order.items[0].lineTotal).toBe(19.98);
    expect(order.totals.grandTotal).toBe(19.98);

    // Cart is emptied after checkout.
    const cart = await request(app)
      .get("/cart")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(cart.body.msg.count).toBe(0);
  });

  it("rejects checkout with an empty cart", async () => {
    const customerToken = await register("emptycart@example.com");
    const res = await request(app)
      .post("/orders")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(res.status).toBe(400);
    expect(res.body.msg).toBe("Cart is empty");
  });

  it("lets an admin advance status and blocks changes to a delivered order", async () => {
    const adminToken = await registerAdmin("statusadmin@example.com");
    const customerToken = await register("statuscust@example.com");
    const productId = await createProduct(adminToken);
    const created = await cartCheckout(customerToken, productId);
    const orderId = created.body.msg.createdOrder._id;

    const paid = await request(app)
      .patch(`/orders/${orderId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "delivered" });
    expect(paid.status).toBe(200);
    expect(paid.body.msg.order.status).toBe("delivered");
    expect(paid.body.msg.order.statusHistory.length).toBeGreaterThanOrEqual(2);

    // Terminal orders can't transition further.
    const again = await request(app)
      .patch(`/orders/${orderId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "shipped" });
    expect(again.status).toBe(409);

    // Customers can't update status.
    const forbidden = await request(app)
      .patch(`/orders/${orderId}/status`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ status: "shipped" });
    expect(forbidden.status).toBe(403);
  });

  it("lets the owner cancel a pending order but blocks non-owners", async () => {
    const adminToken = await registerAdmin("canceladmin@example.com");
    const ownerToken = await register("cancelowner@example.com");
    const intruderToken = await register("cancelintruder@example.com");
    const productId = await createProduct(adminToken);
    const created = await cartCheckout(ownerToken, productId);
    const orderId = created.body.msg.createdOrder._id;

    // A different user can neither read nor cancel the order.
    const read = await request(app)
      .get(`/orders/${orderId}`)
      .set("Authorization", `Bearer ${intruderToken}`);
    expect(read.status).toBe(403);

    const intruderCancel = await request(app)
      .post(`/orders/${orderId}/cancel`)
      .set("Authorization", `Bearer ${intruderToken}`);
    expect(intruderCancel.status).toBe(403);

    const cancel = await request(app)
      .post(`/orders/${orderId}/cancel`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(cancel.status).toBe(200);
    expect(cancel.body.msg.order.status).toBe("cancelled");

    // Can't cancel again once it's no longer pending.
    const twice = await request(app)
      .post(`/orders/${orderId}/cancel`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(twice.status).toBe(409);
  });

  it("scopes order listing to the caller, with admin ?scope=all", async () => {
    const adminToken = await registerAdmin("listadmin@example.com");
    const customerToken = await register("listcust@example.com");
    const productId = await createProduct(adminToken);
    await cartCheckout(customerToken, productId);

    const mine = await request(app)
      .get("/orders")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(mine.body.msg.total).toBe(1);

    // Admin's own list doesn't include the customer's order...
    const adminOwn = await request(app)
      .get("/orders")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(adminOwn.body.msg.total).toBe(0);

    // ...but ?scope=all does.
    const adminAll = await request(app)
      .get("/orders?scope=all")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(adminAll.body.msg.total).toBe(1);
  });
});

describe("integration: inventory", () => {
  async function stockOf(productId) {
    const res = await request(app).get(`/products/${productId}`);
    return res.body.msg.stock;
  }

  async function addAndCheckout(token, productId, quantity = 1) {
    await request(app)
      .post("/cart/items")
      .set("Authorization", `Bearer ${token}`)
      .send({ productID: productId, quantity });
    return request(app).post("/orders").set("Authorization", `Bearer ${token}`);
  }

  it("stores initial stock and exposes it on the product", async () => {
    const adminToken = await registerAdmin("invadmin@example.com");
    const productId = await createProduct(adminToken, "Boxed", "5", 7);
    const stock = await stockOf(productId);
    expect(stock.available).toBe(7);
    expect(stock.reserved).toBe(0);
  });

  it("reserves stock at checkout and releases it on cancel", async () => {
    const adminToken = await registerAdmin("invadmin2@example.com");
    const customerToken = await register("invcust@example.com");
    const productId = await createProduct(adminToken, "Reserved", "5", 10);

    const order = await addAndCheckout(customerToken, productId, 3);
    expect(order.status).toBe(201);

    let stock = await stockOf(productId);
    expect(stock.available).toBe(7);
    expect(stock.reserved).toBe(3);

    // Cancelling returns the reserved units to available.
    const orderId = order.body.msg.createdOrder._id;
    const cancel = await request(app)
      .post(`/orders/${orderId}/cancel`)
      .set("Authorization", `Bearer ${customerToken}`);
    expect(cancel.status).toBe(200);

    stock = await stockOf(productId);
    expect(stock.available).toBe(10);
    expect(stock.reserved).toBe(0);
  });

  it("consumes reserved stock when an order is delivered", async () => {
    const adminToken = await registerAdmin("invadmin3@example.com");
    const customerToken = await register("invcust3@example.com");
    const productId = await createProduct(adminToken, "Shipped", "5", 4);

    const order = await addAndCheckout(customerToken, productId, 1);
    const orderId = order.body.msg.createdOrder._id;

    await request(app)
      .patch(`/orders/${orderId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "delivered" });

    const stock = await stockOf(productId);
    // Reserved is settled; available stays down (goods left inventory).
    expect(stock.available).toBe(3);
    expect(stock.reserved).toBe(0);
  });

  it("prevents overselling the last unit across two checkouts", async () => {
    const adminToken = await registerAdmin("invadmin4@example.com");
    const a = await register("racea@example.com");
    const b = await register("raceb@example.com");
    const productId = await createProduct(adminToken, "LastOne", "5", 1);

    // Both add to their carts while one unit is still available...
    await request(app)
      .post("/cart/items")
      .set("Authorization", `Bearer ${a}`)
      .send({ productID: productId, quantity: 1 });
    await request(app)
      .post("/cart/items")
      .set("Authorization", `Bearer ${b}`)
      .send({ productID: productId, quantity: 1 });

    const first = await request(app)
      .post("/orders")
      .set("Authorization", `Bearer ${a}`);
    expect(first.status).toBe(201);

    // ...but only one checkout can win.
    const second = await request(app)
      .post("/orders")
      .set("Authorization", `Bearer ${b}`);
    expect(second.status).toBe(409);
    expect(second.body.msg).toMatch(/insufficient stock/i);

    const stock = await stockOf(productId);
    expect(stock.available).toBe(0);
    expect(stock.reserved).toBe(1);
  });

  it("rejects adding an out-of-stock product to the cart", async () => {
    const adminToken = await registerAdmin("invadmin5@example.com");
    const customerToken = await register("invcust5@example.com");
    const productId = await createProduct(adminToken, "Empty", "5", 0);

    const res = await request(app)
      .post("/cart/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productID: productId, quantity: 1 });
    expect(res.status).toBe(409);
    expect(res.body.msg).toBe("Product is out of stock");
  });

  it("lets an admin restock without disturbing reserved units", async () => {
    const adminToken = await registerAdmin("invadmin6@example.com");
    const customerToken = await register("invcust6@example.com");
    const productId = await createProduct(adminToken, "Restock", "5", 2);

    await addAndCheckout(customerToken, productId, 2); // reserves 2, available 0

    const restock = await request(app)
      .patch(`/products/${productId}/stock`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ available: 50 });
    expect(restock.status).toBe(200);
    expect(restock.body.msg.stock.available).toBe(50);
    expect(restock.body.msg.stock.reserved).toBe(2);

    // Non-admins can't restock.
    const forbidden = await request(app)
      .patch(`/products/${productId}/stock`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ available: 5 });
    expect(forbidden.status).toBe(403);
  });

  it("filters products at or below their low-stock threshold", async () => {
    const adminToken = await registerAdmin("invadmin7@example.com");
    // threshold 5, available 3 -> low; available 100 -> not low
    const low = await request(app)
      .post("/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .field("name", "LowItem")
      .field("price", "5")
      .field("stock", "3")
      .field("lowStockThreshold", "5");
    expect(low.status).toBe(201);
    await createProduct(adminToken, "PlentyItem", "5", 100);

    const res = await request(app).get("/products?lowStock=true");
    expect(res.body.msg.total).toBe(1);
    expect(res.body.msg.products[0].name).toBe("LowItem");
  });
});

describe("integration: payments and refunds", () => {
  const WEBHOOK_SECRET = "whsec_test";

  // Check out a fresh order and return its id (product has ample stock).
  async function pendingOrder(adminToken, customerToken, price = "20") {
    const productId = await createProduct(adminToken, "Payable", price, 50);
    await request(app)
      .post("/cart/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productID: productId, quantity: 1 });
    const checkout = await request(app)
      .post("/orders")
      .set("Authorization", `Bearer ${customerToken}`);
    return { orderId: checkout.body.msg.createdOrder._id, productId };
  }

  async function createIntent(customerToken, orderId) {
    return request(app)
      .post("/payments")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ orderID: orderId });
  }

  function sendWebhook(intentId, type, signature = WEBHOOK_SECRET) {
    return request(app)
      .post("/payments/webhook")
      .set("x-webhook-signature", signature)
      .send({ intentId, type });
  }

  it("creates a payment intent for a pending order", async () => {
    const adminToken = await registerAdmin("payadmin@example.com");
    const customerToken = await register("paycust@example.com");
    const { orderId } = await pendingOrder(adminToken, customerToken, "20");

    const res = await createIntent(customerToken, orderId);
    expect(res.status).toBe(201);
    expect(res.body.msg.clientSecret).toEqual(expect.any(String));
    expect(res.body.msg.payment.status).toBe("requires_payment");
    expect(res.body.msg.payment.amount).toBe(20);
    // The client secret is not persisted in serialized payments.
    expect(res.body.msg.payment.clientSecret).toBeUndefined();
  });

  it("reuses an open intent instead of creating duplicates", async () => {
    const adminToken = await registerAdmin("payadmin2@example.com");
    const customerToken = await register("paycust2@example.com");
    const { orderId } = await pendingOrder(adminToken, customerToken);

    const first = await createIntent(customerToken, orderId);
    const second = await createIntent(customerToken, orderId);
    expect(second.body.msg.payment._id).toBe(first.body.msg.payment._id);
  });

  it("marks the order paid on a succeeded webhook and is idempotent", async () => {
    const adminToken = await registerAdmin("payadmin3@example.com");
    const customerToken = await register("paycust3@example.com");
    const { orderId } = await pendingOrder(adminToken, customerToken);
    const intent = await createIntent(customerToken, orderId);
    const intentId = intent.body.msg.payment.intentId;

    const hook = await sendWebhook(intentId, "payment.succeeded");
    expect(hook.status).toBe(200);

    const order = await request(app)
      .get(`/orders/${orderId}`)
      .set("Authorization", `Bearer ${customerToken}`);
    expect(order.body.msg.order.status).toBe("paid");

    // A replayed event changes nothing and still acks.
    const replay = await sendWebhook(intentId, "payment.succeeded");
    expect(replay.status).toBe(200);

    const payment = await request(app)
      .get(`/payments/${intent.body.msg.payment._id}`)
      .set("Authorization", `Bearer ${customerToken}`);
    expect(payment.body.msg.payment.status).toBe("succeeded");
  });

  it("rejects a webhook with a bad signature", async () => {
    const adminToken = await registerAdmin("payadmin4@example.com");
    const customerToken = await register("paycust4@example.com");
    const { orderId } = await pendingOrder(adminToken, customerToken);
    const intent = await createIntent(customerToken, orderId);

    const bad = await sendWebhook(
      intent.body.msg.payment.intentId,
      "payment.succeeded",
      "wrong-secret"
    );
    expect(bad.status).toBe(400);
  });

  it("cancels the order and releases stock on a failed webhook", async () => {
    const adminToken = await registerAdmin("payadmin5@example.com");
    const customerToken = await register("paycust5@example.com");
    const { orderId, productId } = await pendingOrder(
      adminToken,
      customerToken
    );
    const intent = await createIntent(customerToken, orderId);

    // Stock was reserved at checkout.
    let product = await request(app).get(`/products/${productId}`);
    expect(product.body.msg.stock.reserved).toBe(1);

    await sendWebhook(intent.body.msg.payment.intentId, "payment.failed");

    const order = await request(app)
      .get(`/orders/${orderId}`)
      .set("Authorization", `Bearer ${customerToken}`);
    expect(order.body.msg.order.status).toBe("cancelled");

    product = await request(app).get(`/products/${productId}`);
    expect(product.body.msg.stock.reserved).toBe(0);
    expect(product.body.msg.stock.available).toBe(50);
  });

  it("can't create an intent for a non-pending order", async () => {
    const adminToken = await registerAdmin("payadmin6@example.com");
    const customerToken = await register("paycust6@example.com");
    const { orderId } = await pendingOrder(adminToken, customerToken);
    const intent = await createIntent(customerToken, orderId);
    await sendWebhook(intent.body.msg.payment.intentId, "payment.succeeded");

    const again = await createIntent(customerToken, orderId);
    expect(again.status).toBe(409);
  });

  it("refunds a succeeded payment (admin), refunding the order and stock", async () => {
    const adminToken = await registerAdmin("payadmin7@example.com");
    const customerToken = await register("paycust7@example.com");
    const { orderId, productId } = await pendingOrder(
      adminToken,
      customerToken,
      "30"
    );
    const intent = await createIntent(customerToken, orderId);
    const paymentId = intent.body.msg.payment._id;
    await sendWebhook(intent.body.msg.payment.intentId, "payment.succeeded");

    // Customers can't refund.
    const forbidden = await request(app)
      .post(`/payments/${paymentId}/refund`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({});
    expect(forbidden.status).toBe(403);

    const refund = await request(app)
      .post(`/payments/${paymentId}/refund`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "customer request" });
    expect(refund.status).toBe(200);
    expect(refund.body.msg.payment.status).toBe("refunded");

    const order = await request(app)
      .get(`/orders/${orderId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(order.body.msg.order.status).toBe("refunded");

    const product = await request(app).get(`/products/${productId}`);
    expect(product.body.msg.stock.reserved).toBe(0);
    expect(product.body.msg.stock.available).toBe(50);
  });

  it("won't refund a payment that hasn't succeeded", async () => {
    const adminToken = await registerAdmin("payadmin8@example.com");
    const customerToken = await register("paycust8@example.com");
    const { orderId } = await pendingOrder(adminToken, customerToken);
    const intent = await createIntent(customerToken, orderId);

    const refund = await request(app)
      .post(`/payments/${intent.body.msg.payment._id}/refund`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({});
    expect(refund.status).toBe(409);
  });
});

describe("integration: coupons and discounts", () => {
  async function createCoupon(adminToken, body) {
    return request(app)
      .post("/coupons")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(body);
  }

  async function addToCart(token, productId, quantity = 1) {
    return request(app)
      .post("/cart/items")
      .set("Authorization", `Bearer ${token}`)
      .send({ productID: productId, quantity });
  }

  it("applies a percentage coupon and snapshots the discount on the order", async () => {
    const adminToken = await registerAdmin("cpnadmin@example.com");
    const customerToken = await register("cpncust@example.com");
    const coupon = await createCoupon(adminToken, {
      code: "save10",
      type: "percentage",
      value: 10,
    });
    expect(coupon.status).toBe(201);
    expect(coupon.body.msg.code).toBe("SAVE10"); // uppercased
    const couponId = coupon.body.msg._id;

    const productId = await createProduct(adminToken, "Boxed", "50", 10);
    await addToCart(customerToken, productId, 2); // subtotal 100

    const applied = await request(app)
      .post("/cart/coupon")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ code: "save10" });
    expect(applied.status).toBe(200);
    expect(applied.body.msg.totals.discount).toBe(10);
    expect(applied.body.msg.totals.grandTotal).toBe(90);

    const checkout = await request(app)
      .post("/orders")
      .set("Authorization", `Bearer ${customerToken}`);
    const order = checkout.body.msg.createdOrder;
    expect(order.totals.discount).toBe(10);
    expect(order.totals.grandTotal).toBe(90);
    expect(order.couponCode).toBe("SAVE10");

    // Redemption was recorded.
    const after = await request(app)
      .get(`/coupons/${couponId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(after.body.msg.usedCount).toBe(1);

    // Cart is cleared of items and coupon after checkout.
    const cart = await request(app)
      .get("/cart")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(cart.body.msg.count).toBe(0);
    expect(cart.body.msg.couponCode).toBeNull();
  });

  it("rejects a coupon below its minimum subtotal", async () => {
    const adminToken = await registerAdmin("cpnadmin2@example.com");
    const customerToken = await register("cpncust2@example.com");
    await createCoupon(adminToken, {
      code: "BIG",
      type: "fixed",
      value: 10,
      minSubtotal: 100,
    });
    const productId = await createProduct(adminToken, "Cheap", "5", 10);
    await addToCart(customerToken, productId, 1); // subtotal 5

    const res = await request(app)
      .post("/cart/coupon")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ code: "BIG" });
    expect(res.status).toBe(400);
    expect(res.body.msg).toMatch(/minimum subtotal/i);
  });

  it("rejects an unknown coupon code", async () => {
    const customerToken = await register("cpncust3@example.com");
    const res = await request(app)
      .post("/cart/coupon")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ code: "NOPE" });
    expect(res.status).toBe(404);
  });

  it("enforces a usage limit across customers", async () => {
    const adminToken = await registerAdmin("cpnadmin4@example.com");
    const first = await register("cpnfirst@example.com");
    const second = await register("cpnsecond@example.com");
    await createCoupon(adminToken, {
      code: "ONCE",
      type: "percentage",
      value: 10,
      usageLimit: 1,
    });
    const productId = await createProduct(adminToken, "Limited", "20", 10);

    await addToCart(first, productId, 1);
    await request(app)
      .post("/cart/coupon")
      .set("Authorization", `Bearer ${first}`)
      .send({ code: "ONCE" });
    const checkout = await request(app)
      .post("/orders")
      .set("Authorization", `Bearer ${first}`);
    expect(checkout.status).toBe(201);

    // The single use is now spent.
    await addToCart(second, productId, 1);
    const blocked = await request(app)
      .post("/cart/coupon")
      .set("Authorization", `Bearer ${second}`)
      .send({ code: "ONCE" });
    expect(blocked.status).toBe(400);
    expect(blocked.body.msg).toMatch(/usage limit/i);
  });

  it("removes an applied coupon from the cart", async () => {
    const adminToken = await registerAdmin("cpnadmin5@example.com");
    const customerToken = await register("cpncust5@example.com");
    await createCoupon(adminToken, {
      code: "TENOFF",
      type: "percentage",
      value: 10,
    });
    const productId = await createProduct(adminToken, "Thing", "50", 10);
    await addToCart(customerToken, productId, 1); // subtotal 50

    await request(app)
      .post("/cart/coupon")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ code: "TENOFF" });

    const removed = await request(app)
      .delete("/cart/coupon")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(removed.body.msg.couponCode).toBeNull();
    expect(removed.body.msg.totals.discount).toBe(0);
    expect(removed.body.msg.totals.grandTotal).toBe(50);
  });

  it("requires admin to manage coupons and rejects >100% coupons", async () => {
    const customerToken = await register("cpncust6@example.com");
    const forbidden = await request(app)
      .post("/coupons")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ code: "X", type: "fixed", value: 5 });
    expect(forbidden.status).toBe(403);

    const adminToken = await registerAdmin("cpnadmin6@example.com");
    const tooBig = await request(app)
      .post("/coupons")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ code: "HUGE", type: "percentage", value: 150 });
    expect(tooBig.status).toBe(400);
  });
});

describe("integration: tax and shipping", () => {
  const original = {
    taxRate: Config.taxRate,
    fee: Config.shipping.fee,
    freeOver: Config.shipping.freeOver,
  };

  beforeAll(() => {
    Config.taxRate = 10; // 10%
    Config.shipping.fee = 15;
    Config.shipping.freeOver = 0;
  });

  afterAll(() => {
    Config.taxRate = original.taxRate;
    Config.shipping.fee = original.fee;
    Config.shipping.freeOver = original.freeOver;
  });

  it("adds tax and a flat shipping fee at checkout", async () => {
    const adminToken = await registerAdmin("taxadmin@example.com");
    const customerToken = await register("taxcust@example.com");
    const productId = await createProduct(adminToken, "Taxed", "100", 5);
    await request(app)
      .post("/cart/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productID: productId, quantity: 1 });

    const checkout = await request(app)
      .post("/orders")
      .set("Authorization", `Bearer ${customerToken}`);
    const t = checkout.body.msg.createdOrder.totals;
    expect(t.subtotal).toBe(100);
    expect(t.tax).toBe(10); // 10% of 100
    expect(t.shipping).toBe(15);
    expect(t.grandTotal).toBe(125);
  });

  it("waives shipping over the free-shipping threshold", async () => {
    Config.shipping.freeOver = 50;
    const adminToken = await registerAdmin("taxadmin2@example.com");
    const customerToken = await register("taxcust2@example.com");
    const productId = await createProduct(adminToken, "FreeShip", "100", 5);
    await request(app)
      .post("/cart/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productID: productId, quantity: 1 });

    const checkout = await request(app)
      .post("/orders")
      .set("Authorization", `Bearer ${customerToken}`);
    const t = checkout.body.msg.createdOrder.totals;
    expect(t.shipping).toBe(0);
    expect(t.grandTotal).toBe(110); // 100 + 10 tax, no shipping
  });
});

describe("integration: accounts and notifications", () => {
  async function loginFull(email, password = "password1") {
    const res = await request(app)
      .post("/users/login")
      .send({ email, password });
    return res.body.msg;
  }

  it("sends a verification email on signup and verifies via the token", async () => {
    const token = await register("verify@example.com");

    const mail = Notifications.lastEmailTo("verify@example.com");
    expect(mail).not.toBeNull();
    expect(mail.meta.type).toBe("email_verification");

    const verify = await request(app)
      .post("/users/verify-email")
      .send({ token: mail.meta.token });
    expect(verify.status).toBe(200);

    const me = await request(app)
      .get("/users/me")
      .set("Authorization", `Bearer ${token}`);
    expect(me.body.msg.emailVerified).toBe(true);

    // A reused/invalid token is rejected.
    const again = await request(app)
      .post("/users/verify-email")
      .send({ token: mail.meta.token });
    expect(again.status).toBe(400);
  });

  it("issues a refresh token and exchanges it for a new access token", async () => {
    await request(app)
      .post("/users/signup")
      .send({ email: "refresh@example.com", password: "password1" });
    const { token, refreshToken } = await loginFull("refresh@example.com");
    expect(typeof token).toBe("string");
    expect(typeof refreshToken).toBe("string");

    const refreshed = await request(app)
      .post("/users/refresh")
      .send({ refreshToken });
    expect(refreshed.status).toBe(200);
    expect(typeof refreshed.body.msg.token).toBe("string");

    const bad = await request(app)
      .post("/users/refresh")
      .send({ refreshToken: "not-a-real-token" });
    expect(bad.status).toBe(401);
  });

  it("revokes a refresh token on logout", async () => {
    await request(app)
      .post("/users/signup")
      .send({ email: "logout@example.com", password: "password1" });
    const { token, refreshToken } = await loginFull("logout@example.com");

    const logout = await request(app)
      .post("/users/logout")
      .set("Authorization", `Bearer ${token}`)
      .send({ refreshToken });
    expect(logout.status).toBe(200);

    const refreshed = await request(app)
      .post("/users/refresh")
      .send({ refreshToken });
    expect(refreshed.status).toBe(401);
  });

  it("resets a password via emailed token and invalidates old refresh tokens", async () => {
    await request(app)
      .post("/users/signup")
      .send({ email: "reset@example.com", password: "password1" });
    const { refreshToken } = await loginFull("reset@example.com");

    const forgot = await request(app)
      .post("/users/forgot-password")
      .send({ email: "reset@example.com" });
    expect(forgot.status).toBe(200);

    const mail = Notifications.lastEmailTo("reset@example.com");
    expect(mail.meta.type).toBe("password_reset");

    const reset = await request(app)
      .post("/users/reset-password")
      .send({ token: mail.meta.token, password: "newpassword1" });
    expect(reset.status).toBe(200);

    // Old password no longer works; new one does.
    const oldLogin = await request(app)
      .post("/users/login")
      .send({ email: "reset@example.com", password: "password1" });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app)
      .post("/users/login")
      .send({ email: "reset@example.com", password: "newpassword1" });
    expect(newLogin.status).toBe(200);

    // Refresh tokens issued before the reset are revoked.
    const refreshed = await request(app)
      .post("/users/refresh")
      .send({ refreshToken });
    expect(refreshed.status).toBe(401);
  });

  it("does not reveal whether an email exists on forgot-password", async () => {
    const res = await request(app)
      .post("/users/forgot-password")
      .send({ email: "nobody-here@example.com" });
    expect(res.status).toBe(200);
  });

  it("returns and updates the caller's profile", async () => {
    const token = await register("profile@example.com");

    const updated = await request(app)
      .patch("/users/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Jane Doe", phone: "555-1234" });
    expect(updated.status).toBe(200);
    expect(updated.body.msg.name).toBe("Jane Doe");
    expect(updated.body.msg.phone).toBe("555-1234");
    // Sensitive token fields are never exposed.
    expect(updated.body.msg.password).toBeUndefined();
    expect(updated.body.msg.verifyTokenHash).toBeUndefined();

    const me = await request(app)
      .get("/users/me")
      .set("Authorization", `Bearer ${token}`);
    expect(me.body.msg.name).toBe("Jane Doe");
  });

  it("emails an order confirmation at checkout", async () => {
    const adminToken = await registerAdmin("ordermailadmin@example.com");
    const customerToken = await register("ordermail@example.com");
    const productId = await createProduct(adminToken, "Mailed", "12", 5);

    await request(app)
      .post("/cart/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productID: productId, quantity: 1 });
    await request(app)
      .post("/orders")
      .set("Authorization", `Bearer ${customerToken}`);

    const mail = Notifications.lastEmailTo("ordermail@example.com");
    expect(mail.meta.type).toBe("order_confirmation");
  });
});

describe("integration: reviews and ratings", () => {
  async function buy(token, productId) {
    await request(app)
      .post("/cart/items")
      .set("Authorization", `Bearer ${token}`)
      .send({ productID: productId, quantity: 1 });
    return request(app).post("/orders").set("Authorization", `Bearer ${token}`);
  }

  it("records reviews, flags verified purchases, and aggregates the rating", async () => {
    const adminToken = await registerAdmin("revadmin@example.com");
    const a = await register("reva@example.com");
    const b = await register("revb@example.com");
    const productId = await createProduct(adminToken, "Reviewed", "20", 10);

    // A hasn't bought it.
    const ra = await request(app)
      .post(`/products/${productId}/reviews`)
      .set("Authorization", `Bearer ${a}`)
      .send({ rating: 4, body: "Nice" });
    expect(ra.status).toBe(201);
    expect(ra.body.msg.verifiedPurchase).toBe(false);

    let product = await request(app).get(`/products/${productId}`);
    expect(product.body.msg.ratingAverage).toBe(4);
    expect(product.body.msg.ratingCount).toBe(1);

    // B buys, then reviews — verified.
    await buy(b, productId);
    const rb = await request(app)
      .post(`/products/${productId}/reviews`)
      .set("Authorization", `Bearer ${b}`)
      .send({ rating: 2 });
    expect(rb.body.msg.verifiedPurchase).toBe(true);
    const reviewBId = rb.body.msg._id;

    product = await request(app).get(`/products/${productId}`);
    expect(product.body.msg.ratingAverage).toBe(3); // (4 + 2) / 2
    expect(product.body.msg.ratingCount).toBe(2);

    const list = await request(app).get(`/products/${productId}/reviews`);
    expect(list.body.msg.total).toBe(2);

    // A second review from the same user is rejected.
    const dup = await request(app)
      .post(`/products/${productId}/reviews`)
      .set("Authorization", `Bearer ${a}`)
      .send({ rating: 5 });
    expect(dup.status).toBe(409);

    // Admin rejects B's review — it drops out of the aggregate and listing.
    const moderate = await request(app)
      .patch(`/reviews/${reviewBId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "rejected" });
    expect(moderate.status).toBe(200);

    product = await request(app).get(`/products/${productId}`);
    expect(product.body.msg.ratingAverage).toBe(4);
    expect(product.body.msg.ratingCount).toBe(1);

    const list2 = await request(app).get(`/products/${productId}/reviews`);
    expect(list2.body.msg.total).toBe(1);
  });

  it("lets the owner update and delete their review", async () => {
    const adminToken = await registerAdmin("revadmin2@example.com");
    const a = await register("revowner@example.com");
    const other = await register("revother@example.com");
    const productId = await createProduct(adminToken, "Editable", "10", 5);

    const created = await request(app)
      .post(`/products/${productId}/reviews`)
      .set("Authorization", `Bearer ${a}`)
      .send({ rating: 3 });
    const reviewId = created.body.msg._id;

    // A different user can't edit it.
    const forbidden = await request(app)
      .patch(`/reviews/${reviewId}`)
      .set("Authorization", `Bearer ${other}`)
      .send({ rating: 1 });
    expect(forbidden.status).toBe(403);

    const updated = await request(app)
      .patch(`/reviews/${reviewId}`)
      .set("Authorization", `Bearer ${a}`)
      .send({ rating: 5 });
    expect(updated.status).toBe(200);

    let product = await request(app).get(`/products/${productId}`);
    expect(product.body.msg.ratingAverage).toBe(5);

    const del = await request(app)
      .delete(`/reviews/${reviewId}`)
      .set("Authorization", `Bearer ${a}`);
    expect(del.status).toBe(200);

    product = await request(app).get(`/products/${productId}`);
    expect(product.body.msg.ratingCount).toBe(0);
    expect(product.body.msg.ratingAverage).toBe(0);
  });
});

describe("integration: wishlist", () => {
  it("adds, de-duplicates, and removes products", async () => {
    const adminToken = await registerAdmin("wishadmin@example.com");
    const customerToken = await register("wishcust@example.com");
    const productId = await createProduct(adminToken, "Wanted", "15", 5);

    const add = await request(app)
      .post("/wishlist/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productID: productId });
    expect(add.status).toBe(201);
    expect(add.body.msg.count).toBe(1);

    // Adding again doesn't duplicate.
    const again = await request(app)
      .post("/wishlist/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productID: productId });
    expect(again.body.msg.count).toBe(1);

    const get = await request(app)
      .get("/wishlist")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(get.body.msg.products[0].name).toBe("Wanted");

    const remove = await request(app)
      .delete(`/wishlist/items/${productId}`)
      .set("Authorization", `Bearer ${customerToken}`);
    expect(remove.body.msg.count).toBe(0);
  });

  it("rejects wishing for a non-existent product", async () => {
    const customerToken = await register("wishcust2@example.com");
    const res = await request(app)
      .post("/wishlist/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productID: "64b7f0f0f0f0f0f0f0f0f0f0" });
    expect(res.status).toBe(404);
  });
});

describe("integration: admin reports and audit log", () => {
  it("reports sales, inventory, top products, and audit logs", async () => {
    const adminToken = await registerAdmin("rptadmin@example.com");
    const customerToken = await register("rptcust@example.com");
    const productId = await createProduct(adminToken, "Sellable", "50", 10);

    // Customer buys, admin marks the order paid.
    await request(app)
      .post("/cart/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productID: productId, quantity: 2 });
    const order = await request(app)
      .post("/orders")
      .set("Authorization", `Bearer ${customerToken}`);
    const orderId = order.body.msg.createdOrder._id;
    await request(app)
      .patch(`/orders/${orderId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "paid" });

    const sales = await request(app)
      .get("/admin/reports/sales")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(sales.status).toBe(200);
    expect(sales.body.msg.orders).toBe(1);
    expect(sales.body.msg.revenue).toBe(100); // 50 * 2

    const inventory = await request(app)
      .get("/admin/reports/inventory")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(inventory.body.msg.products).toBe(1);

    const top = await request(app)
      .get("/admin/reports/top-products")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(top.body.msg.products[0].unitsSold).toBe(2);

    // Reports are admin-only.
    const forbidden = await request(app)
      .get("/admin/reports/sales")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(forbidden.status).toBe(403);

    // Admin mutations were recorded in the audit log.
    const audit = await request(app)
      .get("/admin/audit-logs")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(audit.status).toBe(200);
    expect(audit.body.msg.total).toBeGreaterThan(0);
  });
});
