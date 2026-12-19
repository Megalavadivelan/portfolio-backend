const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const test = require("node:test");
const app = require("../src/app");
const Admin = require("../src/model/Admin");
const Resume = require("../src/model/Resume");
const initialResume = require("../src/data/initialResume");

const JWT_SECRET = "resume-api-test-secret";

test("admin login, resume CRUD, and protected routes", async () => {
  process.env.JWT_SECRET = JWT_SECRET;
  process.env.JWT_EXPIRE = "1h";

  const adminId = new mongoose.Types.ObjectId();
  const admin = {
    _id: adminId,
    email: "admin@example.test",
    password: await bcrypt.hash("Test-Admin-Password-123!", 4),
  };
  const resume = new Resume({ key: "primary", ...initialResume });
  resume.save = async function save() {
    await this.validate();
    return this;
  };

  Admin.findOne = () => ({ select: async () => admin });
  Admin.findById = async (id) => (id === adminId.toString() ? admin : null);
  Resume.findOne = () => {
    const result = Promise.resolve(resume);
    return {
      lean: () => result.then((document) => document.toObject()),
      then: (resolve, reject) => result.then(resolve, reject),
    };
  };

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
    const publicResponse = await request("/api/resume");
    assert.equal(publicResponse.status, 200);
    assert.equal((await publicResponse.json()).resume.key, "primary");

    const loginResponse = await request("/api/auth/login", {
      method: "POST",
      body: { email: admin.email, password: "Test-Admin-Password-123!" },
    });
    assert.equal(loginResponse.status, 200);
    const { token, tokenType } = await loginResponse.json();
    assert.equal(tokenType, "Bearer");
    assert.ok(token);

    const unauthenticatedWrite = await request("/api/resume/skills", {
      method: "PUT",
      body: { skills: [] },
    });
    assert.equal(unauthenticatedWrite.status, 401);

    const invalidUpdate = await request("/api/resume/profile", {
      method: "PUT",
      token,
      body: { personalInfo: { isAdmin: true } },
    });
    assert.equal(invalidUpdate.status, 400);

    const profileUpdate = await request("/api/resume/profile", {
      method: "PUT",
      token,
      body: {
        personalInfo: { name: "Test Admin" },
        summary: "Updated resume summary.",
      },
    });
    assert.equal(profileUpdate.status, 200);

    const skillsUpdate = await request("/api/resume/skills", {
      method: "PUT",
      token,
      body: { skills: [{ category: "Backend", items: ["Node.js"] }] },
    });
    assert.equal(skillsUpdate.status, 200);

    const educationCreate = await request("/api/resume/education", {
      method: "POST",
      token,
      body: {
        degree: "BSc",
        institution: "Example University",
        duration: "2020-2024",
        score: "First class",
      },
    });
    assert.equal(educationCreate.status, 201);
    const educationId = (await educationCreate.json()).item._id;

    const educationUpdate = await request(`/api/resume/education/${educationId}`, {
      method: "PUT",
      token,
      body: { score: "Honors" },
    });
    assert.equal(educationUpdate.status, 200);
    const educationDelete = await request(`/api/resume/education/${educationId}`, {
      method: "DELETE",
      token,
    });
    assert.equal(educationDelete.status, 204);

    const certificationsUpdate = await request("/api/resume/certifications", {
      method: "PUT",
      token,
      body: { certifications: ["Security Basics"] },
    });
    assert.equal(certificationsUpdate.status, 200);

    const internshipCreate = await request("/api/resume/internships", {
      method: "POST",
      token,
      body: {
        role: "Developer Intern",
        company: "Example Co.",
        duration: "Summer 2024",
        bullets: ["Built an API"],
        tags: ["Node.js"],
      },
    });
    assert.equal(internshipCreate.status, 201);
    const internshipId = (await internshipCreate.json()).item._id;
    assert.equal(
      (
        await request(`/api/resume/internships/${internshipId}`, {
          method: "PUT",
          token,
          body: { role: "Software Intern" },
        })
      ).status,
      200
    );
    assert.equal(
      (
        await request(`/api/resume/internships/${internshipId}`, {
          method: "DELETE",
          token,
        })
      ).status,
      204
    );

    const projectCreate = await request("/api/resume/projects", {
      method: "POST",
      token,
      body: {
        title: "Portfolio",
        category: "Web",
        description: "Portfolio project",
        githubLink: "https://github.com/example/portfolio",
      },
    });
    assert.equal(projectCreate.status, 201);
    const projectId = (await projectCreate.json()).item._id;
    assert.equal(
      (
        await request(`/api/resume/projects/${projectId}`, {
          method: "PUT",
          token,
          body: { liveLink: "https://example.test" },
        })
      ).status,
      200
    );
    assert.equal(
      (
        await request(`/api/resume/projects/${projectId}`, {
          method: "DELETE",
          token,
        })
      ).status,
      204
    );

    assert.equal(
      (
        await request("/api/users/profile")
      ).status,
      401
    );
    assert.equal(
      (
        await request("/api/users/google", {
          method: "POST",
          body: { credential: "removed" },
        })
      ).status,
      404
    );
  } finally {
    const closed = new Promise((resolve) => server.close(resolve));
    if (server.closeAllConnections) server.closeAllConnections();
    await closed;
  }
});
