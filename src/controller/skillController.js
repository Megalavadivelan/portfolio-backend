const mongoose = require("mongoose");

const ALLOWED_CATEGORIES = [
  "Programming Languages",
  "Frontend Development",
  "Backend Development",
  "Database",
  "AI",
  "Others",
];

const CATEGORY_MAP = {
  "programming languages": "Programming Languages",
  "frontend development": "Frontend Development",
  "backend development": "Backend Development",
  database: "Database",
  ai: "AI",
  "tools & cloud": "AI",
  others: "Others",
};

function publicCategory(value) {
  if (typeof value !== "string") {
    return null;
  }

  return CATEGORY_MAP[value.trim().toLowerCase()] || null;
}

function caseInsensitiveName(name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${escaped}$`, "i");
}

function publicSkill(record) {
  const category = publicCategory(record.category);
  if (typeof record.name !== "string" || !record.name.trim() || !category) {
    return null;
  }

  return {
    name: record.name.trim(),
    category,
    proficiency: record.proficiency ?? null,
  };
}

async function list(req, res, next) {
  try {
    const records = await mongoose.connection.db
      .collection("skills")
      .find(
        {},
        {
          projection: {
            _id: 0,
            name: 1,
            category: 1,
            proficiency: 1,
          },
        }
      )
      .toArray();

    const skills = records.map(publicSkill).filter(Boolean);

    return res.json({ skills });
  } catch (error) {
    return next(error);
  }
}

async function create(req, res, next) {
  try {
    const collection = mongoose.connection.db.collection("skills");
    const name = req.body.name.trim();
    const existing = await collection.findOne({
      name: caseInsensitiveName(name),
    });

    if (existing) {
      return res.status(409).json({
        message: "A skill with this name already exists.",
      });
    }

    const skill = {
      name,
      category: req.body.category,
      proficiency: req.body.proficiency,
    };
    const result = await collection.insertOne(skill);

    return res.status(201).json({
      skill: {
        id: result.insertedId.toString(),
        ...skill,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function update(req, res, next) {
  try {
    const collection = mongoose.connection.db.collection("skills");
    const id = new mongoose.Types.ObjectId(req.params.id);
    const existing = await collection.findOne({ _id: id });

    if (!existing) {
      return res.status(404).json({ message: "Skill not found." });
    }

    const changes = {};
    if (req.body.name !== undefined) {
      changes.name = req.body.name.trim();
    }
    if (req.body.category !== undefined) {
      changes.category = req.body.category;
    }
    if (req.body.proficiency !== undefined) {
      changes.proficiency = req.body.proficiency;
    }

    if (changes.name) {
      const duplicate = await collection.findOne({
        _id: { $ne: id },
        name: caseInsensitiveName(changes.name),
      });
      if (duplicate) {
        return res.status(409).json({
          message: "A skill with this name already exists.",
        });
      }
    }

    await collection.updateOne({ _id: id }, { $set: changes });
    const skill = await collection.findOne({ _id: id });

    return res.json({
      skill: {
        id: skill._id.toString(),
        name: skill.name,
        category: skill.category,
        proficiency: skill.proficiency ?? null,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function remove(req, res, next) {
  try {
    const collection = mongoose.connection.db.collection("skills");
    const id = new mongoose.Types.ObjectId(req.params.id);
    const result = await collection.deleteOne({ _id: id });

    if (result.deletedCount === 0) {
      return res.status(404).json({ message: "Skill not found." });
    }

    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  list,
  create,
  update,
  remove,
  ALLOWED_CATEGORIES,
};
