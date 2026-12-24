import { useEffect, useState } from "react";

export const views = {
  overview: {
    label: "Overview",
    icon: "grid",
    title: "Operations overview",
    detail: "Track stock availability and order progress.",
  },
  inventory: {
    label: "Inventory",
    icon: "box",
    title: "Inventory",
    detail: "Manage products, on-hand stock and reservations.",
  },
  orders: {
    label: "Orders",
    icon: "orders",
    title: "Orders",
    detail: "Confirm orders to reserve stock. Shipping deducts the reserved units.",
  },
  movements: {
    label: "Stock movements",
    icon: "movement",
    title: "Stock movements",
    detail: "Receive deliveries and trace every change in on-hand and reserved stock.",
  },
  assistant: {
    label: "AI assistant",
    icon: "spark",
    title: "Your operations assistant",
    detail: "Find answers in your operational documents.",
  },
};
export type View = keyof typeof views;
export const viewIds = Object.keys(views) as View[];
type Params = { item?: number; order?: number; filter?: string; search?: string };
export function link(view: View, params: Params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value && !(key === "filter" && value === "ALL")) query.set(key, String(value));
  }
  return "#" + view + (query.size ? "?" + query : "");
}

function readRoute() {
  const [name, query] = window.location.hash.slice(1).split("?");
  const view = viewIds.find((id) => id === name) ?? "overview";
  const params = new URLSearchParams(query);
  return {
    view,
    item: Number(params.get("item")),
    order: Number(params.get("order")),
    search: params.get("search") ?? "",
    filter: params.get("filter") ?? "ALL",
  };
}

export function useNavigation(onNavigate: () => void) {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    function change() {
      setRoute(readRoute());
      onNavigate();
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, [onNavigate]);

  function refine(params: Params) {
    const { view, ...current } = route;
    window.history.replaceState(null, "", link(view, { ...current, ...params }));
    setRoute(readRoute());
  }
  return { ...route, refine };
}
export type Route = ReturnType<typeof useNavigation>;
