const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { body } = require("express-validator");
const authController = require("../controller/authController");
const requireAdmin = require("../middleware/adminAuth");
const validateRequest = require("../middleware/validate");
const rateLimitKey = require("../config/rateLimit");

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: rateLimitKey,
  message: { message: "Too many login attempts. Please try again later." },
});

router.get("/profile", requireAdmin, authController.profile);

router.post(
  "/login",
  loginLimiter,
  [
    body("email")
      .isString()
      .withMessage("Email is required.")
      .trim()
      .isEmail()
      .withMessage("Enter a valid email.")
      .normalizeEmail(),
    body("password")
      .isString()
      .withMessage("Password is required.")
      .notEmpty()
      .withMessage("Password is required.")
      .isLength({ max: 256 })
      .withMessage("Password is too long."),
  ],
  validateRequest,
  authController.login
);

module.exports = router;
