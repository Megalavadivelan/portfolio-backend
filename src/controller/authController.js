const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const Admin = require("../model/Admin");
const { TOKEN_ISSUER, TOKEN_AUDIENCE } = require("../config/jwt");

async function login(req, res, next) {
  try {
    if (!process.env.JWT_SECRET) {
      return next(new Error("JWT_SECRET is not configured."));
    }

    const admin = await Admin.findOne({ email: req.body.email }).select(
      "+password"
    );

    if (
      !admin ||
      !(await bcrypt.compare(req.body.password, admin.password))
    ) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    const expiresIn = process.env.JWT_EXPIRE || "7d";
    const token = jwt.sign(
      { type: "admin" },
      process.env.JWT_SECRET,
      {
        subject: admin._id.toString(),
        expiresIn,
        algorithm: "HS256",
        issuer: TOKEN_ISSUER,
        audience: TOKEN_AUDIENCE,
      }
    );

    return res.json({
      token,
      tokenType: "Bearer",
      expiresIn,
      admin: {
        id: admin._id.toString(),
        email: admin.email,
      },
    });
  } catch (error) {
    return next(error);
  }
}

function profile(req, res) {
  return res.json({
    admin: {
      id: req.admin._id.toString(),
      email: req.admin.email,
    },
  });
}

module.exports = {
  login,
  profile,
};
