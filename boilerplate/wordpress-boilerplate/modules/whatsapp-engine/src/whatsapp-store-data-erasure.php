<?php

declare(strict_types=1);

namespace Agency\Modules\WhatsAppEngine;

/**
 * "Erase all WhatsApp data" (the store-wide erase Shopify runs on shop/redact). Mu-plugin modules have no uninstall,
 * so an administrator runs it from WhatsApp support. Same cleanup as AgentsSchemaInstaller::uninstall(), limited to
 * WhatsApp: the agency_whatsapp table (conversations, messages, connection, credentials, workflows, locks), every
 * agency_whatsapp_* option and the WhatsApp scheduled jobs. The table is recreated empty on the next request.
 * Email and marketing data are not touched.
 */
final class WhatsAppStoreDataErasure
{
    /** Typed by the administrator to confirm. */
    public const CONFIRMATION = 'ERASE WHATSAPP DATA';
    public const TABLES = ['agency_whatsapp'];
    public const OPTION_PATTERNS = ['agency\\_whatsapp\\_%'];
    /** Must match AgentsSchemaInstaller::MODULE_HOOKS['agency-whatsapp'] (checked by the tests). */
    public const HOOK_GROUP = 'agency-whatsapp';
    public const HOOKS = ['agency_whatsapp_worker', 'agency_whatsapp_worker_now', 'agency_whatsapp_retention'];

    /** @return array{tables:int, options:int} */
    public static function eraseAllWhatsAppData(string $confirmation): array
    {
        if (trim($confirmation) !== self::CONFIRMATION) {
            throw new \InvalidArgumentException('Type ' . self::CONFIRMATION . ' to confirm');
        }
        global $wpdb;
        $result = ['tables' => 0, 'options' => 0];
        // Jobs first, so a worker cannot start against a half-erased store.
        if (function_exists('as_unschedule_all_actions')) {
            as_unschedule_all_actions('', [], self::HOOK_GROUP);
            foreach (self::HOOKS as $hook) {
                as_unschedule_all_actions($hook);
            }
        }
        if (function_exists('wp_unschedule_hook')) {
            foreach (self::HOOKS as $hook) {
                wp_unschedule_hook($hook);
            }
        }
        foreach (self::TABLES as $table) {
            $wpdb->query('DROP TABLE IF EXISTS ' . $wpdb->prefix . $table);
            $result['tables']++;
        }
        foreach (self::OPTION_PATTERNS as $like) {
            foreach ((array) $wpdb->get_col($wpdb->prepare("SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE %s", $like)) as $name) {
                delete_option((string) $name);
                $result['options']++;
            }
        }
        if (function_exists('do_action')) {
            do_action('agency_whatsapp_data_erased', $result);
        }
        return $result;
    }
}
