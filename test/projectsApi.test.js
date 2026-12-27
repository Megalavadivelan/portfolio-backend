const assert = require("node:assert/strict");
const test = require("node:test");
const app = require("../src/app");

test("project endpoints return the centralized static project data", async () => {
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const listResponse = await fetch(`${baseUrl}/api/projects`);
    assert.equal(listResponse.status, 200);
    const listBody = await listResponse.json();
    assert.deepEqual(Object.keys(listBody), ["projects"]);
    assert.equal(listBody.projects.length, 3);

    const expectedFields = [
      "id",
      "title",
      "description",
      "duration",
      "techStack",
      "features",
      "liveDemo",
      "frontendGithub",
      "backendGithub",
      "imageKey",
    ];

    for (const project of listBody.projects) {
      assert.deepEqual(Object.keys(project), expectedFields);

      const detailResponse = await fetch(
        `${baseUrl}/api/projects/${project.id}`
      );
      assert.equal(detailResponse.status, 200);
      assert.deepEqual(await detailResponse.json(), { project });
    }

    const calculator = listBody.projects.find(
      (project) => project.id === "smart-calculator"
    );
    assert.equal(calculator.duration, null);
    assert.equal(calculator.liveDemo, null);
    assert.equal(calculator.backendGithub, null);
    assert.equal(calculator.features.length, 7);

    const missingResponse = await fetch(
      `${baseUrl}/api/projects/unknown-project`
    );
    assert.equal(missingResponse.status, 404);
    assert.deepEqual(await missingResponse.json(), {
      message: "Project not found.",
    });
  } finally {
    const closed = new Promise((resolve) => server.close(resolve));
    if (server.closeAllConnections) server.closeAllConnections();
    await closed;
  }
});
