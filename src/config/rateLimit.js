const { ipKeyGenerator } = require("express-rate-limit");

function rateLimitKey(req) {
  return ipKeyGenerator(req.ip);
}

module.exports = rateLimitKey;
