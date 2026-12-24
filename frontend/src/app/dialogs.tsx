import { FormEvent, useState } from "react";
import { Actions, Dialog, Item, number, orderNumber } from "./operations";
import { link } from "./navigation";
import { Modal } from "./ui";

type DialogProps = {
  dialog: Dialog;
  items: Item[];
  actions: Actions;
  error?: string;
  close: () => void;
};
const limit = 1_000_000_000;

function ItemFields({ item }: { item?: Item }) {
  return (
    <>
      <label>
        Product name
        <input name="name" required maxLength={200} defaultValue={item?.name} autoFocus />
      </label>
      <label>
        SKU
        <input
          name="sku"
          required
          maxLength={100}
          readOnly={!!item?.reserved}
          defaultValue={item?.sku}
        />
      </label>
      <label>
        Description
        <textarea name="description" maxLength={2000} rows={3} defaultValue={item?.description ?? ""} />
      </label>
      <div className="form-columns">
        <label>
          On-hand quantity
          <input
            name="quantity"
            type="number"
            required
            min={item?.reserved ?? 0}
            max={limit}
            defaultValue={item?.quantity ?? 0}
          />
        </label>
        <label>
          Unit price (USD)
          <input
            name="price"
            required
            type="number"
            min="0"
            max="999999999999.99"
            step="0.01"
            defaultValue={item?.price ?? 0}
          />
        </label>
      </div>
      {item && (
        <p className="form-hint">
          {number(item.reserved)} reserved. Changes to the physical count appear in stock movements as
          adjustments.
        </p>
      )}
    </>
  );
}

function ProductFields({
  items,
  selected,
  receipt,
}: {
  items: Item[];
  selected?: Item;
  receipt: boolean;
}) {
  const [id, setId] = useState(selected?.id);
  const item = items.find((product) => product.id === id);
  const [quantity, setQuantity] = useState("1");
  return (
    <>
      {!receipt && (
        <label>
          Customer name
          <input name="customerName" required maxLength={200} autoFocus />
        </label>
      )}
      <label>
        Product
        <select name="itemId" required value={id ?? ""} onChange={(e) => setId(Number(e.target.value))}>
          <option value="" disabled>
            Select a product
          </option>
          {items.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name} · {product.sku}
            </option>
          ))}
        </select>
      </label>
      {item && (
        <div className="balance">
          <span>{number(item.quantity)} on hand</span>
          <span>{number(item.reserved)} reserved</span>
          <strong>{number(item.available)} available</strong>
        </div>
      )}
      <label>
        Quantity
        <input
          name="quantity"
          type="number"
          required
          min={1}
          max={receipt && item ? limit - item.quantity : limit}
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
      </label>
      {receipt ? (
        <label>
          Delivery reference
          <input
            name="reference"
            required
            maxLength={200}
            placeholder="Supplier or purchase order number"
          />
        </label>
      ) : (
        <p className="form-hint">
          {item && Number(quantity) > item.available
            ? "You can create this order now. Receive more stock before confirming it."
            : "Stock will be reserved when you confirm the order."}
        </p>
      )}
    </>
  );
}

export function OperationDialog({ dialog, items, actions, error, close }: DialogProps) {
  const [receiptId] = useState(() => crypto.randomUUID());
  const { busy, mutate } = actions;
  const editing = dialog.kind === "item" && dialog.item;
  const labels = {
    item: [editing ? "Edit inventory item" : "Add inventory item", "Save item"],
    order: ["Create order", "Create order"],
    receipt: ["Receive stock", "Receive stock"],
    delete: ["Delete inventory item?", "Delete item"],
    cancel: ["Cancel this order?", "Cancel order"],
  };
  const [title, button] = labels[dialog.kind];
  const destructive = dialog.kind === "delete" || dialog.kind === "cancel";
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name)).trim();
    const quantity = Number(field("quantity"));
    const itemId = Number(field("itemId"));
    switch (dialog.kind) {
      case "item": {
        const body = JSON.stringify({
          name: field("name"),
          sku: field("sku"),
          description: field("description"),
          quantity,
          price: Number(field("price")),
        });
        return mutate(
          editing ? `/inventory/${editing.id}?revision=${editing.revision}` : "/inventory",
          { method: editing ? "PUT" : "POST", body },
          editing ? "Inventory item updated." : "Inventory item created.",
        );
      }
      case "order": {
        const product = items.find((item) => item.id === itemId);
        if (!product) return;
        return mutate(
          "/orders",
          {
            method: "POST",
            body: JSON.stringify({
              sku: product.sku,
              itemId,
              quantity,
              customerName: field("customerName"),
            }),
          },
          ({ id }) => ({
            message: "Order " + orderNumber(id) + " created.",
            action: { href: link("orders", { order: id }), label: "Review order" },
          }),
        );
      }
      case "receipt":
        return mutate(
          "/inventory/receipts",
          {
            method: "POST",
            body: JSON.stringify({ itemId, quantity, reference: field("reference"), receiptId }),
          },
          () => ({
            message: "Stock received.",
            action: {
              href: link("movements", { item: itemId, filter: "RECEIPT" }),
              label: "View receipts",
            },
          }),
        );
      case "delete":
        return mutate(
          `/inventory/${dialog.item.id}?revision=${dialog.item.revision}`,
          { method: "DELETE" },
          "Inventory item deleted.",
        );
      case "cancel":
        return mutate(`/orders/${dialog.order.id}`, { method: "DELETE" }, "Order cancelled.");
    }
  }
  return (
    <Modal
      title={title}
      close={() => {
        if (!busy) close();
      }}
    >
      <form className="editor-form" onSubmit={submit}>
        {dialog.kind === "item" && <ItemFields item={dialog.item} />}
        {(dialog.kind === "order" || dialog.kind === "receipt") && (
          <ProductFields items={items} selected={dialog.item} receipt={dialog.kind === "receipt"} />
        )}
        {dialog.kind === "delete" && (
          <p className="confirm-text">
            Remove <strong>{dialog.item.name}</strong> ({dialog.item.sku})? History is retained. Pending
            orders for this product will no longer be confirmable.
          </p>
        )}
        {dialog.kind === "cancel" && (
          <p className="confirm-text">
            Cancel order <strong>{orderNumber(dialog.order.id)}</strong> for {dialog.order.customerName}?
            This releases any reserved units and cannot be reversed.
          </p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={close}>
            {destructive ? "Go back" : "Cancel"}
          </button>
          <button className={destructive ? "button danger" : "button primary"} disabled={busy}>
            {busy ? "Saving…" : button}
          </button>
        </div>
      </form>
    </Modal>
  );
}
