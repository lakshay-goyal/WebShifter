=== Agency Agents ===
Contributors: agency
Tags: email automation, whatsapp, pinterest, woocommerce, marketing
Requires at least: 6.5
Tested up to: 6.8
Requires PHP: 8.1
Stable tag: 1.0.0
License: GPL-2.0-or-later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Email automation, a WhatsApp support chatbot and a Pinterest agent for WooCommerce stores, configured from one setup wizard.

== Description ==

Agency Agents runs the agency's email, WhatsApp and Pinterest agents on your own WordPress site.

* Setup wizard (Agency Agents > Setup) for each channel, with credentials stored encrypted per site.
* Starter and sample packages you can import as drafts, plus a raw JSON editor with path-level errors.
* Agent telemetry with nightly rollups, order attribution and an Agents dashboard.
* Privacy exporter and eraser for agent data.

The Pinterest agent loads only when WooCommerce is active.

== Installation ==

1. Upload agency-agents-<version>.zip under Plugins > Add New > Upload Plugin, or unzip it into wp-content/plugins/.
2. Activate the plugin. Activation creates the database tables and schedules background work.
3. Open Agency Agents > Setup and follow the steps.

If the site already runs these agents as modules of the agency mu-plugin composition, the plugin stays inactive and shows a notice. To switch, remove agency-agents, marketing-data, email-automation, whatsapp-automation and pinterest-agent from agency.config.json and run "bun run agency sync".

== Frequently Asked Questions ==

= What happens to my data when I deactivate or delete the plugin? =

Deactivating pauses scheduled work. Pending email steps are kept and rescheduled when you activate again. Deleting the plugin keeps all data unless you turned on "Delete all agent data when the plugin is uninstalled" under Setup > General.

== Changelog ==

= 1.0.0 =
* First release as an installable plugin.
