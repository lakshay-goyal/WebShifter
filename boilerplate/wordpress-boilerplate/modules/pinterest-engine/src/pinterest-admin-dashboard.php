<?php
declare(strict_types=1);
namespace Agency\Modules\PinterestEngine;
final class PinterestAdminDashboard
{
    private function form(string $profile, string $operation): void
    {
        echo '<form method="post" action="' .
            esc_url(admin_url("admin-post.php")) .
            '">';
        wp_nonce_field("agency_pinterest_" . $profile);
        echo '<input type="hidden" name="action" value="agency_pinterest_' .
            $profile .
            '"><input type="hidden" name="operation" value="' .
            esc_attr($operation) .
            '"><input type="hidden" name="operationKey" value="' .
            esc_attr(wp_generate_uuid4()) .
            '">';
    }
    public function renderEvidence(mixed $value, int $depth = 0): void
    {
        if ($depth > 6) {
            echo "<p>Further detail is retained in the saved report.</p>";
            return;
        }
        if (!is_array($value)) {
            echo '<span style="white-space:pre-wrap;overflow-wrap:anywhere">' .
                esc_html(
                    $value === null
                        ? "Unknown"
                        : (is_bool($value)
                            ? ($value
                                ? "Yes"
                                : "No")
                            : (string) $value),
                ) .
                "</span>";
            return;
        }
        echo "<dl>";
        foreach (array_slice($value, 0, 100, true) as $key => $item) {
            if (
                in_array(
                    $key,
                    [
                        "tenant_id",
                        "product_digest",
                        "product_fingerprint",
                        "configuration_fingerprint",
                        "draft_digest",
                        "merchant_digest",
                        "publication_policy_digest",
                        "editable_template_path",
                        "selected_fact_keys",
                        "provenance",
                        "handoff_files",
                    ],
                    true,
                )
            ) {
                continue;
            }
            echo "<dt><strong>" .
                esc_html(
                    is_int($key)
                        ? "Record " . ($key + 1)
                        : str_replace("_", " ", $key),
                ) .
                "</strong></dt><dd>";
            $this->renderEvidence($item, $depth + 1);
            echo "</dd>";
        }
        echo "</dl>";
    }
    private static function cellValue(mixed $value): string
    {
        if ($value === null || $value === "") {
            return "—";
        }
        if (is_bool($value)) {
            return $value ? "Yes" : "No";
        }
        return is_scalar($value) ? (string) $value : wp_json_encode($value);
    }
    /** @param array<string,string> $columns key => heading */
    public function renderTable(array $columns, array $rows, string $empty): void
    {
        if (!$rows) {
            echo "<p>" . esc_html($empty) . "</p>";
            return;
        }
        echo '<table class="widefat striped" style="max-width:1100px"><thead><tr>';
        foreach ($columns as $heading) {
            echo '<th scope="col">' . esc_html($heading) . "</th>";
        }
        echo "</tr></thead><tbody>";
        foreach (array_slice($rows, 0, 200) as $row) {
            echo "<tr>";
            foreach (array_keys($columns) as $key) {
                echo '<td style="overflow-wrap:anywhere">' .
                    esc_html(self::cellValue($row[$key] ?? null)) .
                    "</td>";
            }
            echo "</tr>";
        }
        echo "</tbody></table>";
    }
    public function renderRaw(mixed $value): void
    {
        echo '<details><summary>Raw data</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">' .
            esc_html((string) wp_json_encode($value, JSON_PRETTY_PRINT)) .
            "</pre></details>";
    }
    public function renderServiceStatus(array $remote): void
    {
        if (empty($remote["summary"]) && empty($remote["token_health"])) {
            return;
        }
        echo "<h2>Service health and publishing</h2>";
        $this->renderTable(
            [
                "status" => "Pinterest token",
                "source" => "Source",
                "access_expires_at" => "Access expires",
                "refresh_expires_at" => "Refresh expires",
                "last_refresh_at" => "Last refresh",
            ],
            [$remote["token_health"] ?? []],
            "No token status yet.",
        );
        $this->renderTable(
            [
                "drafts" => "Drafts",
                "scheduled" => "Scheduled",
                "pending" => "Due / pending",
                "rate_limited" => "Rate limited",
                "published" => "Published",
                "dry_run" => "Dry runs",
                "uncertain" => "Needs reconciling",
                "stale" => "Stale",
            ],
            [$remote["summary"] ?? []],
            "No Pins yet.",
        );
        echo "<p>" .
            esc_html(
                "Automatic scheduled publishing: " .
                    (!empty($remote["scheduler"]["enabled"]) ? "On" : "Off") .
                    " · Last scheduler run: " .
                    self::cellValue($remote["scheduler"]["last_heartbeat_at"] ?? null),
            ) .
            "</p>";
    }
    public function renderJobs(array $jobs): void
    {
        $rows = array_map(
            fn($job) => [
                "pin_id" => $job["pin_id"] ?? null,
                "title" => $job["title"] ?? null,
                "variant" => $job["creative_variant"] ?? null,
                "state" => $job["state"] ?? null,
                "scheduled_at" => $job["approval"]["scheduled_at"] ?? null,
                "expires_at" => $job["approval"]["expires_at"] ?? null,
                "next_attempt_at" => $job["next_attempt_at"] ?? null,
                "provider_pin_id" => $job["outcome"]["provider_pin_id"] ?? null,
                "message" => $job["outcome"]["message"] ?? null,
            ],
            $jobs,
        );
        $this->renderTable(
            [
                "pin_id" => "Pin",
                "title" => "Title",
                "variant" => "Creative",
                "state" => "State",
                "scheduled_at" => "Publish from",
                "expires_at" => "Approval expires",
                "next_attempt_at" => "Next retry",
                "provider_pin_id" => "Pinterest ID",
                "message" => "Last outcome",
            ],
            $rows,
            "No Pins prepared yet.",
        );
        $this->renderRaw($jobs);
    }
    public function renderAnalytics(?array $analytics): void
    {
        if (!$analytics) {
            return;
        }
        echo "<h2>Pinterest analytics</h2>";
        if (($analytics["coverage"] ?? "none") === "none") {
            echo "<p>No Pinterest analytics yet. Metrics are pulled nightly for Pins published live by this service; unknown values stay unknown, not zero.</p>";
            return;
        }
        $this->renderTable(
            [
                "impressions" => "Impressions",
                "saves" => "Saves",
                "outbound_clicks" => "Outbound clicks",
                "first_date" => "From",
                "last_date" => "To",
                "last_pulled_at" => "Last pulled",
            ],
            [$analytics],
            "No analytics.",
        );
        $this->renderTable(
            [
                "pin_id" => "Pin",
                "provider_pin_id" => "Pinterest ID",
                "impressions" => "Impressions",
                "saves" => "Saves",
                "outbound_clicks" => "Outbound clicks",
            ],
            $analytics["pins"] ?? [],
            "No per-Pin analytics.",
        );
        $this->renderRaw($analytics);
    }
    public function renderLiveActions(array $actions): void
    {
        if (!$actions) {
            return;
        }
        echo "<h2>Live Pins needing review</h2><p>These live Pins changed in your store. Review each proposal, then use “Apply a queued live-Pin update or withdrawal” with its action ID.</p>";
        $this->renderTable(
            [
                "action_id" => "Action ID",
                "action" => "Action",
                "provider_pin_id" => "Pinterest ID",
                "reason" => "Reason",
                "state" => "State",
            ],
            $actions,
            "",
        );
        $this->renderRaw($actions);
    }
    public function renderReport(?array $report): void
    {
        if (!$report) {
            echo "<p>No saved report yet.</p>";
            return;
        }
        $this->renderEvidence(
            $report["metrics"] ?? ($report["baseline"] ?? []),
        );
        foreach ($report["setup_tasks"] ?? [] as $task) {
            echo "<details><summary>" .
                esc_html($task["title"] . " · " . $task["status"]) .
                "</summary><p>" .
                esc_html($task["instructions"]) .
                "</p><p>" .
                esc_html(
                    $task["evidence_reference"] ?? "Verification pending",
                ) .
                "</p></details>";
        }
        echo "<details><summary>Strategy, findings and recommendations</summary>";
        $this->renderEvidence(
            array_diff_key(
                $report,
                array_flip([
                    "pin_drafts",
                    "setup_tasks",
                    "tenant_id",
                    "metrics",
                    "baseline",
                ]),
            ),
        );
        echo "</details>";
    }
    public function render(
        string $profile,
        bool $configured,
        array $settings,
        array $cache,
        array $evidence,
        array $catalog,
        ?array $notice,
        PinterestOperationRequestFactory $operations,
        string $capability = "manage_woocommerce",
    ): void {
        $remote = $cache["value"] ?? null;
        echo '<div class="wrap"><h1>' .
            esc_html(
                $profile === "premium"
                    ? "Pinterest Agent Premium"
                    : "Pinterest Agent",
            ) .
            "</h1><p>" .
            esc_html(
                $configured
                    ? (!empty($settings["enabled"])
                        ? "Connection enabled"
                        : "Ready to enable")
                    : "Connection setup pending with your agency",
            ) .
            "</p>";
        if ($notice) {
            echo '<div role="status" class="notice notice-info"><p>' .
                esc_html($notice["message"]) .
                "</p></div>";
        }
        if ($configured && current_user_can($capability)) {
            $this->form($profile, "activation");
            echo '<p><label><input type="checkbox" name="enabled" value="yes" ' .
                (!empty($settings["enabled"]) ? "checked" : "") .
                "> Enable this connection and store feed</label></p>";
            if ($profile === "premium") {
                echo '<p><label><input type="checkbox" name="automaticReviews" value="yes" ' .
                    (!empty($settings["automatic_reviews"]) ? "checked" : "") .
                    "> Run scheduled reviews and approved due Pins</label></p>";
            }
            echo '<button class="button button-primary">Save preferences</button></form>';
        }
        if ($remote) {
            echo "<p>Saved: " .
                esc_html($cache["saved_at"] ?? "") .
                " · Publishing: " .
                esc_html($remote["publication_mode"] ?? "unknown") .
                " · " .
                esc_html(!empty($remote["paused"]) ? "Paused" : "Ready") .
                "</p>";
            $this->renderServiceStatus($remote);
            echo "<h2>Latest report or handoff</h2>";
            $this->renderReport($remote["latest_report"] ?? null);
            echo "<h2>Pin drafts</h2>";
            $this->renderEvidence($remote["drafts"] ?? []);
            echo "<h2>Publication jobs</h2>";
            if ($profile === "launch") {
                $this->renderJobs($remote["jobs"] ?? []);
            } else {
                $this->renderEvidence($remote["jobs"] ?? []);
            }
            $this->renderLiveActions($remote["live_actions"] ?? []);
            $this->renderAnalytics($remote["analytics"] ?? null);
            $this->form($profile, "download-handoff");
            echo '<button class="button">Download saved report and editable templates</button></form>';
        }
        if (!empty($cache["selected_report"])) {
            echo "<h2>Selected saved review</h2>";
            $this->renderReport($cache["selected_report"]);
        }
        foreach ($remote["reports"] ?? [] as $report) {
            $this->form($profile, "view-report");
            echo '<input type="hidden" name="identifier" value="' .
                esc_attr($report["id"]) .
                '"><p>' .
                esc_html(
                    ($report["cadence"] ?? "Review") .
                        " · " .
                        ($report["period_start"] ?? ""),
                ) .
                ' <button class="button">Open saved review</button></p></form>';
        }
        if (
            !empty($settings["enabled"]) &&
            current_user_can($capability)
        ) {
            $this->form($profile, "refresh");
            echo '<button class="button">Refresh reports and status</button></form>';
            foreach ($operations->catalog($profile) as $spec) {
                echo '<details class="card" style="max-width:1100px;margin-top:16px"><summary>' .
                    esc_html($spec["label"]) .
                    "</summary>";
                $this->form($profile, $spec["id"]);
                foreach ($spec["fields"] as $field) {
                    echo "<p><label>" .
                        esc_html(
                            str_replace("_", " ", $field) .
                                (in_array(
                                    $field,
                                    ["publish_at", "expires_at"],
                                    true,
                                )
                                    ? " (ISO timestamp with timezone)"
                                    : ""),
                        ) .
                        "<br>";
                    if ($field === "cadence") {
                        echo '<select name="cadence"><option>daily</option><option>weekly</option><option>monthly</option></select>';
                    } elseif (
                        in_array($field, ["plan", "observations"], true)
                    ) {
                        echo '<textarea name="' .
                            esc_attr($field) .
                            '" rows="5" maxlength="100000" class="large-text" required></textarea>';
                    } else {
                        echo '<input name="' .
                            esc_attr($field) .
                            '" class="regular-text" maxlength="150" required>';
                    }
                    echo "</label></p>";
                }
                if (!empty($spec["confirm"])) {
                    echo '<p><label><input type="checkbox" name="confirm" value="yes" required> I reviewed the exact Pin, media, board, destination and schedule, or the receipt evidence.</label></p>';
                }
                echo '<button class="button button-primary">' .
                    esc_html($spec["label"]) .
                    "</button></form></details>";
            }
        }
        if (current_user_can($capability)) {
            echo "<h2>Catalog and setup review</h2>";
            $this->form($profile, "preview-catalog");
            echo '<button class="button">Load current store catalog</button></form>';
            foreach (array_slice($catalog, 0, 100) as $product) {
                echo '<details class="card"><summary>' .
                    esc_html($product["title"] . " · " . $product["category"]) .
                    "</summary><p>" .
                    esc_html($product["product_url"]) .
                    "</p>";
                $this->form($profile, "verify-product");
                echo '<input type="hidden" name="productId" value="' .
                    esc_attr($product["product_id"]) .
                    '"><p><label><input type="checkbox" name="imageRights" value="yes" ' .
                    (!empty(
                        $evidence["product_evidence"][$product["product_id"]][
                            "image_rights_verified"
                        ]
                    )
                        ? "checked"
                        : "") .
                    '> We own or have permission to publish this product image</label></p><p><label><input type="checkbox" name="landingVerified" value="yes"> I opened and verified the current product destination and checkout</label></p><p><label>Pinterest board ID for ' .
                    esc_html($product["category"]) .
                    ' <input name="boardId" pattern="[0-9]{1,30}" value="' .
                    esc_attr(
                        $evidence["board_ids_by_category"][
                            $product["category"]
                        ] ?? "",
                    ) .
                    '"></label></p><button class="button">Save this product review</button></form></details>';
            }
            echo "<h3>Record completed native setup checks</h3>";
            $this->form($profile, "verify-setup");
            echo '<p><label>Completed task <select name="taskId">';
            foreach (
                [
                    "business_account",
                    "website_claim",
                    "native_catalog_sync",
                    "shopping_eligibility",
                    "boards",
                    "tracking_tag",
                    "conversions_api",
                    "landing_page_test",
                    "publishing_access",
                    "image_export",
                    "merchant_handoff",
                    "tracking_purchase_test",
                ]
                as $task
            ) {
                echo '<option value="' .
                    esc_attr($task) .
                    '">' .
                    esc_html(str_replace("_", " ", $task)) .
                    "</option>";
            }
            echo '</select></label></p><p><label>Verification reference <input name="evidenceReference" maxlength="300" required></label></p><p><label><input type="checkbox" name="confirm" value="yes" required> I completed and verified this task in the merchant account or store</label></p><button class="button">Save verification</button></form>';
            echo "<h2>Research and catalog verification evidence</h2><p>Save dated research, measured performance and image-rights/landing-page evidence. Missing measurements stay unknown; prices and stock come from this store.</p>";
            $this->form($profile, "save-evidence");
            echo '<textarea aria-label="Pinterest evidence JSON" name="evidence" rows="12" maxlength="150000" class="large-text code">' .
                esc_textarea(
                    wp_json_encode((object) $evidence, JSON_PRETTY_PRINT),
                ) .
                '</textarea><p><button class="button button-primary">Save evidence</button></p></form>';
        }
        if (current_user_can("manage_options")) {
            $this->renderEraseAllData($profile);
        }
        echo "</div>";
    }
    /** Administrator-only: erase every Pinterest setting and record on this site after a typed confirmation. */
    public function renderEraseAllData(string $profile): void
    {
        echo '<h2>Erase all Pinterest data</h2><details><summary>Remove every Pinterest setting and saved record from this site</summary><p>This deletes Pinterest settings, saved verification evidence, the catalog preview and the cached dashboard for this site, and stops the scheduled review. Pins already on Pinterest stay there. Connection secrets in Agents → Setup are kept. This cannot be undone.</p>';
        $this->form($profile, "erase-all-data");
        echo '<p><label>Type <code>' .
            esc_html(PinterestStoreDataErasure::CONFIRMATION) .
            '</code> to confirm <input name="confirmation" required autocomplete="off" pattern="' .
            esc_attr(preg_quote(PinterestStoreDataErasure::CONFIRMATION, "/")) .
            '"></label></p><button class="button button-link-delete">Erase all Pinterest data</button></form></details>';
    }
}
