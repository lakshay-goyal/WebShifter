<?php
declare(strict_types=1);
namespace Agency\Modules\PinterestAgent;
final class PinterestWorkspaceRepository
{
    public function settings(string $profile): array
    {
        return get_option("agency_pinterest_" . $profile . "_settings", [
            "enabled" => false,
            "automatic_reviews" => false,
        ]);
    }
    public function saveSettings(string $profile, array $settings): void
    {
        update_option(
            "agency_pinterest_" . $profile . "_settings",
            $settings,
            false,
        );
    }
    public function evidence(): array
    {
        return get_option("agency_pinterest_evidence", []);
    }
    public function saveEvidence(array $evidence): void
    {
        update_option("agency_pinterest_evidence", $evidence, false);
    }
    public function catalogPreview(): array
    {
        return get_option("agency_pinterest_catalog_preview", []);
    }
    public function saveCatalogPreview(array $products): void
    {
        update_option("agency_pinterest_catalog_preview", $products, false);
    }
    public function cached(string $profile): array
    {
        return get_option("agency_pinterest_" . $profile . "_dashboard", []);
    }
    public function cache(string $profile, array $value): void
    {
        update_option(
            "agency_pinterest_" . $profile . "_dashboard",
            ["saved_at" => gmdate("c"), "value" => $value],
            false,
        );
    }
}
final class PinterestOperationRequestFactory
{
    public function catalog(string $profile): array
    {
        return json_decode(
            file_get_contents(
                dirname(__DIR__) . "/pinterest-plugin-operations.json",
            ),
            true,
            32,
            JSON_THROW_ON_ERROR,
        )[$profile];
    }
    public function build(
        string $profile,
        string $operation,
        array $input,
        string $actor,
    ): array {
        $spec = null;
        foreach ($this->catalog($profile) as $entry) {
            if ($entry["id"] === $operation) {
                $spec = $entry;
            }
        }
        if (!$spec) {
            throw new \InvalidArgumentException(
                "Choose an available Pinterest action",
            );
        }
        if (!empty($spec["confirm"]) && ($input["confirm"] ?? "") !== "yes") {
            throw new \InvalidArgumentException(
                "Review and confirm this exact action first",
            );
        }
        $payload = ["actor" => $actor];
        foreach ($spec["fields"] as $name) {
            $value = trim((string) ($input[$name] ?? ""));
            if ($value === "" || strlen($value) > 100000) {
                throw new \InvalidArgumentException(
                    "Complete the required fields",
                );
            }
            if (
                $name === "identifier" &&
                !preg_match('/^[A-Za-z0-9_-]{1,100}$/D', $value)
            ) {
                throw new \InvalidArgumentException(
                    "Select a known Pin or job",
                );
            }
            if (
                in_array($name, ["publish_at", "expires_at"], true) &&
                (!preg_match('/(?:Z|[+-]\d{2}:\d{2})$/D', $value) ||
                    strtotime($value) === false)
            ) {
                throw new \InvalidArgumentException(
                    "Provide an ISO schedule including timezone",
                );
            }
            if (in_array($name, ["plan", "observations"], true)) {
                $parsed = json_decode($value, true, 64, JSON_THROW_ON_ERROR);
                if (
                    !is_array($parsed) ||
                    (array_is_list($parsed) && $parsed !== [])
                ) {
                    throw new \InvalidArgumentException(
                        "Provide a JSON object",
                    );
                }
                $payload[$name] = $parsed;
            } else {
                $payload[$name] = $value;
            }
        }
        if (
            $operation === "review" &&
            !in_array($payload["cadence"], ["daily", "weekly", "monthly"], true)
        ) {
            throw new \InvalidArgumentException("Choose a review cadence");
        }
        return $payload;
    }
    public function validateEvidence(string $text): array
    {
        if (strlen($text) > 150000) {
            throw new \InvalidArgumentException(
                "Evidence import exceeds limit",
            );
        }
        $value = json_decode($text, true, 64, JSON_THROW_ON_ERROR);
        if (
            !is_array($value) ||
            array_diff(array_keys($value), [
                "product_evidence",
                "keywords",
                "launch_research",
                "performance",
                "orders",
                "orders_coverage_complete",
                "setup_evidence",
                "launch_setup_evidence",
                "board_ids_by_category",
            ])
        ) {
            throw new \InvalidArgumentException("Unknown evidence fields");
        }
        foreach (
            [
                "keywords",
                "launch_research",
                "performance",
                "orders",
                "launch_setup_evidence",
            ]
            as $name
        ) {
            if (
                isset($value[$name]) &&
                (!is_array($value[$name]) || count($value[$name]) > 1000)
            ) {
                throw new \InvalidArgumentException(
                    "Evidence streams must be bounded lists",
                );
            }
        }
        if (
            isset($value["orders_coverage_complete"]) &&
            !is_bool($value["orders_coverage_complete"])
        ) {
            throw new \InvalidArgumentException("Coverage must be a boolean");
        }
        return $value;
    }
}
