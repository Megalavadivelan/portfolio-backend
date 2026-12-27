require("dotenv").config();

const mongoose = require("mongoose");
const connectDatabase = require("./src/config/db");
const seedExperiences = require("./src/service/experienceSeedService");

async function run() {
  await connectDatabase();

  try {
    await seedExperiences();
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  run().catch((error) => {
    console.error("Experience seeding failed.", error.message);
    process.exitCode = 1;
  });
}

module.exports = run;
