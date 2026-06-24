# RESILIENCE.md

# Resilience and Failure Handling

## Scenario

Assume the inventory functionality is moved to a separate Inventory Service.

Current flow:

```text
Wallet Service
    |
    ├── Debit Currency
    |
    └── Grant Item
```

New flow:

```text
Wallet Service
    |
    ├── Debit Currency
    |
    └── Inventory Service API
```

The Inventory Service:

* Can timeout
* Can fail
* Can process requests more than once
* Cannot participate in the same database transaction

---

# Problem

A dangerous failure scenario exists:

```text
Currency debited
Inventory service times out
```

At this point:

* Player lost money
* Item status is unknown

This is a distributed transaction problem.

---

# Proposed Solution

## Transactional Outbox Pattern

Instead of calling Inventory Service directly:

```text
BEGIN

Debit Currency

Insert Outbox Event

COMMIT
```

Example event:

```json
{
  "eventType": "PURCHASE_ITEM",
  "playerId": "player1",
  "itemId": "sword"
}
```

The event is stored in the same database transaction as the wallet update.

A background worker reads outbox events and sends them to Inventory Service.

---

# Why Outbox?

Benefits:

* No lost events
* Wallet and event are committed together
* Survives crashes
* Supports retries

---

# Exactly Once Delivery

Inventory Service should also support idempotency.

Each purchase event contains:

```text
event_id
```

Example:

```text
purchase-123
```

Inventory Service stores processed event IDs.

If the same event arrives again:

```text
Ignore duplicate
Return previous result
```

This guarantees exactly-once item grants.

---

# Alternative: Saga Pattern

If item granting permanently fails:

```text
Debit Currency
↓
Grant Item Failed
↓
Compensating Transaction
↓
Refund Currency
```

Example:

```text
Player Balance: 100
Purchase Cost: 50

Debit → 50
Grant Fails
Refund → 100
```

This restores consistency.

---

# Detecting Historical Double Credits

Assume a bug accidentally granted extra currency.

Goal:

* Detect affected players
* Correct balances
* No downtime

---

# Detection Strategy

Use the ledger table as the source of truth.

Expected balance:

```text
SUM(all credits)
-
SUM(all purchases)
+
SUM(all rewards)
```

Compare:

```text
Computed Balance
```

with:

```text
Wallet Balance
```

Any mismatch indicates corruption.

Example:

```text
Ledger Balance = 100

Wallet Balance = 200
```

Difference:

```text
+100
```

Player was over-credited.

---

# Correction Strategy

Create adjustment entries:

```text
ADJUSTMENT_DEBIT
```

Example:

```text
Player: player1
Adjustment: -100
Reason: duplicate credit correction
```

The correction is recorded in the ledger and applied through normal transaction processing.

No direct database edits are required.

---

# Monitoring and Prevention

The following invariants should always hold:

1. Wallet balance never negative.
2. Reward claimed at most once per player.
3. Purchase either completes fully or not at all.
4. Ledger-derived balance equals wallet balance.
5. Duplicate requests never create duplicate effects.

Automated reconciliation jobs can periodically verify these invariants and alert on violations.

---

# Summary

The recommended production approach is:

* PostgreSQL transactions
* Transactional Outbox Pattern
* Idempotent consumers
* Ledger-based auditing
* Reconciliation jobs
* Saga compensation for unrecoverable failures

This provides strong durability and consistency guarantees while supporting distributed services.
