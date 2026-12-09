# POS System — Progress Check

Use this file as a snapshot of the implementation in the repository today. [`ARCHITECTURE.md`](./ARCHITECTURE.md) is the target architecture and reference for what the backend is intended to become; it is not a description of the current implementation.

## Current project shape

The repository currently contains a Node.js/Express backend using MongoDB and Mongoose. There is no frontend in the project tree. The running API mounts product routes at `/api/products` and inventory routes at `/api/inventory`.

## Progress against the target

| Capability | Progress | Current state |
| --- | --- | --- |
| Backend foundation | Done | Express app and server startup are separate; MongoDB connection is established before listening. Environment configuration is centralized. |
| Product management | Done | Product list, lookup, create, update, and soft archive endpoints are implemented. Product schema validates integer centavo prices and non-negative integer stock; barcode is unique. |
| Product API behavior | Done | Shared not-found and error middleware handle unknown routes and common Mongoose errors. Product tests are present. |
| Inventory transaction verification (Phase 4.0) | Done | Tests verify transactional visibility, rollback, and commit using product stock updates. These are transaction checks, not a production inventory workflow. |
| Inventory movement model (Phase 4.1) | Done | `InventoryMovement` validates required fields, movement types, quantity signs and integer rules, non-negative integer stock values, stock arithmetic, and trimmed reasons. Timestamps are enabled. |
| Inventory operations (Phase 4.2–4.5) | In progress | Restock, damage, movement history, low-stock lookup, and physical adjustment APIs are implemented with inventory services. |
| Low-stock monitoring (Phase 4.6) | Partial | The endpoint uses `LOW_STOCK_DEFAULT` (default 10) and excludes archived products. A query threshold and lowest-stock-first ordering are not implemented yet. |
| Sales and checkout | Not started | No sales model, route, or checkout flow is present. |
| Authentication and roles | Not started | No authentication or authorization implementation is present. |
| Dashboard and reporting | Not started | No reporting implementation is present. |
| Frontend | Not started | No frontend application is present in this repository. |

## Current API

| Method | Path | Behavior |
| --- | --- | --- |
| `GET` | `/api/products` | Returns all products, including archived products. |
| `GET` | `/api/products/:id` | Returns a product or an empty 404 response. |
| `POST` | `/api/products` | Creates a product and returns 201. |
| `PUT` | `/api/products/:id` | Updates name, barcode, and price; stock is kept separate. |
| `DELETE` | `/api/products/:id` | Sets `isActive` to false and returns 204. |
| `POST` | `/api/inventory/:productId/restock` | Increases stock and records a restock movement transactionally. |
| `POST` | `/api/inventory/:productId/damage` | Decreases stock and records a damage movement transactionally. |
| `POST` | `/api/inventory/:productId/adjustment` | Sets stock to a physical count and records the signed difference; no difference returns 200 without a movement. |
| `GET` | `/api/inventory/movements` | Returns movement history, newest first; optional `productId` filter. |
| `GET` | `/api/inventory/low-stock` | Returns active products at or below the configured default threshold. |

## Next implementation milestone

**Finish Phase 4.6 — Low-stock monitoring.** Add a validated threshold query parameter, including threshold zero, and sort results lowest-stock first. Then complete the Phase 4.7 inventory consistency and regression audit.

## Verification notes

Run `npm test` from `backend/`; it selects the configured test database, verifies the database name is `pos_test`, and runs test files serially. The latest full run passed **88 tests with 0 failures**. `npm run lint` also passed.
