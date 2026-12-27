const assert = require("node:assert/strict");
const { Readable, Writable } = require("node:stream");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const test = require("node:test");
const Admin = require("../src/model/Admin");
const createCertificateRoutes = require("../src/router/certificateRoutes");
const { TOKEN_AUDIENCE, TOKEN_ISSUER } = require("../src/config/jwt");

const JWT_SECRET = "certificate-api-test-secret";
const PDF_BYTES = Buffer.from("%PDF-1.4\nTest certificate bytes\n%%EOF");

function createMemoryStores() {
  const records = new Map();
  const files = new Map();

  class CertificateDocument {
    constructor(fields) {
      Object.assign(this, fields);
      this._id ||= new mongoose.Types.ObjectId();
      this.createdAt ||= new Date();
    }

    toObject() {
      return { ...this };
    }

    async deleteOne() {
      records.delete(this._id.toString());
    }
  }

  function query(value) {
    return {
      lean: async () => (Array.isArray(value)
        ? value.map((record) => record.toObject())
        : value?.toObject() || null),
      sort() {
        return this;
      },
      then(resolve, reject) {
        return Promise.resolve(value).then(resolve, reject);
      },
    };
  }

  const CertificateModel = {
    find() {
      const sorted = [...records.values()].sort(
        (left, right) => right.issueDate - left.issueDate
      );
      return query(sorted);
    },
    findById(id) {
      return query(records.get(id) || null);
    },
    findOne({ $or: clauses }) {
      const match = [...records.values()].find((record) =>
        clauses.some((clause) =>
          Object.entries(clause).some(([field, expected]) => record[field] === expected)
        )
      );
      return query(match || null);
    },
    async create(fields) {
      if (
        [...records.values()].some(
          (record) =>
            record.certificateId === fields.certificateId ||
            record.fileHash === fields.fileHash
        )
      ) {
        const error = new Error("Duplicate certificate.");
        error.code = 11000;
        throw error;
      }
      const record = new CertificateDocument(fields);
      records.set(record._id.toString(), record);
      return record;
    },
  };

  const bucket = {
    openUploadStream() {
      const id = new mongoose.Types.ObjectId();
      const chunks = [];
      const stream = new Writable({
        write(chunk, encoding, callback) {
          chunks.push(Buffer.from(chunk));
          callback();
        },
        final(callback) {
          files.set(id.toString(), Buffer.concat(chunks));
          callback();
        },
      });
      stream.id = id;
      return stream;
    },
    async delete(id) {
      if (!files.delete(id.toString())) {
        const error = new Error("FileNotFound");
        error.code = "FileNotFound";
        throw error;
      }
    },
    find({ _id }) {
      return {
        next: async () => (files.has(_id.toString()) ? { _id } : null),
        close: async () => {},
      };
    },
    openDownloadStream(id) {
      return Readable.from([files.get(id.toString())]);
    },
  };

  return { records, files, CertificateModel, bucket };
}

function createForm(
  metadata,
  {
    name = "certificate.pdf",
    bytes = PDF_BYTES,
    type = "application/pdf",
  } = {}
) {
  const form = new FormData();
  form.append("file", new Blob([bytes], { type }), name);
  for (const [field, value] of Object.entries(metadata)) {
    form.append(field, value);
  }
  return form;
}

function createBulkForm(items) {
  const form = new FormData();
  form.append("certificates", JSON.stringify(items.map(({ metadata }) => metadata)));
  for (const item of items) {
    form.append(
      "files",
      new Blob([item.bytes || PDF_BYTES], {
        type: item.type || "application/pdf",
      }),
      item.name || "certificate.pdf"
    );
  }
  return form;
}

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

test("certificate APIs enforce admin writes and support public file lifecycle", async () => {
  process.env.JWT_SECRET = JWT_SECRET;
  const originalFindById = Admin.findById;
  const adminId = new mongoose.Types.ObjectId();
  Admin.findById = async (id) =>
    id === adminId.toString() ? { _id: adminId, email: "admin@example.test" } : null;

  const stores = createMemoryStores();
  const app = express();
  app.use(
    "/api/certificates",
    createCertificateRoutes({
      CertificateModel: stores.CertificateModel,
      getBucket: () => stores.bucket,
    })
  );
  const token = jwt.sign(
    { type: "admin" },
    JWT_SECRET,
    {
      subject: adminId.toString(),
      issuer: TOKEN_ISSUER,
      audience: TOKEN_AUDIENCE,
      expiresIn: "1h",
    }
  );

  try {
    await withServer(app, async (baseUrl) => {
      assert.equal((await fetch(`${baseUrl}/api/certificates`)).status, 200);
      assert.equal(
        (
          await fetch(`${baseUrl}/api/certificates`, {
            method: "POST",
            body: createForm({
              title: "Certificate",
              issuingOrganization: "Organization",
              issueDate: "2026-01-15",
            }),
          })
        ).status,
        401
      );

      const invalidFileResponse = await fetch(
        `${baseUrl}/api/certificates`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: createForm(
            {
              title: "Invalid file",
              issuingOrganization: "Organization",
              issueDate: "2026-01-15",
            },
            { bytes: Buffer.from("not a PDF") }
          ),
        }
      );
      assert.equal(invalidFileResponse.status, 400);
      assert.equal(stores.files.size, 0);

      const metadata = {
        certificateId: "cert-001",
        title: "Verified Certificate",
        issuingOrganization: "Example Organization",
        issueDate: "2026-01-15",
        description: "Original uploaded PDF.",
      };
      const createResponse = await fetch(`${baseUrl}/api/certificates`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: createForm(metadata, {
          name: "../../unsafe certificate.pdf",
        }),
      });
      assert.equal(createResponse.status, 201);
      const created = (await createResponse.json()).certificate;
      assert.equal(created.fileName, "unsafe_certificate.pdf");
      assert.equal(created.fileType, "application/pdf");

      const listResponse = await fetch(`${baseUrl}/api/certificates`);
      const listed = (await listResponse.json()).certificates;
      assert.equal(listResponse.status, 200);
      assert.equal(listed.length, 1);
      assert.equal(listed[0].fileUrl, created.fileUrl);
      assert.equal(listed[0].downloadUrl, created.downloadUrl);

      const detailResponse = await fetch(
        `${baseUrl}/api/certificates/${created.id}`
      );
      assert.equal(detailResponse.status, 200);
      assert.equal((await detailResponse.json()).certificate.certificateId, "cert-001");

      const previewResponse = await fetch(
        `${baseUrl}/api/certificates/${created.id}/file`
      );
      assert.equal(previewResponse.status, 200);
      assert.equal(previewResponse.headers.get("content-type"), "application/pdf");
      assert.match(
        previewResponse.headers.get("content-disposition"),
        /^inline;/
      );
      assert.deepEqual(
        Buffer.from(await previewResponse.arrayBuffer()),
        PDF_BYTES
      );

      const downloadResponse = await fetch(
        `${baseUrl}/api/certificates/${created.id}/file?download=true`
      );
      assert.match(
        downloadResponse.headers.get("content-disposition"),
        /^attachment;/
      );

      const duplicateResponse = await fetch(`${baseUrl}/api/certificates`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: createForm({ ...metadata, certificateId: "cert-002" }),
      });
      assert.equal(duplicateResponse.status, 409);
      assert.equal(stores.records.size, 1);
      assert.equal(stores.files.size, 1);

      const deniedDelete = await fetch(
        `${baseUrl}/api/certificates/${created.id}`,
        { method: "DELETE" }
      );
      assert.equal(deniedDelete.status, 401);
      const deleteResponse = await fetch(
        `${baseUrl}/api/certificates/${created.id}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      assert.equal(deleteResponse.status, 204);
      assert.equal(stores.records.size, 0);
      assert.equal(stores.files.size, 0);
      assert.equal(
        (await fetch(`${baseUrl}/api/certificates/${created.id}`)).status,
        404
      );
    });
  } finally {
    Admin.findById = originalFindById;
  }
});

test("bulk uploads keep successful files and report duplicate files per item", async () => {
  process.env.JWT_SECRET = JWT_SECRET;
  const originalFindById = Admin.findById;
  const adminId = new mongoose.Types.ObjectId();
  Admin.findById = async (id) =>
    id === adminId.toString() ? { _id: adminId, email: "admin@example.test" } : null;

  const stores = createMemoryStores();
  const app = express();
  app.use(
    "/api/certificates",
    createCertificateRoutes({
      CertificateModel: stores.CertificateModel,
      getBucket: () => stores.bucket,
    })
  );
  const token = jwt.sign(
    { type: "admin" },
    JWT_SECRET,
    {
      subject: adminId.toString(),
      issuer: TOKEN_ISSUER,
      audience: TOKEN_AUDIENCE,
      expiresIn: "1h",
    }
  );

  try {
    await withServer(app, async (baseUrl) => {
      const response = await fetch(
        `${baseUrl}/api/certificates/bulk-upload`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: createBulkForm([
            {
              metadata: {
                certificateId: "bulk-001",
                title: "First",
                issuingOrganization: "Organization",
                issueDate: "2026-01-15",
              },
            },
            {
              metadata: {
                certificateId: "bulk-002",
                title: "JPEG image",
                issuingOrganization: "Organization",
              },
              name: "certificate.jpg",
              type: "image/jpeg",
              bytes: Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x01]),
            },
            {
              metadata: {
                certificateId: "bulk-003",
                title: "PNG image",
                issuingOrganization: "Organization",
                issueDate: "2026-03-15",
              },
              name: "certificate.png",
              type: "image/png",
              bytes: Buffer.from([
                0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01,
              ]),
            },
            {
              metadata: {
                certificateId: "bulk-004",
                title: "Duplicate file",
                issuingOrganization: "Organization",
                issueDate: "2026-04-15",
              },
            },
          ]),
        }
      );
      assert.equal(response.status, 207);
      const { results } = await response.json();
      assert.deepEqual(
        results.map((result) => result.success),
        [true, true, true, false]
      );
      assert.equal(results[3].status, 409);
      assert.equal(stores.records.size, 3);
      assert.equal(stores.files.size, 3);

      const expectedFiles = [
        { bytes: PDF_BYTES, contentType: "application/pdf" },
        {
          bytes: Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x01]),
          contentType: "image/jpeg",
        },
        {
          bytes: Buffer.from([
            0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01,
          ]),
          contentType: "image/png",
        },
      ];
      for (const [index, expected] of expectedFiles.entries()) {
        const fileResponse = await fetch(
          `${baseUrl}${results[index].certificate.fileUrl}`
        );
        assert.equal(fileResponse.status, 200);
        assert.equal(
          fileResponse.headers.get("content-type"),
          expected.contentType
        );
        assert.deepEqual(
          Buffer.from(await fileResponse.arrayBuffer()),
          expected.bytes
        );
      }
    });
  } finally {
    Admin.findById = originalFindById;
  }
});
