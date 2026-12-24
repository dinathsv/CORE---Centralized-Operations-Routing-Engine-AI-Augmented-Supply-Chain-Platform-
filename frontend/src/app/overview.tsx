import {
  Actions,
  Data,
  Products,
  active,
  money,
  number,
  orderNumber,
  statuses,
  Status,
} from "./operations";
import { link } from "./navigation";
import { Badge, Empty, Icon } from "./ui";
import { ProductLink } from "./tables";

function Metric({
  label,
  value,
  detail,
  icon,
  href,
  warning,
}: {
  label: string;
  value: string;
  detail: string;
  icon: string;
  href: string;
  warning?: boolean;
}) {
  return (
    <a href={href} className={`metric ${warning ? "warning" : ""}`}>
      <div>
        <span>{label}</span>
        <Icon name={icon} />
      </div>
      <strong>{value}</strong>
      <p>{detail}</p>
    </a>
  );
}

export function Overview({
  data,
  products,
  actions,
  low,
}: {
  data: Data;
  products: Products;
  actions: Actions;
  low: Data["items"];
}) {
  const { orders, items } = data;
  const value = items.reduce((sum, item) => sum + item.quantity * item.price, 0);
  const units = items.reduce((sum, item) => sum + item.quantity, 0);
  const reserved = items.reduce((sum, item) => sum + item.reserved, 0);
  const stages = (Object.keys(statuses) as Status[]).map((status) => ({
    status,
    label: statuses[status],
    count: orders.filter((order) => order.status === status).length,
  }));
  return (
    <>
      <section className="summary-grid" aria-label="Operational summary">
        <Metric
          href={link("inventory")}
          label="Inventory value"
          value={money(value)}
          detail={number(items.length) + " products · " + number(units) + " on hand"}
          icon="box"
        />
        <Metric
          href={link("inventory", { filter: "RESERVED" })}
          label="Reserved units"
          value={number(reserved)}
          detail="View products with reservations"
          icon="movement"
        />
        <Metric
          href={link("orders", { filter: "ACTIVE" })}
          label="Active orders"
          value={number(orders.filter(active).length)}
          detail={number(orders.length) + " orders in total"}
          icon="orders"
        />
        <Metric
          href={link("inventory", { filter: "LOW" })}
          label="Low stock"
          value={number(low.length)}
          detail="10 or fewer units available"
          icon="alert"
          warning={low.length > 0}
        />
      </section>
      <div className="overview-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">STOCK HEALTH</span>
              <h2>Replenishment</h2>
            </div>
            <a className="text-button" href={link("inventory", { filter: "LOW" })}>
              Low stock <Icon name="arrow" size={16} />
            </a>
          </div>
          {low.length ? (
            <div className="stock-list">
              {low.slice(0, 5).map((item) => (
                <div key={item.id} className="stock-row">
                  <span className="product-icon">
                    <Icon name="box" />
                  </span>
                  <div>
                    <ProductLink item={item} sku={item.sku} />
                  </div>
                  <span className="low">{number(item.available)} available</span>
                  <button
                    className="text-button"
                    disabled={actions.busy}
                    onClick={() => actions.open({ kind: "receipt", item })}
                  >
                    Receive
                    <Icon name="plus" size={15} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="compact-empty">
              <Icon name="check" size={30} />
              <h3>{items.length ? "Stock is in good shape" : "Start with your first product"}</h3>
              <p>
                {items.length
                  ? "All products have more than 10 available units."
                  : "Create a product to track its stock and orders."}
              </p>
              {!items.length && (
                <button className="text-button" onClick={() => actions.open({ kind: "item" })}>
                  Add item <Icon name="plus" size={15} />
                </button>
              )}
            </div>
          )}
          <a className="panel-footer" href={link("movements")}>
            View stock movements
            <Icon name="arrow" size={17} />
          </a>
        </section>
        <section className="panel flow-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">ORDER FLOW</span>
              <h2>Orders by stage</h2>
            </div>
            <Icon name="orders" />
          </div>
          <div className="flow-total">
            <strong>{number(orders.length)}</strong>
            <span>total orders</span>
          </div>
          <div className="flow-bar" aria-hidden="true">
            {stages
              .filter((stage) => stage.count)
              .map(({ status, count }) => (
                <span className={status.toLowerCase()} key={status} style={{ flex: count }} />
              ))}
          </div>
          <div className="flow-legend">
            {stages.map(({ status, count, label }) => (
              <a key={status} href={link("orders", { filter: status })}>
                <span className={"legend-dot " + status.toLowerCase()} />
                {label}
                <strong>{count}</strong>
              </a>
            ))}
          </div>
        </section>
      </div>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">LATEST ACTIVITY</span>
            <h2>Recent orders</h2>
          </div>
          <a className="text-button" href={link("orders")}>
            All orders <Icon name="arrow" size={16} />
          </a>
        </div>
        {orders.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Product</th>
                  <th>Quantity</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {orders.slice(0, 5).map((order) => (
                  <tr key={order.id}>
                    <td data-label="Order">
                      <a className="text-button" href={link("orders", { order: order.id })}>
                        {orderNumber(order.id)}
                      </a>
                    </td>
                    <td data-label="Customer">{order.customerName}</td>
                    <td data-label="Product">
                      <ProductLink item={products.forOrder(order)} sku={order.sku} />
                    </td>
                    <td data-label="Quantity">{number(order.quantity)}</td>
                    <td data-label="Status">
                      <Badge status={order.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="Your next order starts here"
            detail="Track each order from reservation to delivery."
            action={
              items.length > 0 && (
                <button
                  className="button secondary"
                  disabled={actions.busy}
                  onClick={() => actions.open({ kind: "order" })}
                >
                  Create order
                  <Icon name="plus" size={16} />
                </button>
              )
            }
          />
        )}
      </section>
      <section className="assistant-banner">
        <div className="assistant-symbol">
          <Icon name="spark" size={27} />
        </div>
        <div>
          <h3>Operations knowledge</h3>
          <p>Add procedures and ask questions with source references.</p>
        </div>
        <a className="button secondary" href={link("assistant")}>
          Open assistant
          <Icon name="arrow" size={17} />
        </a>
      </section>
    </>
  );
}
