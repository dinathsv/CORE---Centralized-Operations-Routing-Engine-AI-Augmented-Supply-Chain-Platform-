"use client";

import { FormEvent, useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { Assistant } from "./assistant";
import { OperationDialog } from "./dialogs";
import { link, useNavigation, viewIds, views } from "./navigation";
import {
  Actions,
  Api,
  createApi,
  Data,
  Dialog,
  indexProducts,
  loadOperations,
  lowStock,
  message,
  Mutate,
  Notice,
  Success,
} from "./operations";
import { Overview } from "./overview";
import { Inventory, Orders, Movements } from "./tables";
import { Icon, Notification } from "./ui";

type Session = { user: string; api: Api; initial: Data };

export default function Home() {
  const [session, setSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    const form = new FormData(event.currentTarget);
    const user = String(form.get("username"));
    const bytes = new TextEncoder().encode(user + ":" + form.get("password"));
    const api = createApi(
      "Basic " + btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join("")),
    );
    try {
      const initial = await loadOperations(api);
      setSession({ user, api, initial });
    } catch (error) {
      setNotice({ message: message(error), error: true });
    } finally {
      setBusy(false);
    }
  }
  function logout() {
    window.history.replaceState(null, "", window.location.pathname);
    setSession(null);
  }
  if (session) return <Workspace {...session} logout={logout} />;
  return (
    <main className="login-page">
      <div className="login-story">
        <Link href="/" className="brand">
          <span className="brand-mark">C</span>CORE<span className="brand-dot">.</span>
        </Link>
        <div>
          <span className="eyebrow">YOUR OPERATIONS, CONNECTED</span>
          <h1>
            A clearer view.
            <br />A smarter operation.
          </h1>
          <p>
            Inventory, orders, stock movements and operational knowledge. One workspace to keep
            everything moving.
          </p>
          <div className="login-features">
            <span>
              <Icon name="box" /> Track your inventory
            </span>
            <span>
              <Icon name="orders" /> Move orders forward
            </span>
            <span>
              <Icon name="spark" /> Find answers faster
            </span>
          </div>
        </div>
        <small>Centralized Operations &amp; Routing Engine</small>
      </div>
      <div className="login-panel">
        <form className="login-form" onSubmit={login}>
          <span className="eyebrow">OPERATIONS WORKSPACE</span>
          <h2>Welcome to CORE</h2>
          <p>Sign in with your workspace credentials.</p>
          <Notification notice={notice} dismiss={() => setNotice(null)} />
          <label>
            Username
            <input
              name="username"
              autoComplete="username"
              required
              maxLength={100}
              autoFocus
              placeholder="Your username"
            />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              maxLength={256}
              placeholder="Your password"
            />
          </label>
          <button className="button primary" disabled={busy}>
            {busy ? "Connecting…" : "Open workspace"}
            <Icon name="arrow" size={18} />
          </button>
          <small>Your session stays in this tab and ends when you refresh or sign out.</small>
        </form>
      </div>
    </main>
  );
}
function Workspace({ user, api, initial, logout }: Session & { logout: () => void }) {
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [stale, setStale] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const clear = useCallback(() => {
    setDialog(null);
    setNotice(null);
  }, []);
  const route = useNavigation(clear);
  const { view } = route;
  const current = views[view];
  const products = useMemo(() => indexProducts(data.items), [data.items]);
  const low = useMemo(
    () => data.items.filter(lowStock).sort((a, b) => a.available - b.available),
    [data.items],
  );
  const item = products.byId.get(route.item);
  const busy = loading || saving;

  async function refresh(success?: Success) {
    setLoading(true);
    try {
      setData(await loadOperations(api));
      setStale(false);
      setNotice(success ?? null);
    } catch (error) {
      setStale(true);
      setNotice({
        error: true,
        message: (success ? success.message + " " : "") + "Showing previous data. " + message(error),
      });
    } finally {
      setLoading(false);
    }
  }

  const mutate: Mutate = async (path, options, success) => {
    if (busy) return;
    setSaving(true);
    setNotice(null);
    try {
      const result = await api<{ id: number }>(path, options);
      setDialog(null);
      await refresh(typeof success === "string" ? { message: success } : success(result));
    } catch (error) {
      setNotice({ message: message(error), error: true });
    } finally {
      setSaving(false);
    }
  };
  const actions: Actions = {
    busy,
    mutate,
    open(next) {
      if (!busy) {
        setNotice(null);
        setDialog(next);
      }
    },
  };
  const props = { data, products, route, actions };
  const initialLetter = user.slice(0, 1).toUpperCase();
  const createButton =
    view === "inventory" ? (
      <button className="button primary" disabled={busy} onClick={() => actions.open({ kind: "item" })}>
        <Icon name="plus" size={18} />
        Add item
      </button>
    ) : view === "orders" || view === "movements" ? (
      data.items.length ? (
        <button
          className="button primary"
          disabled={busy}
          onClick={() => actions.open({ kind: view === "orders" ? "order" : "receipt", item })}
        >
          <Icon name="plus" size={18} />
          {view === "orders" ? "Create order" : "Receive stock"}
        </button>
      ) : (
        <a href={link("inventory")} className="button primary">
          Add inventory first
          <Icon name="arrow" size={16} />
        </a>
      )
    ) : null;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a href={link("overview")} className="brand">
          <span className="brand-mark">C</span>CORE<span className="brand-dot">.</span>
        </a>
        <div className="workspace-label">OPERATIONS WORKSPACE</div>
        <nav aria-label="Main navigation">
          {viewIds.map((id) => (
            <a
              key={id}
              className={view === id ? "nav-link active" : "nav-link"}
              href={link(id)}
              aria-current={view === id ? "page" : undefined}
            >
              <Icon name={views[id].icon} />
              <span>{views[id].label}</span>
              {id === "inventory" && low.length > 0 && <span className="nav-count">{low.length}</span>}
            </a>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="account">
            <span className="avatar">{initialLetter}</span>
            <div>
              <strong>{user}</strong>
              <small>Operations team</small>
            </div>
            <button className="icon-button" onClick={logout} aria-label="Sign out">
              <Icon name="logout" />
            </button>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div>
            <a className="breadcrumb" href={link("overview")}>
              Workspace
            </a>
            <span className="breadcrumb-divider">/</span>
            <strong>{current.label}</strong>
          </div>
          <div className="topbar-right">
            <span className={"connection" + (stale ? " stale" : "")}>
              <span className="live-dot" />
              {busy ? "Syncing" : stale ? "Refresh needed" : "Connected"}
            </span>
            <button className="icon-button mobile-signout" onClick={logout} aria-label="Sign out">
              <Icon name="logout" size={18} />
            </button>
            <span className="avatar small">{initialLetter}</span>
          </div>
        </header>
        <main className="content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">CORE OPERATIONS</div>
              <h1>{current.title}</h1>
              <p>{current.detail}</p>
            </div>
            <div className="heading-actions">
              {view !== "assistant" && (
                <button className="button secondary" onClick={() => refresh()} disabled={busy}>
                  <Icon name="refresh" size={17} />
                  {loading ? "Refreshing…" : "Refresh"}
                </button>
              )}
              {createButton}
            </div>
          </div>
          {!dialog && <Notification notice={notice} dismiss={() => setNotice(null)} />}
          <div className="view" key={view}>
            {view === "overview" && <Overview {...props} low={low} />}
            {view === "inventory" && <Inventory {...props} />}
            {view === "orders" && <Orders {...props} />}
            {view === "movements" && <Movements {...props} />}
          </div>
          <div hidden={view !== "assistant"}>
            <Assistant api={api} setNotice={setNotice} />
          </div>
          <footer className="page-footer">
            <span>CORE · Centralized Operations &amp; Routing Engine</span>
            <span>
              Last refreshed{" "}
              {data.updated.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
            </span>
          </footer>
        </main>
      </div>
      {dialog && (
        <OperationDialog
          dialog={dialog}
          items={data.items}
          actions={actions}
          close={clear}
          error={notice?.error ? notice.message : undefined}
        />
      )}
    </div>
  );
}
