const { errorResponse } = require("../utils/response");

function notFound(req, res) {
  return errorResponse(res, 404, "NOT_FOUND", "Route not found");
}

module.exports = notFound;
