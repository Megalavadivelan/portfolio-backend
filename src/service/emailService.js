const nodemailer = require("nodemailer");

function createTransporter() {
  const port = Number(process.env.SMTP_PORT);

  if (!process.env.SMTP_HOST || !port || !process.env.EMAIL_FROM) {
    throw new Error("Email service is not configured.");
  }

  const auth =
    process.env.SMTP_USER && process.env.SMTP_PASS
      ? {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        }
      : undefined;

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth,
  });
}

async function sendPasswordResetEmail({ to, resetUrl }) {
  const transporter = createTransporter();

  await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to,
    subject: "Reset your portfolio password",
    text: `Use this link to reset your password: ${resetUrl}\n\nThis link expires in 15 minutes.`,
    html: `<p>Use this link to reset your password:</p><p><a href="${resetUrl}">Reset password</a></p><p>This link expires in 15 minutes.</p>`,
  });
}

module.exports = { sendPasswordResetEmail };
