const express = require("express");
const {
  getWallet,
  creditWallet,
  purchaseItem,
} = require("../controllers/wallet");

const router = express.Router();

router.get("/:playerId", getWallet);
router.post("/:playerId/credit", creditWallet);
router.post("/:playerId/purchase", purchaseItem);

module.exports = router;