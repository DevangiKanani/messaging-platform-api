# Multi-Tenant Messaging Platform REST API

A backend REST API for a multi-tenant messaging platform built with **Node.js**, **TypeScript**, **Express.js**, **MongoDB (Mongoose)**, and **Joi**, following a clean **MVC + Service/Repository** architecture.

It supports creating outbound messages, tenant-isolated chronological conversation history with stable cursor pagination, and idempotent provider webhook ingestion with out-of-order and atomic status-transition protection.

---

## Table of Contents
1. [Architecture & Project Structure](#architecture--project-structure)
2. [Quick Start (Local & Docker)](#quick-start-local--docker)
3. [Environment Variables](#environment-variables)
4. [Database Schema & Indexes](#database-schema--indexes)
5. [API Reference & Sample Requests](#api-reference--sample-requests)
6. [Design Note: Idempotency, Status Transitions, Tenant Isolation & Scaling](#design-note-idempotency-status-transitions-tenant-isolation--scaling)
7. [Automated Tests](#automated-tests)

---

## Architecture & Project Structure

The codebase follows a layered **MVC + Service/Repository** design:

```text
src/
├── app.ts                    # Express app setup (Helmet, CORS, Correlation ID, Pino, routes, error handler)
├── server.ts                 # Bootstrap, MongoDB connection, graceful shutdown
├── config/
│   ├── env.ts                # Joi-validated environment configuration
│   └── database.ts           # Mongoose connect, disconnect, and health ping
├── models/
│   ├── message.model.ts      # Message schema & indexes
│   └── webhookEvent.model.ts # WebhookEvent schema & unique eventId index
├── repositories/
│   ├── message.repository.ts      # Atomic status transitions & cursor pagination queries
│   └── webhookEvent.repository.ts # Idempotent event persistence (E11000 race-safe)
├── services/
│   ├── message.service.ts    # Message creation, retrieval, tenant checks
│   ├── webhook.service.ts    # Idempotency + forward-only state machine orchestration
│   └── health.service.ts     # Service & DB health status
├── controllers/              # Thin HTTP request/response handlers
├── validators/               # Joi schemas for body, params, and query validation
├── middlewares/              # Correlation ID, safe Pino logger, tenant auth, Joi validator, error mapper
├── routes/                   # Versioned API routing (/api/v1/* and /health)
├── utils/                    # AppError, cursor encoder/decoder, status transition table, logger
└── scripts/
    └── migrate.ts            # Reproducible collection & index setup
```

---

## Quick Start (Local & Docker)

### Prerequisites
- **Node.js** `>= 20.x`
- **npm** `>= 10.x`
- **MongoDB** `>= 7.x` (local instance or Docker)

### 1. Local Setup Commands

```bash
# Install dependencies
npm install

# Create your environment file from the example
cp .env.example .env

# Run database schema & index setup (migration)
npm run migrate

# Build TypeScript to dist/
npm run build

# Start production server
npm start

# Or start in watch/development mode
npm run dev
```

### 2. Docker Compose Setup

```bash
# Starts MongoDB 7 + API (runs migrations automatically before starting the server)
docker compose up --build
```

---

## Environment Variables

See `.env.example` for placeholder values:

| Variable | Description | Default |
|---|---|---|
| `NODE_ENV` | Runtime environment (`development`, `test`, `production`) | `development` |
| `PORT` | HTTP listening port | `3000` |
| `LOG_LEVEL` | Pino log level (`info`, `debug`, `warn`, `error`, `silent`) | `info` |
| `MONGODB_URI` | MongoDB connection URI | Required (except `test`) |
| `DEFAULT_PAGE_LIMIT` | Default page size for conversation history | `20` |
| `MAX_PAGE_LIMIT` | Maximum allowed page size | `100` |

---

## Database Schema & Indexes

MongoDB collections and indexes are provisioned reproducibly via `npm run migrate` (`src/scripts/migrate.ts`).

### `messages` collection
| Field | Type | Notes |
|---|---|---|
| `messageId` | `string` | Generated ID (`msg_<uuid>`), unique |
| `tenantId` | `string` | Tenant identifier (1–100 chars) |
| `conversationId` | `string` | Conversation identifier (1–100 chars) |
| `to` | `string` | Recipient phone number in E.164 format |
| `text` | `string` | Message body (1–4096 chars) |
| `status` | `enum` | `QUEUED` \| `SENT` \| `DELIVERED` \| `READ` \| `FAILED` |
| `statusTimestamps` | `object` | `{ queuedAt, sentAt?, deliveredAt?, readAt?, failedAt? }` |
| `lastEventOccurredAt` | `Date` | Timestamp of the last applied provider event |
| `version` | `number` | Monotonic optimistic concurrency / version counter |
| `createdAt`, `updatedAt` | `Date` | Managed by Mongoose |

**Indexes:**
- `idx_message_id_unique`: `{ messageId: 1 }` (`unique: true`)
- `idx_tenant_message_unique`: `{ tenantId: 1, messageId: 1 }` (`unique: true`)
- `idx_tenant_conversation_chronological`: `{ tenantId: 1, conversationId: 1, createdAt: 1, _id: 1 }`

### `webhook_events` collection
| Field | Type | Notes |
|---|---|---|
| `eventId` | `string` | Provider event identifier, unique |
| `messageId` | `string` | Target `messageId` |
| `tenantId` | `string` | Resolved tenant from message |
| `status` | `enum` | `SENT` \| `DELIVERED` \| `READ` \| `FAILED` |
| `occurredAt` | `Date` | Provider event timestamp |
| `outcome` | `enum` | `PENDING` \| `APPLIED` \| `IGNORED_OUT_OF_ORDER` |
| `previousStatus` | `enum` | Status before processing |
| `resultingStatus` | `enum` | Status after processing |
| `processedAt` | `Date` | Completion timestamp |

**Indexes:**
- `idx_event_id_unique`: `{ eventId: 1 }` (`unique: true`)
- `idx_webhook_message_id`: `{ messageId: 1, createdAt: 1 }`

---

## API Reference & Sample Requests

All error responses follow a consistent envelope:
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      { "location": "body", "field": "to", "message": "\"to\" must be a valid E.164 phone number (e.g. +919876543210)" }
    ],
    "correlationId": "4f8e2b5a-..."
  }
}
```

### 1. Create Message
`POST /api/v1/messages`

**Request:**
```bash
curl -X POST http://localhost:3000/api/v1/messages \
  -H "Content-Type: application/json" \
  -H "x-tenant-id: tenant-a" \
  -d '{
    "tenantId": "tenant-a",
    "conversationId": "conv-100",
    "to": "+919876543210",
    "text": "Your Order has shipped"
  }'
```

**Response (`201 Created`):**
```json
{
  "success": true,
  "data": {
    "messageId": "msg_9a2c4f6b-1111-4444-8888-222233334444",
    "tenantId": "tenant-a",
    "conversationId": "conv-100",
    "to": "+919876543210",
    "text": "Your Order has shipped",
    "status": "QUEUED",
    "timestamps": {
      "queuedAt": "2026-10-16T08:25:00.000Z"
    },
    "createdAt": "2026-10-16T08:25:00.000Z",
    "updatedAt": "2026-10-16T08:25:00.000Z"
  }
}
```

### 2. List Conversation Messages (Paginated & Tenant-Isolated)
`GET /api/v1/conversations/:conversationId/messages?limit=20&cursor=...`

Requires header `x-tenant-id`.

```bash
curl "http://localhost:3000/api/v1/conversations/conv-100/messages?limit=20" \
  -H "x-tenant-id: tenant-a"
```

**Response (`200 OK`):**
```json
{
  "success": true,
  "data": [
    {
      "messageId": "msg_9a2c4f6b-1111-4444-8888-222233334444",
      "tenantId": "tenant-a",
      "conversationId": "conv-100",
      "to": "+919876543210",
      "text": "Your Order has shipped",
      "status": "DELIVERED",
      "timestamps": {
        "queuedAt": "2026-10-16T08:25:00.000Z",
        "deliveredAt": "2026-10-16T08:30:00.000Z"
      },
      "createdAt": "2026-10-16T08:25:00.000Z",
      "updatedAt": "2026-10-16T08:30:01.000Z"
    }
  ],
  "pagination": {
    "limit": 20,
    "hasMore": false,
    "nextCursor": null
  }
}
```

### 3. Provider Webhook (Idempotent & Out-of-Order Safe)
`POST /api/v1/webhooks/provider`

```bash
curl -X POST http://localhost:3000/api/v1/webhooks/provider \
  -H "Content-Type: application/json" \
  -d '{
    "eventId": "evt-001",
    "messageId": "msg_9a2c4f6b-1111-4444-8888-222233334444",
    "status": "DELIVERED",
    "occurredAt": "2026-10-16T08:30:00.000Z"
  }'
```

**Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "eventId": "evt-001",
    "messageId": "msg_9a2c4f6b-1111-4444-8888-222233334444",
    "status": "DELIVERED",
    "duplicate": false,
    "applied": true,
    "outcome": "APPLIED",
    "currentStatus": "DELIVERED"
  }
}
```

### 4. Get Message Status & Details
`GET /api/v1/messages/:messageId`

Requires header `x-tenant-id`.

```bash
curl http://localhost:3000/api/v1/messages/msg_9a2c4f6b-1111-4444-8888-222233334444 \
  -H "x-tenant-id: tenant-a"
```

### 5. Health Check
`GET /health`

```bash
curl http://localhost:3000/health
```

**Response (`200 OK` or `503 Service Unavailable`):**
```json
{
  "success": true,
  "data": {
    "status": "ok",
    "uptimeSeconds": 42,
    "timestamp": "2026-10-16T08:31:00.000Z",
    "checks": {
      "database": "up",
      "latencyMs": 3
    }
  }
}
```

A Postman v2.1 collection is also available at [`docs/postman_collection.json`](docs/postman_collection.json).

---

## Design Note: Idempotency, Status Transitions, Tenant Isolation & Scaling

### 1. Tenant Isolation & `x-tenant-id` Assumption
- **Assumption:** In production, `tenantId` would be extracted from a verified JWT or API key issued by an auth gateway. For this exercise, `x-tenant-id` represents the authenticated tenant on read endpoints (`GET /api/v1/conversations/:conversationId/messages` and `GET /api/v1/messages/:messageId`).
- On `POST /api/v1/messages`, `tenantId` is validated in the JSON body; if `x-tenant-id` is also supplied, it must match `body.tenantId` (`403 TENANT_MISMATCH` otherwise).
- All database reads filter explicitly by `{ tenantId, ... }`. Cross-tenant `GET /messages/:messageId` returns `404` (avoiding resource-existence leaks), and cross-tenant `GET /conversations/:conversationId/messages` returns an empty page scoped to the caller's tenant.

### 2. Idempotency & Persistence Before Acknowledgment
- `webhook_events.eventId` is backed by a **unique index**.
- Before applying any mutation to `messages`, the service persists a `PENDING` event record in `webhook_events`.
- If a sequential retry or simultaneous race condition submits the same `eventId`, MongoDB's unique index (`E11000`) catches the duplicate cleanly and returns `200 OK` with `duplicate: true, applied: false` without modifying `messages` or creating a second event row.
- **Unknown `messageId` handling:** If the target `messageId` does not exist, the webhook returns `404 MESSAGE_NOT_FOUND` without inserting an unmatched event record so a provider retry can succeed if the message is created shortly afterward.

### 3. Status-Transition Rules & Out-of-Order Handling
Messages follow a strict forward-only state machine:

| Current Status | Allowed Target Statuses | Blocked (Ignored Out-of-Order) |
|---|---|---|
| `QUEUED` | `SENT`, `DELIVERED`, `READ`, `FAILED` | — |
| `SENT` | `DELIVERED`, `READ`, `FAILED` | — |
| `DELIVERED` | `READ` | `SENT`, `FAILED` |
| `READ` | *(terminal)* | `SENT`, `DELIVERED`, `FAILED` |
| `FAILED` | *(terminal)* | `SENT`, `DELIVERED`, `READ` |

- Skipping intermediate states (e.g., `QUEUED` → `DELIVERED` when `DELIVERED` arrives before `SENT`) is permitted so the latest known delivery state is reflected immediately.
- Backwards transitions (e.g., `READ` → `SENT`, or `DELIVERED` → `SENT`) are rejected atomically at the database layer via `findOneAndUpdate({ messageId, status: { $in: allowedPreviousStatuses } })` and recorded on the event as `IGNORED_OUT_OF_ORDER`.
- Using MongoDB's single-document atomic conditional update + `$inc: { version: 1 }` prevents concurrent status updates from overwriting newer states.

### 4. Trade-offs, Limitations & High-Throughput Scaling
- **Current limitation (in-process webhook processing):** Webhooks are persisted to MongoDB and applied synchronously within the HTTP request lifecycle. While durable once acknowledged, high webhook spikes directly consume API server connections and DB IOPS, and there is no automatic dead-letter replay queue for transient downstream failures.
- **Scaling to high throughput:**
  1. **Ingestion + Broker:** Decouple `POST /api/v1/webhooks/provider` into a thin ingestion endpoint that validates payloads, writes an outbox/inbox event or publishes to **Kafka** (partitioned by `messageId` or `tenantId:conversationId` to preserve per-message ordering) and immediately returns `202 Accepted`.
  2. **Worker Pool & DLQ:** Stateless consumer workers process partitions with exponential backoff retries and route poison/unmatched messages to a Dead-Letter Queue (DLQ) for inspection/replay.
  3. **Distributed Database:** Shard MongoDB (or partition PostgreSQL/CockroachDB) using a compound shard key starting with `{ tenantId, conversationId }` for hot-tenant isolation and fast chronological range scans, and keep a Redis cache/Bloom filter for recent `eventId` deduplication ahead of the persistent unique index.

---

## Automated Tests

Tests use **Jest**, **Supertest**, and **`mongodb-memory-server`** (running a real MongoDB engine in isolation so tests are deterministic and require no external database process).

```bash
# Run full test suite
npm test

# Run with coverage report
npm run test:coverage
```
