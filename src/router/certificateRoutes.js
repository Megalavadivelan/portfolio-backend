const express = require("express");
const multer = require("multer");
const { param } = require("express-validator");
const requireAdmin = require("../middleware/adminAuth");
const validateRequest = require("../middleware/validate");
const {
  createCertificateController,
  MAX_FILE_SIZE,
} = require("../controller/certificateController");

const MAX_BULK_FILES = 10;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: MAX_BULK_FILES,
    fields: 10,
    fieldSize: 64 * 1024,
  },
});

function runUpload(middleware) {
  return (req, res, next) =>
    middleware(req, res, (error) => {
      if (!error) return next();
      if (error instanceof multer.MulterError) {
        const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
        return res.status(status).json({
          message:
            status === 413
              ? "Certificate file must not exceed 4 MiB."
              : "Invalid certificate upload request.",
        });
      }
      return next(error);
    });
}

function certificateId() {
  return param("id").isMongoId().withMessage("Certificate ID is invalid.");
}

function createCertificateRoutes(options) {
  const router = express.Router();
  const controller = createCertificateController(options);

  router.get("/", controller.list);
  router.get("/:id/file", certificateId(), validateRequest, controller.getFile);
  router.get("/:id", certificateId(), validateRequest, controller.getById);
  router.post(
    "/bulk-upload",
    requireAdmin,
    runUpload(upload.array("files", MAX_BULK_FILES)),
    controller.bulkUpload
  );
  router.post(
    "/",
    requireAdmin,
    runUpload(upload.single("file")),
    controller.create
  );
  router.delete(
    "/:id",
    requireAdmin,
    certificateId(),
    validateRequest,
    controller.remove
  );

  return router;
}

module.exports = createCertificateRoutes;
