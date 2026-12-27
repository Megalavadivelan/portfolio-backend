const Experience = require("../model/Experience");

const EXPERIENCE_FIELDS = [
  "type",
  "role",
  "companyName",
  "startDate",
  "endDate",
  "duration",
  "displayOrder",
  "domain",
  "description",
  "iconType",
  "logo",
  "offerLetter",
  "bonafideCertificate",
];

function pickExperienceFields(source) {
  return Object.fromEntries(
    EXPERIENCE_FIELDS
      .filter((field) => Object.prototype.hasOwnProperty.call(source, field))
      .map((field) => [field, source[field]])
  );
}

async function list(req, res, next) {
  try {
    const experiences = await Experience.find()
      .sort({ displayOrder: 1, _id: 1 })
      .lean();
    return res.json({ experiences });
  } catch (error) {
    return next(error);
  }
}

async function getById(req, res, next) {
  try {
    const experience = await Experience.findById(req.params.id).lean();
    if (!experience) {
      return res.status(404).json({ message: "Experience not found." });
    }

    return res.json({ experience });
  } catch (error) {
    return next(error);
  }
}

async function create(req, res, next) {
  try {
    const experience = await Experience.create(pickExperienceFields(req.body));
    return res.status(201).json({ experience });
  } catch (error) {
    return next(error);
  }
}

async function update(req, res, next) {
  try {
    const experience = await Experience.findById(req.params.id);
    if (!experience) {
      return res.status(404).json({ message: "Experience not found." });
    }

    experience.set(pickExperienceFields(req.body));
    await experience.save();
    return res.json({ experience });
  } catch (error) {
    return next(error);
  }
}

async function remove(req, res, next) {
  try {
    const result = await Experience.deleteOne({ _id: req.params.id });
    if (result.deletedCount === 0) {
      return res.status(404).json({ message: "Experience not found." });
    }

    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  list,
  getById,
  create,
  update,
  remove,
  EXPERIENCE_FIELDS,
};
