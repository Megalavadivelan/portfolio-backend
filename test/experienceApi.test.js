const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const test = require("node:test");
process.env.NODE_ENV = "test";
const app = require("../src/app");
const Experience = require("../src/model/Experience");
const User = require("../src/model/User");
const initialExperiences = require("../src/data/initialExperiences");

const JWT_SECRET = "experience-api-test-secret";

test("experience reads are public and writes require an admin", async () => {
  process.env.JWT_SECRET = JWT_SECRET;

  const adminId = new mongoose.Types.ObjectId();
  const regularUserId = new mongoose.Types.ObjectId();
  const records = [];
  const admin = { _id: adminId, role: "admin" };
  const regularUser = { _id: regularUserId, role: "user" };

  User.findById = async (id) => {
    if (id === adminId.toString()) return admin;
    if (id === regularUserId.toString()) return regularUser;
    return null;
  };
  Experience.find = () => {
    let sortedRecords = records;
    return {
      sort(sortOptions) {
        assert.deepEqual(sortOptions, { displayOrder: 1, _id: 1 });
        sortedRecords = [...records].sort(
          (left, right) => left.displayOrder - right.displayOrder
        );
        return this;
      },
      lean: async () => sortedRecords.map((record) => record.toObject()),
    };
  };
  Experience.findById = (id) => {
    const record =
      records.find((item) => item._id.toString() === id) || null;
    const query = Promise.resolve(record);
    query.lean = () =>
      Promise.resolve(record ? record.toObject() : null);
    return query;
  };
  Experience.create = async (fields) => {
    const record = new Experience(fields);
    await record.validate();
    record.save = async function save() {
      await this.validate();
      if (!records.includes(this)) records.push(this);
      return this;
    };
    records.push(record);
    return record;
  };
  Experience.deleteOne = async ({ _id }) => {
    const index = records.findIndex(
      (record) => record._id.toString() === _id
    );
    if (index < 0) return { deletedCount: 0 };
    records.splice(index, 1);
    return { deletedCount: 1 };
  };

  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const adminToken = jwt.sign(
    { type: "public_user" },
    JWT_SECRET,
    { subject: adminId.toString(), expiresIn: "1h" }
  );
  const userToken = jwt.sign(
    { type: "public_user" },
    JWT_SECRET,
    { subject: regularUserId.toString(), expiresIn: "1h" }
  );

  async function request(path, { method = "GET", body, token } = {}) {
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Cookie = `userToken=${token}`;
    return fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  try {
    const preflightResponse = await fetch(`${baseUrl}/api/users/profile`, {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:5174",
        "Access-Control-Request-Method": "GET",
        "Access-Control-Request-Headers": "content-type",
      },
    });
    assert.equal(preflightResponse.status, 204);
    assert.equal(
      preflightResponse.headers.get("access-control-allow-origin"),
      "http://localhost:5174"
    );
    assert.equal(
      preflightResponse.headers.get("access-control-allow-credentials"),
      "true"
    );

    const deniedOriginResponse = await fetch(
      `${baseUrl}/api/users/profile`,
      { headers: { Origin: "https://not-allowed.example" } }
    );
    assert.equal(deniedOriginResponse.headers.get("access-control-allow-origin"), null);

    process.env.NODE_ENV = "production";
    const productionLocalOriginResponse = await fetch(
      `${baseUrl}/api/users/profile`,
      { headers: { Origin: "http://localhost:5174" } }
    );
    process.env.NODE_ENV = "test";
    assert.equal(
      productionLocalOriginResponse.headers.get("access-control-allow-origin"),
      null
    );

    const publicList = await request("/api/experiences");
    assert.equal(publicList.status, 200);
    assert.deepEqual((await publicList.json()).experiences, []);

    const experienceData = {
      type: "Internship",
      role: "AI Powered Full Stack Intern",
      companyName: "Ocean Academy",
      startDate: "2025-01-01",
      endDate: "2025-02-01",
      duration: "1 Month",
      displayOrder: 1,
      description: ["Built and tested web application features."],
      iconType: "graduation-cap",
    };

    assert.equal(
      (
        await request("/api/experiences", {
          method: "POST",
          body: experienceData,
        })
      ).status,
      401
    );
    assert.equal(
      (
        await request("/api/experiences", {
          method: "POST",
          body: experienceData,
          token: userToken,
        })
      ).status,
      403
    );

    const createResponse = await request("/api/experiences", {
      method: "POST",
      body: experienceData,
      token: adminToken,
    });
    assert.equal(createResponse.status, 201);
    const created = (await createResponse.json()).experience;
    assert.equal(created.companyName, "Ocean Academy");

    const reverseRangeResponse = await request("/api/experiences", {
      method: "POST",
      body: initialExperiences[2],
      token: adminToken,
    });
    assert.equal(reverseRangeResponse.status, 201);
    const reverseRangeExperience = (await reverseRangeResponse.json()).experience;
    assert.equal(
      new Date(reverseRangeExperience.startDate).toISOString(),
      "2026-10-08T00:00:00.000Z"
    );
    assert.equal(
      new Date(reverseRangeExperience.endDate).toISOString(),
      "2026-09-08T00:00:00.000Z"
    );
    assert.equal(reverseRangeExperience.displayOrder, 3);

    const cognifyzResponse = await request("/api/experiences", {
      method: "POST",
      body: {
        type: "Internship",
        role: "Python Developer",
        companyName: "Cognifyz Technologies",
        startDate: "2026-03-04",
        endDate: "2026-04-04",
        duration: "1 Month",
        displayOrder: 2,
        description: ["Existing Cognifyz description."],
        iconType: "cognifyz",
      },
      token: adminToken,
    });
    assert.equal(cognifyzResponse.status, 201);

    const orderedResponse = await request("/api/experiences");
    const orderedExperiences = (await orderedResponse.json()).experiences;
    assert.deepEqual(
      orderedExperiences.map((experience) => experience.companyName),
      ["Ocean Academy", "Cognifyz Technologies", "CodSoft Technologies"]
    );

    const readResponse = await request(`/api/experiences/${created._id}`);
    assert.equal(readResponse.status, 200);
    assert.equal((await readResponse.json()).experience.role, experienceData.role);

    const updateResponse = await request(`/api/experiences/${created._id}`, {
      method: "PATCH",
      body: { duration: "Five weeks" },
      token: adminToken,
    });
    assert.equal(updateResponse.status, 200);
    assert.equal((await updateResponse.json()).experience.duration, "Five weeks");

    const putResponse = await request(`/api/experiences/${created._id}`, {
      method: "PUT",
      body: { iconType: "new-icon" },
      token: adminToken,
    });
    assert.equal(putResponse.status, 200);
    assert.equal((await putResponse.json()).experience.iconType, "new-icon");

    const deleteResponse = await request(`/api/experiences/${created._id}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(deleteResponse.status, 204);
    assert.equal(
      (await request(`/api/experiences/${created._id}`)).status,
      404
    );
  } finally {
    const closed = new Promise((resolve) => server.close(resolve));
    if (server.closeAllConnections) server.closeAllConnections();
    await closed;
  }
});

test("seeded internship records preserve their supplied details and date order", async () => {
  assert.equal(initialExperiences.length, 3);
  assert.ok(initialExperiences.every((experience) => experience.type === "Internship"));
  assert.deepEqual(
    initialExperiences.map((experience) => experience.displayOrder),
    [1, 2, 3]
  );
  assert.deepEqual(
    initialExperiences.map((experience) => experience.iconType),
    ["graduation-cap", "cognifyz", "code"]
  );
  assert.equal(
    initialExperiences[2].startDate.toISOString(),
    "2026-10-08T00:00:00.000Z"
  );
  assert.equal(
    initialExperiences[2].endDate.toISOString(),
    "2026-09-08T00:00:00.000Z"
  );
  assert.equal(initialExperiences[2].duration, "To be confirmed.");
});
