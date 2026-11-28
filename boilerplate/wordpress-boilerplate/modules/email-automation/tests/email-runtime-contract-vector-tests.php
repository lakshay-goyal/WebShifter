<?php

declare(strict_types=1);
// Contract parity: the PHP renderer, link tagger and validator against the vendored agents/contracts copies.
// Standalone: needs no WordPress functions. Run: php modules/email-automation/tests/email-runtime-contract-vector-tests.php

namespace {
    if (!defined('ABSPATH')) {
        define('ABSPATH', '/not-the-private-package/public/');
    }
    require_once __DIR__ . '/../src/email-workflow-package-validation.php';
    use Agency\Modules\EmailAutomation\EmailRuntimeTemplateRenderer;
    use Agency\Modules\EmailAutomation\EmailRuntimeRenderException;
    use Agency\Modules\EmailAutomation\EmailWorkflowPackageValidator;

    $contracts = dirname(__DIR__, 3) . '/contracts/agency/email';
    $vectors = json_decode((string) file_get_contents("$contracts/render-vectors.json"), true, 64, JSON_THROW_ON_ERROR);
    $profile = json_decode((string) file_get_contents("$contracts/runtime-profile.v2.json"), true, 64, JSON_THROW_ON_ERROR);
    $passed = 0;
    $failed = [];
    $assert = static function (bool $ok, string $label) use (&$passed, &$failed): void {
        if ($ok) {
            $passed++;
        } else {
            $failed[] = $label;
        }
    };
    foreach ($vectors['cases'] as $case) {
        try {
            $out = EmailRuntimeTemplateRenderer::render($case['template'], $case['values'], $case['html']);
            $assert(array_key_exists('expected', $case) && $out === $case['expected'], "render {$case['id']}: got " . json_encode($out, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        } catch (EmailRuntimeRenderException $e) {
            $assert(isset($case['error']) && str_starts_with($e->getMessage(), $case['error'] . ':'), "render {$case['id']}: threw " . $e->getMessage());
        }
    }
    foreach ($vectors['link_cases'] as $case) {
        $out = EmailRuntimeTemplateRenderer::tagStoreLinks($case['body'], $case['store_url'], $case['workflow_id'], $case['step_id'], $case['message_id'], $case['html']);
        $assert($out === $case['expected'], "link {$case['id']}: got $out");
    }
    // Allow-lists equal the profile.
    $assert(EmailWorkflowPackageValidator::TRIGGERS === array_keys($profile['triggers']), 'trigger allow-list equals profile');
    foreach ($profile['triggers'] as $event => $t) {
        $mine = EmailWorkflowPackageValidator::TRIGGER_RULES[$event] ?? null;
        $assert($mine !== null && $mine['scope'] === $t['scope'] && $mine['legal_classes'] === $t['legal_classes'] && $mine['reentry_scopes'] === $t['reentry_scopes']
            && $mine['entry_filter'] === ($t['entry_filter'] !== null) && $mine['order_exit'] === $t['order_exit'] && $mine['line_items'] === $t['line_items']
            && ($mine['derivation_field'] ?? null) === (is_array($t['derivation']) ? ($t['derivation']['field'] ?? null) : null)
            && $mine['derivation_object'] === is_array($t['derivation']), "trigger rules for $event equal profile");
    }
    $assert(EmailWorkflowPackageValidator::SUPPRESSION_STATES === $profile['suppression']['states'], 'suppression states equal profile');
    $assert(EmailWorkflowPackageValidator::STEP_TYPES === $profile['steps']['types'], 'step types equal profile');
    $assert(EmailWorkflowPackageValidator::COMMERCIAL_FOOTER === $profile['commercial_footer'], 'commercial footer equals profile');
    $assert(EmailWorkflowPackageValidator::RUNTIME_PROFILES === $profile['bundle']['meta']['fields']['runtime_profile']['enum'], 'runtime profiles equal profile');
    $assert(EmailWorkflowPackageValidator::DERIVATION_DESCRIPTIVE_KEYS === $profile['derivation_object']['descriptive_keys'], 'derivation descriptive keys equal profile');
    $assert(EmailRuntimeTemplateRenderer::LOOP_ITEM_FIELDS === $profile['templates']['loop']['item_fields'], 'loop item fields equal profile');
    $assert(EmailRuntimeTemplateRenderer::LOOP_ITEM_GUARANTEED === $profile['templates']['loop']['item_guaranteed'], 'guaranteed loop item fields equal profile');
    $assert(EmailRuntimeTemplateRenderer::LOOP_SOURCES === $profile['templates']['loop']['sources'], 'loop sources equal profile');
    $assert(EmailRuntimeTemplateRenderer::LOOP_LIMIT_MAX === $profile['templates']['loop']['limit_max'], 'loop limit equals profile');
    $assert(EmailRuntimeTemplateRenderer::MONEY_SYMBOLS === $profile['templates']['money_symbols'], 'money symbols equal profile');
    $assert(EmailRuntimeTemplateRenderer::ZERO_DECIMAL === $profile['templates']['money_zero_decimal_currencies'], 'zero-decimal currencies equal profile');
    $assert(EmailRuntimeTemplateRenderer::HTML_ESCAPE === $profile['templates']['html_escape'], 'HTML escape map equals profile');
    $assert(EmailWorkflowPackageValidator::LIMITS['workflows'] === $profile['limits']['workflows'] && EmailWorkflowPackageValidator::LIMITS['steps_per_workflow'] === $profile['limits']['steps_per_workflow'] && EmailWorkflowPackageValidator::LIMITS['emails'] === $profile['limits']['emails'] && EmailWorkflowPackageValidator::LIMITS['template_max_chars'] === $profile['limits']['template_max_chars'], 'limits equal profile');
    // Fixture import: every bundle the agent exported must validate.
    $fixtures = glob("$contracts/fixtures/*.bundle.json") ?: [];
    if (!$fixtures) {
        echo "SKIP: no fixtures in contracts/agency/email/fixtures\n";
    }
    foreach ($fixtures as $file) {
        try {
            $fixture = json_decode((string) file_get_contents($file), true, 128, JSON_THROW_ON_ERROR);
            EmailWorkflowPackageValidator::validateEmailAutomationRuntimePackage($fixture);
            unset($fixture['meta']);
            EmailWorkflowPackageValidator::validateEmailAutomationRuntimePackage($fixture);
            $assert(true, 'fixture ' . basename($file) . ' (with and without meta)');
        } catch (\Throwable $e) {
            $assert(false, 'fixture ' . basename($file) . ': ' . $e->getMessage());
        }
    }
    foreach ($failed as $label) {
        echo "FAIL: $label\n";
    }
    echo "contract vectors: $passed passed, " . count($failed) . " failed\n";
    if ($failed) {
        exit(1);
    }
}
