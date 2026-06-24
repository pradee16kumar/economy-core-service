const express = require("express");
const { claimReward } = require("../controllers/reward");

const router = express.Router();

router.post("/:rewardId/claim", claimReward);

module.exports = router;