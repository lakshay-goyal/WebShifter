import { useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useSearchParams } from "react-router";
import { pluginCatalog, sharedAgentPages, type PluginWorkspaceSummary } from "./plugin-catalog";
import "./plugin-dashboard.css";

export function DashboardIcon({
  name,
  size = 20,
}: {
  name: string;
  size?: number;
}) {
  const paths: Record<string, ReactNode> = {
    mail: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="3" />
        <path d="m3 7 9 6 9-6" />
      </>
    ),
    chat: (
      <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8A8.5 8.5 0 0 1 12.5 20a8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" />
    ),
    pin: (
      <>
        <path d="M12 21s7-6.5 7-12a7 7 0 1 0-14 0c0 5.5 7 12 7 12Z" />
        <circle cx="12" cy="9" r="2.5" />
      </>
    ),
    grid: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </>
    ),
    chart: (
      <>
        <path d="M4 3v17h17M9 15v-4m5 4V7m5 8V4" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="m9 3-1 3-3 1-2 5 2 5 3 1 1 3h6l1-3 3-1 2-5-2-5-3-1-1-3Z" />
      </>
    ),
    arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
    check: <path d="m5 12 4 4L19 6" />,
    book: (
      <>
        <path d="M12 5v15M3 4c4-1 7 0 9 2 2-2 5-3 9-2v15c-4-1-7 0-9 2-2-2-5-3-9-2Z" />
      </>
    ),
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] || paths.grid}
    </svg>
  );
}
export function DashboardShell({
  children,
  shop,
  plugins,
}: {
  children: ReactNode;
  shop: string;
  plugins: PluginWorkspaceSummary[];
}) {
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const sharedPage = sharedAgentPages.find(
    (page) => page.href === location.pathname,
  );
  const current = sharedPage
    ? undefined
    : pluginCatalog.find(
        (p) =>
          p.href === location.pathname ||
          p.links.some((link) => link.href === location.pathname),
      );
  return (
    <div className="pd-shell">
      <a className="pd-skip" href="#dashboard-content">
        Skip to content
      </a>
      <aside className="pd-sidebar">
        <Link to="/app" className="pd-brand">
          <span className="pd-brand-mark">
            s<span>↗</span>
          </span>
          <span>
            starter shifter<small>COMMERCE WORKSPACE</small>
          </span>
        </Link>
        <div className="pd-store">
          <span className="pd-store-avatar">
            {shop.slice(0, 1).toUpperCase()}
          </span>
          <span>
            <strong>{shop.replace(".myshopify.com", "")}</strong>
            <small>Shopify workspace</small>
          </span>
          <span
            className="pd-connected"
            title="Authenticated Shopify session"
          />
        </div>
        <button
          className="pd-mobile-menu"
          aria-expanded={menuOpen}
          aria-controls="workspace-navigation"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          Workspace menu <span>{menuOpen ? "−" : "+"}</span>
        </button>
        <nav
          id="workspace-navigation"
          className={menuOpen ? "is-open" : ""}
          aria-label="Workspace navigation"
        >
          <NavLink onClick={() => setMenuOpen(false)} to="/app" end>
            <DashboardIcon name="grid" />
            Overview
          </NavLink>
          <NavLink onClick={() => setMenuOpen(false)} to="/app/marketing">
            <DashboardIcon name="chart" />
            Customer history
          </NavLink>
          <p className="pd-nav-label">
            YOUR PLUGINS <span>{plugins.filter((p) => p.added).length}</span>
          </p>
          {pluginCatalog
            .filter((p) => plugins.some((s) => s.id === p.id && s.added))
            .map((plugin) => (
              <div key={plugin.id}>
                <NavLink
                  onClick={() => setMenuOpen(false)}
                  to={plugin.href}
                  className={() =>
                    `pd-plugin-link ${current?.id === plugin.id ? "active" : ""}`
                  }
                >
                  <DashboardIcon name={plugin.icon} />
                  <span>{plugin.name}</span>
                  <span
                    className={`pd-nav-dot ${plugins.find((p) => p.id === plugin.id)?.active ? "is-active" : ""}`}
                  />
                </NavLink>
                {current?.id === plugin.id && plugin.links.length > 0 && (
                  <div className="pd-subnav">
                    {plugin.links.map((link) => (
                      <NavLink
                        onClick={() => setMenuOpen(false)}
                        key={link.href}
                        to={link.href}
                      >
                        {link.label}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            ))}
          <NavLink
            onClick={() => setMenuOpen(false)}
            to="/app/plugins"
            className="pd-add-plugin"
          >
            <DashboardIcon name="plus" />
            Add plugins
          </NavLink>
          <p className="pd-nav-label">WORKSPACE</p>
          {sharedAgentPages.map((page) => (
            <NavLink
              key={page.href}
              onClick={() => setMenuOpen(false)}
              to={page.href}
            >
              <DashboardIcon name={page.icon} />
              {page.label}
            </NavLink>
          ))}
          <NavLink onClick={() => setMenuOpen(false)} to="/app/settings">
            <DashboardIcon name="settings" />
            Storefront settings
          </NavLink>
        </nav>
        <div className="pd-sidebar-foot">
          <DashboardIcon name="book" />
          <p>
            Make your next move.<small>One workspace. A clearer picture.</small>
          </p>
        </div>
      </aside>
      <div className="pd-main">
        <header className="pd-topbar">
          <span>
            Workspace <span className="pd-breadcrumb-divider">/</span>{" "}
            <strong>
              {current?.name ||
                sharedPage?.label ||
                (location.pathname === "/app/privacy-exports"
                  ? "Customer data requests"
                  : location.pathname === "/app/plugins"
                  ? "Plugin library"
                  : location.pathname === "/app/marketing"
                    ? "Customer history"
                    : "Overview")}
            </strong>
          </span>
          <span className="pd-topbar-note">
            <span className="pd-connected" />
            Connected to Shopify
          </span>
        </header>
        <main id="dashboard-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
export function DashboardPage({
  heading,
  description,
  children,
}: {
  heading: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="pd-page">
      <header className="pd-page-heading">
        <p className="pd-eyebrow">YOUR COMMERCE WORKSPACE</p>
        <h1>{heading}</h1>
        {description && <p>{description}</p>}
      </header>
      {children}
    </div>
  );
}
export function DashboardSection({
  heading,
  children,
}: {
  heading?: string;
  children: ReactNode;
}) {
  return (
    <section className="pd-section">
      {heading && <h2>{heading}</h2>}
      {children}
    </section>
  );
}
/** Hidden panels stay mounted so switching tasks preserves unsaved form and editor state. */
export function DashboardTasks({
  tasks,
  children,
  defaultTask,
}: {
  tasks: readonly { id: string; label: string; description: string }[];
  children: ReactNode[];
  defaultTask?: string;
}) {
  const [params] = useSearchParams();
  const [selected, setSelected] = useState(
    () =>
      tasks.find((task) => task.id === params.get("view"))?.id ||
      defaultTask ||
      tasks[0].id,
  );
  return (
    <>
      <div className="pd-task-tabs" aria-label="Choose a task">
        {tasks.map((task) => (
          <button
            key={task.id}
            type="button"
            aria-pressed={selected === task.id}
            aria-controls={`task-${task.id}`}
            onClick={() => setSelected(task.id)}
          >
            {task.label}
          </button>
        ))}
      </div>
      <p className="pd-task-description">
        {tasks.find((task) => task.id === selected)?.description}
      </p>
      {tasks.map((task, index) => (
        <div id={`task-${task.id}`} key={task.id} hidden={selected !== task.id}>
          {children[index]}
        </div>
      ))}
    </>
  );
}
