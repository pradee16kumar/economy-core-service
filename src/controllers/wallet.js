const walletService = require("../services/wallet");
const catalogService = require("../services/catalog");
const { successResponse, errorResponse } = require("../utils/response");
const {
  validateAmount,
  validateId,
  validateIdempotencyKey,
  validatePrice,
  validateReason,
} = require("../utils/controllerValidation");

async function getWallet(req, res) {
  const { playerId } = req.params;

  if (validateId(res, playerId, "INVALID_PLAYER_ID", "playerId is invalid")) {
    return;
  }

  const wallet = await walletService.getWalletState(playerId);
  return successResponse(res, 200, wallet);
}

async function creditWallet(req, res) {
  const { playerId } = req.params;
  const idempotencyKey = req.headers["idempotency-key"];

  if (validateIdempotencyKey(res, idempotencyKey)) return;
  if (validateId(res, playerId, "INVALID_PLAYER_ID", "playerId is invalid")) {
    return;
  }

  const { amount, reason } = req.body || {};

  if (validateAmount(res, amount)) return;
  if (validateReason(res, reason)) return;

  const result = await walletService.creditWallet(req, {
    playerId,
    amount,
    reason,
    idempotencyKey,
  });

  return successResponse(res, result.statusCode, result.body);
}

async function purchaseItem(req, res) {
  const { playerId } = req.params;
  const idempotencyKey = req.headers["idempotency-key"];

  if (validateIdempotencyKey(res, idempotencyKey)) return;
  if (validateId(res, playerId, "INVALID_PLAYER_ID", "playerId is invalid")) {
    return;
  }

  const { itemId, price } = req.body || {};

  if (validateId(res, itemId, "INVALID_ITEM_ID", "itemId is required")) return;
  if (validatePrice(res, price)) return;

  const catalogItem = catalogService.getItem(itemId);

  if (!catalogItem) {
    return errorResponse(res, 404, "ITEM_NOT_FOUND", "item does not exist");
  }

  if (price !== catalogItem.price) {
    return errorResponse(
      res,
      409,
      "PRICE_MISMATCH",
      "price does not match the server catalog"
    );
  }

  const result = await walletService.purchaseItem(req, {
    playerId,
    itemId,
    price: catalogItem.price,
    idempotencyKey,
  });

  return successResponse(res, result.statusCode, result.body);
}

module.exports = {
  getWallet,
  creditWallet,
  purchaseItem,
};
