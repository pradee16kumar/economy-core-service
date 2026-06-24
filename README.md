# Durable Game Economy Service

A backend service that manages a game wallet system with strong guarantees around durability, idempotency, and concurrency safety.

## Features

* Credit currency to a player wallet
* Purchase items using wallet balance
* Claim rewards once per player
* View wallet balance, inventory, and claimed rewards
* Idempotent request handling using `Idempotency-Key`
* Transaction-safe operations using PostgreSQL
* Concurrent purchase protection using row-level locking
* Server-owned item prices through a fixed item catalog
* Automated tests for duplicate and concurrent requests

---

## Tech Stack

* Node.js
* Express.js
* PostgreSQL
* Jest
* Supertest
* Docker

---

## API Endpoints

### Credit Wallet

POST `/v1/wallets/:playerId/credit`

Request:

```json
{
  "amount": 100,
  "reason": "battle_win"
}
```

Headers:

```text
Idempotency-Key: credit-player1-001
```

---

### Purchase Item

POST `/v1/wallets/:playerId/purchase`

Request:

```json
{
  "itemId": "sword",
  "price": 100
}
```

Headers:

```text
Idempotency-Key: purchase-player1-001
```

---

### Claim Reward

POST `/v1/rewards/:rewardId/claim`

Request:

```json
{
  "playerId": "player1"
}
```

Headers:

```text
Idempotency-Key: reward-player1-001
```

---

### Get Wallet State

GET `/v1/wallets/:playerId`

Response:

```json
{
  "balance": 150,
  "inventory": ["sword"],
  "claimedRewards": ["welcome-bonus"]
}
```

---

## Local Setup

### Install Dependencies

```bash
npm install
```

### Configure Environment

Create a `.env` file:

```env
PORT=3000

DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=your_password
DB_NAME=economy_service
```

### Create Database

```sql
CREATE DATABASE economy_service;
```

Execute the schema file:

```bash
psql -U postgres -d economy_service -f src/db/schema.sql
```

### Start Application

```bash
npm run dev
```

Health Check:

```http
GET http://localhost:3000/health
```

---

## Running Tests

```bash
npm test
```

Current test coverage includes:

* Duplicate credit requests
* Concurrent duplicate credit requests using the same idempotency key
* Idempotency key reuse with a different request body
* Duplicate purchase requests
* Duplicate reward claims
* Reward already claimed scenario
* Concurrent purchase protection
* Server catalog price mismatch rejection
* Unsafe integer input rejection
* Committed wallet state surviving a server restart

---

## Docker

Build and start containers:

```bash
docker compose up --build
```

Stop containers:

```bash
docker compose down
```

---

## Project Structure

```text
src/
├── controllers/
├── services/
├── routes/
├── middleware/
├── db/
│   ├── pool.js
│   └── schema.sql
├── app.js
└── server.js

tests/
├── wallet.test.js
```

---

## Design Goals

The service is designed to satisfy:

* Exactly-once request processing
* No duplicate credits, purchases, or rewards
* No negative balances
* Atomic purchase operations
* Server-authoritative item pricing
* Durable state stored in PostgreSQL
* Safe behavior under concurrent requests
* Recovery through idempotent retries

See `DESIGN.md` and `RESILIENCE.md` for architecture and failure-handling details.
