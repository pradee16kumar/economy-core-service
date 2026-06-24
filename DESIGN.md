# DESIGN.md

# Durable Game Economy Service - Design

## Overview

This service implements a durable game economy system that allows players to:

* Earn currency
* Purchase items
* Claim rewards once
* View wallet state

The primary design goal is correctness:

* No duplicated currency
* No duplicated item grants
* No double reward claims
* No negative balances
* Safe behavior under retries and concurrent requests

---

# Technology Choices

## Backend

* Node.js
* Express.js

Reason:

* Lightweight HTTP API framework
* Good ecosystem and PostgreSQL support

## Database

* PostgreSQL

Reason:

* ACID transactions
* Row-level locking
* Durability through WAL (Write Ahead Log)
* Strong consistency guarantees

Because wallet balances represent money-like values, PostgreSQL is a better fit than eventually consistent storage systems.

---

# Data Model

## wallets

Stores player balance.

```text
player_id
balance
```

## inventory

Stores player-owned items.

```text
player_id
item_id
```

## claimed_rewards

Tracks rewards already claimed.

```text
player_id
reward_id
```

Unique constraint:

```text
(player_id, reward_id)
```

Prevents duplicate reward claims.

## idempotency_keys

Stores processed requests.

```text
idempotency_key
request_hash
status_code
response_body
```

Used to guarantee exactly-once behavior.

## ledger

Stores audit records.

```text
player_id
transaction_type
amount
reference
```

Provides a transaction history for debugging and reconciliation.

---

## Item Catalog

Item prices are owned by the server in `src/services/catalog.js`.

The purchase API still accepts the mandated `price` field, but the service checks it against the server catalog before debiting the wallet. If the client sends a different price, the request is rejected with:

```text
409 PRICE_MISMATCH
```

Current catalog:

```text
sword  = 100
shield = 100
potion = 25
```

---

# Idempotency Strategy

All mutating endpoints require:

```text
Idempotency-Key
```

The key is stored with:

* Request hash
* Status code
* Response body

Processing flow:

1. Begin a database transaction.
2. Acquire a transaction-scoped PostgreSQL advisory lock for the idempotency key.
3. Check idempotency table.
4. If key already exists:

   * Return stored response.
5. If key is reused with different request data:

   * Return conflict.
6. Otherwise:

   * Process request.
   * Store response.
   * Commit transaction.

The advisory lock serializes concurrent requests with the same idempotency key, so a simultaneous retry cannot race the first request and insert a second effect or return a database conflict. It waits, reads the stored response, and returns the same status/body.

---

# Atomicity Strategy

Every mutation runs inside a PostgreSQL transaction.

Example purchase:

```text
BEGIN

Lock wallet
Check balance
Debit currency
Grant item
Write ledger
Store idempotency result

COMMIT
```

If any step fails:

```text
ROLLBACK
```

This prevents partial state changes.

---

# Concurrency Strategy

Concurrent purchases are protected using:

```sql
SELECT ... FOR UPDATE
```

The wallet row is locked during balance modification.

Example:

Balance = 100

Request A:
Buy sword for 100

Request B:
Buy shield for 100

Result:

* One succeeds
* One fails

Balance never becomes negative.

---

# Durability Strategy

All state is stored in PostgreSQL.

Once a transaction commits:

* Balance updates persist
* Inventory persists
* Reward claims persist
* Ledger entries persist

A process crash after commit does not lose data.

---

# Error Handling

Implemented validations:

* Missing fields
* Invalid JSON
* Negative values
* Invalid or unsafe integer amounts/prices
* Missing idempotency key
* Oversized ids, reasons, and idempotency keys
* Insufficient funds
* Duplicate reward claims
* Client price mismatch with server catalog
* Unknown routes

---

# API Responses

Success:

```text
200 OK
```

Validation errors:

```text
400 Bad Request
```

Duplicate reward / insufficient funds:

```text
409 Conflict
```

Unknown catalog item:

```text
404 Not Found
```

Unknown route:

```text
404 Not Found
```

Unexpected failures:

```text
500 Internal Server Error
```

---

# Assumptions

* Currency values are integers.
* Reward amount is fixed at 100 currency.
* Item prices are controlled by the server catalog.
* Inventory allows multiple different items.
* Wallets are created automatically on first use.
* Idempotency records are retained indefinitely for simplicity.
* Player ids, item ids, and reward ids are limited to 100 characters.
* Reasons and ledger references are limited to 255 characters.
* Idempotency keys are limited to 255 characters.
