const express = require("express");
const projectController = require("../controller/projectController");

const router = express.Router();

router.get("/", projectController.list);
router.get("/:id", projectController.getById);

module.exports = router;
