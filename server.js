const dns = require("dns");

// Fix MongoDB Atlas SRV DNS resolution
dns.setServers(["8.8.8.8", "1.1.1.1"]);

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const dotenv = require("dotenv");
const cookieParser = require("cookie-parser");

const userRoutes = require("./src/router/userRoutes");
const skillRoutes = require("./src/router/skillRoutes");

dotenv.config();

const app = express();

// Middleware
app.use(
  cors({
    origin: [
      "https://portfolio-frontend-nine-fawn.vercel.app",
      "http://localhost:5173",
    ],
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(express.json());
app.use(cookieParser());

// Test route
app.get("/", (req, res) => {
  res.send("Portfolio Backend is Running!");
});

// API Routes
app.use("/api/users", userRoutes);
app.use("/api/skills", skillRoutes);

// Error Handler
app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  console.error("Unhandled backend request error.", error);
  return res.status(500).json({
    message: "Unable to process request.",
  });
});

// Start Server after MongoDB connection
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB Connected Successfully");

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("MongoDB Connection Failed:", error);
  }
};

startServer();
