<?php
declare(strict_types=1);
namespace Agency\Modules\PinterestAgent;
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
        if ($configured && current_user_can("manage_options")) {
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
                "</p><h2>Latest report or handoff</h2>";
            $this->renderReport($remote["latest_report"] ?? null);
            echo "<h2>Pin drafts</h2>";
            $this->renderEvidence($remote["drafts"] ?? []);
            echo "<h2>Publication jobs</h2>";
            $this->renderEvidence($remote["jobs"] ?? []);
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
            current_user_can("manage_options")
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
        if (current_user_can("manage_options")) {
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
        echo "</div>";
    }
}
