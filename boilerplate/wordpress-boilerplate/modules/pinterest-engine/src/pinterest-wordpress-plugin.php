<?php
declare(strict_types=1);
namespace Agency\Modules\PinterestEngine;
require_once __DIR__ . "/pinterest-connection-and-api-client.php";
require_once __DIR__ . "/pinterest-workspace-and-operation-factory.php";
require_once __DIR__ . "/pinterest-woocommerce-catalog-feed.php";
require_once __DIR__ . "/pinterest-admin-dashboard.php";
require_once __DIR__ . "/pinterest-portable-handoff-archive.php";
require_once __DIR__ . "/pinterest-store-data-erasure.php";
/**
 * Builds the profile-parameterised plugin. A tier module registers its profile and operation catalog:
 * pinterest-agent registers "launch" (one-time), pinterest-agent-premium registers "premium".
 */
final class PinterestPluginFactory
{
    /** Settings module id per profile; these ids are the persisted agency_setting namespaces. */
    public const PROFILE_MODULES = ["launch" => "pinterest-agent", "premium" => "pinterest-agent-premium"];

    /** @var array<string,string> profile => operation catalog JSON path */
    private static array $profiles = [];

    public static function registerProfile(string $profile, string $operationsFile): void
    {
        if (!isset(self::PROFILE_MODULES[$profile])) {
            throw new \InvalidArgumentException("Unknown Pinterest profile");
        }
        self::$profiles[$profile] = $operationsFile;
    }

    /** @return list<string> profiles composed on this site */
    public static function registeredProfiles(): array
    {
        return array_keys(self::$profiles);
    }

    /** The profile Agency Agents setup, telemetry and health use: premium on Premium sites, otherwise launch. */
    public static function primaryProfile(): string
    {
        return isset(self::$profiles["premium"]) ? "premium" : "launch";
    }

    public static function operationsFile(string $profile): string
    {
        return self::$profiles[$profile] ?? throw new \RuntimeException("Pinterest profile is not part of this site");
    }

    public function create(string $profile): PinterestWordPressPlugin
    {
        self::operationsFile($profile);
        return new PinterestWordPressPlugin(
            $profile,
            new PinterestConnectionResolver(),
            new PinterestWorkspaceRepository(),
            new PinterestOperationRequestFactory(),
            new PinterestAdminDashboard(),
        );
    }
}
final class PinterestWordPressPlugin
{
    /** @var array<string,string> canonical product ID => event type, flushed on shutdown */
    private array $pendingProductChanges = [];
    private static bool $feedRegistered = false;
    public function __construct(
        private string $profile,
        private PinterestConnectionResolver $connections,
        private PinterestWorkspaceRepository $workspace,
        private PinterestOperationRequestFactory $operations,
        private PinterestAdminDashboard $dashboard,
    ) {}
    public function register(): void
    {
        add_action("admin_menu", [$this, "registerMenu"], 20);
        add_action("admin_post_agency_pinterest_" . $this->profile, [
            $this,
            "handlePost",
        ]);
        add_action("rest_api_init", [$this, "registerFeed"]);
        if ($this->profile === "launch") {
            // Product/stock changes mark stale drafts and queue live-Pin follow-ups.
            add_action("woocommerce_update_product", [$this, "queueProductUpdate"]);
            add_action("woocommerce_update_product_variation", [
                $this,
                "queueProductUpdate",
            ]);
            add_action(
                "woocommerce_product_set_stock_status",
                [$this, "queueStockStatus"],
                10,
                2,
            );
            add_action(
                "woocommerce_variation_set_stock_status",
                [$this, "queueStockStatus"],
                10,
                2,
            );
            add_action("wp_trash_post", [$this, "queueProductRemoval"]);
            add_action("before_delete_post", [$this, "queueProductRemoval"]);
            add_action("shutdown", fn () => $this->flushProductChanges()); // shutdown passes "" as its first argument
        }
        if ($this->profile === "premium") {
            add_action("agency_pinterest_premium_hourly", [
                $this,
                "runScheduledReview",
            ]);
            add_action("init", [$this, "configureSchedule"]);
        }
    }
    /** One capability for the page, its forms and every POST (filterable). */
    public function capability(): string
    {
        return function_exists("apply_filters")
            ? (string) apply_filters(
                "agency_pinterest_capability",
                "manage_woocommerce",
                $this->profile,
            )
            : "manage_woocommerce";
    }
    public function registerMenu(): void
    {
        add_submenu_page(
            function_exists("apply_filters") ? (string) apply_filters("agency_agents_admin_menu_parent", "woocommerce") : "woocommerce",
            $this->profile === "premium"
                ? "Pinterest Agent Premium"
                : "Pinterest Agent",
            $this->profile === "premium"
                ? "Pinterest Agent Premium"
                : "Pinterest Agent",
            $this->capability(),
            "agency-pinterest-" . $this->profile,
            [$this, "renderDashboard"],
        );
    }
    public function renderDashboard(): void
    {
        if (!current_user_can($this->capability())) {
            wp_die("Forbidden", 403);
        }
        $configured = false;
        try {
            $this->connections->resolve($this->profile);
            $configured = true;
        } catch (\Throwable $error) {
        }
        $notice = get_transient(
            "agency_pinterest_notice_" . get_current_user_id(),
        );
        delete_transient("agency_pinterest_notice_" . get_current_user_id());
        $this->dashboard->render(
            $this->profile,
            $configured,
            $this->workspace->settings($this->profile),
            $this->workspace->cached($this->profile),
            $this->workspace->evidence(),
            $this->workspace->catalogPreview(),
            is_array($notice) ? $notice : null,
            $this->operations,
            $this->capability(),
        );
    }
    public function handlePost(): void
    {
        if (!current_user_can($this->capability())) {
            wp_die("Forbidden", 403);
        }
        check_admin_referer("agency_pinterest_" . $this->profile);
        if ((int) ($_SERVER["CONTENT_LENGTH"] ?? 0) > 200000) {
            wp_die("Request too large", 413);
        }
        $input = wp_unslash($_POST);
        $operation = (string) ($input["operation"] ?? "");
        $message =
            "Pinterest operation completed. Refresh and review publication status.";
        try {
            if ($operation === "erase-all-data") {
                if (!current_user_can("manage_options")) {
                    throw new \RuntimeException(
                        "Only an administrator can erase all Pinterest data.",
                    );
                }
                $erased = PinterestStoreDataErasure::eraseAllPinterestData(
                    (string) ($input["confirmation"] ?? ""),
                );
                $message = sprintf(
                    "All Pinterest data on this site was erased (%d saved settings and records).",
                    $erased["options"],
                );
            } elseif ($operation === "preview-catalog") {
                $preview = (new PinterestWooCommerceCatalogFeed(
                    $this->workspace,
                ))->collect("local-preview");
                $this->workspace->saveCatalogPreview(
                    $preview["premium_snapshot"]["products"],
                );
                $message = "Current store products loaded for verification.";
            } elseif ($operation === "verify-product") {
                $product = null;
                foreach ($this->workspace->catalogPreview() as $candidate) {
                    if (
                        $candidate["product_id"] ===
                        ($input["productId"] ?? "")
                    ) {
                        $product = $candidate;
                    }
                }
                if (!$product) {
                    throw new \InvalidArgumentException(
                        "Load the catalog and select a current product",
                    );
                }
                $board = (string) ($input["boardId"] ?? "");
                if ($board !== "" && !preg_match('/^[0-9]{1,30}$/D', $board)) {
                    throw new \InvalidArgumentException(
                        "Use a numeric Pinterest board ID",
                    );
                }
                $evidence = $this->workspace->evidence();
                $evidence["product_evidence"][$product["product_id"]] = [
                    "image_rights_verified" =>
                        ($input["imageRights"] ?? "") === "yes",
                    "landing_page_verified_at" =>
                        ($input["landingVerified"] ?? "") === "yes"
                            ? gmdate("c")
                            : null,
                ];
                if ($board !== "") {
                    $evidence["board_ids_by_category"][
                        $product["category"]
                    ] = $board;
                }
                $this->workspace->saveEvidence($evidence);
                $message =
                    "Product verification and category board saved. Regenerate drafts after board changes.";
            } elseif ($operation === "verify-setup") {
                $task = (string) ($input["taskId"] ?? "");
                $reference = trim((string) ($input["evidenceReference"] ?? ""));
                $allowed = [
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
                ];
                if (
                    !in_array($task, $allowed, true) ||
                    $reference === "" ||
                    strlen($reference) > 300 ||
                    ($input["confirm"] ?? "") !== "yes"
                ) {
                    throw new \InvalidArgumentException(
                        "Choose a setup task, record its verification reference and confirm the actual check",
                    );
                }
                $evidence = $this->workspace->evidence();
                $evidence["setup_evidence"][$task] = $reference;
                if ($task !== "tracking_purchase_test") {
                    $entries = array_filter(
                        $evidence["launch_setup_evidence"] ?? [],
                        fn($entry) => $entry["task_id"] !== $task,
                    );
                    $entries[] = [
                        "task_id" => $task,
                        "status" => "verified",
                        "evidence_reference" => $reference,
                        "verified_at" => gmdate("c"),
                    ];
                    $evidence["launch_setup_evidence"] = array_values($entries);
                }
                $this->workspace->saveEvidence($evidence);
                $message =
                    "Verification reference saved. This records your check; it does not install an integration.";
            } elseif ($operation === "save-evidence") {
                $this->workspace->saveEvidence(
                    $this->operations->validateEvidence(
                        (string) ($input["evidence"] ?? ""),
                    ),
                );
                $message =
                    "Evidence saved. The agent reads these persisted values.";
            } elseif ($operation === "download-handoff") {
                $value = $this->workspace->cached($this->profile);
                $archive = (new PinterestPortableHandoffArchive())->createArchive(
                    $value["value"]["handoff_files"] ?? [],
                );
                nocache_headers();
                header("Content-Type: application/zip");
                header(
                    'Content-Disposition: attachment; filename="pinterest-handoff.zip"',
                );
                echo $archive;
                exit();
            } else {
                $connection = $this->connections->resolve($this->profile);
                $api = new PinterestAgentApiClient($connection);
                $actor = "wordpress:" . get_current_user_id();
                if ($operation === "activation") {
                    $enabled = ($input["enabled"] ?? "") === "yes";
                    if (!$enabled) {
                        $api->command(
                            "pause",
                            ["actor" => $actor],
                            (string) ($input["operationKey"] ?? ""),
                        );
                    }
                    $this->workspace->saveSettings($this->profile, [
                        "enabled" => $enabled,
                        "automatic_reviews" =>
                            $this->profile === "premium" &&
                            ($input["automaticReviews"] ?? "") === "yes",
                    ]);
                    $this->configureSchedule();
                    $message =
                        "Preferences saved. Resume a paused service explicitly after enabling.";
                } else {
                    if (
                        empty(
                            $this->workspace->settings($this->profile)[
                                "enabled"
                            ]
                        )
                    ) {
                        throw new \RuntimeException(
                            "Enable this connection first",
                        );
                    }
                    if ($operation === "view-report") {
                        $value = $this->workspace->cached($this->profile);
                        $value["selected_report"] = $api->report(
                            (string) ($input["identifier"] ?? ""),
                        );
                        update_option(
                            "agency_pinterest_" . $this->profile . "_dashboard",
                            $value,
                            false,
                        );
                    } elseif ($operation !== "refresh") {
                        $payload = $this->operations->build(
                            $this->profile,
                            $operation,
                            $input,
                            $actor,
                        );
                        $result = $api->command(
                            $operation,
                            $payload,
                            (string) ($input["operationKey"] ?? ""),
                        );
                        if (empty($result["ok"])) {
                            throw new \RuntimeException(
                                "Pinterest rejected this action; inspect source evidence, schedule and policy.",
                            );
                        }
                    }
                    if ($operation !== "view-report") {
                        $this->workspace->cache(
                            $this->profile,
                            $api->dashboard(),
                        );
                    }
                }
            }
        } catch (\Throwable $error) {
            $message =
                $error instanceof \RuntimeException ||
                $error instanceof \InvalidArgumentException
                    ? $error->getMessage()
                    : "Pinterest operation failed. Refresh status before retrying.";
        }
        set_transient(
            "agency_pinterest_notice_" . get_current_user_id(),
            ["message" => $message],
            120,
        );
        wp_safe_redirect(
            admin_url("admin.php?page=agency-pinterest-" . $this->profile),
        );
        exit();
    }
    public function registerFeed(): void
    {
        // One route for every composed profile; ?profile= selects the connection.
        if (self::$feedRegistered) {
            return;
        }
        self::$feedRegistered = true;
        register_rest_route("agency/v1", "/pinterest/snapshot", [
            "methods" => "GET",
            "permission_callback" => [$this, "authorizeFeed"],
            "callback" => [$this, "readFeed"],
        ]);
    }
    public function authorizeFeed($request): bool
    {
        $profile = (string) $request->get_param("profile");
        if (!in_array($profile, PinterestPluginFactory::registeredProfiles(), true)) {
            return false;
        }
        try {
            $connection = $this->connections->resolve($profile);
            return !empty($this->workspace->settings($profile)["enabled"]) &&
                hash_equals(
                    "Bearer " . $connection->feedToken,
                    (string) $request->get_header("authorization"),
                );
        } catch (\Throwable $error) {
            return false;
        }
    }
    public function readFeed($request)
    {
        if (!$this->authorizeFeed($request)) {
            return new \WP_Error("pinterest_forbidden", "Forbidden", [
                "status" => 403,
            ]);
        }
        try {
            $connection = $this->connections->resolve(
                (string) $request->get_param("profile"),
            );
            $value = (new PinterestWooCommerceCatalogFeed(
                $this->workspace,
            ))->collect($connection->tenantId);
            if ($connection->profile === "launch") {
                unset($value["premium_snapshot"]);
            } else {
                unset(
                    $value["launch_catalog"],
                    $value["launch_research"],
                    $value["launch_setup_evidence"],
                );
            }
            $response = new \WP_REST_Response($value);
            $response->header("Cache-Control", "private, no-store");
            return $response;
        } catch (\Throwable $error) {
            return new \WP_Error(
                "pinterest_catalog_unavailable",
                "Catalog export failed; no truncated complete snapshot is returned",
                ["status" => 409],
            );
        }
    }
    private function canonicalProductIds($product): array
    {
        if (!$product || !is_object($product)) {
            return [];
        }
        $ids =
            method_exists($product, "is_type") && $product->is_type("variable")
                ? $product->get_children()
                : [$product->get_id()];
        return array_map(fn($id) => "woo_" . (int) $id, $ids);
    }
    private function queueProductChange(array $ids, string $type): void
    {
        // A removal outranks a sell-out, which outranks a plain update, within one request.
        $rank = [
            "product.updated" => 1,
            "product.out_of_stock" => 2,
            "product.deleted" => 3,
        ];
        foreach ($ids as $id) {
            $current = $this->pendingProductChanges[$id] ?? "";
            if (($rank[$current] ?? 0) < $rank[$type]) {
                $this->pendingProductChanges[$id] = $type;
            }
        }
    }
    public function queueProductUpdate($productId): void
    {
        $product = function_exists("wc_get_product")
            ? wc_get_product($productId)
            : null;
        $this->queueProductChange(
            $this->canonicalProductIds($product),
            "product.updated",
        );
    }
    public function queueStockStatus($productId, $status = ""): void
    {
        $this->queueProductChange(
            ["woo_" . (int) $productId],
            $status === "outofstock" ? "product.out_of_stock" : "product.updated",
        );
    }
    public function queueProductRemoval($postId): void
    {
        if (!function_exists("get_post_type")) {
            return;
        }
        $type = get_post_type($postId);
        if (!in_array($type, ["product", "product_variation"], true)) {
            return;
        }
        $product = function_exists("wc_get_product")
            ? wc_get_product($postId)
            : null;
        $ids = $this->canonicalProductIds($product) ?: ["woo_" . (int) $postId];
        $this->queueProductChange($ids, "product.deleted");
    }
    /** Send queued changes once per request, non-blocking; failures never affect saves. */
    public function flushProductChanges(?PinterestAgentApiClient $api = null): array
    {
        $changes = $this->pendingProductChanges;
        $this->pendingProductChanges = [];
        if (
            !$changes ||
            empty($this->workspace->settings("launch")["enabled"])
        ) {
            return [];
        }
        $sent = [];
        try {
            $api ??= new PinterestAgentApiClient($this->connections->resolve("launch"));
            $byType = [];
            foreach ($changes as $id => $type) {
                $byType[$type][] = $id;
            }
            foreach ($byType as $type => $ids) {
                sort($ids);
                foreach (array_chunk($ids, 250) as $chunk) {
                    $event = [
                        "event_id" =>
                            "woo:" .
                            substr(
                                hash(
                                    "sha256",
                                    $type . "|" . implode(",", $chunk) . "|" . microtime(true),
                                ),
                                0,
                                40,
                            ),
                        "type" => $type,
                        "product_ids" => $chunk,
                        "occurred_at" => gmdate("c"),
                        "source" => "woocommerce_hooks",
                    ];
                    $api->productEvent($event, false);
                    $sent[] = $event;
                }
            }
        } catch (\Throwable $error) {
            if (function_exists("agency_log")) {
                agency_log(
                    "pinterest-agent",
                    "Pinterest product event could not be sent; the agent re-validates products before publishing.",
                );
            }
        }
        return $sent;
    }
    public function configureSchedule(): void
    {
        if ($this->profile !== "premium") {
            return;
        }
        $settings = $this->workspace->settings("premium");
        $enabled =
            !empty($settings["enabled"]) &&
            !empty($settings["automatic_reviews"]);
        if ($enabled && !wp_next_scheduled("agency_pinterest_premium_hourly")) {
            wp_schedule_event(
                time() + 60,
                "hourly",
                "agency_pinterest_premium_hourly",
            );
        }
        if (!$enabled) {
            wp_clear_scheduled_hook("agency_pinterest_premium_hourly");
        }
    }
    public function runScheduledReview(): void
    {
        $settings = $this->workspace->settings("premium");
        if (
            empty($settings["enabled"]) ||
            empty($settings["automatic_reviews"])
        ) {
            return;
        }
        try {
            $api = new PinterestAgentApiClient(
                $this->connections->resolve("premium"),
            );
            $day = gmdate("Y-m-d");
            $cadences = ["daily"];
            if (gmdate("N") === "1") {
                $cadences[] = "weekly";
            }
            if (gmdate("j") === "1") {
                $cadences[] = "monthly";
            }
            foreach ($cadences as $cadence) {
                $result = $api->command(
                    "review",
                    ["actor" => "wordpress-scheduler", "cadence" => $cadence],
                    "scheduled_" . $cadence . "_" . $day,
                );
                if (empty($result["ok"])) {
                    return;
                }
            }
            $api->command(
                "worker",
                ["actor" => "wordpress-scheduler", "limit" => 20],
                wp_generate_uuid4(),
            );
            $this->workspace->cache("premium", $api->dashboard());
        } catch (\Throwable $error) {
            if (function_exists("agency_log")) {
                agency_log(
                    "pinterest-agent-premium",
                    "Scheduled Pinterest operation unavailable; inspect service state before retrying.",
                );
            }
        }
    }
}
