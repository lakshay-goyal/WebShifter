import { Link, useRouteLoaderData } from "react-router";
import type { loader } from "../../routes/app";
import { DashboardIcon, DashboardPage } from "./DashboardLayout";
import { pluginCatalog } from "./plugin-catalog";
export default function PluginOverviewPage() {
  const state = useRouteLoaderData<typeof loader>("routes/app")!;
  const installed = state.plugins.filter((p) => p.added);
  const active = installed.filter((p) => p.active).length;
  return (
    <DashboardPage
      heading="Workspace overview"
      description="Your tools, conversations and next steps. All together in one place."
    >
      <div className="pd-welcome">
        <div>
          <h2>Good work starts with a clear view.</h2>
          <p>
            Choose a plugin to pick up where you left off, or add the tools your
            store needs next.
          </p>
        </div>
        <Link to="/app/plugins" className="pd-button pd-light">
          <DashboardIcon name="plus" size={16} />
          Explore plugins
        </Link>
      </div>
      <section className="pd-welcome" aria-labelledby="agents-setup-heading">
        <div>
          <h2 id="agents-setup-heading">Set up your agents</h2>
          <p>
            Connect email sending, WhatsApp, Pinterest and the scheduler in one
            checklist, then follow every agent's results on the Agents
            dashboard.
          </p>
        </div>
        <div>
          <Link to="/app/setup" className="pd-button pd-light">
            <DashboardIcon name="settings" size={16} />
            Set up your agents
          </Link>{" "}
          <Link to="/app/agents" className="pd-button pd-light">
            <DashboardIcon name="chart" size={16} />
            View agents
          </Link>
        </div>
      </section>
      <div className="pd-stat-grid">
        <div className="pd-stat">
          <span>Your plugins</span>
          <strong>{installed.length.toString().padStart(2, "0")}</strong>
          <small>Added to this workspace</small>
        </div>
        <div className="pd-stat">
          <span>Active connections</span>
          <strong>{active.toString().padStart(2, "0")}</strong>
          <small>Enabled in plugin settings</small>
        </div>
        <div className="pd-stat">
          <span>Not yet active</span>
          <strong>
            {(installed.length - active).toString().padStart(2, "0")}
          </strong>
          <small>Paused or awaiting setup</small>
        </div>
      </div>
      <div className="pd-section-heading">
        <div>
          <h2>Your plugins</h2>
          <p>A dedicated space for every part of your store.</p>
        </div>
        <Link className="pd-button" to="/app/plugins">
          <DashboardIcon name="plus" size={15} />
          Add plugin
        </Link>
      </div>
      {installed.length ? (
        <div className="pd-plugin-grid">
          {installed.map((status) => {
            const plugin = pluginCatalog.find((p) => p.id === status.id)!;
            return (
              <article className="pd-plugin-card" key={plugin.id}>
                <div className="pd-plugin-card-top">
                  <span className="pd-plugin-icon">
                    <DashboardIcon name={plugin.icon} />
                  </span>
                  <span
                    className={`pd-pill ${status.active ? "is-active" : ""}`}
                  >
                    {status.active ? "Active" : "Not active"}
                  </span>
                </div>
                <h3>{plugin.name}</h3>
                <p>{plugin.description}</p>
                <Link to={plugin.href}>
                  Open workspace
                  <DashboardIcon name="arrow" size={16} />
                </Link>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="pd-empty">
          <DashboardIcon name="grid" size={28} />
          <h2>Your workspace starts here</h2>
          <p>Add your first plugin to see it in your sidebar and dashboard.</p>
          <Link to="/app/plugins" className="pd-button pd-primary">
            Explore plugins
          </Link>
        </div>
      )}
      <p className="pd-help-note">
        <DashboardIcon name="book" size={16} />
        Adding a workspace keeps sending off. Connect your account and review
        settings inside each plugin when you are ready.
      </p>
    </DashboardPage>
  );
}
