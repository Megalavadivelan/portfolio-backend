require("dotenv").config();

const mongoose = require("mongoose");
const connectDatabase = require("./src/config/db");
const Experience = require("./src/model/Experience");

const ORDERED_COMPANIES = [
  { companyKey: "oceanacademy", companyName: "Ocean Academy", displayOrder: 1 },
  {
    companyKey: "cognifyz",
    companyName: "Cognifyz Technologies",
    displayOrder: 2,
  },
  {
    companyKey: "codsoft",
    companyName: "CodSoft Technologies",
    displayOrder: 3,
  },
];

function normalizeCompanyName(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

async function reorderExperiences() {
  await connectDatabase();

  try {
    const records = await Experience.find({ type: "Internship" })
      .select("_id companyName displayOrder")
      .lean();

    const updates = ORDERED_COMPANIES.map((target) => {
      const matches = records.filter((record) =>
        normalizeCompanyName(record.companyName).includes(target.companyKey)
      );

      if (matches.length !== 1) {
        throw new Error(
          `Expected exactly one existing internship for ${target.companyName}; found ${matches.length}. No changes were made.`
        );
      }

      return { record: matches[0], displayOrder: target.displayOrder };
    });

    if (new Set(updates.map(({ record }) => record._id.toString())).size !== 3) {
      throw new Error("Company matches must refer to three distinct records. No changes were made.");
    }

    const result = await Experience.bulkWrite(
      updates.map(({ record, displayOrder }) => ({
        updateOne: {
          filter: { _id: record._id, type: "Internship" },
          update: { $set: { displayOrder } },
        },
      }))
    );

    if (result.matchedCount !== updates.length) {
      throw new Error(
        `Expected to update ${updates.length} existing internships, but matched ${result.matchedCount}.`
      );
    }

    const orderedRecords = await Experience.find({
      _id: { $in: updates.map(({ record }) => record._id) },
    })
      .select("companyName displayOrder")
      .sort({ displayOrder: 1 })
      .lean();

    console.log("Updated existing internship order:");
    for (const record of orderedRecords) {
      console.log(`${record.displayOrder}. ${record.companyName}`);
    }
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  reorderExperiences().catch((error) => {
    console.error("Experience ordering failed.", error.message);
    process.exitCode = 1;
  });
}

module.exports = reorderExperiences;
