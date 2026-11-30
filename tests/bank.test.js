import "dotenv/config";
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

const TEST_DB = "bankapp_test";

let app;
let User;
let Account;
let admin, alice, bob, carol;

const auth = (user) => ({ Authorization: `Bearer ${user.token}` });

// Registers, logs in and opens an account for a test user
async function signup(name) {
  const email = `${name}@test.com`;
  const password = "secret123";
  await request(app)
    .post("/api/auth/register")
    .send({ username: name, email, password });
  const login = await request(app)
    .post("/api/auth/login")
    .send({ email, password });
  const user = { email, token: login.body.token };
  const created = await request(app).post("/api/accounts").set(auth(user));
  user.accountNumber = created.body.account.accountNumber;
  return user;
}

// Only an admin can credit an account
async function fund(user, amount) {
  const res = await request(app)
    .post("/api/transactions/deposit")
    .set(auth(admin))
    .send({ accountNumber: user.accountNumber, amount });
  assert.equal(res.status, 201);
}

async function balanceOf(user) {
  const res = await request(app).get("/api/accounts/me").set(auth(user));
  return res.body.account.balance;
}

function transfer(from, to, amount, key) {
  return request(app)
    .post("/api/transactions/transfer")
    .set(auth(from))
    .set("Idempotency-Key", key)
    .send({ toAccountNumber: to.accountNumber, amount });
}

describe("bank API", () => {
  before(async () => {
    process.env.NODE_ENV = "test";

    // Connect to the TEST database only
    await mongoose.connect(process.env.MONGODB_URI, { dbName: TEST_DB });
    assert.equal(mongoose.connection.name, TEST_DB, "Refusing to run tests on a real database");

    ({ default: app } = await import("../src/app.js"));
    ({ User } = await import("../src/models/user.model.js"));
    ({ Account } = await import("../src/models/account.model.js"));

    // Start clean, then rebuild the unique indexes the models rely on
    await mongoose.connection.dropDatabase();
    await Promise.all(
      Object.values(mongoose.models).map((model) => model.createIndexes())
    );

    admin = await signup("admin_test");
    await User.updateOne({ email: admin.email }, { role: "admin" });
    alice = await signup("alice_test");
    bob = await signup("bob_test");
    carol = await signup("carol_test");
  });

  after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  describe("authentication", () => {
    it("registers a new user", async () => {
      const res = await request(app).post("/api/auth/register").send({
        username: "newuser_test",
        email: "newuser@test.com",
        password: "secret123",
      });
      assert.equal(res.status, 201);
      assert.equal(res.body.user.email, "newuser@test.com");
      assert.equal(res.body.user.password, undefined);
    });

    it("rejects a duplicate user", async () => {
      const res = await request(app).post("/api/auth/register").send({
        username: "newuser_test",
        email: "newuser@test.com",
        password: "secret123",
      });
      assert.equal(res.status, 409);
    });

    it("rejects invalid input", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send({ username: "abc", email: "nope", password: "1" });
      assert.equal(res.status, 400);
      assert.equal(res.body.message, "Validation failed");
    });

    it("rejects a wrong password", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .send({ email: alice.email, password: "wrongpass" });
      assert.equal(res.status, 401);
    });

    it("blocks /me without a token and allows it with one", async () => {
      const noToken = await request(app).get("/api/auth/me");
      assert.equal(noToken.status, 401);

      const withToken = await request(app).get("/api/auth/me").set(auth(alice));
      assert.equal(withToken.status, 200);
      assert.equal(withToken.body.user.email, alice.email);
    });
  });

  describe("deposits and withdrawals", () => {
    it("stops a normal user from depositing", async () => {
      const res = await request(app)
        .post("/api/transactions/deposit")
        .set(auth(alice))
        .send({ accountNumber: alice.accountNumber, amount: 1000 });
      assert.equal(res.status, 403);
    });

    it("lets an admin credit an account", async () => {
      await fund(alice, 5000);
      assert.equal(await balanceOf(alice), 5000);
    });

    it("withdraws money", async () => {
      const res = await request(app)
        .post("/api/transactions/withdraw")
        .set(auth(alice))
        .send({ amount: 1500.5 });
      assert.equal(res.status, 201);
      assert.equal(await balanceOf(alice), 3499.5);
    });

    it("blocks an overdraft and leaves the balance unchanged", async () => {
      const res = await request(app)
        .post("/api/transactions/withdraw")
        .set(auth(alice))
        .send({ amount: 100000 });
      assert.equal(res.status, 400);
      assert.equal(await balanceOf(alice), 3499.5);
    });

    it("rejects negative amounts and amounts in quotation marks", async () => {
      const negative = await request(app)
        .post("/api/transactions/withdraw")
        .set(auth(alice))
        .send({ amount: -10 });
      assert.equal(negative.status, 400);

      const text = await request(app)
        .post("/api/transactions/withdraw")
        .set(auth(alice))
        .send({ amount: "500" });
      assert.equal(text.status, 400);
    });
  });

  describe("transfers", () => {
    it("moves money from one account to another", async () => {
      const res = await transfer(alice, bob, 1000, "transfer-key-0001");
      assert.equal(res.status, 201);
      assert.equal(await balanceOf(alice), 2499.5);
      assert.equal(await balanceOf(bob), 1000);
    });

    it("does not move money twice for a repeated request", async () => {
      const res = await transfer(alice, bob, 1000, "transfer-key-0001");
      assert.equal(res.status, 200);
      assert.equal(res.body.message, "Transfer already processed");
      assert.equal(await balanceOf(alice), 2499.5);
      assert.equal(await balanceOf(bob), 1000);
    });

    it("blocks a transfer to your own account", async () => {
      const res = await transfer(alice, alice, 100, "transfer-key-0002");
      assert.equal(res.status, 400);
    });

    it("rolls back when the recipient does not exist", async () => {
      const res = await transfer(
        alice,
        { accountNumber: "0000000000" },
        100,
        "transfer-key-0003"
      );
      assert.equal(res.status, 404);
      assert.equal(await balanceOf(alice), 2499.5);
    });

    it("blocks a transfer with insufficient funds", async () => {
      const res = await transfer(alice, bob, 900000, "transfer-key-0004");
      assert.equal(res.status, 400);
      assert.equal(await balanceOf(alice), 2499.5);
      assert.equal(await balanceOf(bob), 1000);
    });

    it("requires an Idempotency-Key header", async () => {
      const res = await request(app)
        .post("/api/transactions/transfer")
        .set(auth(alice))
        .send({ toAccountNumber: bob.accountNumber, amount: 100 });
      assert.equal(res.status, 400);
    });

    it("never lets two simultaneous transfers spend the same money", async () => {
      await fund(carol, 1000);

      const [first, second] = await Promise.all([
        transfer(carol, bob, 600, "race-key-0001"),
        transfer(carol, bob, 600, "race-key-0002"),
      ]);

      const successes = [first, second].filter((r) => r.status === 201);
      assert.equal(successes.length, 1);
      assert.equal(await balanceOf(carol), 400);
    });
  });

  describe("money integrity", () => {
    it("keeps the total money in the bank equal to deposits minus withdrawals", async () => {
      // Deposited: 5000 + 1000. Withdrawn: 1500.50. Total = 4499.50 = 449950 kobo
      const [result] = await Account.aggregate([
        { $group: { _id: null, total: { $sum: "$balance" } } },
      ]);
      assert.equal(result.total, 449950);
    });
  });
});