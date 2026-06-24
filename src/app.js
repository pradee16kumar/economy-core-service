const express = require("express");
const walletRoutes = require("./routes/wallet");
const rewardRoutes = require("./routes/reward");
const notFound = require("./middleware/notFound");
const errorHandler = require("./middleware/errorHandler");

const app = express();

app.use(express.json({ limit: "10kb" }));

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.use("/v1/wallets", walletRoutes);
app.use("/v1/rewards", rewardRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;