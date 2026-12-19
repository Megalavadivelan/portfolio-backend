const { validationResult } = require("express-validator");

function validateRequest(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) {
    return next();
  }

  const error = result.array({ onlyFirstError: true })[0];
  return res.status(400).json({
    message: error.msg,
    field: error.path,
  });
}

module.exports = validateRequest;
