const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const test = require("node:test");
const jwt = require("jsonwebtoken");
const app = require("../src/app");
const User = require("../src/model/User");

const JWT_SECRET = "user-login-api-test-secret";

test("login verifies credentials, sets a JWT cookie, and preserves proxy rate limiting", async () => {
  process.env.JWT_SECRET = JWT_SECRET;
  process.env.JWT_EXPIRE = "1h";
  process.env.COOKIE_SECURE = "false";

  const originalFindOne = User.findOne;
  const userId = new mongoose.Types.ObjectId();
  const validEmail = "valid-user@example.test";
  const validPassword = "Valid-Password-123!";
  const user = {
    _id: userId,
    name: "Valid User",
    email: validEmail,
    password: await bcrypt.hash(validPassword, 4),
    authProvider: "local",
    role: "user",
    isVerified: true,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  };

  User.findOne = ({ email }) => ({
    select: async () => (email === validEmail ? user : null),
  });

  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function login(email, password, extraHeaders = {}) {
    return fetch(`${baseUrl}/api/users/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": "203.0.113.10",
        Forwarded: "for=203.0.113.10",
        ...extraHeaders,
      },
      body: JSON.stringify({ email, password }),
    });
  }

  try {
    const validResponse = await login(validEmail, validPassword);
    assert.equal(validResponse.status, 200);
    const setCookie = validResponse.headers.get("set-cookie");
    assert.match(setCookie, /userToken=/);
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Lax/);
    const token = /userToken=([^;]+)/.exec(setCookie)?.[1];
    assert.ok(token);
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    assert.equal(payload.type, "public_user");
    assert.equal(payload.sub, userId.toString());

    for (let attempt = 0; attempt < 9; attempt += 1) {
      const invalidResponse = await login(validEmail, "Wrong-Password-123!");
      assert.equal(invalidResponse.status, 401);
    }

    const limitedResponse = await login(validEmail, "Wrong-Password-123!");
    assert.equal(limitedResponse.status, 429);
    assert.equal(
      limitedResponse.headers.get("ratelimit-policy").includes("q=10"),
      true
    );
  } finally {
    User.findOne = originalFindOne;
    const closed = new Promise((resolve) => server.close(resolve));
    if (server.closeAllConnections) server.closeAllConnections();
    await closed;
  }
});
