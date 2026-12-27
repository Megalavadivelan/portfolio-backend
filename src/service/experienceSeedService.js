const Experience = require("../model/Experience");
const initialExperiences = require("../data/initialExperiences");

async function seedExperiences() {
  await Experience.init();

  for (const experience of initialExperiences) {
    const identity = {
      type: experience.type,
      companyName: experience.companyName,
      role: experience.role,
    };
    const result = await Experience.updateOne(
      identity,
      { $setOnInsert: experience },
      { upsert: true, runValidators: true }
    );

    if (result.upsertedCount > 0) {
      console.log(`Seeded experience: ${experience.companyName}.`);
    }
  }
}

module.exports = seedExperiences;
