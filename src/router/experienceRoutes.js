const express = require("express");
const { body, param } = require("express-validator");
const experienceController = require("../controller/experienceController");
const validateRequest = require("../middleware/validate");
const { protectAdmin } = require("../middleware/auth");

const router = express.Router();
const EXPERIENCE_FIELDS = experienceController.EXPERIENCE_FIELDS;

function onlyExperienceFields() {
  return body()
    .custom(
      (value) =>
        value &&
        typeof value === "object" &&
        !Array.isArray(value) &&
        Object.keys(value).every((field) => EXPERIENCE_FIELDS.includes(field))
    )
    .withMessage("Request contains unsupported fields.");
}

function textField(field, { required = false, maxLength }) {
  const validator = body(field);
  if (!required) validator.optional({ nullable: true });

  return validator
    .isString()
    .withMessage(`${field} must be a string.`)
    .bail()
    .trim()
    .isLength({ ...(required ? { min: 1 } : {}), max: maxLength })
    .withMessage(
      required
        ? `${field} is required and must be at most ${maxLength} characters.`
        : `${field} must be at most ${maxLength} characters.`
    );
}

function dateField(field, { required = false } = {}) {
  const validator = body(field);
  if (!required) validator.optional({ nullable: true });

  return validator
    .isISO8601({ strict: true })
    .withMessage(`${field} must be a valid ISO date.`)
    .bail()
    .toDate();
}

function descriptionFields({ required = false } = {}) {
  const description = body("description");
  if (!required) description.optional();

  return [
    description
      .isArray(required ? { min: 1, max: 50 } : { max: 50 })
      .withMessage("Description must be an array of up to 50 bullet points."),
    body("description.*")
      .isString()
      .withMessage("Description bullet points must be strings.")
      .bail()
      .trim()
      .isLength({ min: 1, max: 2000 })
      .withMessage("Description bullet points must be 1-2000 characters."),
  ];
}

function experienceId() {
  return param("id").isMongoId().withMessage("Experience id is invalid.");
}

const createValidation = [
  onlyExperienceFields(),
  body("type")
    .isIn(["Internship", "Work Experience"])
    .withMessage("Type must be Internship or Work Experience."),
  textField("role", { required: true, maxLength: 200 }),
  textField("companyName", { required: true, maxLength: 200 }),
  dateField("startDate", { required: true }),
  dateField("endDate"),
  textField("duration", { required: true, maxLength: 100 }),
  body("displayOrder")
    .optional()
    .isInt({ min: 1, max: 100000 })
    .withMessage("Display order must be a positive integer.")
    .toInt(),
  ...descriptionFields({ required: true }),
  textField("iconType", { required: true, maxLength: 80 }),
  textField("domain", { maxLength: 200 }),
  textField("logo", { maxLength: 2048 }),
  textField("offerLetter", { maxLength: 2048 }),
  textField("bonafideCertificate", { maxLength: 2048 }),
];

const updateValidation = [
  experienceId(),
  onlyExperienceFields(),
  body().custom((value) =>
    value &&
    EXPERIENCE_FIELDS.some((field) =>
      Object.prototype.hasOwnProperty.call(value, field)
    )
  ).withMessage("At least one experience field is required."),
  body("type")
    .optional()
    .isIn(["Internship", "Work Experience"])
    .withMessage("Type must be Internship or Work Experience."),
  textField("role", { maxLength: 200 }),
  textField("companyName", { maxLength: 200 }),
  dateField("startDate"),
  dateField("endDate"),
  textField("duration", { maxLength: 100 }),
  body("displayOrder")
    .optional()
    .isInt({ min: 1, max: 100000 })
    .withMessage("Display order must be a positive integer.")
    .toInt(),
  ...descriptionFields(),
  textField("iconType", { maxLength: 80 }),
  textField("domain", { maxLength: 200 }),
  textField("logo", { maxLength: 2048 }),
  textField("offerLetter", { maxLength: 2048 }),
  textField("bonafideCertificate", { maxLength: 2048 }),
];

router.get("/", experienceController.list);
router.get(
  "/:id",
  experienceId(),
  validateRequest,
  experienceController.getById
);
router.post(
  "/",
  protectAdmin,
  createValidation,
  validateRequest,
  experienceController.create
);
router.patch(
  "/:id",
  protectAdmin,
  updateValidation,
  validateRequest,
  experienceController.update
);
router.put(
  "/:id",
  protectAdmin,
  updateValidation,
  validateRequest,
  experienceController.update
);
router.delete(
  "/:id",
  protectAdmin,
  experienceId(),
  validateRequest,
  experienceController.remove
);

module.exports = router;
