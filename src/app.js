const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const cookieParser = require("cookie-parser");

const authRoutes = require("./router/authRoutes");
const resumeRoutes = require("./router/resumeRoutes");
const userRoutes = require("./router/userRoutes");
const skillRoutes = require("./router/skillRoutes");

const app = express();
const allowedOrigins = [
  process.env.FRONTEND_URL,
  "https://portfolio-frontend-nine-fawn.vercel.app",
  "http://localhost:5173",
].filter(Boolean);

app.use(helmet());
app.use(
  cors({
    origin: [...new Set(allowedOrigins)],
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.use(express.json());
app.use(cookieParser());

app.get("/", (req, res) => {
  res.send("Portfolio Backend is Running!");
});

app.use("/api/auth", authRoutes);
app.use("/api/resume", resumeRoutes);
app.use("/api/users", userRoutes);
app.use("/api/skills", skillRoutes);

app.use((req, res) => {
  return res.status(404).json({ message: "Route not found." });
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const status =
    error.type === "entity.parse.failed"
      ? 400
      : error.name === "ValidationError"
        ? 400
        : error.code === 11000
          ? 409
          : 500;

  if (status === 500) {
    console.error("Unhandled backend request error.", error);
  }

  return res.status(status).json({
    message:
      status === 400
        ? "Invalid request."
        : status === 409
          ? "A record with these values already exists."
          : "Unable to process request.",
  });
});

module.exports = app;
