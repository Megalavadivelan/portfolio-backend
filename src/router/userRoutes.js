const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { body, param } = require("express-validator");
const validateRequest = require("../middleware/validate");
const { protectPublicUser } = require("../middleware/auth");
const userController = require("../controller/userController");

const router = express.Router();

const passwordPattern =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many attempts. Please try again later." },
});

router.post(
  "/signup",
  authLimiter,
  [
    body("name")
      .isString()
      .withMessage("Name is required.")
      .trim()
      .isLength({ min: 2, max: 100 })
      .withMessage("Name must be between 2 and 100 characters."),
    body("email")
      .isString()
      .withMessage("Email is required.")
      .trim()
      .isEmail()
      .withMessage("Enter a valid email.")
      .normalizeEmail(),
    body("password")
      .isString()
      .matches(passwordPattern)
      .withMessage("Password does not meet requirements."),
    body("confirmPassword")
      .isString()
      .custom((value, { req }) => value === req.body.password)
      .withMessage("Passwords do not match."),
    body("acceptTerms")
      .isBoolean()
      .custom((value) => value === true)
      .withMessage("Please accept the terms."),
    body("role").not().exists().withMessage("Role is not accepted."),
  ],
  validateRequest,
  userController.signup
);

router.post(
  "/login",
  authLimiter,
  [
    body("email")
      .isString()
      .trim()
      .isEmail()
      .withMessage("Enter a valid email.")
      .normalizeEmail(),
    body("password").isString().notEmpty().withMessage("Password is required."),
    body("remember").optional().isBoolean().withMessage("Invalid remember value."),
  ],
  validateRequest,
  userController.login
);

router.post(
  "/google",
  [
    body("credential")
      .isString()
      .trim()
      .notEmpty()
      .withMessage("Google credential is required."),
  ],
  validateRequest,
  userController.googleAuth
);

router.get("/profile", protectPublicUser, userController.profile);

router.post("/logout", userController.logout);

router.post(
  "/forgot-password",
  [
    body("email")
      .isString()
      .trim()
      .isEmail()
      .withMessage("Enter a valid email.")
      .normalizeEmail(),
  ],
  validateRequest,
  userController.forgotPassword
);

router.post(
  "/reset-password/:token",
  [
    param("token")
      .isString()
      .matches(/^[a-f0-9]{64}$/i)
      .withMessage("Password reset link is invalid or expired."),
    body("password")
      .isString()
      .matches(passwordPattern)
      .withMessage("Password does not meet requirements."),
  ],
  validateRequest,
  userController.resetPassword
);

module.exports = router;
