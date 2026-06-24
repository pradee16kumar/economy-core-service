const rewardService = require("../services/reward");
const { successResponse } = require("../utils/response");
const {
  validateId,
  validateIdempotencyKey,
} = require("../utils/controllerValidation");

async function claimReward(req, res) {
  const { rewardId } = req.params;
  const { playerId } = req.body || {};
  const idempotencyKey = req.headers["idempotency-key"];

  if (validateIdempotencyKey(res, idempotencyKey)) return;
  if (validateId(res, rewardId, "INVALID_REWARD_ID", "rewardId is invalid")) {
    return;
  }

  if (validateId(res, playerId, "INVALID_PLAYER_ID", "playerId is required")) {
    return;
  }

  const result = await rewardService.claimReward(req, {
    playerId,
    rewardId,
    idempotencyKey,
  });

  return successResponse(res, result.statusCode, result.body);
}

module.exports = {
  claimReward,
};
