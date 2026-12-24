# Inventory and orders services

Both services require Java 17+, PostgreSQL, and Kafka. Use the root Podman Compose
stack in `compose.yml`, or start each service with `./mvnw spring-boot:run` after starting the
infrastructure. Host defaults use PostgreSQL on port 5432 and Kafka on 29092.
`SPRING_DATASOURCE_*` and `SPRING_KAFKA_BOOTSTRAP_SERVERS` override those defaults.

Run isolated tests with `./mvnw test`. Tests use H2 and disable the outbox poller;
no running database or broker is needed. Package an executable JAR with
`./mvnw package`.

Inventory CRUD is available at `/inventory` on port 8081. Each item contains
`id`, `sku`, `name`, `description`, `quantity`, `reserved`, `available`, `revision` and `price`. A SKU is unique and
trimmed, quantity is a nonnegative integer, and price is a nonnegative decimal
with at most two decimal places. IDs belong to the server.

Order CRUD is available at `/orders` on port 8082. New orders accept
`customerName`, `sku`, and a positive integer `quantity`; the server chooses the
ID, UTC `createdAt`, and initial `PENDING` status. Advance an order with
`PATCH /orders/{id}/status?status=CONFIRMED`. The allowed workflow is
`PENDING -> CONFIRMED -> SHIPPED -> DELIVERED`. Pending or confirmed orders may
be cancelled through `DELETE /orders/{id}` or a status change to `CANCELLED`.
Cancellation retains the order for history. Repeating the current status or
cancelling an already cancelled order succeeds without generating another event.
Invalid transitions return 409, absent records return 404, and malformed or
invalid requests return 400 as `application/problem+json`.

## Stock and order coordination

The orders service resolves each submitted SKU through Inventory at `INVENTORY_SERVICE_URL`
(default `http://localhost:8081`). New orders store the product ID. An optional
`itemId` in the request must match the lookup. The internal lookup and allocation
routes are outside the gateway routes.

Inventory owns physical quantity and reserved stock. Confirmation reserves available
units, shipment consumes the reservation and reduces quantity, and cancellation
releases reserved units. Pending cancellations leave the balances unchanged.
Products with reservations cannot be deleted or have their SKU changed.
The inventory service locks the product row during each change and persists the
movement, the inventory event and any allocation in the same transaction.
`GET /inventory/movements` retains product snapshots even after deletion.
`POST /inventory/receipts` requires a unique UUID `receiptId`, an `itemId`,
positive `quantity` and a nonblank `reference`. An identical retry returns the
existing movement. Reusing the UUID with different details returns 409.

Order transitions take a row lock on the order and call Inventory synchronously
before committing the new order status. The databases commit separately. If an
inventory request times out or the order commit fails, inventory may already
reflect the change. Retry the same status change to finish it. Allocation state
is keyed by order ID and terminal states prevent duplicate or reversed changes.
There is no background reconciliation. Keep both databases together across
restores to preserve their ID relationships.

Existing inventory starts with zero reserved units. Existing orders without an
item ID use SKU lookup, so verify SKU assignments before processing them.
Previously confirmed orders with no reservation check available stock and deduct
it at shipment. Cancelling one releases nothing. No historical movement rows
are generated during upgrade.

## Durable event delivery

Every mutation writes a JSON event into its own database's `outbox_events` table
in the same transaction as the domain change. A poller publishes committed rows
to `inventory-events` or `order-events` and removes each row only after the broker
acknowledges it. A broker outage does not undo a successful HTTP mutation; queued
events survive process restarts and retry when the broker recovers. Failed sends
are logged. Setting `CORE_OUTBOX_ENABLED=false` pauses publication.

Events include `eventId`, `type`, `entityType`, `entityId`, `occurredAt`, and a
`data` snapshot. They use the entity ID as the Kafka key. Delivery is at least
once: a crash after Kafka acknowledges an event but before its outbox row is
deleted may cause a duplicate. Consumers must deduplicate by `eventId`.

Run one instance of each service with the current poller. Multiple pollers do not
coordinate ownership of rows and can publish duplicates or reorder events. There
is no global ordering guarantee across services, and a consumer should not infer
cross-service transaction boundaries. Scaling publication requires coordinated
row claiming or a CDC-based outbox dispatcher.

Inventory responses include `revision`. Send it as the optional `?revision=N`
parameter on PUT and DELETE to reject stale edits with 409. The dashboard sends
it automatically. Schema updates currently use Hibernate `ddl-auto=update`.
Use versioned migrations before production schema upgrades.
