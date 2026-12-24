export type Item = {
  id: number;
  sku: string;
  name: string;
  description: string | null;
  quantity: number;
  reserved: number;
  available: number;
  price: number;
  revision: number;
};

export const statuses = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export type Status = keyof typeof statuses;
export type Order = {
  id: number;
  itemId: number | null;
  customerName: string;
  sku: string;
  quantity: number;
  status: Status;
  createdAt: string;
};

export const movementTypes = {
  OPENING: "Opening balance",
  RECEIPT: "Receipt",
  ADJUSTMENT: "Adjustment",
  RESERVATION: "Reservation",
  RELEASE: "Release",
  SHIPMENT: "Shipment",
  REMOVAL: "Removal",
};

export type Movement = {
  id: number;
  itemId: number;
  sku: string;
  name: string;
  type: keyof typeof movementTypes;
  quantityChange: number;
  reservedChange: number;
  onHand: number;
  reserved: number;
  orderId: number | null;
  reference: string | null;
  createdAt: string;
};

export type Dialog =
  | { kind: "item" | "order" | "receipt"; item?: Item }
  | { kind: "delete"; item: Item }
  | { kind: "cancel"; order: Order };

export type Success = { message: string; action?: { href: string; label: string } };
export type Mutate = (
  path: string,
  options: RequestInit,
  success: string | ((result: { id: number }) => Success),
) => Promise<void>;
export type Actions = { open: (dialog: Dialog) => void; busy: boolean; mutate: Mutate };
export type Notice = (Success & { error?: boolean }) | null;
export const lowStock = (item: Item) => item.available <= 10;
export const active = (order: Order) => order.status !== "CANCELLED" && order.status !== "DELIVERED";
export const orderNumber = (id: number) => "#" + String(id).padStart(4, "0");
const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const money = (n: number) => currency.format(n);
export const number = (n: number) => n.toLocaleString("en-US");
export const message = (error: unknown) =>
  error instanceof Error ? error.message : "Please try again.";

export function createApi(credentials: string) {
  return async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const response = await fetch(`/api${path}`, {
      ...options,
      cache: "no-store",
      headers: { "Content-Type": "application/json", Authorization: credentials },
    });
    const data = response.status === 204 ? null : await response.json().catch(() => null);
    if (response.status === 401) throw new Error("Sign-in failed. Check your username and password.");
    if (!response.ok) {
      const detail = data?.detail ?? data?.message;
      throw new Error(
        typeof detail === "string" ? detail : `Request failed (${response.status}). Please try again.`,
      );
    }
    if (response.status !== 204 && data === null)
      throw new Error("Invalid service response. Please refresh.");
    return data as T;
  };
}

export type Api = ReturnType<typeof createApi>;
export async function loadOperations(api: Api) {
  const [items, orders, movements] = await Promise.all([
    api<Item[]>("/inventory"),
    api<Order[]>("/orders"),
    api<Movement[]>("/inventory/movements"),
  ]);
  return { items, orders, movements, updated: new Date() };
}
export type Data = Awaited<ReturnType<typeof loadOperations>>;

export function indexProducts(items: Item[]) {
  const byId = new Map(items.map((item) => [item.id, item]));
  const bySku = new Map(items.map((item) => [item.sku, item]));
  return {
    byId,
    forOrder: (order: Order) => (order.itemId == null ? bySku.get(order.sku) : byId.get(order.itemId)),
  };
}
export type Products = ReturnType<typeof indexProducts>;
