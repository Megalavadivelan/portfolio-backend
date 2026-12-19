const express = require("express");
const { body, param } = require("express-validator");
const resumeController = require("../controller/resumeController");
const requireAdmin = require("../middleware/adminAuth");
const validateRequest = require("../middleware/validate");

const router = express.Router();
const PERSONAL_FIELDS = [
  "name",
  "title",
  "badgeText",
  "email",
  "phone",
  "githubUrl",
  "linkedinUrl",
  "resumePdfUrl",
];
const URL_FIELDS = ["githubUrl", "linkedinUrl", "resumePdfUrl", "githubLink", "liveLink"];

function onlyFields(allowedFields) {
  return body().custom((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return false;
    }
    return Object.keys(value).every((field) => allowedFields.includes(field));
  }).withMessage("Request contains unsupported fields.");
}

function requiredText(field, maxLength) {
  return body(field)
    .isString()
    .withMessage(`${field} must be a string.`)
    .bail()
    .trim()
    .isLength({ min: 1, max: maxLength })
    .withMessage(`${field} is required and must be at most ${maxLength} characters.`);
}

function optionalText(field, maxLength) {
  return body(field)
    .optional()
    .isString()
    .withMessage(`${field} must be a string.`)
    .bail()
    .trim()
    .isLength({ max: maxLength })
    .withMessage(`${field} must be at most ${maxLength} characters.`);
}

function optionalUrl(field) {
  return body(field)
    .optional()
    .isString()
    .withMessage(`${field} must be a string.`)
    .bail()
    .trim()
    .isLength({ max: 2048 })
    .bail()
    .custom((value) => {
      if (value === "") return true;
      try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:";
      } catch {
        return false;
      }
    })
    .withMessage(`${field} must be an HTTP or HTTPS URL.`);
}

function optionalStringArray(field, maxItems, maxLength) {
  return [
    body(field)
      .optional()
      .isArray({ max: maxItems })
      .withMessage(`${field} must be an array with at most ${maxItems} items.`),
    body(`${field}.*`)
      .isString()
      .withMessage(`${field} items must be strings.`)
      .bail()
      .trim()
      .isLength({ min: 1, max: maxLength })
      .withMessage(`${field} items must be 1-${maxLength} characters.`),
  ];
}

function requireAtLeastOneField(fields) {
  return body().custom((value) =>
    fields.some((field) => Object.prototype.hasOwnProperty.call(value, field))
  ).withMessage("At least one supported field is required.");
}

function collectionIdValidation() {
  return param("id").isMongoId().withMessage("Resume item id is invalid.");
}

router.get("/", resumeController.getPublicResume);

router.put(
  "/profile",
  requireAdmin,
  [
    onlyFields(["personalInfo", "summary"]),
    body("personalInfo")
      .optional()
      .custom(
        (value) =>
          value !== null &&
          typeof value === "object" &&
          !Array.isArray(value) &&
          Object.keys(value).every((field) => PERSONAL_FIELDS.includes(field))
      )
      .withMessage("Personal information contains unsupported fields."),
    ...PERSONAL_FIELDS.map((field) =>
      field === "email"
        ? body(`personalInfo.${field}`)
            .optional()
            .isString()
            .bail()
            .trim()
            .isLength({ max: 254 })
            .bail()
            .custom(
              (value) =>
                value === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
            )
            .withMessage("Email must be valid.")
        : URL_FIELDS.includes(field)
          ? optionalUrl(`personalInfo.${field}`)
          : optionalText(`personalInfo.${field}`, field === "phone" ? 40 : 200)
    ),
    optionalText("summary", 10000),
    body().custom(
      (value) =>
        Object.prototype.hasOwnProperty.call(value, "summary") ||
        (value.personalInfo &&
          Object.keys(value.personalInfo).length > 0)
    ).withMessage("Provide personalInfo fields or a summary."),
  ],
  validateRequest,
  resumeController.updateProfile
);

router.put(
  "/skills",
  requireAdmin,
  [
    onlyFields(["skills"]),
    body("skills")
      .isArray({ max: 50 })
      .withMessage("Skills must be an array with at most 50 categories."),
    body("skills.*.category")
      .isString()
      .withMessage("Skill category must be a string.")
      .bail()
      .trim()
      .isLength({ min: 1, max: 100 })
      .withMessage("Skill category is required and must be at most 100 characters."),
    body("skills.*.items")
      .isArray({ max: 100 })
      .withMessage("Each skills category must have an items array."),
    body("skills.*.items.*")
      .isString()
      .withMessage("Skill items must be strings.")
      .bail()
      .trim()
      .isLength({ min: 1, max: 100 })
      .withMessage("Skill items must be 1-100 characters."),
  ],
  validateRequest,
  resumeController.updateSkills
);

router.post(
  "/education",
  requireAdmin,
  [
    onlyFields(["degree", "institution", "duration", "score"]),
    requiredText("degree", 200),
    requiredText("institution", 200),
    requiredText("duration", 100),
    optionalText("score", 100),
  ],
  validateRequest,
  resumeController.createEducation
);
router.put(
  "/education/:id",
  requireAdmin,
  [
    collectionIdValidation(),
    onlyFields(["degree", "institution", "duration", "score"]),
    requireAtLeastOneField(["degree", "institution", "duration", "score"]),
    optionalText("degree", 200),
    optionalText("institution", 200),
    optionalText("duration", 100),
    optionalText("score", 100),
  ],
  validateRequest,
  resumeController.updateEducation
);
router.delete(
  "/education/:id",
  requireAdmin,
  collectionIdValidation(),
  validateRequest,
  resumeController.deleteEducation
);

router.put(
  "/certifications",
  requireAdmin,
  [
    onlyFields(["certifications"]),
    body("certifications")
      .isArray({ max: 100 })
      .withMessage("Certifications must be an array with at most 100 items."),
    body("certifications.*")
      .isString()
      .withMessage("Certification entries must be strings.")
      .bail()
      .trim()
      .isLength({ min: 1, max: 300 })
      .withMessage("Certification entries must be 1-300 characters."),
  ],
  validateRequest,
  resumeController.updateCertifications
);

const internshipFields = ["role", "company", "duration", "bullets", "tags"];
router.post(
  "/internships",
  requireAdmin,
  [
    onlyFields(internshipFields),
    requiredText("role", 200),
    requiredText("company", 200),
    requiredText("duration", 100),
    ...optionalStringArray("bullets", 50, 1000),
    ...optionalStringArray("tags", 50, 100),
  ],
  validateRequest,
  resumeController.createInternship
);
router.put(
  "/internships/:id",
  requireAdmin,
  [
    collectionIdValidation(),
    onlyFields(internshipFields),
    requireAtLeastOneField(internshipFields),
    optionalText("role", 200),
    optionalText("company", 200),
    optionalText("duration", 100),
    ...optionalStringArray("bullets", 50, 1000),
    ...optionalStringArray("tags", 50, 100),
  ],
  validateRequest,
  resumeController.updateInternship
);
router.delete(
  "/internships/:id",
  requireAdmin,
  collectionIdValidation(),
  validateRequest,
  resumeController.deleteInternship
);

const projectFields = [
  "title",
  "category",
  "iconName",
  "description",
  "githubLink",
  "liveLink",
];
router.post(
  "/projects",
  requireAdmin,
  [
    onlyFields(projectFields),
    requiredText("title", 200),
    requiredText("category", 100),
    optionalText("iconName", 100),
    optionalText("description", 5000),
    optionalUrl("githubLink"),
    optionalUrl("liveLink"),
  ],
  validateRequest,
  resumeController.createProject
);
router.put(
  "/projects/:id",
  requireAdmin,
  [
    collectionIdValidation(),
    onlyFields(projectFields),
    requireAtLeastOneField(projectFields),
    optionalText("title", 200),
    optionalText("category", 100),
    optionalText("iconName", 100),
    optionalText("description", 5000),
    optionalUrl("githubLink"),
    optionalUrl("liveLink"),
  ],
  validateRequest,
  resumeController.updateProject
);
router.delete(
  "/projects/:id",
  requireAdmin,
  collectionIdValidation(),
  validateRequest,
  resumeController.deleteProject
);

module.exports = router;
