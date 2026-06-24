const { spawn } = require("child_process");
const http = require("http");
const net = require("net");
const path = require("path");
const request = require("supertest");
const app = require("../src/app");
const pool = require("../src/db/pool");

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
    server.on("error", reject);
  });
}

function sendHttpRequest(port, method, route, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path: route,
        method,
        headers: {
          "Content-Type": "application/json",
          ...(payload ? { "Content-Length": Buffer.byteLength(payload) } : {}),
          ...headers,
        },
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => {
          data += chunk;
        });
        res.on("end", () => {
          resolve({
            status: res.statusCode,
            body: data ? JSON.parse(data) : null,
          });
        });
      }
    );

    req.on("error", reject);

    if (payload) {
      req.write(payload);
    }

    req.end();
  });
}

async function waitForServer(port) {
  const deadline = Date.now() + 5000;

  while (Date.now() < deadline) {
    try {
      const response = await sendHttpRequest(port, "GET", "/health");
      if (response.status === 200) return;
    } catch (error) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  throw new Error("Server did not start in time");
}

async function startStandaloneServer(port) {
  const child = spawn(process.execPath, ["src/server.js"], {
    cwd: path.join(__dirname, ".."),
    env: {
      ...process.env,
      PORT: String(port),
    },
    stdio: "ignore",
  });

  await waitForServer(port);
  return child;
}

function stopStandaloneServer(child) {
  return new Promise((resolve) => {
    if (!child || child.killed || child.exitCode !== null) return resolve();

    child.once("exit", resolve);
    child.kill("SIGKILL");
  });
}

beforeEach(async () => {
  await pool.query("DELETE FROM idempotency_keys");
  await pool.query("DELETE FROM ledger");
  await pool.query("DELETE FROM inventory");
  await pool.query("DELETE FROM claimed_rewards");
  await pool.query("DELETE FROM wallets");
});

afterAll(async () => {
  await pool.end();
});

test("duplicate credit should apply only once", async () => {
  const key = "credit-test-001";

  const firstResponse = await request(app)
    .post("/v1/wallets/player-test/credit")
    .set("Idempotency-Key", key)
    .send({ amount: 100, reason: "battle_win" })
    .expect(200);

  const secondResponse = await request(app)
    .post("/v1/wallets/player-test/credit")
    .set("Idempotency-Key", key)
    .send({ amount: 100, reason: "battle_win" })
    .expect(200);

  expect(secondResponse.body).toEqual(firstResponse.body);

  const res = await request(app).get("/v1/wallets/player-test").expect(200);

  expect(res.body.balance).toBe(100);
});

test("concurrent duplicate credit should return one stored response", async () => {
  const key = "credit-concurrent-duplicate-001";

  const requests = [
    request(app)
      .post("/v1/wallets/player-test/credit")
      .set("Idempotency-Key", key)
      .send({ amount: 100, reason: "battle_win" }),
    request(app)
      .post("/v1/wallets/player-test/credit")
      .set("Idempotency-Key", key)
      .send({ amount: 100, reason: "battle_win" }),
  ];

  const responses = await Promise.all(requests);

  expect(responses.every((res) => res.status === 200)).toBe(true);
  expect(responses[1].body).toEqual(responses[0].body);

  const wallet = await request(app).get("/v1/wallets/player-test").expect(200);

  expect(wallet.body.balance).toBe(100);
});

test("idempotency key reused with different request should return conflict", async () => {
  const key = "credit-reused-key-001";

  await request(app)
    .post("/v1/wallets/player-test/credit")
    .set("Idempotency-Key", key)
    .send({ amount: 100, reason: "battle_win" })
    .expect(200);

  const reused = await request(app)
    .post("/v1/wallets/player-test/credit")
    .set("Idempotency-Key", key)
    .send({ amount: 200, reason: "battle_win" })
    .expect(409);

  expect(reused.body.error).toBe("IDEMPOTENCY_KEY_REUSED");

  const wallet = await request(app).get("/v1/wallets/player-test").expect(200);

  expect(wallet.body.balance).toBe(100);
});

test("duplicate purchase should apply only once", async () => {
  await request(app)
    .post("/v1/wallets/player-test/credit")
    .set("Idempotency-Key", "credit-001")
    .send({
      amount: 200,
      reason: "battle_win",
    });

  const purchaseKey = "purchase-001";

  await request(app)
    .post("/v1/wallets/player-test/purchase")
    .set("Idempotency-Key", purchaseKey)
    .send({
      itemId: "sword",
      price: 100,
    });

  await request(app)
    .post("/v1/wallets/player-test/purchase")
    .set("Idempotency-Key", purchaseKey)
    .send({
      itemId: "sword",
      price: 100,
    });

  const wallet = await request(app)
    .get("/v1/wallets/player-test");

  expect(wallet.body.balance).toBe(100);
  expect(wallet.body.inventory.length).toBe(1);
});

test("purchase should reject client price that does not match catalog", async () => {
  await request(app)
    .post("/v1/wallets/player-test/credit")
    .set("Idempotency-Key", "credit-price-mismatch-001")
    .send({
      amount: 200,
      reason: "battle_win",
    })
    .expect(200);

  const response = await request(app)
    .post("/v1/wallets/player-test/purchase")
    .set("Idempotency-Key", "purchase-price-mismatch-001")
    .send({
      itemId: "sword",
      price: 1,
    })
    .expect(409);

  expect(response.body.error).toBe("PRICE_MISMATCH");

  const wallet = await request(app).get("/v1/wallets/player-test").expect(200);

  expect(wallet.body.balance).toBe(200);
  expect(wallet.body.inventory).toEqual([]);
});

test("credit should reject unsafe integer amounts", async () => {
  const response = await request(app)
    .post("/v1/wallets/player-test/credit")
    .set("Idempotency-Key", "credit-overflow-001")
    .send({
      amount: Number.MAX_SAFE_INTEGER + 1,
      reason: "battle_win",
    })
    .expect(400);

  expect(response.body.error).toBe("INVALID_AMOUNT");
});

test("committed wallet state should survive server restart", async () => {
  const port = await getFreePort();
  const firstServer = await startStandaloneServer(port);
  let secondServer;

  try {
    const credit = await sendHttpRequest(
      port,
      "POST",
      "/v1/wallets/player-restart/credit",
      {
        amount: 100,
        reason: "battle_win",
      },
      {
        "Idempotency-Key": "credit-restart-001",
      }
    );

    expect(credit.status).toBe(200);

    await stopStandaloneServer(firstServer);

    secondServer = await startStandaloneServer(port);

    const wallet = await sendHttpRequest(
      port,
      "GET",
      "/v1/wallets/player-restart"
    );

    expect(wallet.status).toBe(200);
    expect(wallet.body.balance).toBe(100);
  } finally {
    await stopStandaloneServer(firstServer);
    await stopStandaloneServer(secondServer);
  }
});


test("duplicate reward claim with same idempotency key should apply only once", async () => {
  const rewardKey = "reward-001";

  await request(app)
    .post("/v1/rewards/welcome-bonus/claim")
    .set("Idempotency-Key", rewardKey)
    .send({
      playerId: "player-test",
    })
    .expect(200);

  await request(app)
    .post("/v1/rewards/welcome-bonus/claim")
    .set("Idempotency-Key", rewardKey)
    .send({
      playerId: "player-test",
    })
    .expect(200);

  const wallet = await request(app)
    .get("/v1/wallets/player-test")
    .expect(200);

  expect(wallet.body.balance).toBe(100);
  expect(wallet.body.claimedRewards.length).toBe(1);
  expect(wallet.body.claimedRewards).toContain("welcome-bonus");
});

test("reward already claimed should return conflict with new idempotency key", async () => {
  await request(app)
    .post("/v1/rewards/welcome-bonus/claim")
    .set("Idempotency-Key", "reward-first-001")
    .send({
      playerId: "player-test",
    })
    .expect(200);

  const res = await request(app)
    .post("/v1/rewards/welcome-bonus/claim")
    .set("Idempotency-Key", "reward-second-001")
    .send({
      playerId: "player-test",
    })
    .expect(409);

  expect(res.body.error).toBe("REWARD_ALREADY_CLAIMED");

  const wallet = await request(app)
    .get("/v1/wallets/player-test")
    .expect(200);

  expect(wallet.body.balance).toBe(100);
  expect(wallet.body.claimedRewards.length).toBe(1);
});

test("concurrent purchases should allow only one success when balance allows one", async () => {
  await request(app)
    .post("/v1/wallets/player-test/credit")
    .set("Idempotency-Key", "credit-concurrency-001")
    .send({
      amount: 100,
      reason: "battle_win",
    })
    .expect(200);

  const purchaseOne = request(app)
    .post("/v1/wallets/player-test/purchase")
    .set("Idempotency-Key", "purchase-concurrency-001")
    .send({
      itemId: "sword",
      price: 100,
    });

  const purchaseTwo = request(app)
    .post("/v1/wallets/player-test/purchase")
    .set("Idempotency-Key", "purchase-concurrency-002")
    .send({
      itemId: "shield",
      price: 100,
    });

  const responses = await Promise.all([purchaseOne, purchaseTwo]);

  const successCount = responses.filter((res) => res.status === 200).length;
  const conflictCount = responses.filter((res) => res.status === 409).length;

  expect(successCount).toBe(1);
  expect(conflictCount).toBe(1);

  const wallet = await request(app)
    .get("/v1/wallets/player-test")
    .expect(200);

  expect(wallet.body.balance).toBe(0);
  expect(wallet.body.inventory.length).toBe(1);
});
