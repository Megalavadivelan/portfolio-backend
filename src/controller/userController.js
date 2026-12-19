const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");
const User = require("../model/User");
const { sendPasswordResetEmail } = require("../service/emailService");

const googleClient = new OAuth2Client();

function publicUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    profilePicture: user.profilePicture,
    authProvider: user.authProvider,
    role: user.role,
    isVerified: user.isVerified,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function parseDurationMs(value) {
  if (/^\d+$/.test(value)) {
    return Number(value) * 1000;
  }

  const match = /^(\d+)([smhd])$/.exec(value);
  if (!match) {
    throw new Error("JWT_EXPIRE is invalid.");
  }

  const units = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };

  return Number(match[1]) * units[match[2]];
}

function cookieSecure() {
  if (process.env.COOKIE_SECURE !== undefined) {
    return process.env.COOKIE_SECURE.toLowerCase() === "true";
  }

  return process.env.NODE_ENV === "production";
}

function authCookieOptions(remember) {
  const secure = cookieSecure();
  const options = {
    httpOnly: true,
    secure,
    sameSite: secure ? "none" : "lax",
    path: "/",
  };

  if (remember) {
    options.maxAge = parseDurationMs(process.env.JWT_EXPIRE || "7d");
  }

  return options;
}

function issueAuthCookie(res, user, remember = false) {
  const token = jwt.sign(
    { type: "public_user" },
    process.env.JWT_SECRET,
    {
      subject: user._id.toString(),
      expiresIn: process.env.JWT_EXPIRE || "7d",
      algorithm: "HS256",
    }
  );

  res.cookie("userToken", token, authCookieOptions(remember));
}

function hashResetToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function isDuplicateKey(error) {
  return error?.code === 11000;
}

async function signup(req, res, next) {
  try {
    const { name, email, password } = req.body;
    const passwordHash = await bcrypt.hash(password, 12);

    const user = await User.create({
      name,
      email,
      password: passwordHash,
      authProvider: "local",
      isVerified: false,
    });

    return res.status(201).json({
      message: "Account created successfully.",
      user: publicUser(user),
    });
  } catch (error) {
    if (isDuplicateKey(error)) {
      return res.status(409).json({
        message: "An account with this email already exists.",
        field: "email",
      });
    }
    return next(error);
  }
}

async function login(req, res, next) {
  try {
    const { email, password, remember } = req.body;
    const user = await User.findOne({ email }).select("+password");

    if (
      !user ||
      user.authProvider !== "local" ||
      !user.password ||
      !(await bcrypt.compare(password, user.password))
    ) {
      return res.status(401).json({
        message: "Invalid email or password.",
      });
    }

    issueAuthCookie(res, user, remember === true);
    return res.json({
      message: "Login successful.",
      user: publicUser(user),
    });
  } catch (error) {
    return next(error);
  }
}

async function googleAuth(req, res, next) {
  if (!process.env.GOOGLE_CLIENT_ID) {
    return res.status(503).json({
      message: "Google authentication is unavailable.",
    });
  }

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: req.body.credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    payload = ticket.getPayload();
  } catch {
    return res.status(401).json({
      message: "Google authentication failed.",
    });
  }

  if (
    !payload?.sub ||
    !payload.email ||
    payload.email_verified !== true ||
    !payload.name
  ) {
    return res.status(401).json({
      message: "Google authentication failed.",
    });
  }

  try {
    const email = payload.email.toLowerCase().trim();
    let user = await User.findOne({ googleId: payload.sub });
    const emailUser = await User.findOne({ email });

    if (user && emailUser && user._id.toString() !== emailUser._id.toString()) {
      return res.status(401).json({
        message: "Google authentication failed.",
      });
    }

    if (!user) {
      user = emailUser;
    }

    if (user) {
      if (user.googleId && user.googleId !== payload.sub) {
        return res.status(401).json({
          message: "Google authentication failed.",
        });
      }

      user.googleId = payload.sub;
      user.name = payload.name;
      user.profilePicture = payload.picture || undefined;
      user.isVerified = true;
      await user.save();
    } else {
      user = await User.create({
        name: payload.name,
        email,
        googleId: payload.sub,
        profilePicture: payload.picture,
        authProvider: "google",
        isVerified: true,
      });
    }

    issueAuthCookie(res, user);
    return res.json({
      message: "Google authentication successful.",
      user: publicUser(user),
    });
  } catch (error) {
    if (isDuplicateKey(error)) {
      return res.status(401).json({
        message: "Google authentication failed.",
      });
    }

    return next(error);
  }
}

function profile(req, res) {
  return res.json({ user: publicUser(req.user) });
}

function logout(req, res) {
  const options = authCookieOptions(false);
  delete options.maxAge;
  res.clearCookie("userToken", options);
  return res.json({ message: "Logged out successfully." });
}

async function forgotPassword(req, res, next) {
  try {
    const user = await User.findOne({ email: req.body.email });

    if (user) {
      const resetToken = crypto.randomBytes(32).toString("hex");
      user.resetPasswordToken = hashResetToken(resetToken);
      user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000);
      await user.save({ validateBeforeSave: false });

      const frontendUrl =
        process.env.FRONTEND_URL || "http://localhost:5173";
      const resetUrl = `${frontendUrl}/reset-password/${resetToken}`;
      try {
        await sendPasswordResetEmail({ to: user.email, resetUrl });
      } catch {
        console.error("Password reset email delivery failed.");
      }
    }

    return res.json({
      message: "If an account exists for that email, a reset link has been sent.",
    });
  } catch (error) {
    return next(error);
  }
}

async function resetPassword(req, res, next) {
  try {
    const tokenHash = hashResetToken(req.params.token);
    const user = await User.findOne({
      resetPasswordToken: tokenHash,
      resetPasswordExpires: { $gt: new Date() },
    });

    if (!user) {
      return res.status(400).json({
        message: "Password reset link is invalid or expired.",
      });
    }

    user.password = await bcrypt.hash(req.body.password, 12);
    user.authProvider = "local";
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save({ validateBeforeSave: false });

    return res.json({ message: "Password updated successfully." });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  signup,
  login,
  googleAuth,
  profile,
  logout,
  forgotPassword,
  resetPassword,
};
