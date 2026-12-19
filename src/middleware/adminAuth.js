const jwt = require("jsonwebtoken");
const Admin = require("../model/Admin");
const { TOKEN_ISSUER, TOKEN_AUDIENCE } = require("../config/jwt");

async function requireAdmin(req, res, next) {
  const authorization = req.get("authorization") || "";
  const match = /^Bearer\s+([^\s]+)$/i.exec(authorization);

  if (!match) {
    return res.status(401).json({ message: "Authentication required." });
  }

  if (!process.env.JWT_SECRET) {
    return next(new Error("JWT_SECRET is not configured."));
  }

  let payload;
  try {
    payload = jwt.verify(match[1], process.env.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: TOKEN_ISSUER,
      audience: TOKEN_AUDIENCE,
    });
  } catch {
    return res.status(401).json({ message: "Authentication required." });
  }

  if (payload.type !== "admin" || typeof payload.sub !== "string") {
    return res.status(401).json({ message: "Authentication required." });
  }

  try {
    const admin = await Admin.findById(payload.sub);
    if (!admin) {
      return res.status(401).json({ message: "Authentication required." });
    }

    req.admin = admin;
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = requireAdmin;
