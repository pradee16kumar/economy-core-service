const { errorResponse } = require("../utils/response");

function errorHandler(error, req, res, next) {
  console.error(error);

  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return errorResponse(
      res,
      400,
      "INVALID_JSON",
      "Request body contains invalid JSON"
    );
  }

  if (error.type === "entity.too.large") {
    return errorResponse(
      res,
      413,
      "PAYLOAD_TOO_LARGE",
      "Request body is too large"
    );
  }

  return errorResponse(
    res,
    500,
    "INTERNAL_SERVER_ERROR",
    "Something went wrong"
  );
}

module.exports = errorHandler;
