import { useState } from "react";
import {
  Form,
  Link,
  useActionData,
  useLoaderData,
  useNavigation,
} from "react-router";
import type { action, loader } from "../../routes/app.plugins";
import { pluginCatalog } from "./plugin-catalog";
import { DashboardIcon, DashboardPage } from "./DashboardLayout";
export default function PluginLibraryPage() {
  const state = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All plugins");
  const plugins = pluginCatalog.filter(
    (p) =>
      (category === "All plugins" || p.category === category) &&
      `${p.name} ${p.description}`.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <DashboardPage
      heading="Plugin library"
      description="Add a plugin to your workspace, then connect and configure it at your own pace."
    >
      {result && <p role="status">{result.message}</p>}
      <div className="pd-library-filter">
        <label>
          <span className="pd-eyebrow">FIND A PLUGIN</span>
          <input
            type="search"
            aria-label="Search plugins"
            placeholder="Search by name or task…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label>
          Category
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {[
              "All plugins",
              ...new Set(pluginCatalog.map((plugin) => plugin.category)),
            ].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="pd-plugin-grid">
        {plugins.map((plugin) => {
          const added = state.plugins.some(
            (p) => p.id === plugin.id && p.added,
          );
          return (
            <article key={plugin.id} className="pd-plugin-card">
              <div className="pd-plugin-card-top">
                <span className="pd-plugin-icon">
                  <DashboardIcon name={plugin.icon} />
                </span>
                <span className={`pd-pill ${added ? "is-active" : ""}`}>
                  {added ? "Added" : plugin.category}
                </span>
              </div>
              <h3>{plugin.name}</h3>
              <p>{plugin.description}</p>
              {added ? (
                <Link to={plugin.href}>
                  Open workspace
                  <DashboardIcon name="arrow" size={16} />
                </Link>
              ) : (
                <Form method="post">
                  <input type="hidden" name="pluginId" value={plugin.id} />
                  <button type="submit" disabled={busy || !state.owner}>
                    <DashboardIcon name="plus" size={15} />
                    {busy ? "Adding…" : "Add to workspace"}
                  </button>
                </Form>
              )}
            </article>
          );
        })}
      </div>
      {!plugins.length && (
        <div className="pd-empty">
          <h2>No matching plugins</h2>
          <p>Try another name or category.</p>
        </div>
      )}
      {!state.owner && (
        <p className="pd-help-note">A store owner can add plugin workspaces.</p>
      )}
      <p className="pd-help-note">
        <DashboardIcon name="book" size={16} />
        These are the integrations included with this app. Manage other Shopify
        apps from Shopify’s Apps menu. Premium services require a configured
        service connection.
      </p>
    </DashboardPage>
  );
}
