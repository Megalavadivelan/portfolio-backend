const express = require("express");
const { createReadStream } = require("node:fs");
const path = require("node:path");

const DEFAULT_RESUME_PATH = path.join(__dirname, "..", "data", "resume.pdf");

function createResumePdfRoutes(resumePath = DEFAULT_RESUME_PATH) {
  const router = express.Router();

  function serveResume(download = false) {
    return (req, res, next) => {
      const stream = createReadStream(resumePath);
      stream.once("error", (error) => {
        if (error.code === "ENOENT") {
          return res.status(404).json({ message: "Resume PDF not found." });
        }
        return next(error);
      });

      res.set("Content-Type", "application/pdf");
      if (download) {
        res.set(
          "Content-Disposition",
          'attachment; filename="Megala_V_Resume.pdf"'
        );
      }

      return stream.pipe(res);
    };
  }

  router.get("/", serveResume());
  router.get("/download", serveResume(true));

  return router;
}

module.exports = createResumePdfRoutes;
