const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const test = require("node:test");
const app = require("../src/app");
const Admin = require("../src/model/Admin");

const JWT_SECRET = "admin-api-test-secret";

test("admin login and profile coexist with the public resume PDF route", async () => {
  process.env.JWT_SECRET = JWT_SECRET;
  process.env.JWT_EXPIRE = "1h";

  const adminId = new mongoose.Types.ObjectId();
  const admin = {
    _id: adminId,
    email: "admin@example.test",
    password: await bcrypt.hash("Test-Admin-Password-123!", 4),
  };
  Admin.findOne = () => ({ select: async () => admin });
  Admin.findById = async (id) => (id === adminId.toString() ? admin : null);

  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function request(path, { method = "GET", body, token } = {}) {
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  try {
    const loginResponse = await request("/api/auth/login", {
      method: "POST",
      body: { email: admin.email, password: "Test-Admin-Password-123!" },
    });
    assert.equal(loginResponse.status, 200);
    const { token, tokenType } = await loginResponse.json();
    assert.equal(tokenType, "Bearer");
    assert.ok(token);

    assert.equal((await request("/api/auth/profile")).status, 401);
    const profileResponse = await request("/api/auth/profile", { token });
    assert.equal(profileResponse.status, 200);
    assert.equal((await profileResponse.json()).admin.email, admin.email);

    const resumeResponse = await request("/api/resume");
    assert.equal(resumeResponse.status, 200);
    assert.equal(resumeResponse.headers.get("content-type"), "application/pdf");
    assert.equal(
      (await request("/api/resume/undo", { method: "POST", token })).status,
      404
    );
  } finally {
    const closed = new Promise((resolve) => server.close(resolve));
    if (server.closeAllConnections) server.closeAllConnections();
    await closed;
  }
});
