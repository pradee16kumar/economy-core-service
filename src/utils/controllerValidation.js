const { errorResponse } = require("./response");
const {
  MAX_ID_LENGTH,
  MAX_IDEMPOTENCY_KEY_LENGTH,
  MAX_REASON_LENGTH,
  isNonEmptyString,
  isPositiveSafeInteger,
} = require("./validation");

function validateIdempotencyKey(res, idempotencyKey) {
  if (isNonEmptyString(idempotencyKey, MAX_IDEMPOTENCY_KEY_LENGTH)) {
    return false;
  }

  errorResponse(
    res,
    400,
    "IDEMPOTENCY_KEY_REQUIRED",
    "Idempotency-Key header is required"
  );

  return true;
}

function validateId(res, value, error, message) {
  if (isNonEmptyString(value, MAX_ID_LENGTH)) {
    return false;
  }

  errorResponse(res, 400, error, message);
  return true;
}

function validateAmount(res, amount) {
  if (isPositiveSafeInteger(amount)) {
    return false;
  }

  errorResponse(
    res,
    400,
    "INVALID_AMOUNT",
    "amount must be a positive safe integer"
  );

  return true;
}

function validatePrice(res, price) {
  if (isPositiveSafeInteger(price)) {
    return false;
  }

  errorResponse(
    res,
    400,
    "INVALID_PRICE",
    "price must be a positive safe integer"
  );

  return true;
}

function validateReason(res, reason) {
  if (isNonEmptyString(reason, MAX_REASON_LENGTH)) {
    return false;
  }

  errorResponse(res, 400, "INVALID_REASON", "reason is required");
  return true;
}

module.exports = {
  validateAmount,
  validateId,
  validateIdempotencyKey,
  validatePrice,
  validateReason,
};
