const crypto = require("node:crypto");
const path = require("node:path");
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const mongoose = require("mongoose");
const { GridFSBucket } = require("mongodb");
const Certificate = require("../model/Certificate");

const MAX_FILE_SIZE = 4 * 1024 * 1024;
const ALLOWED_FILES = {
  "application/pdf": { extension: ".pdf", signature: "%PDF-" },
  "image/jpeg": { extension: ".jpg", signature: Buffer.from([0xff, 0xd8, 0xff]) },
  "image/png": {
    extension: ".png",
    signature: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
};
const GRIDFS_BUCKET_NAME = "certificateFiles";

function getGridFSBucket() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    throw new Error("MongoDB connection is not available.");
  }

  return new GridFSBucket(mongoose.connection.db, {
    bucketName: GRIDFS_BUCKET_NAME,
  });
}

function invalidRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function validateFile(file) {
  const fileInfo = ALLOWED_FILES[file.mimetype];
  const extension = path.extname(file.originalname).toLowerCase();
  if (!fileInfo || ![".jpg", ".jpeg", ".png", ".pdf"].includes(extension)) {
    throw invalidRequest("Only PDF, JPG, and PNG files are accepted.");
  }

  const signatureMatches =
    typeof fileInfo.signature === "string"
      ? file.buffer.subarray(0, fileInfo.signature.length).toString("ascii") ===
        fileInfo.signature
      : file.buffer.subarray(0, fileInfo.signature.length).equals(fileInfo.signature);
  const extensionMatches =
    extension === fileInfo.extension ||
    (file.mimetype === "image/jpeg" && extension === ".jpeg");

  if (!signatureMatches || !extensionMatches) {
    throw invalidRequest("File content does not match its declared type.");
  }

  return file.mimetype;
}

function sanitizeFileName(originalName, fileType) {
  const baseName = path.basename(originalName.replace(/\\/g, "/"));
  const extension = path.extname(baseName).toLowerCase();
  const expectedExtension = ALLOWED_FILES[fileType].extension;
  const stem = path
    .basename(baseName, extension)
    .replace(/[^A-Za-z0-9_-]/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 150);

  return `${stem || "certificate"}${expectedExtension}`;
}

function normalizeMetadata(source) {
  if (!source || typeof source !== "object" || Array.isArray(source)) {
    throw invalidRequest("Certificate metadata must be an object.");
  }

  const allowedFields = [
    "certificateId",
    "title",
    "issuingOrganization",
    "issueDate",
    "description",
  ];
  if (Object.keys(source).some((field) => !allowedFields.includes(field))) {
    throw invalidRequest("Certificate metadata contains unsupported fields.");
  }

  const title =
    typeof source.title === "string" ? source.title.trim() : "";
  const issuingOrganization =
    typeof source.issuingOrganization === "string"
      ? source.issuingOrganization.trim()
      : "";
  const issueDateText =
    typeof source.issueDate === "string" ? source.issueDate.trim() : "";
  const description =
    source.description === undefined ? "" : source.description;
  const certificateId =
    source.certificateId === undefined
      ? crypto.randomUUID()
      : typeof source.certificateId === "string"
        ? source.certificateId.trim()
        : "";

  if (!title || title.length > 200) {
    throw invalidRequest("Title is required and must be at most 200 characters.");
  }
  if (!issuingOrganization || issuingOrganization.length > 200) {
    throw invalidRequest(
      "Issuing organization is required and must be at most 200 characters."
    );
  }
  if (
    issueDateText &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(issueDateText) ||
      Number.isNaN(Date.parse(`${issueDateText}T00:00:00.000Z`)) ||
      new Date(`${issueDateText}T00:00:00.000Z`).toISOString().slice(0, 10) !==
        issueDateText)
  ) {
    throw invalidRequest("Issue date must be a valid YYYY-MM-DD date.");
  }
  if (typeof description !== "string" || description.trim().length > 2000) {
    throw invalidRequest("Description must be a string of at most 2000 characters.");
  }
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(certificateId)) {
    throw invalidRequest(
      "Certificate ID must contain only letters, numbers, underscores, or hyphens."
    );
  }

  return {
    certificateId,
    title,
    issuingOrganization,
    issueDate: issueDateText
      ? new Date(`${issueDateText}T00:00:00.000Z`)
      : undefined,
    description: description.trim(),
  };
}

function publicCertificate(certificate, req) {
  const id = certificate._id.toString();
  const fileUrl = `${req.baseUrl}/${id}/file`;

  return {
    id,
    certificateId: certificate.certificateId,
    title: certificate.title,
    issuingOrganization: certificate.issuingOrganization,
    issueDate: certificate.issueDate,
    description: certificate.description,
    fileId: certificate.fileId.toString(),
    fileType: certificate.fileType,
    fileName: certificate.fileName,
    createdAt: certificate.createdAt,
    fileUrl,
    downloadUrl: `${fileUrl}?download=true`,
  };
}

function isDuplicateKey(error) {
  return error?.code === 11000;
}

async function uploadToGridFS(bucket, file, fileType, fileName) {
  const uploadStream = bucket.openUploadStream(fileName, {
    metadata: { fileType },
  });
  try {
    await pipeline(Readable.from([file.buffer]), uploadStream);
  } catch (error) {
    try {
      await uploadStream.abort();
    } catch (cleanupError) {
      console.error(
        `Partial GridFS upload ${uploadStream.id.toString()} could not be aborted.`,
        cleanupError
      );
      throw new Error("Certificate upload failed and its partial file needs cleanup.", {
        cause: error,
      });
    }
    throw error;
  }
  return uploadStream.id;
}

function createCertificateController({
  CertificateModel = Certificate,
  getBucket = getGridFSBucket,
} = {}) {
  async function createOne(file, metadata, req) {
    const fileType = validateFile(file);
    const fileName = sanitizeFileName(file.originalname, fileType);
    const fileHash = crypto.createHash("sha256").update(file.buffer).digest("hex");

    const duplicate = await CertificateModel.findOne({
      $or: [{ certificateId: metadata.certificateId }, { fileHash }],
    }).lean();
    if (duplicate) {
      const error = new Error("A certificate with this ID or file already exists.");
      error.statusCode = 409;
      throw error;
    }

    const bucket = getBucket();
    const fileId = await uploadToGridFS(bucket, file, fileType, fileName);

    let certificate;
    try {
      certificate = await CertificateModel.create({
        ...metadata,
        fileId,
        fileType,
        fileName,
        fileHash,
      });
    } catch (error) {
      try {
        await bucket.delete(fileId);
      } catch (cleanupError) {
        console.error(
          `Certificate ${fileId.toString()} metadata save failed and its GridFS file could not be removed.`,
          cleanupError
        );
        throw new Error(
          "Certificate could not be saved and its uploaded file needs cleanup.",
          { cause: error }
        );
      }

      if (isDuplicateKey(error)) {
        const duplicateError = new Error(
          "A certificate with this ID or file already exists."
        );
        duplicateError.statusCode = 409;
        throw duplicateError;
      }
      throw error;
    }

    return publicCertificate(certificate, req);
  }

  async function list(req, res, next) {
    try {
      const certificates = await CertificateModel.find()
        .sort({ issueDate: -1, createdAt: -1 })
        .lean();
      return res.json({
        certificates: certificates.map((certificate) =>
          publicCertificate(certificate, req)
        ),
      });
    } catch (error) {
      return next(error);
    }
  }

  async function getById(req, res, next) {
    try {
      const certificate = await CertificateModel.findById(req.params.id).lean();
      if (!certificate) {
        return res.status(404).json({ message: "Certificate not found." });
      }

      return res.json({ certificate: publicCertificate(certificate, req) });
    } catch (error) {
      return next(error);
    }
  }

  async function getFile(req, res, next) {
    try {
      const certificate = await CertificateModel.findById(req.params.id).lean();
      if (!certificate) {
        return res.status(404).json({ message: "Certificate not found." });
      }

      const bucket = getBucket();
      const fileCursor = bucket.find({ _id: certificate.fileId });
      const file = await fileCursor.next();
      await fileCursor.close();
      if (!file) {
        return res.status(404).json({ message: "Certificate file not found." });
      }

      const disposition = req.query.download === "true" ? "attachment" : "inline";
      res.set({
        "Content-Type": certificate.fileType,
        "Content-Disposition": `${disposition}; filename="${certificate.fileName}"`,
        "X-Content-Type-Options": "nosniff",
      });
      return pipeline(
        bucket.openDownloadStream(certificate.fileId),
        res
      ).catch(next);
    } catch (error) {
      return next(error);
    }
  }

  async function create(req, res, next) {
    try {
      if (!req.file) {
        throw invalidRequest("A certificate file is required in the 'file' field.");
      }
      if (req.file.size > MAX_FILE_SIZE) {
        return res.status(413).json({
          message: "Certificate file must not exceed 4 MiB.",
        });
      }

      const metadata = normalizeMetadata(req.body);
      const certificate = await createOne(req.file, metadata, req);
      return res.status(201).json({ certificate });
    } catch (error) {
      if (error.statusCode) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      if (isDuplicateKey(error)) {
        return res.status(409).json({
          message: "A certificate with this ID or file already exists.",
        });
      }
      return next(error);
    }
  }

  async function bulkUpload(req, res, next) {
    try {
      const files = req.files || [];
      if (files.length === 0) {
        throw invalidRequest("At least one file is required in the 'files' field.");
      }
      if (files.reduce((total, file) => total + file.size, 0) > MAX_FILE_SIZE) {
        return res.status(413).json({
          message: "Combined certificate files must not exceed 4 MiB.",
        });
      }

      let metadata;
      try {
        metadata = JSON.parse(req.body.certificates);
      } catch {
        throw invalidRequest(
          "The 'certificates' field must be a JSON array of metadata objects."
        );
      }
      if (!Array.isArray(metadata) || metadata.length !== files.length) {
        throw invalidRequest(
          "Provide one metadata object in 'certificates' for each uploaded file, in the same order."
        );
      }

      const results = [];
      for (let index = 0; index < files.length; index += 1) {
        try {
          const normalized = normalizeMetadata(metadata[index]);
          const certificate = await createOne(files[index], normalized, req);
          results.push({ index, success: true, certificate });
        } catch (error) {
          const status = error.statusCode || (isDuplicateKey(error) ? 409 : 500);
          if (status === 500) {
            console.error("Certificate bulk upload item failed.", error);
          }
          results.push({
            index,
            success: false,
            status,
            message:
              status === 500
                ? "Unable to save this certificate."
                : error.message,
          });
        }
      }

      const hasFailures = results.some((result) => !result.success);
      return res.status(hasFailures ? 207 : 201).json({ results });
    } catch (error) {
      if (error.statusCode) {
        return res.status(error.statusCode).json({ message: error.message });
      }
      return next(error);
    }
  }

  async function remove(req, res, next) {
    try {
      const certificate = await CertificateModel.findById(req.params.id);
      if (!certificate) {
        return res.status(404).json({ message: "Certificate not found." });
      }

      await certificate.deleteOne();
      try {
        await getBucket().delete(certificate.fileId);
      } catch (error) {
        if (error.code !== "FileNotFound" && error.codeName !== "FileNotFound") {
          try {
            await CertificateModel.create(certificate.toObject());
          } catch (restoreError) {
            console.error(
              "Certificate file deletion failed and metadata could not be restored.",
              restoreError
            );
            return next(
              new Error(
                "Certificate deletion failed and metadata needs repair.",
                { cause: error }
              )
            );
          }
          return next(error);
        }
      }

      return res.status(204).send();
    } catch (error) {
      return next(error);
    }
  }

  return { list, getById, getFile, create, bulkUpload, remove };
}

module.exports = {
  createCertificateController,
  MAX_FILE_SIZE,
  normalizeMetadata,
  sanitizeFileName,
  validateFile,
};
