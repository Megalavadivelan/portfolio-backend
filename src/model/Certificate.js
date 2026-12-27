const mongoose = require("mongoose");

const certificateSchema = new mongoose.Schema(
  {
    certificateId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      unique: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    issuingOrganization: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    issueDate: { type: Date },
    description: { type: String, default: "", trim: true, maxlength: 2000 },
    fileId: { type: mongoose.Schema.Types.ObjectId, required: true },
    fileType: {
      type: String,
      required: true,
      enum: ["application/pdf", "image/jpeg", "image/png"],
    },
    fileName: { type: String, required: true, trim: true, maxlength: 180 },
    fileHash: { type: String, required: true, unique: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false }
);

module.exports = mongoose.model("Certificate", certificateSchema);
