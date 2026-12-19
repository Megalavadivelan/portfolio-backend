module.exports = {
  personalInfo: {
    name: "",
    title: "",
    badgeText: "Learn, build, innovate",
    email: "",
    phone: "",
    githubUrl: "",
    linkedinUrl: "",
    resumePdfUrl: "",
  },
  summary:
    "Final-year Computer Science and Engineering student interested in full-stack web development, artificial intelligence, machine learning, and Python. Builds practical applications with modern web technologies and values continuous learning and problem solving.",
  skills: [
    { category: "Frontend Development", items: ["HTML", "CSS", "React.js"] },
    { category: "Backend Development", items: ["Node.js", "Express.js"] },
    { category: "Programming Languages", items: ["JavaScript", "Python"] },
    { category: "Tools", items: ["Git", "GitHub"] },
  ],
  education: [],
  certifications: [],
  internships: [],
  projects: [
    "Eventora",
    "Max - Fashion Store",
    "Ocean Academy",
    "Florist",
    "Spotify",
  ].map((title) => ({
    title,
    category: "",
    iconName: "",
    description: "",
    githubLink: "",
    liveLink: "",
  })),
};
