const jwt = require("jsonwebtoken");
const User = require("../model/User");

async function authenticateUser(req, res, next) {
  const token = req.cookies?.userToken;

  if (!token) {
    return res.status(401).json({ message: "Authentication required." });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
  } catch {
    return res.status(401).json({ message: "Authentication required." });
  }

  if (payload.type !== "public_user" || !payload.sub) {
    return res.status(401).json({ message: "Authentication required." });
  }

  try {
    const user = await User.findById(payload.sub);
    if (!user) {
      return res.status(401).json({ message: "Authentication required." });
    }

    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

function protectPublicUser(req, res, next) {
  return authenticateUser(req, res, next);
}

function protectAdmin(req, res, next) {
  return authenticateUser(req, res, () => {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin authorization required." });
    }

    return next();
  });
}

module.exports = {
  protectPublicUser,
  protectAdmin,
};
