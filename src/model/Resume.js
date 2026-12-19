const mongoose = require("mongoose");

const { Schema } = mongoose;

const personalInfoSchema = new Schema(
  {
    name: { type: String, default: "", maxlength: 120 },
    title: { type: String, default: "", maxlength: 200 },
    badgeText: { type: String, default: "", maxlength: 120 },
    email: { type: String, default: "", maxlength: 254 },
    phone: { type: String, default: "", maxlength: 40 },
    githubUrl: { type: String, default: "", maxlength: 2048 },
    linkedinUrl: { type: String, default: "", maxlength: 2048 },
    resumePdfUrl: { type: String, default: "", maxlength: 2048 },
  },
  { _id: false }
);

const skillGroupSchema = new Schema(
  {
    category: { type: String, required: true, trim: true, maxlength: 100 },
    items: {
      type: [{ type: String, trim: true, maxlength: 100 }],
      default: [],
    },
  },
  { _id: false }
);

const educationSchema = new Schema({
  degree: { type: String, required: true, trim: true, maxlength: 200 },
  institution: { type: String, required: true, trim: true, maxlength: 200 },
  duration: { type: String, required: true, trim: true, maxlength: 100 },
  score: { type: String, default: "", trim: true, maxlength: 100 },
});

const internshipSchema = new Schema({
  role: { type: String, required: true, trim: true, maxlength: 200 },
  company: { type: String, required: true, trim: true, maxlength: 200 },
  duration: { type: String, required: true, trim: true, maxlength: 100 },
  bullets: {
    type: [{ type: String, trim: true, maxlength: 1000 }],
    default: [],
  },
  tags: {
    type: [{ type: String, trim: true, maxlength: 100 }],
    default: [],
  },
});

const projectSchema = new Schema({
  title: { type: String, required: true, trim: true, maxlength: 200 },
  category: { type: String, default: "", trim: true, maxlength: 100 },
  iconName: { type: String, default: "", trim: true, maxlength: 100 },
  description: { type: String, default: "", trim: true, maxlength: 5000 },
  githubLink: { type: String, default: "", trim: true, maxlength: 2048 },
  liveLink: { type: String, default: "", trim: true, maxlength: 2048 },
});

const resumeSchema = new Schema(
  {
    key: {
      type: String,
      enum: ["primary"],
      default: "primary",
      unique: true,
      immutable: true,
    },
    personalInfo: {
      type: personalInfoSchema,
      default: () => ({}),
    },
    summary: { type: String, default: "", maxlength: 10000 },
    skills: { type: [skillGroupSchema], default: [] },
    education: { type: [educationSchema], default: [] },
    certifications: {
      type: [{ type: String, trim: true, maxlength: 300 }],
      default: [],
    },
    internships: { type: [internshipSchema], default: [] },
    projects: { type: [projectSchema], default: [] },
  },
  { timestamps: true, versionKey: false }
);

module.exports = mongoose.model("Resume", resumeSchema);
