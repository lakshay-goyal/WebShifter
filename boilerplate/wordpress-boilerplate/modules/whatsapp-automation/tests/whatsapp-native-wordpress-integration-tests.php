<?php

/** Run only in an isolated, disposable WordPress database using the test Meta HTTP boundary. */
declare(strict_types=1);
use Agency\Modules\WhatsAppEngine\{WhatsAppConversationRecordRepository,WhatsAppConversationOrchestrator,WhatsAppCloudApiClient,WhatsAppSupportDashboardController,WhatsAppEngineWordPressPlugin};
use Agency\Modules\WhatsAppAutomation\WhatsAppChatbotWorkflowEngine;

if (!defined('AGENCY_WHATSAPP_ISOLATED_TEST') || AGENCY_WHATSAPP_ISOLATED_TEST !== true || !defined('ABSPATH') || !str_contains(home_url(), '127.0.0.1:8899')) {
    throw new RuntimeException('Use the isolated local WhatsApp test site only');
}
$GLOBALS['wa_checks'] = 0;
function wa_check(bool $value, string $message): void
{
    $GLOBALS['wa_checks']++;
    if (!$value) {
        throw new RuntimeException($message);
    }
}
global $wpdb;
$wpdb->query('DELETE FROM ' . $wpdb->prefix . 'agency_whatsapp');
$store = new WhatsAppConversationRecordRepository();
$service = new WhatsAppConversationOrchestrator($store);
$store->ensureDatabaseTableExists();
$bundle = json_decode(file_get_contents(__DIR__ . '/fixture.json'), true, 512, JSON_THROW_ON_ERROR);
$draft = $service->saveWhatsAppWorkflowDraft($bundle, $store->findRecordById('draft')['etag'] ?? '');
$revision = $service->publishSavedWorkflowDraft($draft['etag']);
$c = ['appId' => '111111','wabaId' => '222222','phoneId' => '333333','apiVersion' => 'v27.0','token' => 'TEST_TOKEN_NO_REAL_CREDENTIALS_123','appSecret' => str_repeat('a', 32),'verifyToken' => 'local-verify-token'];
$service->saveWhatsAppBusinessAccountConnection($c, 30);
$connection = $store->findRecordById('connection');
wa_check(!str_contains($connection['credentials'], $c['token']), 'Credentials encrypted');
wa_check(WhatsAppCloudApiClient::decryptWhatsAppCloudApiCredentials($connection['credentials']) === $c, 'Credentials decrypt');
wa_check(WhatsAppCloudApiClient::verifyWhatsAppBusinessAccountCredentials($c) === '+1 555 000 1111', 'Actual provider adapter uses verified mocked Meta HTTP');
$connection['verifiedAt'] = WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds();
$connection['subscribedAt'] = WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds();
$connection['webhookVerifiedAt'] = WhatsAppChatbotWorkflowEngine::getCurrentTimeInMilliseconds();
$store->saveRecord('connection', 'connection', '', $connection);
$secureUrl = static fn ($url) => str_replace('http://', 'https://', $url);
add_filter('rest_url', $secureUrl);
$service->setWorkflowSendingEnabled(true);
remove_filter('rest_url', $secureUrl);
$contact = 'IN.LocalTestUser';
$event = static function (string $id, string $text = 'Hello') use ($c, $contact): array {
    $value = ['messaging_product' => 'whatsapp','metadata' => ['phone_number_id' => $c['phoneId']],'messages' => [['id' => $id,'from_user_id' => $contact,'timestamp' => (string)time(),'type' => 'text','text' => ['body' => $text]]]];
    return ['object' => 'whatsapp_business_account','entry' => [['id' => $c['wabaId'],'changes' => [['field' => 'messages','value' => $value]]]]];
};
$body = $event('integration-first');
wa_check($service->recordIncomingWhatsAppWebhookEvents($body, $c) === 1, 'Inbound persists');
wa_check($service->recordIncomingWhatsAppWebhookEvents($body, $c) === 0, 'Inbound deduplicates');
$work = $service->processPendingProviderMessages();
wa_check($work['accepted'] === 1, 'Actual service and durable queue accept one mocked send');
$id = WhatsAppConversationOrchestrator::buildWhatsAppConversationId($contact, $c['wabaId'].':'.$c['phoneId']);
$chat = $store->findRecordById($id);
wa_check($chat['revision'] === $revision['id'], 'Published revision pinned');
wa_check(count($store->listRecords('message', $id)) === 2, 'Customer and bot history persisted');
$service->applyWhatsAppSupportInboxAction($id, 'takeover', '1');
$service->recordIncomingWhatsAppWebhookEvents($event('integration-followup', 'Can a person help?'), $c);
wa_check($service->processPendingProviderMessages()['accepted'] === 0, 'No bot reply during human ownership');
$service->applyWhatsAppSupportInboxAction($id, 'reply', '1', 'A human can help you.');
$service->applyWhatsAppSupportInboxAction($id, 'resolve', '1', 'Resolved in the local test');
wa_check($service->processPendingProviderMessages()['accepted'] === 1, 'Human reply uses durable outbox');
$messages = $store->listRecords('message', $id);
wa_check(count(array_filter($messages, static fn ($r) => $r['value']['actor'] === 'human')) === 1, 'Human message retained');
wa_check(count(array_filter($store->listRecords('query', $id), static fn ($r) => $r['value']['status'] === 'open')) === 0, 'Resolving updates open queries');
$edited = $draft['bundle'];
foreach ($edited['messages'] as &$m) {
    if ($m['id'] === 'main' && $m['locale'] === 'en') {
        $m['body'] = 'Changed by the client in the integration test';
    }
}unset($m);
$nextDraft = $service->saveWhatsAppWorkflowDraft($edited, $draft['etag']);
$nextRevision = $service->publishSavedWorkflowDraft($nextDraft['etag']);
$service->recordIncomingWhatsAppWebhookEvents($event('integration-reopen'), $c);
$service->processPendingProviderMessages();
wa_check($store->findRecordById($id)['revision'] === $nextRevision['id'], 'Reopened session uses new published version');
$rows = $store->listRecords('message', $id);
wa_check(count(array_filter($rows, static fn ($r) => $r['value']['body'] === 'Changed by the client in the integration test')) === 1, 'Edited copy reaches real PHP runtime');
$service->recordIncomingWhatsAppWebhookEvents($event('integration-stop', 'STOP'), $c);
wa_check($service->processPendingProviderMessages()['accepted'] === 1, 'STOP sends exactly one opt-out confirmation (runtime v2)');
wa_check($store->findRecordById($id)['status'] === 'suppressed', 'STOP is stored');
wa_check(count($store->listRecords('consent-evidence', $id)) === 1, 'STOP records consent evidence');
try {
    $service->applyWhatsAppSupportInboxAction($id, 'resume', '1');
    throw new RuntimeException('Suppressed contact resumed');
} catch (RuntimeException $e) {
    wa_check(str_contains($e->getMessage(), 'Opted-out'), 'Suppression cannot be bypassed');
}
$service->eraseStoredCustomerHistory($id);
wa_check($store->findRecordById($id) === null && !$store->listRecords('message', $id), 'Erasure clears history');
wa_check($service->recordIncomingWhatsAppWebhookEvents($body, $c) === 0, 'Content-free tombstone prevents retry replay after erasure');
$plugin = new WhatsAppEngineWordPressPlugin($service);
$request = new WP_REST_Request('POST', WhatsAppEngineWordPressPlugin::ROUTE);
$raw = wp_json_encode($event('signed-http'));
$request->set_body($raw);
$request->set_header('x-hub-signature-256', 'sha256='.hash_hmac('sha256', $raw, $c['appSecret']));
wa_check($plugin->verifyMetaWebhookSignaturePermission($request), 'Positive webhook permission');
$request->set_header('x-hub-signature-256', 'sha256='.str_repeat('0', 64));
wa_check(!$plugin->verifyMetaWebhookSignaturePermission($request), 'Negative webhook permission');
wp_set_current_user(0);
wa_check(!WhatsAppSupportDashboardController::currentUserCanAccessMarketingDashboard(), 'Unauthenticated admin rejected');
$admin = get_user_by('login', 'wa_test_admin');
wp_set_current_user($admin->ID);
wa_check(WhatsAppSupportDashboardController::currentUserCanAccessMarketingDashboard(), 'Administrator authorized');
$subscriber = wp_insert_user(['user_login' => 'wa_test_subscriber','user_pass' => 'LocalSubscriber123!','role' => 'subscriber']);
if (is_wp_error($subscriber)) {
    $subscriber = get_user_by('login','wa_test_subscriber')->ID;
}
wp_set_current_user($subscriber);
wa_check(!WhatsAppSupportDashboardController::currentUserCanAccessMarketingDashboard(),'Subscriber rejected');
wp_set_current_user($admin->ID);
echo 'WordPress integration: ' . $GLOBALS['wa_checks'] . " persistence, queue, editing and permission assertions passed\n";
