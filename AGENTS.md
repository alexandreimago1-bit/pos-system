# AGENTS.md — Retail POS & Inventory Management System

## 1. Project Identity

**Project:** Retail POS & Inventory Management System  
**Project type:** Full-stack business application  
**Target market:** Small and growing retail businesses  
**Initial use case:** Independent grocery store  
**Technology:** MERN stack  
**Current stage:** MVP development

### Product vision

Build a reliable POS and inventory management system that connects product management, checkout, inventory operations, and basic business reporting.

The initial release serves **one company and one physical store**. The long-term vision is a commercial, multi-company SaaS product.

This is a business application, not simply a CRUD portfolio project. Every feature must address an identified operational need.

### Primary business problem

Small retail businesses need reliable information about their sales and inventory. When transactions, stock changes, and reporting are disconnected or inconsistently maintained, owners may struggle to reconcile inventory, understand product performance, and make informed decisions.

The system must prioritize:

- Accurate inventory records.
- Connected sales and inventory operations.
- Traceable stock changes.
- Reliable transaction records.
- Understandable business reporting.
- Maintainable and testable software.

Treat the initial problem statements as hypotheses, not proven claims about every small retailer.

---

## 2. MVP Scope and Boundaries

The MVP must establish a usable workflow connecting:

1. Product management.
2. Inventory management.
3. Sales and checkout.
4. Transaction history.
5. Basic business reporting.
6. Authentication and role-based access.

### Initial business constraints

- One company.
- One physical store.
- Philippine peso (PHP).
- Cash payments only.
- Owner and cashier user roles.
- No payment gateway.
- No multi-branch management.
- No subscription billing.
- No supplier purchasing system.
- No loyalty program.
- No mobile application.

These are MVP boundaries, not permanent product limitations.

### Future product direction

Do not implement these capabilities prematurely:

- Multi-tenant SaaS infrastructure.
- Multiple branches.
- Subscription and billing systems.
- Advanced employee permissions.
- Supplier purchasing and purchase orders.
- Multiple payment methods.
- Advanced analytics and integrations.

Place unapproved ideas in a future-features backlog.

**Scope rule:** Do not introduce a feature simply because it is technically interesting. Establish the business requirement first.

---

## 3. Business Workflows and Rules

These decisions are authoritative unless deliberately reviewed and changed.

### 3.1 Users and responsibilities

**Owner / Administrator**

- Manage products.
- Manage inventory.
- Monitor sales.
- Review transaction history.
- Access business reports.
- Manage employee accounts.

**Cashier**

- Search or scan products.
- Add products to a transaction.
- Adjust quantities.
- Review totals.
- Receive cash.
- Complete transactions.

**Inventory staff**

- Monitor stock.
- Record incoming inventory.
- Record stock adjustments.
- Identify low-stock products.

The initial implementation uses relatively simple owner and cashier permissions. More granular roles are outside the initial scope.

### 3.2 Product management

- Products have names, barcodes, selling prices, stock quantities, and activity status.
- Barcodes must be unique.
- Product information updates must remain separate from inventory operations.
- Product updates must never modify stock.
- Product deletion is implemented as archiving (`isActive: false`), not physical deletion.
- Archived products must not be treated as available for ordinary sales.
- Product costs must eventually be stored to support COGS and gross-profit reporting.

### 3.3 Inventory management

The `Product.stock` field represents the current stock balance. Every operational stock change must be explainable through inventory movement records.

**Restock**

- API accepts a positive integer `quantity`.
- Increases product stock.
- Creates a positive `restock` movement.
- Archived products cannot be restocked.

**Damage**

- API accepts a positive integer `quantity`.
- The service subtracts the quantity from stock.
- The recorded `damage` movement has a negative quantity.
- Insufficient stock must be rejected.
- Archived products cannot be damaged.

**Physical adjustment**

- Accepts `countedStock`, representing the actual physical stock count.
- Calculate the movement quantity as:

  `quantity = countedStock - currentStock`

- Set the product's stock to the physical count.
- Store the calculated signed difference, not `countedStock`, in the movement.
- Positive and negative differences are valid.
- Zero difference returns HTTP 200 without changing stock or creating a movement.
- Archived products may receive physical adjustments because inventory reconciliation must remain possible.

**Shared inventory rules**

- Stock must never become negative.
- Stock quantities must be non-negative integers.
- Movement quantities must be nonzero integers.
- Movement arithmetic must satisfy:

  `stockAfter = stockBefore + quantity`

- Movement records are immutable through the API.
- Stock changes and their corresponding movement records must succeed or fail together.
- Transactions provide atomicity; conditional database updates are also required to protect stock-sensitive operations from concurrency problems.
- Default low-stock threshold: 10.
- Low-stock monitoring excludes archived products.
- Movement history is returned newest first.

**Opening stock**

- The initial product stock may be recorded without an automatic opening movement during the initial implementation.
- Automatic opening movements are a separately planned optional milestone.
- Do not silently change this policy.

### 3.4 Sales and checkout

A completed sale must:

1. Validate requested products.
2. Confirm products are available and active.
3. Validate quantities and available stock.
4. Calculate authoritative totals on the backend.
5. Validate cash received.
6. Calculate change.
7. Save the completed sale.
8. Deduct inventory.
9. Ensure the sale and inventory changes succeed or fail consistently.

Sales must preserve historical information, including:

- Product name and barcode.
- Quantity.
- Selling price at the time of sale.
- Product cost at the time of sale.
- Subtotal and total.
- Transaction date and identifier.
- Cash received and change.
- Cashier information.

Historical sales must not depend on the current Product document to reconstruct what was sold or its historical price and cost.

### 3.5 Financial rules

- Store monetary values as integer centavos.
- Calculate authoritative transaction totals on the backend.
- Revenue is the selling value of completed sales.
- COGS is the cost of products sold.
- Gross profit = Revenue − COGS.
- Revenue must never be presented as gross profit.
- Historical selling prices and costs must be preserved.

---

## 4. Architecture and Coding Standards

### Current technology

- Node.js
- Express 5
- MongoDB Atlas
- Mongoose
- CommonJS
- Node.js built-in test runner
- Supertest
- ESLint

React + Vite and Axios are planned for the frontend.

### Module responsibilities

| Module      | Responsibility                                                    |
| ----------- | ----------------------------------------------------------------- |
| Routes      | Map HTTP methods and URLs to controllers                          |
| Controllers | Handle request data, validation, HTTP status codes, and responses |
| Services    | Implement reusable business workflows and multi-step operations   |
| Models      | Define data structures, validation, and persistence               |
| Middleware  | Handle shared request processing and errors                       |
| Config      | Centralize environment and database configuration                 |

Not every CRUD operation requires a service. Introduce one when it provides a meaningful separation of business logic.

### Architecture conventions

- Use CommonJS.
- Read environment variables only through `config/env.js`.
- Keep database connection logic in `config/db.js`.
- Configure the Express application in `app.js`.
- Start the server in `server.js`.
- Keep services independent of HTTP request and response objects.
- Keep routes and controllers free of unnecessary business logic.
- Avoid unnecessary abstractions and premature architecture.
- Prefer readable code over clever code.
- Preserve existing conventions unless there is a justified reason to change them.

### Express 5 error handling

Express 5 automatically forwards rejected promises from async route handlers to error-handling middleware.

- Avoid redundant `try/catch` and `next(error)` boilerplate in async controllers.
- Use explicit error handling when a transaction must be aborted or an error transformed.
- Keep error responses consistent.
- Do not expose sensitive internal errors to clients.

### HTTP status conventions

| Status | Meaning                                                     |
| ------ | ----------------------------------------------------------- |
| 200    | Successful retrieval or operation without resource creation |
| 201    | Resource or movement successfully created                   |
| 204    | Successful operation with no response body                  |
| 400    | Invalid input or malformed resource ID                      |
| 404    | Resource not found                                          |
| 409    | Business-rule or state conflict                             |
| 500    | Unexpected server error                                     |

Follow the established API contract when implementing individual endpoints.

---

## 5. Testing and Data Integrity

Use `node:test` and Supertest for backend testing.

### Database safety

- Use the dedicated `pos_test` database for integration tests.
- Verify the active database before running database tests.
- Never run destructive tests against the development database.
- Reset relevant collections between tests.

### Required test categories

For each applicable feature, test:

1. Successful operation.
2. Invalid input.
3. Missing resource.
4. Malformed resource ID.
5. Business-rule violations.
6. State conflicts.
7. Database consistency.
8. Rollback after failure.
9. Concurrent operations where stock or shared state is involved.

Rejected operations must leave database state unchanged.

A successful HTTP response alone does not prove correctness. Verify the actual persisted data and its relationships.

### Completion verification

Before marking a milestone complete:

- Run relevant tests.
- Run the complete backend test suite.
- Run ESLint.
- Inspect the final code changes.
- Verify database behavior where applicable.
- Confirm there are no unresolved test failures or unfinished tasks.
- Document the verified result.

Never claim that a feature is complete based on code inspection alone when behavioral verification is required.

---

## 6. Development Workflow

Follow:

**Understand → Define → Design → Build → Test → Understand → Refactor → Trace → Document → Commit**

For every major feature:

1. Establish the business problem.
2. Define the business rules and expected behavior.
3. Identify success cases, failure cases, and edge cases.
4. Identify affected routes, controllers, services, models, and middleware.
5. Write pseudocode before unfamiliar implementation work.
6. Implement one focused behavior at a time.
7. Test observable behavior.
8. Inspect database changes.
9. Explain and trace the request lifecycle.
10. Refactor only after the behavior is verified.
11. Update relevant documentation.
12. Commit completed work.

Start with a simple working implementation. Refactor into modules when responsibilities become clear.

### AI collaboration rules

AI coding agents must:

- Inspect relevant existing code before proposing changes.
- Understand the business requirement before writing code.
- Preserve locked business decisions.
- Explain unfamiliar APIs and technical concepts.
- Prefer guided implementation over unsolicited full replacements.
- Distinguish defects from optional improvements.
- Identify assumptions, risks, and trade-offs.
- Avoid unnecessary rewrites.
- Never claim tests passed without running them.
- Never mark work complete without verification.

The project owner remains responsible for reviewing code, running tests, verifying database behavior, and approving changes.

---

## 7. Documentation Responsibilities

Maintain clear boundaries between project documents.

| Document                     | Responsibility                                                         |
| ---------------------------- | ---------------------------------------------------------------------- |
| `README.md`                  | Project overview, setup, actual implementation status, and progress    |
| `ARCHITECTURE.md`            | Architecture, request lifecycles, technical decisions, and trade-offs  |
| `AGENTS.md`                  | Persistent instructions, business rules, coding standards, and roadmap |
| `docs/PRD.md`                | Detailed business requirements and product scope                       |
| `docs/WORKFLOWS.md`          | Owner, cashier, and inventory workflows                                |
| `docs/API.md`                | Endpoint contracts and response behavior                               |
| `docs/TESTING.md`            | Testing strategy and verification procedures                           |
| `docs/decisions/`            | Significant architecture and business decision records                 |
| `docs/KNOWN-ISSUES.md`       | Known limitations and technical debt                                   |
| `docs/AI-ENGINEERING-LOG.md` | Significant AI contributions and how they were verified                |

Only maintain or create additional documents when they provide real value.

### Documentation rules

- README describes what is actually implemented.
- ARCHITECTURE describes the current architecture and clearly labels planned designs.
- AGENTS contains persistent instructions, not a duplicate project diary.
- Update documentation after a milestone has been verified.
- Never describe planned functionality as completed.
- Keep roadmap statuses consistent across documents.

Before making changes, inspect `AGENTS.md`, `README.md`, `ARCHITECTURE.md`, and relevant source files.

---

## 8. Development Roadmap and Current Status

### Phase 0 — Product Discovery and Case Study

**Complete**

- Business problem and initial hypothesis.
- Target customers and system users.
- Owner, cashier, and inventory workflows.
- Product vision and value proposition.
- MVP features and boundaries.
- Development roadmap.

### Phase 1 — Backend Foundation

**Complete**

- Node.js and Express foundation.
- MongoDB Atlas connection.
- Environment configuration.
- ESLint.
- Application and server separation.

### Phase 2 — Product Schema Engineering

**Complete**

- Product model.
- Field definitions and validation.
- Defaults and timestamps.
- Schema behavior and database tests.

### Phase 3 — Product API Engineering

**Complete**

- Product CRUD endpoints.
- Product archiving.
- Centralized error handling.
- Request validation and HTTP status behavior.
- Integration tests.
- Modular architecture and regression verification.

### Phase 4 — Inventory Management

**Current phase**

**Objective:** Every stock change must be recorded, explainable, and safe under simultaneous requests.

| Milestone | Description                                 | Status   |
| --------- | ------------------------------------------- | -------- |
| 4.0       | Transaction verification                    | Complete |
| 4.1       | InventoryMovement model                     | Complete |
| 4.2       | Transactional restock operation             | Complete |
| 4.3       | Transactional damage operation              | Complete |
| 4.5       | Inventory movement history API              | Complete |
| 4.6       | Low-stock monitoring                        | Partial  |
| 4.4       | Physical stock adjustment                   | Complete |
| 4.7       | Inventory consistency and regression audit  | In progress |
| 4.8       | Optional opening movement and documentation | Planned  |

Follow this established implementation order:

**4.0 → 4.1 → 4.2 → 4.3 → 4.5 → 4.6 → 4.4 → 4.7 → 4.8**

Do not reorder milestones without discussing the reason and its impact.

**4.5 — Movement history**

- Implement `GET /api/inventory/movements`.
- Return newest first.
- Support filtering by `productId`.
- Reject malformed IDs.
- Return an empty array when no movements match.
- Preserve movement immutability through the API.

**4.6 — Low-stock monitoring**

- Return active products at or below the threshold.
- Default threshold to 10.
- Support a threshold query parameter.
- Sort lowest stock first.
- Exclude archived products.
- Test invalid thresholds and threshold zero.
- Implementation currently supports the default threshold only.
- Threshold query filtering and lowest-stock-first ordering remain outstanding.

**4.4 — Physical adjustment**

- Accept `countedStock`.
- Calculate the signed movement quantity.
- Set stock to the physical count.
- Allow adjustments on archived products.
- Return 200 without a movement for zero difference.
- Verify database consistency and concurrency behavior.

**4.7 — Consistency and regression**

- Verify movement arithmetic and stock history.
- Verify product stock against movement records.
- Verify rejected operations do not alter stock or movement count.
- Run all Phase 3 and Phase 4 tests.
- Run lint.
- An inventory audit test file now covers ledger chaining, rejected operations, rollback, and concurrent operations.
- Completion requires a clean test database and a passing full-suite rerun.

**4.8 — Optional opening movement**

- Evaluate automatic opening movements when products are created with stock.
- Introduce an `opening` movement type only if approved.
- Verify opening balances and movement arithmetic.
- Update documentation.

### Phase 5 — Sales and Checkout

**Not started**

- Define Sale and sale-item models.
- Preserve historical product details, prices, and costs.
- Implement cart and checkout behavior.
- Calculate authoritative totals and change.
- Validate product availability and stock.
- Save completed sales and deduct inventory atomically.
- Test success, failure, insufficient stock, and concurrent checkout.

### Phase 6 — Authentication and Authorization

**Not started**

- Implement User model and secure password handling.
- Implement login and authentication.
- Define owner and cashier permissions.
- Protect restricted endpoints.
- Test unauthorized access and role-based behavior.

**Security requirement:** Authentication and authorization must be implemented and verified before public deployment.

### Phase 7 — Dashboard and Reporting

**Not started**

- Today's revenue.
- Transaction count.
- Best-selling products.
- COGS.
- Gross profit.
- Basic sales trends.
- Verify calculations against actual transaction records.

### Phase 8 — Frontend and Integration

**Not started**

- React + Vite foundation.
- API communication using Axios.
- Owner interface.
- Cashier POS and checkout interface.
- Inventory and sales interfaces.
- Loading, error, and empty states.
- End-to-end workflow verification.

### Phase 9 — Testing, Deployment, and MVP Readiness

**Not started**

- Backend and frontend regression testing.
- Checkout and inventory consistency testing.
- Authentication and authorization testing.
- Production environment configuration.
- Database and application deployment.
- Security review.
- Logging and error monitoring.
- Final README, screenshots, demo, and known limitations.
- Controlled MVP readiness review.

---

## 9. Definition of Done

A milestone is complete only when all applicable conditions are satisfied:

- [ ] Business requirements are understood.
- [ ] Business rules and expected behavior are defined.
- [ ] Implementation matches the agreed requirements.
- [ ] Success cases are tested.
- [ ] Failure and edge cases are tested.
- [ ] Database changes and consistency are verified.
- [ ] Errors are handled correctly.
- [ ] Concurrency and rollback are tested where applicable.
- [ ] Code is readable and lint-clean.
- [ ] The project owner can explain the implementation.
- [ ] Documentation reflects verified behavior.
- [ ] Changes are reviewed and committed.

---

## 10. Immediate Continuation Instructions

**Current verified checkpoint:**

- Phase 3 is complete.
- Phase 4.0 through 4.5 are complete.
- Phase 4.3 includes transactional damage operations and concurrent stock protection.
- Phase 4.4 includes transactional physical adjustments and stale-update concurrency protection.
- Movement history is implemented in `GET /api/inventory/movements`.
- Phase 4.6 is partially implemented; only the default low-stock threshold is currently supported.
- Phase 4.7 has an implemented consistency audit test file and remains in progress until clean full-suite verification passes.
- The next implementation milestone is completing Phase 4.6.

Before starting the next task:

1. Inspect the current `README.md` and `ARCHITECTURE.md`.
2. Inspect the inventory routes, controller, service, model, and tests.
3. Confirm the actual implementation matches the documented checkpoint.
4. Complete the remaining Phase 4.6 threshold and ordering behavior.
5. Implement incrementally using the development workflow.

Do not restart completed milestones or assume that planned functionality already exists.

**Final engineering principle:**

Build software that solves a real business problem. Preserve business rules, protect data integrity, verify behavior, and understand the system being built.

Use AI to improve engineering speed and quality—not as a substitute for engineering judgment.
