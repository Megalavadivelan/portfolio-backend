const express = require("express");
const { body, param } = require("express-validator");
const skillController = require("../controller/skillController");
const validateRequest = require("../middleware/validate");
const protectPublicUser = require("../middleware/auth");

const router = express.Router();

router.get("/", skillController.list);

router.post(
  "/",
  protectPublicUser,
  [
    body("name")
      .isString()
      .withMessage("Name is required.")
      .trim()
      .notEmpty()
      .withMessage("Name is required."),
    body("category")
      .isIn(skillController.ALLOWED_CATEGORIES)
      .withMessage("Invalid category."),
    body("proficiency")
      .custom(
        (value) =>
          typeof value === "number" &&
          Number.isFinite(value) &&
          value >= 0 &&
          value <= 100
      )
      .withMessage("Proficiency must be a number between 0 and 100."),
  ],
  validateRequest,
  skillController.create
);

router.patch(
  "/:id",
  protectPublicUser,
  [
    param("id").isMongoId().withMessage("Skill id is invalid."),
    body("name")
      .optional()
      .isString()
      .withMessage("Name must be a string.")
      .trim()
      .notEmpty()
      .withMessage("Name is required."),
    body("category")
      .optional()
      .isIn(skillController.ALLOWED_CATEGORIES)
      .withMessage("Invalid category."),
    body("proficiency")
      .optional()
      .custom(
        (value) =>
          typeof value === "number" &&
          Number.isFinite(value) &&
          value >= 0 &&
          value <= 100
      )
      .withMessage("Proficiency must be a number between 0 and 100."),
    body().custom((value) =>
      ["name", "category", "proficiency"].some(
        (field) => value[field] !== undefined
      )
    ).withMessage("At least one skill field is required."),
  ],
  validateRequest,
  skillController.update
);

router.delete(
  "/:id",
  protectPublicUser,
  param("id").isMongoId().withMessage("Skill id is invalid."),
  validateRequest,
  skillController.remove
);

module.exports = router;
