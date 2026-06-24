const crypto = require("crypto");
const pool = require("../db/pool");

function createRequestHash(req) {
  const payload = {
    method: req.method,
    path: req.originalUrl,
    body: req.body,
  };

  return crypto
    .createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
}

async function lockIdempotencyKey(client, idempotencyKey) {
  await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
    idempotencyKey,
  ]);
}

async function getExistingResponse(client, idempotencyKey, requestHash) {
  const result = await client.query(
    `SELECT request_hash, status_code, response_body
     FROM idempotency_keys
     WHERE idempotency_key = $1`,
    [idempotencyKey]
  );

  if (result.rows.length === 0) return null;

  if (result.rows[0].request_hash !== requestHash) {
    return {
      conflict: true,
      statusCode: 409,
      responseBody: {
        error: "IDEMPOTENCY_KEY_REUSED",
        message: "This Idempotency-Key was already used for a different request",
      },
    };
  }

  return {
    conflict: false,
    statusCode: result.rows[0].status_code,
    responseBody: result.rows[0].response_body,
  };
}

async function saveResponse(
  client,
  idempotencyKey,
  requestHash,
  statusCode,
  responseBody
) {
  await client.query(
    `INSERT INTO idempotency_keys
      (idempotency_key, request_hash, status_code, response_body)
     VALUES ($1, $2, $3, $4)`,
    [idempotencyKey, requestHash, statusCode, responseBody]
  );
}

async function runIdempotentMutation(req, idempotencyKey, handler) {
  const client = await pool.connect();
  const requestHash = createRequestHash(req);

  try {
    await client.query("BEGIN");
    await lockIdempotencyKey(client, idempotencyKey);

    const existing = await getExistingResponse(
      client,
      idempotencyKey,
      requestHash
    );

    if (existing) {
      await client.query("COMMIT");
      return {
        statusCode: existing.statusCode,
        body: existing.responseBody,
      };
    }

    const result = await handler(client);

    await saveResponse(
      client,
      idempotencyKey,
      requestHash,
      result.statusCode,
      result.body
    );

    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  createRequestHash,
  getExistingResponse,
  lockIdempotencyKey,
  runIdempotentMutation,
  saveResponse,
};
