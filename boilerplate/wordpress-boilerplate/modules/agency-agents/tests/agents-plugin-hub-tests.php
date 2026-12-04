<?php

declare(strict_types=1);
// Plugin hub: catalog validation, tier rule, workspace registry, screen detection and legacy redirects.
// Port of the Shopify tests/plugin-dashboard workspace-registry and plugin-tier checks. No WordPress.
// Run: php modules/agency-agents/tests/agents-plugin-hub-tests.php

require __DIR__ . '/agents-test-stubs.php';
require __DIR__ . '/../src/agent-plugin-hub.php';

use Agency\Agents\AgentPluginHub as Hub;

$modules = dirname(__DIR__, 2);

// ---- Catalog ---------------------------------------------------------------------------------------------------
$catalog = Hub::normalizeCatalog(Hub::defaultCatalog());
check(array_keys($catalog) === ['email', 'whatsapp', 'pinterest', 'email-premium', 'whatsapp-premium', 'pinterest-premium', 'marketing-history'], 'default catalog lists the six agent plugins and marketing history');
foreach ($catalog as $id => $entry) {
    check(in_array($entry['tier'], Hub::TIERS, true), "$id has a valid tier");
    check($entry['name'] !== '' && $entry['description'] !== '' && $entry['links'] !== [], "$id has a name, description and links");
}
$onePages = ['agency-email-marketing', 'agency-pinterest-launch'];
$premiumPages = ['agency-email-agent-premium', 'agency-whatsapp-premium', 'agency-pinterest-premium'];
foreach ($catalog as $id => $entry) {
    foreach ($entry['links'] as $link) {
        check(in_array($link['page'], Hub::agencyPageSlugs($catalog), true), "$id link {$link['page']} is an agency screen");
        if ($entry['tier'] === 'premium') {
            check(!in_array($link['page'], $onePages, true), "premium $id never links to a one-time screen");
        }
        if ($entry['tier'] === 'one-time') {
            check(!in_array($link['page'], $premiumPages, true), "one-time $id never links to a premium screen");
        }
    }
}

$normalized = Hub::normalizeCatalog([
    ['id' => 'Bad Id', 'tier' => 'one-time', 'name' => 'x', 'page' => 'p'],
    ['id' => 'no-tier', 'tier' => 'gold', 'name' => 'x', 'page' => 'p'],
    ['id' => 'no-page', 'tier' => 'shared', 'name' => 'x', 'page' => '../evil'],
    ['id' => 'custom', 'tier' => 'shared', 'name' => 'First', 'page' => 'custom-page'],
    ['id' => 'custom', 'tier' => 'shared', 'name' => 'Override', 'page' => 'custom-page', 'links' => [
        ['label' => 'Ok', 'page' => 'custom-page', 'args' => ['tab' => 'email', 'bad key' => 'x', 'next' => 'https://evil.test']],
        ['label' => '', 'page' => 'custom-page'],
        ['label' => 'Bad', 'page' => 'javascript:alert(1)'],
    ]],
    'not-an-array',
]);
check(array_keys($normalized) === ['custom'], 'invalid catalog entries are dropped');
check($normalized['custom']['name'] === 'Override', 'a later filter entry with the same id replaces the default');
check(count($normalized['custom']['links']) === 1 && $normalized['custom']['links'][0]['args'] === ['tab' => 'email'], 'links keep only slug pages and slug arguments');
check(Hub::normalizeCatalog([['id' => 'a', 'tier' => 'shared', 'name' => 'A', 'page' => 'a-page']])['a']['links'][0]['page'] === 'a-page', 'an entry without links links to its own page');

// ---- Detection and the single-tier rule -------------------------------------------------------------------------
check(Hub::isDetected(['detect' => 'Agency\\Agents\\AgentPluginHub', 'module' => '']), 'a loaded marker class detects the module');
check(!Hub::isDetected(['detect' => 'Agency\\Missing\\Plugin', 'module' => 'x']), 'a missing class without a manifest is not detected');
check(Hub::isDetected(['detect' => 'Agency\\Missing\\Plugin', 'module' => 'email-automation'], static fn (string $m): bool => $m === 'email-automation'), 'the composition manifest detects a listed module');
check(Hub::isDetected(['detect' => static fn (): bool => true, 'module' => '']), 'a detect callable can report the module');
check(!Hub::isDetected(['detect' => static function (): bool { throw new RuntimeException('boom'); }, 'module' => '']), 'a throwing detect callable counts as not loaded');
check(!$catalog['email']['detect'] instanceof Closure && !Hub::isDetected($catalog['email']), 'email is not detected when its module is absent');

$one = ['email' => $catalog['email'], 'marketing-history' => $catalog['marketing-history']];
$premium = ['email-premium' => $catalog['email-premium'], 'marketing-history' => $catalog['marketing-history']];
check(Hub::siteTier($one) === ['tier' => 'one-time', 'mixed' => false], 'one-time modules make a one-time site');
check(Hub::siteTier($premium) === ['tier' => 'premium', 'mixed' => false], 'premium modules make a premium site');
check(Hub::siteTier(['marketing-history' => $catalog['marketing-history']]) === ['tier' => null, 'mixed' => false], 'shared modules alone set no tier');
check(Hub::siteTier($one + $premium) === ['tier' => null, 'mixed' => true], 'both tiers are reported as mixed');
check(Hub::siteTier($one + $premium, 'premium') === ['tier' => 'premium', 'mixed' => true], 'the declared composition tier wins');
check(Hub::siteTier($one, 'gold')['tier'] === 'one-time', 'an invalid declared tier is ignored');

$oneRows = Hub::libraryRows($catalog, ['email'], 'one-time');
check(array_column($oneRows, 'id') === ['email', 'whatsapp', 'pinterest', 'marketing-history'], 'a one-time site never lists premium plugins');
check(array_column(Hub::libraryRows($catalog, [], 'premium'), 'id') === ['email-premium', 'whatsapp-premium', 'pinterest-premium', 'marketing-history'], 'a premium site never lists one-time plugins');
check($oneRows[0]['installed'] === true && $oneRows[1]['installed'] === false, 'library rows mark which plugins are loaded');
check(array_column(Hub::libraryRows($catalog, [], 'one-time', 'PINS'), 'id') === ['pinterest'], 'search is case-insensitive over name and description');
check(array_column(Hub::libraryRows($catalog, [], 'premium', '', 'insights'), 'id') === ['marketing-history'], 'category filter');

// ---- Workspace registry -----------------------------------------------------------------------------------------
$GLOBALS['options'] = [];
$summaryFor = static function (array $rows, string $id): ?array {
    foreach ($rows as $row) {
        if ($row['id'] === $id) {
            return $row;
        }
    }
    return null;
};
$loaded = ['email' => $catalog['email'], 'pinterest' => $catalog['pinterest']];
check(array_filter(Hub::summaries($loaded, Hub::readWorkspaces()), static fn ($r) => $r['added']) === [], 'nothing is added on a fresh site');
check(Hub::addWorkspace('email', ['email', 'pinterest'], 7, 1000), 'add a loaded plugin');
check(Hub::addWorkspace('email', ['email', 'pinterest'], 8, 2000), 'adding again is idempotent');
check(Hub::readWorkspaces() === ['email' => ['state' => 'added', 'at' => 1000, 'by' => 7]], 'duplicate add keeps the first record');
check($summaryFor(Hub::summaries($loaded, Hub::readWorkspaces()), 'email') === ['id' => 'email', 'added' => true, 'active' => false], 'added without enabling delivery');
check(!isset($GLOBALS['options']['agency_email_editor_v1']), 'adding a workspace never creates the module settings');
check(!Hub::addWorkspace('email-premium', ['email', 'pinterest']), 'a plugin of the other tier cannot be added');
check(!Hub::addWorkspace('unknown', ['email', 'pinterest']), 'an unknown plugin cannot be added');
check(!isset(Hub::readWorkspaces()['unknown']), 'rejected adds write nothing');

$GLOBALS['options']['agency_pinterest_launch_settings'] = ['enabled' => true];
check($summaryFor(Hub::summaries($loaded, Hub::readWorkspaces()), 'pinterest') === ['id' => 'pinterest', 'added' => true, 'active' => true], 'a configured module counts as added and active');
check(Hub::removeWorkspace('pinterest', array_keys($catalog), 7, 3000), 'remove a workspace');
check($summaryFor(Hub::summaries($loaded, Hub::readWorkspaces()), 'pinterest')['added'] === false, 'removal hides a configured module from the overview');
check($GLOBALS['options']['agency_pinterest_launch_settings'] === ['enabled' => true], 'removal keeps module settings');
check(!Hub::removeWorkspace('nope', array_keys($catalog)), 'removing an unknown id is refused');
check(Hub::addWorkspace('pinterest', ['email', 'pinterest'], 7, 4000) && Hub::readWorkspaces()['pinterest']['state'] === 'added', 're-adding a removed workspace pins it again');
$throwing = ['x' => ['id' => 'x', 'status' => static function (): array { throw new RuntimeException('db down'); }]];
check(Hub::summaries($throwing, []) === [['id' => 'x', 'added' => false, 'active' => null]], 'a failing status reader does not break the overview');

$GLOBALS['options'][Hub::OPTION] = ['ok' => ['state' => 'added', 'at' => 1], 'Bad Id' => ['state' => 'added'], 'odd' => ['state' => 'weird'], 'list'];
check(array_keys(Hub::readWorkspaces()) === ['ok'], 'corrupt registry rows are ignored');
$GLOBALS['options'][Hub::OPTION] = [];
$ids = [];
for ($i = 0; $i <= Hub::MAX_WORKSPACES; $i++) {
    $ids[] = "p$i";
}
for ($i = 0; $i < Hub::MAX_WORKSPACES; $i++) {
    Hub::addWorkspace("p$i", $ids);
}
check(!Hub::addWorkspace('p' . Hub::MAX_WORKSPACES, $ids), 'the registry is bounded');

$source = (string) file_get_contents(__DIR__ . '/../src/agent-plugin-hub.php');
check(str_contains($source, "add_option(self::OPTION, \$workspaces, '', false)") && str_contains($source, 'update_option(self::OPTION, $workspaces, false)'), 'the registry option is not autoloaded');
foreach (['handleAdd' => 'ADD_ACTION', 'handleRemove' => 'REMOVE_ACTION'] as $handler => $const) {
    preg_match('/function ' . $handler . '\(\): void\s*\{(.*?)\n    \}/s', $source, $body);
    check(isset($body[1]) && str_contains($body[1], 'self::requireOwner()') && str_contains($body[1], "check_admin_referer(self::$const)"), "$handler checks manage_options and its nonce");
}

// ---- Screens, navigation and redirects --------------------------------------------------------------------------
$slugs = Hub::agencyPageSlugs($catalog);
check(Hub::isAgencyScreen('toplevel_page_agency-agents', $slugs), 'top-level Agency Agents screen');
check(Hub::isAgencyScreen('agency-agents_page_agency-whatsapp', $slugs), 'moved WhatsApp screen');
check(Hub::isAgencyScreen('tools_page_agency-email-marketing', $slugs), 'email screen under the Tools fallback');
check(Hub::isAgencyScreen('woocommerce_page_agency-pinterest-launch', $slugs), 'Pinterest screen under the WooCommerce fallback');
check(!Hub::isAgencyScreen('tools_page_agency-redirects', $slugs), 'other agency modules are not agent screens');
check(!Hub::isAgencyScreen('index.php', $slugs) && !Hub::isAgencyScreen('edit.php', $slugs), 'core screens never load the styles');

$moved = ['agency-agents-overview', 'agency-whatsapp', 'agency-email-marketing', 'agency-pinterest-launch'];
check(Hub::legacyRedirectTarget('tools.php', ['page' => 'agency-whatsapp', 'conversation' => '5'], $moved) === 'admin.php?page=agency-whatsapp&conversation=5', 'old Tools URL keeps its arguments');
check(Hub::legacyRedirectTarget('tools.php', ['page' => 'agency-email-marketing', 'email_jobs' => 'a b'], $moved) === 'admin.php?page=agency-email-marketing&email_jobs=a%20b', 'arguments are encoded');
check(Hub::legacyRedirectTarget('tools.php', ['page' => 'agency-marketing'], $moved) === null, 'a page that did not move is not redirected');
check(Hub::legacyRedirectTarget('tools.php', ['page' => 'agency-redirects'], array_merge($moved, ['agency-redirects'])) === null, 'unrelated Tools pages are never redirected');
check(Hub::legacyRedirectTarget('admin.php', ['page' => 'agency-whatsapp'], $moved) === null, 'the new URL is not redirected again');
check(Hub::legacyRedirectTarget('tools.php', ['page' => 'agency-pinterest-launch'], $moved) === null, 'Pinterest kept its admin.php URL');
check(Hub::legacyRedirectTarget('tools.php', ['page' => ['agency-whatsapp']], $moved) === null, 'array page arguments are ignored');

// Every marketing module registers its screen under the hub parent filter, after the parent menu exists.
$menus = [
    'email-automation/src/email-template-and-sequence-dashboard.php' => "'agency-email-marketing'",
    'marketing-data/src/customer-marketing-history-dashboard.php' => "'agency-marketing'",
    'whatsapp-engine/src/whatsapp-connection-and-inbox-dashboard.php' => "'agency-whatsapp'",
    'whatsapp-agent-premium/src/premium-wordpress-plugin.php' => "'agency-whatsapp-premium'",
    'email-agent-premium/src/premium-dashboard-controller.php' => "'agency-email-agent-premium'",
    'pinterest-engine/src/pinterest-wordpress-plugin.php' => '"agency-pinterest-"',
];
foreach ($menus as $file => $slug) {
    $code = (string) file_get_contents("$modules/$file");
    check(str_contains($code, "apply_filters('agency_agents_admin_menu_parent'") || str_contains($code, 'apply_filters("agency_agents_admin_menu_parent"'), "$file uses the shared menu parent");
    check(!str_contains($code, 'add_management_page('), "$file no longer hard-codes Tools");
    check(str_contains($code, $slug), "$file keeps its page slug");
}

$passed = $GLOBALS['__agents_passed'];
$failed = $GLOBALS['__agents_failed'];
echo $failed ? "$passed passed, $failed failed\n" : "$passed passed\n";
exit($failed ? 1 : 0);
