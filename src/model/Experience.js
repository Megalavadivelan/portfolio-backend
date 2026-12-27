const mongoose = require("mongoose");

const experienceSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["Internship", "Work Experience"],
      required: true,
      trim: true,
    },
    role: { type: String, required: true, trim: true, maxlength: 200 },
    companyName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    startDate: { type: Date, required: true },
    endDate: {
      type: Date,
      default: null,
    },
    duration: { type: String, required: true, trim: true, maxlength: 100 },
    displayOrder: { type: Number, required: true, default: 1000, min: 1 },
    description: {
      type: [{ type: String, trim: true, maxlength: 2000 }],
      default: [],
    },
    iconType: { type: String, required: true, trim: true, maxlength: 80 },
    domain: { type: String, default: "", trim: true, maxlength: 200 },
    logo: { type: String, default: "", trim: true, maxlength: 2048 },
    offerLetter: { type: String, default: "", trim: true, maxlength: 2048 },
    bonafideCertificate: {
      type: String,
      default: "",
      trim: true,
      maxlength: 2048,
    },
  },
  { timestamps: true }
);

experienceSchema.index(
  { type: 1, companyName: 1, role: 1 },
  { unique: true }
);

module.exports = mongoose.model("Experience", experienceSchema);
