const app = require("../src/app");
const connectDatabase = require("../src/config/db");

module.exports = async function vercelHandler(req, res) {
  try {
    await connectDatabase();
  } catch (error) {
    console.error("Database connection failed.", error.message);
    return res.status(503).json({ message: "Database unavailable." });
  }

  return app(req, res);
};
