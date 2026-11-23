<?php

declare(strict_types=1);

namespace Agency\Modules\MarketingData;

/** Check marketing staff grants, administrator-only operations and authorized dashboard access. */
final class MarketingDashboardPermissions
{

    public static function currentUserCanAccessMarketingDashboard(): bool
    {
        return current_user_can('manage_options') || current_user_can('manage_agency_marketing');
    }

    public static function getMarketingDashboardMenuCapability(): string
    {
        return current_user_can('manage_options') ? 'manage_options' : 'manage_agency_marketing';
    }

    public static function requireMarketingDashboardAccess(): void
    {
        if (!self::currentUserCanAccessMarketingDashboard()) {
            wp_die('Marketing access required', '', ['response' => 403]);
        }
    }

    public static function requireAdministratorAccess(): void
    {
        if (!current_user_can('manage_options')) {
            wp_die('Administrator access required', '', ['response' => 403]);
        }
    }
}
