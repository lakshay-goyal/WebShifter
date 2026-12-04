<?php

declare(strict_types=1);
require __DIR__ . '/email-sequence-runtime-regression-tests.php';
use Agency\Modules\EmailAutomation\EmailTemplateAndSequenceDraftCompiler;
use Agency\Modules\EmailAutomation\EmailMarketingWorkspaceRepository;
use Agency\Modules\EmailAutomation\EmailMarketingDashboardController;
use Agency\Modules\EmailAutomation\EmailAutomationWordPressPlugin;

function current_user_can($cap)
{
    return $GLOBALS['owner'] ?? true;
}
function wp_die($message, $title = '', $args = [])
{
    throw new RuntimeException('HTTP '.($args['response'] ?? 403));
}
function check_admin_referer($action)
{
    throw new RuntimeException('Invalid nonce');
}
function wp_cache_delete(...$args)
{
}
function add_filter(...$args)
{
}
function remove_filter(...$args)
{
}
$options = [];
$scheduled = [];
$sent = [];
$current = 1;
$meta[1]['agency_email_marketing_consent'] = 'yes';
$meta[1]['agency_email_suppressed'] = 'no';
$source = ['schema' => 'agency-email-bundle/v1','workflows' => [$workflow],'emails' => ['hello' => $email]];
$source['workflows'][0]['trigger']['event'] = 'customer.login';
$service = new EmailMarketingWorkspaceRepository();
$s = $service->importAgentPackageIntoEmailDraft(0, $source, false);
$doc = $s['document'];
$doc['delivery'] = ['storeName' => 'Merchant store','storeUrl' => 'https://store.example.org','fromName' => 'Merchant sender','fromAddress' => 'sender@example.org','replyTo' => 'reply@example.org','postalAddress' => 'Synthetic merchant address','preferencesUrl' => 'https://store.example.org/account','inactivitySeconds' => 900];
$doc['templates']['hello']['mode'] = 'designer';
$doc['templates']['hello']['subject'] = 'Merchant subject';
$doc['templates']['hello']['design']['accent'] = '#772244';
$doc['templates']['hello']['blocks'] = [['id' => 'headline','type' => 'heading','text' => 'Hello {{ customer.first_name | default: "there" }}'],['id' => 'message','type' => 'paragraph','text' => 'Edited merchant body'],['id' => 'button','type' => 'button','text' => 'Visit','url' => '{{ store.url | url }}']];
$s = $service->saveEmailEditorDraft($s['version'], $doc);
check($service->loadEmailEditorWorkspace()['document']['templates']['hello']['subject'] === 'Merchant subject', 'editor save and reload preserve merchant changes');
try {
    $service->saveEmailEditorDraft(0, $doc);
    check(false, 'stale save');
} catch (RuntimeException $e) {
    check(str_contains($e->getMessage(), 'another tab'), 'stale editor saves are rejected');
}
$s = $service->publishSavedWorkflowDraft($s['version']);
check($s['active'] === false && count($s['history']) === 1, 'publication creates history and pauses sending');
$revision = $s['publishedRevision'];
$s = $service->setWorkflowSendingEnabled(true, $s['version']);
$plugin = new EmailAutomationWordPressPlugin(new \Agency\Modules\MarketingData\EmailMessageHistoryLedger(new \MarketingTestStore()));
$plugin->enrollVerifiedCustomerAfterLogin('buyer', new WP_User(1));
$job = $scheduled[0]['job'];
$changed = $s['document'];
$changed['templates']['hello']['subject'] = 'Second subject';
$s = $service->saveEmailEditorDraft($s['version'], $changed);
check($service->loadEmailEditorWorkspace()['publishedRevision'] === $revision, 'saving drafts does not replace the live revision');
$s = $service->publishSavedWorkflowDraft($s['version']);
$plugin->processScheduledEmailSequenceStep($job);
check(!$sent, 'old queued versions cannot send after publication');
$s = $service->restorePublishedRevisionIntoDraft($s['version'], $revision);
check($s['document']['templates']['hello']['subject'] === 'Merchant subject', 'published versions restore into the draft');
check($s['active'] === false, 'restore never activates sending');
$changed = $s['document'];
$changed['flows'][0]['trigger'] = 'order.placed';
$s = $service->saveEmailEditorDraft($s['version'], $changed);
$s = $service->publishSavedWorkflowDraft($s['version']);
$s = $service->setWorkflowSendingEnabled(true, $s['version']);
$scheduled = [];
$plugin = new EmailAutomationWordPressPlugin(new \Agency\Modules\MarketingData\EmailMessageHistoryLedger(new \MarketingTestStore()));
$plugin->enrollVerifiedCustomerFromCustomEvent('order.placed', 1, 'order:42', ['order.id' => '42']);
check(count($scheduled) === 1, 'edited trigger enrolls through the actual runtime');
$plugin->processScheduledEmailSequenceStep($scheduled[0]['job']);
check(count($sent) === 1 && str_contains($sent[0][2], 'Edited merchant body') && str_contains($sent[0][2], '#772244') && str_contains($sent[0][2], 'Synthetic merchant address'), 'published content, design and sender values propagate to actual mail rendering');
foreach (array_keys($options) as $key) {
    if (str_starts_with($key, 'agency_email_step_')) {
        unset($options[$key]);
    }
}
$sent = [];
$settings['disable_emails'] = true;
$plugin->processScheduledEmailSequenceStep($scheduled[0]['job']);
check(!$sent, 'global Email Delivery disable switch stops marketing transport');
unset($settings['disable_emails']);
try {
    $service->importAgentPackageIntoEmailDraft($s['version'], $source, false);
    check(false, 'import overwrite');
} catch (RuntimeException $e) {
    check(str_contains($e->getMessage(), 'preserved'), 'agent imports cannot silently overwrite merchant drafts');
}
$bad = $s['document'];
$bad['templates']['hello']['mode'] = 'html';
$bad['templates']['hello']['html'] .= '<script>alert(1)</script>';
try {
    EmailTemplateAndSequenceDraftCompiler::compileEmailEditorDraftForDelivery($bad);
    check(false, 'unsafe HTML');
} catch (RuntimeException) {
    check(true, 'active HTML is rejected');
}
$bad = $s['document'];
$bad['flows'][0]['steps'] = [['id' => 'wait','type' => 'wait','seconds' => 0],...$bad['flows'][0]['steps']];
try {
    EmailTemplateAndSequenceDraftCompiler::compileEmailEditorDraftForDelivery($bad);
    check(false, 'bad wait');
} catch (RuntimeException) {
    check(true, 'invalid sequence waits are rejected');
}
$GLOBALS['owner'] = false;
check(!EmailMarketingDashboardController::currentUserCanAccessMarketingDashboard(), 'non-administrators cannot use the editor');
try {
    (new EmailMarketingDashboardController())->handleMarketingDashboardFormSubmission();
    check(false, 'non-owner post');
} catch (RuntimeException $e) {
    check($e->getMessage() === 'HTTP 403', 'unauthorized editor writes are denied');
}
$GLOBALS['owner'] = true;
try {
    (new EmailMarketingDashboardController())->handleMarketingDashboardFormSubmission();
    check(false, 'invalid nonce');
} catch (RuntimeException $e) {
    check($e->getMessage() === 'Invalid nonce', 'editor writes require a valid nonce');
}
$bad = EmailTemplateAndSequenceDraftCompiler::createEmailEditorDraftFromAgentPackage($source);
$bad['templates']['hello']['html'] .= '<a href="{{ customer.first_name }}">Unsafe</a>';
try {
    EmailTemplateAndSequenceDraftCompiler::compileEmailEditorDraftForDelivery($bad);
    check(false, 'unsafe variable URL');
} catch (RuntimeException $e) {
    check(str_contains($e->getMessage(), 'URL filter'), 'URL placeholders require the URL filter');
}
$bad = EmailTemplateAndSequenceDraftCompiler::createEmailEditorDraftFromAgentPackage($source);
$bad['base']['workflows'][0]['variables'][] = ['path' => 'cart.recovery_url','type' => 'url','required' => true];
$bad['templates']['hello']['html'] .= '<a href="{{ cart.recovery_url | url }}">Cart</a>';
try {
    EmailTemplateAndSequenceDraftCompiler::compileEmailEditorDraftForDelivery($bad);
    check(false,'incompatible variable');
} catch (RuntimeException $e) {
    check(str_contains($e->getMessage(),'compatible trigger'),'templates cannot use another event scope');
}

/**
 * Mirror of the visual editor's content-block edits on an imported HTML template (htmlcopy / htmllink): the browser
 * sets the text node or href and re-serializes the document, escaping & < > in text and & " in attribute values.
 */
function applyEmailEditorContentBlockEdits(array $template, array $copy, array $links): array
{
    foreach ($copy as $previous => $value) {
        $template['html'] = str_replace('>' . htmlspecialchars($previous, ENT_NOQUOTES) . '<', '>' . htmlspecialchars($value, ENT_NOQUOTES) . '<', $template['html']);
        $template['text'] = str_replace($previous, $value, $template['text']);
    }
    foreach ($links as $previous => $value) {
        $attribute = static fn (string $v): string => strtr($v, ['&' => '&amp;', '"' => '&quot;']);
        $template['html'] = str_replace('href="' . $attribute($previous) . '"', 'href="' . $attribute($value) . '"', $template['html']);
        $template['text'] = str_replace($previous, $value, $template['text']);
    }
    return $template;
}
$roundTrip = $service->loadEmailEditorWorkspace();
$importedDoc = $roundTrip['document'];
$importedDoc['templates']['hello'] = array_merge($importedDoc['templates']['hello'], [
    'mode' => 'html',
    'html' => "<!doctype html>\n<html><head><style>p{margin:0 0 12px}</style></head><body><h1>Spring sale</h1><p>Hi {{ customer.first_name }}, our spring sale starts today.</p><a href=\"https://example.org/spring\">Shop the spring sale</a><p>{{ store.postal_address }}</p><a href=\"{{ unsubscribe_url | url }}\">Unsubscribe</a> <a href=\"{{ preferences_url | url }}\">Preferences</a></body></html>",
    'text' => "Hi {{ customer.first_name }}, our spring sale starts today.\nShop the spring sale: https://example.org/spring",
]);
$roundTrip = $service->saveEmailEditorDraft($roundTrip['version'], $importedDoc);
$edited = $roundTrip['document'];
$edited['templates']['hello'] = applyEmailEditorContentBlockEdits(
    $edited['templates']['hello'],
    ['Shop the spring sale' => 'Shop the summer sale & save'],
    ['https://example.org/spring' => 'https://example.org/summer?utm=email&src=1'],
);
$roundTrip = $service->saveEmailEditorDraft($roundTrip['version'], $edited);
$stored = $service->loadEmailEditorWorkspace()['document']['templates']['hello'];
$rendered = EmailTemplateAndSequenceDraftCompiler::renderEmailTemplateDraftPreview($service->loadEmailEditorWorkspace()['document'], 'hello');
check(str_contains($stored['html'], '>Shop the summer sale &amp; save<') && str_contains($stored['html'], 'href="https://example.org/summer?utm=email&amp;src=1"') && !str_contains($stored['html'], 'example.org/spring"'), 'edited imported content block text and link destination save and reload');
check(str_contains($rendered['html'], 'Shop the summer sale &amp; save') && str_contains($rendered['html'], 'https://example.org/summer?utm=email&amp;src=1') && str_contains($rendered['text'], 'https://example.org/summer?utm=email&src=1'), 'edited content blocks compile into the rendered HTML and plain text');
check(str_contains($rendered['html'], '{{') === false && str_contains($rendered['html'], 'https://example.org/unsubscribe'), 'required opt-out links survive content block edits');
$unsafeEdits = [
    'javascript: link destination' => [[], ['https://example.org/summer?utm=email&src=1' => 'javascript:alert(document.cookie)']],
    'entity-obfuscated javascript: link' => [[], ['https://example.org/summer?utm=email&src=1' => 'jav&#x61;script:alert(1)']],
    'plain http link destination' => [[], ['https://example.org/summer?utm=email&src=1' => 'http://example.org/insecure']],
    'script typed into a content block' => [['Shop the summer sale & save' => '<script>alert(1)</script>'], []],
    'image onerror typed into a content block' => [['Shop the summer sale & save' => '<img src=x onerror=alert(1)>'], []],
];
foreach ($unsafeEdits as $label => [$copy, $links]) {
    $bad = $roundTrip['document'];
    $bad['templates']['hello'] = applyEmailEditorContentBlockEdits($bad['templates']['hello'], $copy, $links);
    check($bad['templates']['hello']['html'] !== $roundTrip['document']['templates']['hello']['html'], 'unsafe edit fixture applies: ' . $label);
    try {
        $service->saveEmailEditorDraft($roundTrip['version'], $bad);
        check(false, 'unsafe content block edit saved: ' . $label);
    } catch (RuntimeException) {
        check(true, 'unsafe content block edit is rejected: ' . $label);
    }
}
$bad = $roundTrip['document'];
$bad['templates']['hello']['html'] = str_replace('<a href="https://example.org/summer', '<a onclick="alert(1)" href="https://example.org/summer', $bad['templates']['hello']['html']);
try {
    $service->saveEmailEditorDraft($roundTrip['version'], $bad);
    check(false, 'event handler saved');
} catch (RuntimeException) {
    check(true, 'event handler attributes added in advanced HTML are rejected');
}
check($service->loadEmailEditorWorkspace()['document']['templates']['hello']['html'] === $stored['html'], 'rejected edits leave the last safe saved draft unchanged');
