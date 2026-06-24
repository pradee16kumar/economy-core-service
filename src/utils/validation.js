const MAX_SAFE_AMOUNT = Number.MAX_SAFE_INTEGER;
const MAX_ID_LENGTH = 100;
const MAX_REASON_LENGTH = 255;
const MAX_IDEMPOTENCY_KEY_LENGTH = 255;

function isPositiveSafeInteger(value) {
  return (
    Number.isInteger(value) &&
    value > 0 &&
    Number.isSafeInteger(value) &&
    value <= MAX_SAFE_AMOUNT
  );
}

function isNonEmptyString(value, maxLength) {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= maxLength
  );
}

module.exports = {
  MAX_ID_LENGTH,
  MAX_REASON_LENGTH,
  MAX_IDEMPOTENCY_KEY_LENGTH,
  isPositiveSafeInteger,
  isNonEmptyString,
};
