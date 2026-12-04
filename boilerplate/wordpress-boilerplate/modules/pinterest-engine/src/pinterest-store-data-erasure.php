<?php
declare(strict_types=1);
namespace Agency\Modules\PinterestEngine;

/**
 * "Erase all Pinterest data". Mu-plugin modules have no uninstall, so an administrator runs it from the Pinterest
 * page. Same cleanup as AgentsSchemaInstaller::uninstall(), limited to Pinterest: every agency_pinterest_* option
 * (settings for both profiles, saved evidence, catalog preview, dashboard cache) and the premium review job.
 * Connection secrets saved in Agents → Setup and agent activity history stay with the agency-agents module.
 */
final class PinterestStoreDataErasure
{
    /** Typed by the administrator to confirm. */
    public const CONFIRMATION = "ERASE PINTEREST DATA";
    public const OPTION_PATTERNS = ["agency\\_pinterest\\_%"];
    public const HOOKS = ["agency_pinterest_premium_hourly"];

    /** @return array{options:int} */
    public static function eraseAllPinterestData(string $confirmation): array
    {
        if (trim($confirmation) !== self::CONFIRMATION) {
            throw new \InvalidArgumentException(
                "Type " . self::CONFIRMATION . " to confirm",
            );
        }
        global $wpdb;
        $result = ["options" => 0];
        foreach (self::HOOKS as $hook) {
            if (function_exists("as_unschedule_all_actions")) {
                as_unschedule_all_actions($hook);
            }
            if (function_exists("wp_unschedule_hook")) {
                wp_unschedule_hook($hook);
            }
        }
        foreach (self::OPTION_PATTERNS as $like) {
            foreach (
                (array) $wpdb->get_col(
                    $wpdb->prepare(
                        "SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE %s",
                        $like,
                    ),
                )
                as $name
            ) {
                delete_option((string) $name);
                $result["options"]++;
            }
        }
        if (function_exists("do_action")) {
            do_action("agency_pinterest_data_erased", $result);
        }
        return $result;
    }
}
