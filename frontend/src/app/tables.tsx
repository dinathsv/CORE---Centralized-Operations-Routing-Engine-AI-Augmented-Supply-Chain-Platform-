import { ReactNode } from "react";
import { link, Route } from "./navigation";
import {
  Actions,
  Data,
  Item,
  Order,
  Products,
  Status,
  active,
  lowStock,
  money,
  movementTypes,
  number,
  orderNumber,
  statuses,
} from "./operations";
import { Badge, Empty, Icon } from "./ui";

type TableProps = { data: Data; products: Products; actions: Actions; route: Route };

function Toolbar({
  route,
  count,
  options,
  label,
  context,
}: {
  route: Route;
  count: number;
  options: Record<string, string>;
  label: string;
  context?: string;
}) {
  return (
    <>
      {context && (
        <div className="context-bar">
          <span>{context}</span>
          <a className="text-button" href={link(route.view)}>
            Clear filters <Icon name="close" size={14} />
          </a>
        </div>
      )}
      <div className="table-toolbar">
        <div className="search-input">
          <Icon name="search" size={18} />
          <input
            type="search"
            aria-label={`Search ${label}`}
            placeholder={`Search ${label}…`}
            value={route.search}
            onChange={(e) => route.refine({ search: e.target.value })}
          />
        </div>
        <select
          aria-label={`Filter ${label}`}
          value={route.filter}
          onChange={(e) => route.refine({ filter: e.target.value })}
        >
          {Object.entries(options).map(([key, text]) => (
            <option value={key} key={key}>
              {text}
            </option>
          ))}
        </select>
        <span className="result-count">
          {number(count)} {count === 1 ? "result" : "results"}
        </span>
      </div>
    </>
  );
}

function matches(route: Route, ...values: (string | number | null | undefined)[]) {
  return values.join(" ").toLowerCase().includes(route.search.trim().toLowerCase());
}

function Table({
  headings,
  children,
  count,
  route,
  empty,
}: {
  headings: string[];
  children: ReactNode;
  count: number;
  route: Route;
  empty?: ReactNode;
}) {
  if (!count)
    return (
      empty ?? (
        <Empty
          title="No matching records"
          detail="Change the search or clear the current filters."
          action={
            <a className="button secondary" href={link(route.view)}>
              Clear filters
            </a>
          }
        />
      )
    );
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {headings.map((label) => (
              <th key={label}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function ProductLink({ item, sku }: { item?: Item; sku: string }) {
  return item ? (
    <a className="product-link" href={link("inventory", { item: item.id })}>
      {item.name}
      <small className="cell-detail">
        {sku}
        {item.sku !== sku && " · now " + item.sku}
      </small>
    </a>
  ) : (
    <span className="muted">
      {sku}
      <small className="cell-detail">No longer listed</small>
    </span>
  );
}

function productContext(route: Route, products: Products) {
  if (!route.item) return undefined;
  const item = products.byId.get(route.item);
  return item ? item.name + " · " + item.sku : "Product #" + route.item + " · No longer listed";
}

export function Inventory({ data, products, actions, route }: TableProps) {
  const rows = data.items.filter(
    (item) =>
      (!route.item || route.item === item.id) &&
      matches(route, item.name, item.sku, item.description) &&
      (route.filter !== "LOW" || lowStock(item)) &&
      (route.filter !== "RESERVED" || item.reserved > 0),
  );
  const counts = new Map<number, number>();
  for (const order of data.orders) {
    const item = products.forOrder(order);
    if (item) counts.set(item.id, (counts.get(item.id) ?? 0) + 1);
  }
  return (
    <section className="panel">
      <Toolbar
        route={route}
        count={rows.length}
        options={{ ALL: "All stock levels", LOW: "Low stock (≤ 10)", RESERVED: "Reserved stock" }}
        label="inventory"
        context={productContext(route, products)}
      />
      <Table
        route={route}
        count={rows.length}
        headings={["Product", "Available", "On hand", "Unit price", "Related records", "Actions"]}
        empty={
          !data.items.length ? (
            <Empty
              title="Add your first product"
              detail="Create a product to start receiving stock and taking orders."
              action={
                <button className="button primary" onClick={() => actions.open({ kind: "item" })}>
                  Add item
                </button>
              }
            />
          ) : undefined
        }
      >
        {rows.map((item) => (
          <tr key={item.id}>
            <td data-label="Product">
              <div className="product-cell">
                <span className="product-icon">
                  <Icon name="box" />
                </span>
                <div>
                  <strong>{item.name}</strong>
                  <small>{item.sku}</small>
                  {item.description && <small title={item.description}>{item.description}</small>}
                </div>
              </div>
            </td>
            <td data-label="Available">
              <strong className={lowStock(item) ? "low" : ""}>{number(item.available)}</strong>
              <small className="cell-detail">{number(item.reserved)} reserved</small>
            </td>
            <td data-label="On hand">{number(item.quantity)}</td>
            <td data-label="Unit price">
              {money(item.price)}
              <small className="cell-detail">{money(item.quantity * item.price)} total</small>
            </td>
            <td data-label="Related records">
              <div className="stack-links">
                <a className="text-button" href={link("orders", { item: item.id })}>
                  Orders ({counts.get(item.id) ?? 0})
                </a>
                <a className="text-button" href={link("movements", { item: item.id })}>
                  Movements
                </a>
              </div>
            </td>
            <td data-label="Actions">
              <div className="row-actions">
                <button
                  className="text-button"
                  disabled={actions.busy}
                  onClick={() => actions.open({ kind: "order", item })}
                >
                  Order
                </button>
                <button
                  className="text-button"
                  disabled={actions.busy}
                  onClick={() => actions.open({ kind: "receipt", item })}
                >
                  Receive
                </button>
                <button
                  className="text-button"
                  disabled={actions.busy}
                  onClick={() => actions.open({ kind: "item", item })}
                >
                  Edit
                </button>
                <button
                  className="text-button danger-text"
                  disabled={actions.busy}
                  onClick={() => actions.open({ kind: "delete", item })}
                >
                  Delete
                </button>
              </div>
            </td>
          </tr>
        ))}
      </Table>
    </section>
  );
}

const transitions: Partial<Record<Status, [Status, string]>> = {
  PENDING: ["CONFIRMED", "Confirm"],
  CONFIRMED: ["SHIPPED", "Mark shipped"],
  SHIPPED: ["DELIVERED", "Mark delivered"],
};

function OrderActions({ order, item, actions }: { order: Order; item?: Item; actions: Actions }) {
  const next = transitions[order.status];
  if (!next) return <span className="muted">Complete</span>;
  const short = order.status === "PENDING" && item && item.available < order.quantity;
  return (
    <>
      <div className="row-actions">
        <button
          className="text-button"
          disabled={actions.busy}
          onClick={() =>
            actions.mutate(
              `/orders/${order.id}/status?status=${next[0]}`,
              { method: "PATCH" },
              "Order status updated.",
            )
          }
        >
          {next[1]}
          <Icon name="arrow" size={15} />
        </button>
        {order.status !== "SHIPPED" && (
          <button
            className="text-button danger-text"
            disabled={actions.busy}
            onClick={() => actions.open({ kind: "cancel", order })}
          >
            Cancel
          </button>
        )}
      </div>
      {short && (
        <button
          className="text-button low"
          disabled={actions.busy}
          onClick={() => actions.open({ kind: "receipt", item })}
        >
          {number(order.quantity - item.available)} short · Receive stock
        </button>
      )}
    </>
  );
}

export function Orders({ data, products, actions, route }: TableProps) {
  const rows = data.orders.filter((order) => {
    const item = products.forOrder(order);
    return (
      (!route.order || order.id === route.order) &&
      (!route.item || (order.itemId ?? item?.id) === route.item) &&
      matches(route, orderNumber(order.id), order.customerName, order.sku, item?.sku, item?.name) &&
      (route.filter === "ALL" ||
        (route.filter === "ACTIVE" ? active(order) : order.status === route.filter))
    );
  });
  return (
    <section className="panel">
      <Toolbar
        route={route}
        count={rows.length}
        label="orders"
        options={{ ALL: "All statuses", ACTIVE: "Active orders", ...statuses }}
        context={route.order ? "Order " + orderNumber(route.order) : productContext(route, products)}
      />
      <Table
        route={route}
        count={rows.length}
        headings={["Order / created", "Customer", "Product", "Units", "Status", "Next action"]}
        empty={
          !data.orders.length ? (
            <Empty
              title="Ready for your first order"
              detail="Select an inventory product to create a pending order."
            />
          ) : undefined
        }
      >
        {rows.map((order) => (
          <tr key={order.id}>
            <td data-label="Order">
              <strong className="order-id">{orderNumber(order.id)}</strong>
              <small className="cell-detail">{order.createdAt.slice(0, 10)}</small>
            </td>
            <td data-label="Customer">{order.customerName}</td>
            <td data-label="Product">
              <ProductLink item={products.forOrder(order)} sku={order.sku} />
            </td>
            <td data-label="Units">{number(order.quantity)}</td>
            <td data-label="Status">
              <Badge status={order.status} />
              <div>
                <a className="text-button" href={link("movements", { order: order.id })}>
                  Movements
                </a>
              </div>
            </td>
            <td data-label="Next action">
              <OrderActions order={order} item={products.forOrder(order)} actions={actions} />
            </td>
          </tr>
        ))}
      </Table>
    </section>
  );
}

function Delta({ value }: { value: number }) {
  return (
    <span className={value > 0 ? "gain" : value < 0 ? "loss" : "muted"}>
      {value > 0 ? "+" : ""}
      {value ? number(value) : "—"}
    </span>
  );
}

export function Movements({ data, products, route }: TableProps) {
  const rows = data.movements.filter(
    (m) =>
      (!route.item || m.itemId === route.item) &&
      (!route.order || m.orderId === route.order) &&
      (route.filter === "ALL" || route.filter === m.type) &&
      matches(
        route,
        m.name,
        m.sku,
        m.reference,
        m.orderId && orderNumber(m.orderId),
        products.byId.get(m.itemId)?.sku,
      ),
  );
  return (
    <section className="panel">
      <Toolbar
        route={route}
        count={rows.length}
        label="movements"
        options={{ ALL: "All movements", ...movementTypes }}
        context={route.order ? "Order " + orderNumber(route.order) : productContext(route, products)}
      />
      <Table
        route={route}
        count={rows.length}
        headings={[
          "Date",
          "Product",
          "Movement",
          "On hand ±",
          "Reserved ±",
          "Available after",
          "Reference",
        ]}
        empty={
          route.order && !route.search && route.filter === "ALL" ? (
            <Empty
              title="No stock changes for this order"
              detail="New orders first appear here when stock is reserved."
              action={
                <a href={link("orders", { order: route.order })} className="button secondary">
                  View order
                </a>
              }
            />
          ) : !data.movements.length ? (
            <Empty
              title="No movements yet"
              detail="Add a product or receive stock to start its history."
            />
          ) : undefined
        }
      >
        {rows.map((m) => (
          <tr key={m.id}>
            <td data-label="Date">
              {new Date(m.createdAt).toLocaleDateString()}
              <small className="cell-detail">{new Date(m.createdAt).toLocaleTimeString()}</small>
            </td>
            <td data-label="Product">
              <ProductLink item={products.byId.get(m.itemId)} sku={m.sku} />
              {!products.byId.has(m.itemId) && <small className="cell-detail">{m.name}</small>}
            </td>
            <td data-label="Movement">{movementTypes[m.type]}</td>
            <td data-label="On hand ±">
              <Delta value={m.quantityChange} />
            </td>
            <td data-label="Reserved ±">
              <Delta value={m.reservedChange} />
            </td>
            <td data-label="Available after">
              <strong>{number(m.onHand - m.reserved)}</strong>
              <small className="cell-detail">{number(m.onHand)} on hand</small>
            </td>
            <td data-label="Reference">
              {m.orderId ? (
                <a href={link("orders", { order: m.orderId })} className="text-button">
                  Order {orderNumber(m.orderId)}
                </a>
              ) : (
                (m.reference ?? "—")
              )}
            </td>
          </tr>
        ))}
      </Table>
    </section>
  );
}
