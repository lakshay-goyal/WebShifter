<?php

declare(strict_types=1);
// Transactional agent-package import/compile parity with Shopify, editor repository telemetry and Setup sender
// values at activation. WordPress boundary doubles only; no database, mail or network.
// Run: php modules/email-automation/tests/email-transactional-import-and-telemetry-tests.php

require __DIR__ . '/email-sequence-runtime-regression-tests.php';

use Agency\Modules\EmailAutomation\EmailMarketingWorkspaceRepository;
use Agency\Modules\EmailAutomation\EmailTemplateAndSequenceDraftCompiler;
use Agency\Modules\EmailAutomation\EmailWorkflowPackageValidator;

$GLOBALS['agentEvents'] = [];
function agency_record_agent_event(array $event): bool
{
    $GLOBALS['agentEvents'][] = $event;
    return true;
}

echo "--- transactional import and telemetry ---\n";
$fixture = json_decode((string)file_get_contents(__DIR__ . '/../../../contracts/agency/email/fixtures/northwind-b1-runtime.bundle.json'), true);
$byId = static fn (array $workflows): array => array_column($workflows, null, 'workflow_id');

$draft = EmailTemplateAndSequenceDraftCompiler::createEmailEditorDraftFromAgentPackage($fixture);
check(array_column($draft['flows'], 'id') === ['wf_abandoned_checkout', 'wf_welcome_series'], 'import edits only commercial workflows');
check(isset($byId($draft['base']['workflows'])['wf_order_confirmation']), 'transactional workflow stays in base');
check(isset($draft['templates']['em_order_confirmation_1']), 'transactional template is kept');

$bundle = EmailTemplateAndSequenceDraftCompiler::compileEmailEditorDraftForDelivery($draft);
$compiled = $byId($bundle['workflows']);
check(isset($compiled['wf_order_confirmation']), 'compile appends the transactional workflow');
check($compiled['wf_order_confirmation'] === $byId($fixture['workflows'])['wf_order_confirmation'], 'transactional workflow is carried through unchanged');
check(($bundle['meta'] ?? null) === $fixture['meta'], 'compile preserves base meta');
check(EmailWorkflowPackageValidator::validateEmailAutomationRuntimePackage($bundle)['workflows'] === $bundle['workflows'], 'runtime validator accepts the compiled bundle');

// Transactional-only package: imports and compiles with no editable flows (WordPress choice, see compiler).
$only = $fixture;
$only['workflows'] = [$byId($fixture['workflows'])['wf_order_confirmation']];
$only['emails'] = ['em_order_confirmation_1' => $fixture['emails']['em_order_confirmation_1']];
unset($only['meta']['package_revision']);
$onlyDraft = EmailTemplateAndSequenceDraftCompiler::createEmailEditorDraftFromAgentPackage($only);
check($onlyDraft['flows'] === [], 'transactional-only package imports with no marketing flows');
$onlyBundle = EmailTemplateAndSequenceDraftCompiler::compileEmailEditorDraftForDelivery($onlyDraft);
check(array_column($onlyBundle['workflows'], 'workflow_id') === ['wf_order_confirmation'], 'transactional-only draft compiles');
try {
    EmailTemplateAndSequenceDraftCompiler::compileEmailEditorDraftForDelivery(EmailTemplateAndSequenceDraftCompiler::empty());
    check(false, 'empty draft is rejected');
} catch (\RuntimeException $e) {
    check($e->getMessage() === 'Invalid email draft', 'a draft with no flows and no transactional base is still rejected');
}

$valid = EmailTemplateAndSequenceDraftCompiler::validateEditableEmailTemplate(['mode' => 'html', 'subject' => 'Hi', 'html' => '<p>Hi</p>', 'text' => 'Hi {{ store.name }}']);
check($valid['subject'] === 'Hi' && str_contains($valid['text'], 'unsubscribe_url'), 'validateEditableEmailTemplate compiles a template');
try {
    EmailTemplateAndSequenceDraftCompiler::validateEditableEmailTemplate(['mode' => 'html', 'subject' => 'Hi', 'html' => '<script>x</script>', 'text' => 'Hi']);
    check(false, 'unsafe template rejected');
} catch (\RuntimeException) {
    check(true, 'validateEditableEmailTemplate rejects unsafe HTML');
}

// Repository: package_imported / package_published telemetry, enabled + Setup sender values at activation.
unset($options[EmailMarketingWorkspaceRepository::KEY]);
$GLOBALS['agentEvents'] = [];
$repository = new EmailMarketingWorkspaceRepository();
$state = $repository->importAgentPackageIntoEmailDraft(0, $fixture, false);
$imported = $GLOBALS['agentEvents'][0] ?? [];
check(($imported['agent'] ?? '') === 'email' && ($imported['type'] ?? '') === 'package_imported', 'import records package_imported');
check($imported['package_rev'] === $fixture['meta']['package_revision'] && $imported['attrs'] === ['runtime_profile' => 'email/2', 'agent_version' => '1.0.0'], 'package_imported carries the bundle revision and agent attrs');
try {
    $repository->importAgentPackageIntoEmailDraft($state['version'], $only, false);
    check(false, 'replace confirmation');
} catch (\RuntimeException $e) {
    check(str_contains($e->getMessage(), 'Confirm replacement'), 'import into a non-empty draft needs confirmation');
}
$state = $repository->importAgentPackageIntoEmailDraft($state['version'], $only, true);
check($GLOBALS['agentEvents'][1]['package_rev'] === 'sha256:' . hash('sha256', (string)json_encode($only)), 'package_rev falls back to the bundle JSON hash');

$state = $repository->importAgentPackageIntoEmailDraft($state['version'], $fixture, true);
$state = $repository->publishSavedWorkflowDraft($state['version']);
$published = end($GLOBALS['agentEvents']);
check($published['type'] === 'package_published' && $published['package_rev'] === $state['publishedRevision'] && $published['attrs'] === ['workflows' => 3], 'publish records package_published with the revision id and workflow count');

$settings['enabled'] = false;
try {
    $repository->setWorkflowSendingEnabled(true, $state['version']);
    check(false, 'disabled module');
} catch (\RuntimeException $e) {
    check(str_contains($e->getMessage(), 'Enable the email-automation module'), 'activation reads enabled through email_automation_setting');
}
$settings['enabled'] = true;
try {
    $repository->setWorkflowSendingEnabled(true, $state['version']);
    check(false, 'incomplete sender');
} catch (\RuntimeException $e) {
    check(str_contains($e->getMessage(), 'Complete sender'), 'activation still requires complete sender values');
}
$settings += ['store_name' => 'Northwind', 'store_url' => 'https://northwind.example.test', 'from_name' => 'Northwind', 'from_address' => 'hello@northwind.example.test', 'reply_to' => 'help@northwind.example.test', 'preferences_url' => 'https://northwind.example.test/preferences'];
$state = $repository->setWorkflowSendingEnabled(true, $state['version']);
check($state['active'] === true, 'client Setup sender values satisfy activation without package delivery values');
echo "email transactional import and telemetry tests complete\n";
