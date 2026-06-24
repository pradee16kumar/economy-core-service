function successResponse(res, statusCode, data) {
  return res.status(statusCode).json(data);
}

function errorResponse(res, statusCode, error, message, details = {}) {
  return res.status(statusCode).json({
    error,
    message,
    ...details,
  });
}

module.exports = {
  successResponse,
  errorResponse,
};
