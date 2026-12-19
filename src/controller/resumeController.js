const Resume = require("../model/Resume");

const PRIMARY_RESUME = { key: "primary" };
const COLLECTION_FIELDS = {
  education: ["degree", "institution", "duration", "score"],
  internships: ["role", "company", "duration", "bullets", "tags"],
  projects: [
    "title",
    "category",
    "iconName",
    "description",
    "githubLink",
    "liveLink",
  ],
};

function pickFields(source, allowedFields) {
  return Object.fromEntries(
    allowedFields
      .filter((field) => Object.prototype.hasOwnProperty.call(source, field))
      .map((field) => [field, source[field]])
  );
}

async function loadResume(res) {
  const resume = await Resume.findOne(PRIMARY_RESUME);
  if (!resume) {
    res.status(404).json({ message: "Resume has not been seeded." });
    return null;
  }
  return resume;
}

async function getPublicResume(req, res, next) {
  try {
    const resume = await Resume.findOne(PRIMARY_RESUME).lean();
    if (!resume) {
      return res.status(404).json({ message: "Resume has not been seeded." });
    }
    return res.json({ resume });
  } catch (error) {
    return next(error);
  }
}

async function updateProfile(req, res, next) {
  try {
    const resume = await loadResume(res);
    if (!resume) return;

    if (req.body.personalInfo) {
      const personalFields = [
        "name",
        "title",
        "badgeText",
        "email",
        "phone",
        "githubUrl",
        "linkedinUrl",
        "resumePdfUrl",
      ];
      const personalInfo = pickFields(req.body.personalInfo, personalFields);
      for (const [field, value] of Object.entries(personalInfo)) {
        resume.set(`personalInfo.${field}`, value);
      }
    }

    if (Object.prototype.hasOwnProperty.call(req.body, "summary")) {
      resume.summary = req.body.summary;
    }

    await resume.save();
    return res.json({ resume });
  } catch (error) {
    return next(error);
  }
}

async function updateSkills(req, res, next) {
  try {
    const resume = await loadResume(res);
    if (!resume) return;

    resume.skills = req.body.skills;
    await resume.save();
    return res.json({ resume });
  } catch (error) {
    return next(error);
  }
}

async function updateCertifications(req, res, next) {
  try {
    const resume = await loadResume(res);
    if (!resume) return;

    resume.certifications = req.body.certifications;
    await resume.save();
    return res.json({ resume });
  } catch (error) {
    return next(error);
  }
}

async function createEntry(req, res, next, collection) {
  try {
    const resume = await loadResume(res);
    if (!resume) return;

    const item = pickFields(req.body, COLLECTION_FIELDS[collection]);
    resume[collection].push(item);
    await resume.save();
    return res.status(201).json({
      item: resume[collection][resume[collection].length - 1],
      resume,
    });
  } catch (error) {
    return next(error);
  }
}

async function updateEntry(req, res, next, collection) {
  try {
    const resume = await loadResume(res);
    if (!resume) return;

    const item = resume[collection].id(req.params.id);
    if (!item) {
      return res.status(404).json({ message: "Resume item not found." });
    }

    item.set(pickFields(req.body, COLLECTION_FIELDS[collection]));
    await resume.save();
    return res.json({ item, resume });
  } catch (error) {
    return next(error);
  }
}

async function deleteEntry(req, res, next, collection) {
  try {
    const resume = await loadResume(res);
    if (!resume) return;

    const item = resume[collection].id(req.params.id);
    if (!item) {
      return res.status(404).json({ message: "Resume item not found." });
    }

    resume[collection].pull({ _id: req.params.id });
    await resume.save();
    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getPublicResume,
  updateProfile,
  updateSkills,
  updateCertifications,
  createEducation: (req, res, next) =>
    createEntry(req, res, next, "education"),
  updateEducation: (req, res, next) =>
    updateEntry(req, res, next, "education"),
  deleteEducation: (req, res, next) =>
    deleteEntry(req, res, next, "education"),
  createInternship: (req, res, next) =>
    createEntry(req, res, next, "internships"),
  updateInternship: (req, res, next) =>
    updateEntry(req, res, next, "internships"),
  deleteInternship: (req, res, next) =>
    deleteEntry(req, res, next, "internships"),
  createProject: (req, res, next) => createEntry(req, res, next, "projects"),
  updateProject: (req, res, next) => updateEntry(req, res, next, "projects"),
  deleteProject: (req, res, next) => deleteEntry(req, res, next, "projects"),
};
