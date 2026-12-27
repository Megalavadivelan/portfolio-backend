require("dotenv").config();

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const mongoose = require("mongoose");
const { GridFSBucket } = require("mongodb");
const connectDatabase = require("./src/config/db");
const Certificate = require("./src/model/Certificate");

const certificateDirectory = path.join(__dirname, "src", "data", "certificateFiles");
const certificateFiles = [
  {
    certificateId: "codsoft-ai-internship",
    title: "Artificial Intelligence Internship",
    issuingOrganization: "CodSoft",
    description: "CodSoft internship certificate.",
    fileName: "codsoft-ai-internship.pdf",
  },
  {
    certificateId: "ocean-academy-mern",
    title: "MERN Full Stack Development",
    issuingOrganization: "Ocean Academy",
    issueDate: "2026-07-31",
    description: "MERN Full Stack Development certificate.",
    fileName: "ocean-academy-mern.jpeg",
  },
  {
    certificateId: "sololearn-think-creatively-ai",
    title: "Think Creatively with AI",
    issuingOrganization: "Sololearn",
    issueDate: "2026-08-13",
    description: "Sololearn course certificate.",
    fileName: "sololearn-think-creatively-ai.jpeg",
  },
  {
    certificateId: "sololearn-introduction-to-llms",
    title: "Introduction to LLMs",
    issuingOrganization: "Sololearn",
    issueDate: "2026-08-16",
    description: "Sololearn course certificate.",
    fileName: "sololearn-introduction-to-llms.jpeg",
  },
  {
    certificateId: "sololearn-tech-for-everyone",
    title: "Tech for Everyone",
    issuingOrganization: "Sololearn",
    issueDate: "2026-04-02",
    description: "Sololearn course certificate.",
    fileName: "sololearn-tech-for-everyone.jpeg",
  },
  {
    certificateId: "hcl-guvi-python",
    title: "Python",
    issuingOrganization: "HCL Guvi",
    issueDate: "2023-08-17",
    description: "HCL Guvi Python certificate.",
    fileName: "hcl-guvi-python.png",
  },
  {
    certificateId: "ocean-academy-techfest-volunteer",
    title: "Certificate of Volunteer in Techfest",
    issuingOrganization: "Ocean Academy",
    description: "Ocean Academy Techfest volunteer certificate.",
    fileName: "ocean-academy-techfest-volunteer.pdf",
  },
  {
    certificateId: "nptel-cloud-computing",
    title: "Cloud Computing",
    issuingOrganization: "NPTEL",
    description: "NPTEL Cloud Computing certificate.",
    fileName: "nptel-cloud-computing.pdf",
  },
  {
    certificateId: "ocean-academy-dsa-masterclass",
    title: "Certificate of DSA Masterclass",
    issuingOrganization: "Ocean Academy",
    description: "Ocean Academy DSA Masterclass certificate.",
    fileName: "ocean-academy-dsa-masterclass.pdf",
  },
  {
    certificateId: "ocean-academy-full-stack-ai",
    title: "Certificate of Full Stack with AI Masterclass",
    issuingOrganization: "Ocean Academy",
    description: "Ocean Academy Full Stack with AI Masterclass certificate.",
    fileName: "ocean-academy-full-stack-ai.pdf",
  },
  {
    certificateId: "ocean-academy-ai-full-stack-internship",
    title: "Internship in AI Powered Full Stack Development",
    issuingOrganization: "Ocean Academy",
    description: "Ocean Academy AI Powered Full Stack Development internship certificate.",
    fileName: "ocean-academy-ai-full-stack-internship.pdf",
  },
];

function fileType(fileName) {
  const extension = path.extname(fileName).toLowerCase();
  if (extension === ".pdf") return "application/pdf";
  if (extension === ".jpg" || extension === ".jpeg") return "image/jpeg";
  if (extension === ".png") return "image/png";
  throw new Error(`Unsupported certificate file extension: ${extension}`);
}

async function uploadFile(bucket, fileName, buffer) {
  const uploadStream = bucket.openUploadStream(fileName, {
    metadata: { fileType: fileType(fileName) },
  });
  await pipeline(Readable.from([buffer]), uploadStream);
  return uploadStream.id;
}

async function seedCertificates() {
  await connectDatabase();
  const bucket = new GridFSBucket(mongoose.connection.db, {
    bucketName: "certificateFiles",
  });

  for (const item of certificateFiles) {
    const filePath = path.join(certificateDirectory, item.fileName);
    const buffer = fs.readFileSync(filePath);
    const fileHash = crypto.createHash("sha256").update(buffer).digest("hex");
    const existing = await Certificate.findOne({
      $or: [{ certificateId: item.certificateId }, { fileHash }],
    }).lean();
    if (existing) {
      console.log(`Skipped existing certificate: ${item.title}`);
      continue;
    }

    const fileId = await uploadFile(bucket, item.fileName, buffer);
    try {
      await Certificate.create({
        certificateId: item.certificateId,
        title: item.title,
        issuingOrganization: item.issuingOrganization,
        issueDate: item.issueDate ? new Date(`${item.issueDate}T00:00:00.000Z`) : undefined,
        description: item.description,
        fileId,
        fileType: fileType(item.fileName),
        fileName: item.fileName,
        fileHash,
      });
      console.log(`Seeded certificate: ${item.title}`);
    } catch (error) {
      await bucket.delete(fileId);
      throw error;
    }
  }
}

seedCertificates()
  .then(() => mongoose.disconnect())
  .catch(async (error) => {
    console.error("Certificate seed failed.", error.message);
    await mongoose.disconnect();
    process.exitCode = 1;
  });
