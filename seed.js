require("dotenv").config();

const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const connectDatabase = require("./src/config/db");
const Admin = require("./src/model/Admin");
const Resume = require("./src/model/Resume");
const initialResume = require("./src/data/initialResume");

const MIN_ADMIN_PASSWORD_LENGTH = 12;

async function seed() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD are required.");
  }
  if (
    password.length < MIN_ADMIN_PASSWORD_LENGTH ||
    !/[a-z]/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/\d/.test(password) ||
    !/[^A-Za-z0-9]/.test(password)
  ) {
    throw new Error(
      "ADMIN_PASSWORD must be at least 12 characters and include upper/lowercase letters, a number, and a symbol."
    );
  }

  await connectDatabase();

  try {
    const existingAdmin = await Admin.findOne({ email });
    if (!existingAdmin) {
      const adminCount = await Admin.countDocuments();
      if (adminCount > 0) {
        throw new Error(
          "An Admin already exists. Refusing to seed a different admin account."
        );
      }

      const passwordHash = await bcrypt.hash(password, 12);
      await Admin.create({ email, password: passwordHash });
      console.log("Initial admin account created.");
    } else {
      console.log("Admin account already exists; password was not changed.");
    }

    const resume = await Resume.findOne({ key: "primary" });
    if (!resume) {
      await Resume.create({ key: "primary", ...initialResume });
      console.log("Initial resume data created.");
    } else {
      console.log("Resume data already exists; existing content was not changed.");
    }
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  seed().catch((error) => {
    console.error("Seed failed.", error.message);
    process.exitCode = 1;
  });
}

module.exports = seed;
