# POS System — Progress Check

Use this file as a snapshot of the implementation in the repository today. [`ARCHITECTURE.md`](./ARCHITECTURE.md) is the target architecture and reference for what the backend is intended to become; it is not a description of the current implementation.

## Current project shape

The repository currently contains a Node.js/Express backend using MongoDB and Mongoose. There is no frontend in the project tree. The running API currently mounts only product routes at `/api/products`.

## Progress against the target

| Capability | Progress | Current state |
| --- | --- | --- |
| Backend foundation | Done | Express app and server startup are separate; MongoDB connection is established before listening. Environment configuration is centralized. |
| Product management | Done | Product list, lookup, create, update, and soft archive endpoints are implemented. Product schema validates integer centavo prices and non-negative integer stock; barcode is unique. |
| Product API behavior | Done | Shared not-found and error middleware handle unknown routes and common Mongoose errors. Product tests are present. |
| Inventory transaction verification (Phase 4.0) | Done | Tests verify transactional visibility, rollback, and commit using product stock updates. These are transaction checks, not a production inventory workflow. |
| Inventory movement model (Phase 4.1) | Done | `InventoryMovement` validates required fields, movement types, quantity signs and integer rules, non-negative integer stock values, stock arithmetic, and trimmed reasons. Timestamps are enabled. |
| Inventory operations (Phase 4.2 onward) | Not started | No inventory routes, controllers, or services are mounted. Stock movement operations are not yet available through the API. |
| Low-stock configuration | Started | `LOW_STOCK_DEFAULT` has a default of 10 and is validated as a non-negative integer. No endpoint or report consumes it yet. |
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

## Next implementation milestone

**Phase 4.2 — Restock.** Validate the request, block archived products, and update product stock together with its movement record in one transaction. Keep the business workflow in an inventory service, expose it through an inventory route/controller, and test successful behavior and rollback through the operation.

## Verification notes

Run `npm test` from `backend/`; it selects the configured test database, verifies the database name is `pos_test`, and runs test files serially. The last full run passed **46 tests with 0 failures**. `npm run lint` also passed. The movement-model tests cover validation; no production inventory operation is implemented yet.
