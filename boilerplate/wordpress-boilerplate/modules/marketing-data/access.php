<?php
declare(strict_types=1);
namespace Agency\Modules\MarketingData;
final class Access {
    public static function allowed(): bool { return current_user_can('manage_options') || current_user_can('manage_agency_marketing'); }
    public static function menuCapability(): string { return current_user_can('manage_options') ? 'manage_options' : 'manage_agency_marketing'; }
    public static function requireAccess(): void { if(!self::allowed())wp_die('Marketing access required','',['response'=>403]); }
    public static function requireOwner(): void { if(!current_user_can('manage_options'))wp_die('Administrator access required','',['response'=>403]); }
}
