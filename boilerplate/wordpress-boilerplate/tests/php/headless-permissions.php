<?php
/** No database or WordPress writes. Exercises first-party permission methods. */
define('ABSPATH', '/fixture/');
class WP_Post { public function __construct(public int $ID, public string $post_status, public string $post_password = '') {} }
class WP_Error { public function __construct(public string $code, ...$args) {} }
class WP_REST_Request { public function get_param($key) { return 123; } }
$fixture = new WP_Post(123, 'publish');
$editor = false; $passwordSatisfied = false;
function get_post($id) { return $GLOBALS['fixture']; }
function absint($id) { return abs((int) $id); }
function agency_config(...$args) { return false; }
function is_post_publicly_viewable($post) { return $post->post_status === 'publish'; }
function current_user_can($capability, ...$args) { return $GLOBALS['editor']; }
function post_password_required($post) { return $post->post_password !== '' && !$GLOBALS['passwordSatisfied']; }
require dirname(__DIR__, 2) . '/modules/headless/headless.php';
require dirname(__DIR__, 2) . '/modules/ai-abilities/ai-abilities.php';
$headless = Agency\Headless\Plugin::instance();
$ai = Agency\AiAbilities\Plugin::instance();
$method = new ReflectionMethod($ai, 'readablePost');
$checks = 0;
foreach ([['publish','',false,false,true], ['publish','protected',false,false,false], ['publish','protected',false,true,true], ['publish','protected',true,false,true], ['draft','',false,false,false], ['private','',true,false,true]] as [$status,$password,$editor,$passwordSatisfied,$allowed]) {
    $fixture = new WP_Post(123, $status, $password);
    $actual = $headless->canReadBlocks(new WP_REST_Request());
    $aiActual = $method->invoke($ai, 123);
    if (($actual === true) !== $allowed || ($aiActual instanceof WP_Post) !== $allowed) throw new RuntimeException('Post permission mismatch: ' . json_encode([$status,$password,$editor,$passwordSatisfied]));
    $checks += 2;
}
echo "$checks permission checks passed.\n";
