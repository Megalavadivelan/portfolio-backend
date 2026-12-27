const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const cookieParser = require("cookie-parser");

const authRoutes = require("./router/authRoutes");
const certificateRoutes = require("./router/certificateRoutes");
const createResumePdfRoutes = require("./router/resumePdfRoutes");
const userRoutes = require("./router/userRoutes");
const skillRoutes = require("./router/skillRoutes");
const experienceRoutes = require("./router/experienceRoutes");
const projectRoutes = require("./router/projectRoutes");

const app = express();
app.set("trust proxy", 1);

const allowedOrigins = new Set([
  process.env.FRONTEND_URL,
  "https://portfolio-frontend-nine-fawn.vercel.app",
].filter(Boolean));

function isLocalDevelopmentOrigin(origin) {
  if (process.env.NODE_ENV === "production") {
    return false;
  }

  try {
    const url = new URL(origin);
    return (
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]", "::1"].includes(url.hostname)
    );
  } catch {
    return false;
  }
}

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    frameguard: false,
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        "frame-ancestors": [
          "'self'",
          "http://localhost:*",
          "http://127.0.0.1:*",
          ...allowedOrigins,
        ],
      },
    },
  })
);
app.use(
  cors({
    origin(origin, callback) {
      if (
        !origin ||
        allowedOrigins.has(origin) ||
        isLocalDevelopmentOrigin(origin)
      ) {
        return callback(null, true);
      }

      return callback(null, false);
    },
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
app.use("/api/certificates", certificateRoutes());
app.use("/api/resume", createResumePdfRoutes());
app.use("/api/users", userRoutes);
app.use("/api/skills", skillRoutes);
app.use("/api/experiences", experienceRoutes);
app.use("/api/projects", projectRoutes);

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
