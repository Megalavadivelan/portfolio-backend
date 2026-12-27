const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const test = require("node:test");
const app = require("../src/app");
const createResumePdfRoutes = require("../src/router/resumePdfRoutes");

async function withServer(app, run) {
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    await run(baseUrl);
  } finally {
    const closed = new Promise((resolve) => server.close(resolve));
    if (server.closeAllConnections) server.closeAllConnections();
    await closed;
  }
}

test("public resume endpoints serve the original PDF with the requested headers", async () => {
  const expectedPdf = await readFile(
    path.join(__dirname, "..", "src", "data", "resume.pdf")
  );

  await withServer(app, async (baseUrl) => {
    const viewResponse = await fetch(`${baseUrl}/api/resume`);
    assert.equal(viewResponse.status, 200);
    assert.equal(viewResponse.headers.get("content-type"), "application/pdf");
    assert.deepEqual(Buffer.from(await viewResponse.arrayBuffer()), expectedPdf);

    const downloadResponse = await fetch(`${baseUrl}/api/resume/download`);
    assert.equal(downloadResponse.status, 200);
    assert.equal(
      downloadResponse.headers.get("content-type"),
      "application/pdf"
    );
    assert.equal(
      downloadResponse.headers.get("content-disposition"),
      'attachment; filename="Megala_V_Resume.pdf"'
    );
    assert.deepEqual(
      Buffer.from(await downloadResponse.arrayBuffer()),
      expectedPdf
    );
  });
});

test("resume endpoints return 404 when the bundled PDF is missing", async () => {
  const missingPath = path.join(
    os.tmpdir(),
    `missing-resume-${process.pid}-${Date.now()}.pdf`
  );
  const testApp = express();
  testApp.use("/api/resume", createResumePdfRoutes(missingPath));

  await withServer(testApp, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/resume`);
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), {
      message: "Resume PDF not found.",
    });
  });
});
