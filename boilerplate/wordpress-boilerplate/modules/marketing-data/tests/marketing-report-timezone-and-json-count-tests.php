<?php

declare(strict_types=1);
// Marketing History: site-timezone date filters and the MySQL 8 / MariaDB portable JSON counts.
// Run: php modules/marketing-data/tests/marketing-report-timezone-and-json-count-tests.php

define('ABSPATH', '/tmp/not-wordpress/');
define('ARRAY_A', 'ARRAY_A');
$GLOBALS['tz'] = 'UTC';
function wp_timezone() { return new DateTimeZone($GLOBALS['tz']); }
final class ReportTestWpdb
{
    public string $prefix = 'wp_';
    public string $last_error = '';
    public array $queries = [];
    public function prepare($q, ...$a) { foreach ($a as $v) { $q = preg_replace('/%[sd]/', is_int($v) ? (string) $v : "'" . addslashes((string) $v) . "'", $q, 1); } return $q; }
    public function get_results($q, $mode = null) { $this->queries[] = $q; return []; }
}
$GLOBALS['wpdb'] = new ReportTestWpdb();
require __DIR__ . '/../src/customer-marketing-report-queries.php';
use Agency\Modules\MarketingData\{CustomerMarketingReportQueries, MarketingHistoryRecordRepository};

$passed = 0;
function check(bool $ok, string $what): void
{
    global $passed;
    if (!$ok) {
        fwrite(STDERR, "FAIL: $what\n");
        exit(1);
    }
    $passed++;
}

$GLOBALS['tz'] = 'Asia/Kolkata';
$f = CustomerMarketingReportQueries::parseMarketingHistoryFilters(['from' => '2026-11-01', 'to' => '2026-11-28']);
check($f['from'] === strtotime('2026-10-31T18:30:00Z') * 1000, 'Kolkata from = local midnight');
check($f['to'] === strtotime('2026-11-28T18:29:59Z') * 1000 + 999, 'Kolkata to = end of the local day');
$GLOBALS['tz'] = 'America/Los_Angeles';
$f = CustomerMarketingReportQueries::parseMarketingHistoryFilters(['from' => '2026-11-01', 'to' => '2026-11-28']);
check($f['from'] === strtotime('2026-11-01T07:00:00Z') * 1000, 'Los Angeles from honours daylight time (PDT)');
check($f['to'] === strtotime('2026-11-29T07:59:59Z') * 1000 + 999, 'Los Angeles to honours standard time (PST)');
check(CustomerMarketingReportQueries::formatInSiteTimezone(strtotime('2026-11-28T03:00:00Z'), 'Y-m-d') === '2026-11-27', 'dates display in the site timezone');
foreach ([['from' => '2026-02-30'], ['from' => '28/11/2026'], ['from' => '2026-11-28', 'to' => '2026-11-01'], ['to' => "2026-11-01' OR 1=1"]] as $bad) {
    try {
        CustomerMarketingReportQueries::parseMarketingHistoryFilters($bad);
        check(false, 'invalid date accepted: ' . json_encode($bad));
    } catch (InvalidArgumentException) {
        check(true, 'invalid date rejected');
    }
}
$default = CustomerMarketingReportQueries::parseMarketingHistoryFilters([]);
check($default['to'] >= (time() - 5) * 1000 && $default['from'] < $default['to'] - 29 * 86400000, 'default range is the last 30 local days');

$sql = CustomerMarketingReportQueries::emailEngagementSummaryColumnsSql();
check(!str_contains($sql, "!= 'null'") && substr_count($sql, "COALESCE(JSON_TYPE(JSON_EXTRACT(payload,'$.") === 3, 'null-safe JSON_TYPE comparisons for sentAt, deliveredAt, firstOpenedAt');
(new CustomerMarketingReportQueries(new MarketingHistoryRecordRepository()))->summarizeEmailWorkflowEngagement(['customer' => '', 'workflow' => '', 'from' => 0, 'to' => 1]);
$query = end($GLOBALS['wpdb']->queries);
check(str_contains($query, "COALESCE(JSON_TYPE(JSON_EXTRACT(payload,'$.sentAt')),'NULL') <> 'NULL'") && !str_contains($query, "!= 'null'"), 'the summary query uses the portable expression');
check(!preg_match("/!=\s*'null'/", preg_replace('~/\*.*?\*/~s', '', (string) file_get_contents(__DIR__ . '/../src/customer-marketing-report-queries.php'))), "no != 'null' left in report code");

echo "$passed passed\n";
