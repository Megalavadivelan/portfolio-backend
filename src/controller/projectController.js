const projects = require("../data/projects");

function list(req, res) {
  return res.json({ projects });
}

function getById(req, res) {
  const project = projects.find((item) => item.id === req.params.id);
  if (!project) {
    return res.status(404).json({ message: "Project not found." });
  }

  return res.json({ project });
}

module.exports = {
  list,
  getById,
};
