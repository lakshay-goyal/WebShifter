<?php
declare(strict_types=1);
// Local-only synthetic browser proof. This file is never loaded by the plugin.
session_start();
$GLOBALS['premium_test_options'] = $_SESSION['premium_options'] ?? [];
$GLOBALS['premium_test_meta'] = $_SESSION['premium_meta'] ?? null;
require_once __DIR__.'/wordpress-boundary-fixture.php';
register_shutdown_function(static function (): void {
    $_SESSION['premium_options'] = $GLOBALS['premium_test_options'];
    $_SESSION['premium_meta'] = $GLOBALS['premium_test_meta'];
});
use Agency\Modules\EmailAgentPremium\PremiumHttpTransport;
use Agency\Modules\EmailAgentPremium\PremiumPluginFactory;
use Agency\Modules\EmailAgentPremium\WordPressPremiumStateRepository;
use Agency\Modules\EmailAgentPremium\PremiumApiClient;
use Agency\Modules\EmailAgentPremium\PremiumCommandController;
use Agency\Modules\EmailAgentPremium\PremiumDashboardController;
use Agency\Modules\EmailAgentPremium\PremiumFeedbackSynchronizer;
use function Agency\Modules\EmailAgentPremium\fixtureRecords;

$transport = new class implements PremiumHttpTransport {
    public function request(string $method,string $url,array $headers,?string $body): array {
        $base = getenv('PREMIUM_FIXTURE_API') ?: 'http://host.docker.internal:8940';
        $context = stream_context_create(['http'=>['method'=>$method,'header'=>implode("\r\n",array_map(static fn($key,$value)=>$key.': '.$value,array_keys($headers),$headers)),
            'content'=>$body ?? '', 'timeout'=>25,'ignore_errors'=>true,'follow_location'=>0]]);
        $result = file_get_contents($base.parse_url($url,PHP_URL_PATH),false,$context,0,20971521);
        if ($result === false) { throw new RuntimeException('Synthetic premium API unavailable.'); }
        preg_match('/\s(\d{3})\s/', $http_response_header[0] ?? '', $status);
        return ['status'=>(int)($status[1] ?? 502),'body'=>$result];
    }
};
$GLOBALS['premium_test_config']['operator_token']='fixture-wp-operator-token-32-bytes';
$factory = new PremiumPluginFactory(); $connection=$factory->connection();
$state = new WordPressPremiumStateRepository(); $records=fixtureRecords();
$client = new PremiumApiClient($connection,$transport);
$feedback = new PremiumFeedbackSynchronizer($client,$records,$state);
$commands = new PremiumCommandController($connection,$state,$client);
$dashboard = new PremiumDashboardController($connection,$state,$client,$commands,$feedback);
header('Cache-Control: no-store');
?><!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WordPress Premium · synthetic integration</title><style>body{margin:0;background:#f0f0f1;color:#202428;font:14px system-ui}header{background:#1d2327;color:white;padding:18px 28px}main{padding:16px 28px;max-width:1220px;margin:auto}input,select,textarea,button{font:inherit}input,select,textarea{padding:7px;border:1px solid #8c8f94;border-radius:4px;max-width:100%;box-sizing:border-box}.button{padding:8px 14px;background:#2271b1;border:0;color:white;border-radius:4px;cursor:pointer}.large-text{width:100%}.regular-text{width:280px}.widefat{width:100%;border-collapse:collapse;text-align:left}.widefat td,.widefat th{padding:9px;border-bottom:1px solid #ddd}.notice-error{padding:10px;border-left:4px solid #d63638;background:white}pre{overflow:auto}label{line-height:2}</style></head><body><header>WordPress admin integration · Synthetic data · Real premium API · Dry-run only</header><main><?php $dashboard->render(); ?></main></body></html>
