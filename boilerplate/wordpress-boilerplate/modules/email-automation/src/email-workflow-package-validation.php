<?php

declare(strict_types=1);

namespace Agency\Modules\EmailAutomation;

require_once __DIR__ . '/email-runtime-template-renderer.php';

/** Runtime profile email/2 (contracts/agency/email/runtime-profile.v2.json); intentionally smaller than emailkit's authoring schema. */
/** Validate the supported static email package and safely render customer template values. */
final class EmailWorkflowPackageValidator
{

    public static function parseEmailSequenceDelayInSeconds(string $duration): int
    {
        if (!preg_match('/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/', $duration, $m)) {
            return 0;
        }
        $seconds = (int) ($m[1] ?? 0) * 86400 + (int) ($m[2] ?? 0) * 3600 + (int) ($m[3] ?? 0) * 60 + (int) ($m[4] ?? 0);
        return $seconds >= 1 && $seconds <= 2592000 ? $seconds : 0;
    }


    /** Render with runtime values (email/2 language); values may include <scope>.line_items lists. */
    public static function renderEmailTemplateWithCustomerValues(string $input, array $values, bool $html): string
    {
        return EmailRuntimeTemplateRenderer::render($input, $values, $html);
    }


    public static function loadEmailAutomationPackageFromDirectory(string $root): array
    {
        $root = realpath($root) ?: throw new \RuntimeException("Package directory is missing");
        $workflows = [];
        $emails = [];
        $files = glob($root . '/workflows/*.workflow.json') ?: [];
        if (count($files) > 30) {
            throw new \RuntimeException('Too many workflows');
        }
        foreach ($files as $file) {
            $real = realpath($file);
            if (!$real || !str_starts_with($real, $root . DIRECTORY_SEPARATOR) || filesize($real) > 500000) {
                throw new \RuntimeException('Escaped or oversized workflow');
            }
            $workflow = json_decode((string) file_get_contents($file), true, 64, JSON_THROW_ON_ERROR);
            $workflows[] = $workflow;
            foreach ($workflow['steps'] ?? [] as $step) {
                if (($step['type'] ?? '') !== 'send_email') {
                    continue;
                }
                $id = $step['email_id'] ?? '';
                if (!is_string($id) || !preg_match('/^[a-zA-Z0-9_-]{1,100}$/', $id)) {
                    throw new \RuntimeException('Invalid email ID');
                }
                foreach (["content/$id.en.content.json", "templates/$id/en/email.html", "templates/$id/en/email.txt"] as $relative) {
                    $path = realpath("$root/$relative");
                    if (!$path || !str_starts_with($path, $root . DIRECTORY_SEPARATOR) || filesize($path) > 500000) {
                        throw new \RuntimeException('Missing, escaped or oversized package file');
                    }
                }
                $content = json_decode((string) file_get_contents("$root/content/$id.en.content.json"), true, 64, JSON_THROW_ON_ERROR);
                $emails[$id] = ['subject' => $content['subject'] ?? '', 'html' => (string) file_get_contents("$root/templates/$id/en/email.html"), 'text' => (string) file_get_contents("$root/templates/$id/en/email.txt")];
            }
        }
        return self::validateEmailAutomationRuntimePackage(['schema' => 'agency-email-bundle/v1', 'workflows' => $workflows, 'emails' => $emails]);
    }


    public const BUNDLE_SCHEMA = 'agency-email-bundle/v1';
    public const RUNTIME_PROFILES = ['email/1', 'email/2'];
    public const LIMITS = ['workflows' => 30, 'steps_per_workflow' => 30, 'emails' => 100, 'template_max_chars' => 500000];
    public const STEP_TYPES = ['wait', 'send_email', 'exit'];
    public const SUPPRESSION_STATES = ['unsubscribed', 'bounced', 'complained'];
    public const COMMERCIAL_FOOTER = ['unsubscribe_url', 'preferences_url', 'store.postal_address'];
    public const DERIVATION_DESCRIPTIVE_KEYS = ['from', 'absent', 'window', 'description'];
    private const BOTH = ['commercial', 'transactional'];
    private const C = ['commercial'];
    private const SC = ['subject', 'customer'];
    private const S = ['subject'];
    /** Per-trigger rules mirrored from the profile's `triggers` map; a contract test compares them. */
    public const TRIGGER_RULES = [
        'customer.login' => ['scope' => 'customer', 'legal_classes' => self::BOTH, 'reentry_scopes' => self::SC, 'entry_filter' => false, 'order_exit' => false, 'line_items' => false, 'derivation_object' => false],
        'customer.created' => ['scope' => 'customer', 'legal_classes' => self::BOTH, 'reentry_scopes' => self::SC, 'entry_filter' => false, 'order_exit' => false, 'line_items' => false, 'derivation_object' => false],
        'customer.subscribed' => ['scope' => 'customer', 'legal_classes' => self::BOTH, 'reentry_scopes' => self::SC, 'entry_filter' => false, 'order_exit' => false, 'line_items' => false, 'derivation_object' => false],
        'cart.abandoned' => ['scope' => 'cart', 'legal_classes' => self::C, 'reentry_scopes' => self::S, 'entry_filter' => true, 'order_exit' => true, 'line_items' => true, 'derivation_object' => false],
        'checkout.abandoned' => ['scope' => 'checkout', 'legal_classes' => self::C, 'reentry_scopes' => self::S, 'entry_filter' => true, 'order_exit' => true, 'line_items' => true, 'derivation_object' => false],
        'order.placed' => ['scope' => 'order', 'legal_classes' => self::BOTH, 'reentry_scopes' => self::S, 'entry_filter' => false, 'order_exit' => false, 'line_items' => true, 'derivation_object' => false],
        'fulfillment.shipped' => ['scope' => 'fulfillment', 'legal_classes' => self::BOTH, 'reentry_scopes' => self::S, 'entry_filter' => false, 'order_exit' => false, 'line_items' => false, 'derivation_object' => false],
        'customer.inactive' => ['scope' => 'customer', 'legal_classes' => self::C, 'reentry_scopes' => self::SC, 'entry_filter' => false, 'order_exit' => true, 'line_items' => false, 'derivation_object' => true, 'derivation_field' => 'inactive_days', 'derivation_min' => 30, 'derivation_max' => 365],
        'customer.unengaged' => ['scope' => 'customer', 'legal_classes' => self::C, 'reentry_scopes' => self::SC, 'entry_filter' => false, 'order_exit' => false, 'line_items' => false, 'derivation_object' => true, 'derivation_field' => 'unengaged_days', 'derivation_min' => 30, 'derivation_max' => 365],
        'customer.birthday' => ['scope' => 'customer', 'legal_classes' => self::C, 'reentry_scopes' => self::SC, 'entry_filter' => false, 'order_exit' => false, 'line_items' => false, 'derivation_object' => true],
        'inventory.back_in_stock' => ['scope' => 'inventory', 'legal_classes' => self::C, 'reentry_scopes' => self::S, 'entry_filter' => false, 'order_exit' => true, 'line_items' => false, 'derivation_object' => false],
        'product.viewed' => ['scope' => 'product', 'legal_classes' => self::C, 'reentry_scopes' => self::S, 'entry_filter' => false, 'order_exit' => true, 'line_items' => false, 'derivation_object' => false],
    ];
    public const TRIGGERS = ['customer.login', 'customer.created', 'customer.subscribed', 'cart.abandoned', 'checkout.abandoned', 'order.placed', 'fulfillment.shipped', 'customer.inactive', 'customer.unengaged', 'customer.birthday', 'inventory.back_in_stock', 'product.viewed'];
    private const ORDER_EXIT = ['event_occurred' => ['event' => 'order.placed', 'since' => 'trigger_time', 'match' => ['customer.id' => '$customer.id']]];

    public static function triggerScope(string $event): string
    {
        return self::TRIGGER_RULES[$event]['scope'] ?? explode('.', $event)[0];
    }

    private static function validateBundleMeta(mixed $meta): void
    {
        if ($meta === null) {
            return;
        }
        $isString = static fn ($v, int $max) => is_string($v) && $v !== '' && strlen($v) <= $max;
        if (!is_array($meta) || ($meta && array_is_list($meta))
            || (isset($meta['tenant']) && !$isString($meta['tenant'], 200))
            || (isset($meta['package_revision']) && (!is_string($meta['package_revision']) || !preg_match('/^sha256:[0-9a-f]{64}$/D', $meta['package_revision'])))
            || (isset($meta['agent']) && (!is_array($meta['agent']) || (isset($meta['agent']['name']) && !$isString($meta['agent']['name'], 100)) || (isset($meta['agent']['version']) && !$isString($meta['agent']['version'], 50))))
            || (isset($meta['generated_at']) && (!is_string($meta['generated_at']) || !preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/D', $meta['generated_at'])))
            || (isset($meta['runtime_profile']) && !in_array($meta['runtime_profile'], self::RUNTIME_PROFILES, true))) {
            throw new \RuntimeException('Invalid bundle meta');
        }
    }

    private static function validateTriggerDerivation(array $w, array $rule): void
    {
        $derivation = $w['trigger']['derivation'] ?? null;
        if (!$rule['derivation_object']) {
            if ($derivation) {
                throw new \RuntimeException('Trigger derivation is unsupported for ' . $w['trigger']['event']);
            }
            return;
        }
        $field = $rule['derivation_field'] ?? null;
        if ($derivation !== null && (!is_array($derivation) || ($derivation && array_is_list($derivation)))) {
            throw new \RuntimeException('Invalid trigger derivation');
        }
        foreach (array_keys($derivation ?? []) as $key) {
            if ($key !== $field && !in_array($key, self::DERIVATION_DESCRIPTIVE_KEYS, true)) {
                throw new \RuntimeException('Unsupported derivation key: ' . $key);
            }
        }
        if ($field !== null) {
            $days = $derivation[$field] ?? null;
            if (!is_int($days) || $days < $rule['derivation_min'] || $days > $rule['derivation_max']) {
                throw new \RuntimeException("trigger.derivation.$field must be an integer from {$rule['derivation_min']} to {$rule['derivation_max']}");
            }
        }
    }

    public static function validateEmailAutomationRuntimePackage(array $bundle): array
    {
        if (($bundle['schema'] ?? '') !== self::BUNDLE_SCHEMA || empty($bundle['workflows']) || !is_array($bundle['workflows']) || !array_is_list($bundle['workflows']) || count($bundle['workflows']) > self::LIMITS['workflows'] || !is_array($bundle['emails'] ?? null) || count($bundle['emails']) > self::LIMITS['emails']) {
            throw new \RuntimeException('Invalid email bundle');
        }
        self::validateBundleMeta($bundle['meta'] ?? null);
        $seenWorkflows = [];
        foreach ($bundle['workflows'] as $w) {
            $id = is_array($w) ? ($w['workflow_id'] ?? '') : '';
            $event = is_array($w) ? ($w['trigger']['event'] ?? '') : '';
            $rule = is_string($event) ? (self::TRIGGER_RULES[$event] ?? null) : null;
            if (!is_array($w) || !is_string($id) || !preg_match('/^[a-zA-Z0-9_-]{1,100}$/D', $id) || isset($seenWorkflows[$id]) || ($w['schema'] ?? '') !== 'urn:emailkit:workflow' || ($w['schema_version'] ?? '') !== '1-0-0' || ($w['status'] ?? '') !== 'validated'
                || !$rule || !in_array($w['legal_class'] ?? '', self::BOTH, true) || empty($w['steps']) || !is_array($w['steps']) || count($w['steps']) > self::LIMITS['steps_per_workflow']) {
                throw new \RuntimeException('Unsupported workflow: ' . (is_string($id) ? $id : ''));
            }
            if (isset($w['enabled']) && !is_bool($w['enabled'])) {
                throw new \RuntimeException('Invalid workflow enabled flag');
            }
            $seenWorkflows[$id] = true;
            if (isset($w['priority'])) {
                throw new \RuntimeException('Priority is unsupported');
            }
            foreach ([$w['trigger']['offset'] ?? null, $w['trigger']['at_local_time'] ?? null, $w['mutually_exclusive_with'] ?? null, $w['entry']['reentry']['min_interval'] ?? null, $w['audience']['segment'] ?? null, $w['send_window'] ?? null, $w['frequency']['min_gap_between_marketing_emails'] ?? null] as $unsupported) {
                if ($unsupported) {
                    throw new \RuntimeException('Unsupported workflow semantics: ' . $id);
                }
            }
            if (isset($w['frequency']) && (!is_array($w['frequency']) || (isset($w['frequency']['respect_global_cap']) && !is_bool($w['frequency']['respect_global_cap'])))) {
                throw new \RuntimeException('Invalid frequency');
            }
            if (!in_array($w['legal_class'], $rule['legal_classes'], true)) {
                throw new \RuntimeException($event . ' workflows must be ' . implode(' or ', $rule['legal_classes']));
            }
            self::validateTriggerDerivation($w, $rule);
            $scope = $rule['scope'];
            if (!empty($w['max_duration']) && !self::parseEmailSequenceDelayInSeconds((string) $w['max_duration'])) {
                throw new \RuntimeException('Unsupported maximum duration');
            }
            if (!empty($w['entry']['filter']) && (!$rule['entry_filter'] || $w['entry']['filter'] != ['all' => [['fact' => $scope . '.line_items_count', 'op' => 'gt', 'value' => 0]]])) {
                throw new \RuntimeException('Unsupported entry filter');
            }
            foreach ($w['exit_conditions'] ?? [] as $exit) {
                if (!$rule['order_exit'] || !is_array($exit) || ($exit['when'] ?? []) != self::ORDER_EXIT) {
                    throw new \RuntimeException('Unsupported exit condition');
                }
            }
            $handling = $w['error_handling'] ?? null;
            if ($handling && (($handling['missing_required_variable'] ?? '') !== 'skip_send_and_exit' || ($handling['send_failure']['retry']['max_attempts'] ?? 0) !== 3 || ($handling['send_failure']['retry']['backoff'] ?? '') !== 'exponential' || ($handling['send_failure']['retry']['initial'] ?? '') !== 'PT1M' || ($handling['send_failure']['then'] ?? '') !== 'exit' || !empty($handling['late_wake']) && (($handling['late_wake']['max_lateness'] ?? '') !== 'PT6H' || ($handling['late_wake']['then'] ?? '') !== 'exit') || ($handling['idempotency_key'] ?? '') !== '{workflow_id}:{step_id}:{' . $scope . '.id}')) {
                throw new \RuntimeException('Unsupported error handling');
            }
            $reentryScope = $w['entry']['reentry']['scope'] ?? 'subject';
            if (!in_array($reentryScope, $rule['reentry_scopes'], true)) {
                throw new \RuntimeException('Unsupported reentry scope');
            }
            if (isset($w['entry']['dedupe_key']) && $w['entry']['dedupe_key'] !== "$scope.id") {
                throw new \RuntimeException('Unsupported dedupe key');
            }
            if (isset($w['entry']['reentry']['policy']) && $w['entry']['reentry']['policy'] !== 'once_per_subject') {
                throw new \RuntimeException('Unsupported reentry');
            }
            $hasConsent = false;
            if (isset($w['guard']) && (!is_array($w['guard']) || array_diff(array_keys($w['guard']), ['all']) || !is_array($w['guard']['all'] ?? null))) {
                throw new \RuntimeException('Unsupported guard');
            }
            foreach ($w['guard']['all'] ?? [] as $guard) {
                if (!is_array($guard) || ($guard['op'] ?? '') !== 'eq' || !(($guard['fact'] ?? '') === 'consent.marketing_email' && ($guard['value'] ?? null) === true || ($guard['fact'] ?? '') === 'recipient.suppressed' && ($guard['value'] ?? null) === false)) {
                    throw new \RuntimeException('Unsupported guard');
                }
                if ($guard['fact'] === 'consent.marketing_email') {
                    $hasConsent = true;
                }
            }
            if ($w['legal_class'] === 'transactional' && ($hasConsent || in_array('unsubscribed', $w['suppression']['states'] ?? [], true))) {
                throw new \RuntimeException('Transactional consent semantics are unsupported');
            }
            if ($w['legal_class'] === 'commercial' && !$hasConsent) {
                throw new \RuntimeException('Missing consent guard');
            }
            if (isset($w['suppression']['states']) && (!is_array($w['suppression']['states']) || array_diff($w['suppression']['states'], self::SUPPRESSION_STATES))) {
                throw new \RuntimeException('Unsupported suppression');
            }
            $declared = [];
            foreach ($w['variables'] ?? [] as $v) {
                if (!is_array($v) || !is_string($v['path'] ?? null) || !preg_match('/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*$/D', $v['path']) || array_intersect(explode('.', $v['path']), ['constructor', 'prototype', '__proto__']) || isset($declared[$v['path']]) || (isset($v['fallback']) && !is_string($v['fallback']))) {
                    throw new \RuntimeException('Unsupported variable');
                }
                if (($v['type'] ?? '') === 'array' && (!$rule['line_items'] || $v['path'] !== "$scope.line_items")) {
                    throw new \RuntimeException('Only the trigger scope line_items may be an array variable');
                }
                $declared[$v['path']] = $v['type'] ?? 'string';
            }
            $steps = [];
            foreach ($w['steps'] as $s) {
                if (!is_array($s) || !is_string($s['id'] ?? null) || !preg_match('/^[a-zA-Z0-9_-]{1,100}$/D', $s['id']) || isset($steps[$s['id']]) || !in_array($s['type'] ?? '', self::STEP_TYPES, true)) {
                    throw new \RuntimeException('Invalid step');
                }
                if ($s['type'] === 'wait' && ((!empty($s['calendar']) && $s['calendar'] !== 'elapsed') || !self::parseEmailSequenceDelayInSeconds((string) ($s['duration'] ?? '')))) {
                    throw new \RuntimeException('Invalid wait');
                }
                $steps[$s['id']] = $s;
                if ($s['type'] !== 'send_email') {
                    continue;
                }
                $emailId = $s['email_id'] ?? '';
                $email = is_string($emailId) && preg_match('/^[a-zA-Z0-9_-]{1,100}$/D', $emailId) ? ($bundle['emails'][$emailId] ?? null) : null;
                if (!is_array($email) || !is_string($email['subject'] ?? null) || $email['subject'] === '' || preg_match('/[\r\n]/', $email['subject'])) {
                    throw new \RuntimeException('Invalid template');
                }
                $htmlPaths = [];
                foreach (['subject', 'html', 'text'] as $part) {
                    $template = $email[$part] ?? '';
                    if (!is_string($template) || $template === '' || strlen($template) > self::LIMITS['template_max_chars']) {
                        throw new \RuntimeException('Invalid template');
                    }
                    try {
                        $analysis = EmailRuntimeTemplateRenderer::analyzeTemplate($template);
                    } catch (EmailRuntimeRenderException $e) {
                        throw new \RuntimeException('Unsupported template syntax: ' . $e->getMessage());
                    }
                    if ($part === 'subject' && $analysis['loops']) {
                        throw new \RuntimeException('Loops are not allowed in subjects');
                    }
                    foreach ($analysis['paths'] as $variable) {
                        if (!isset($declared[$variable])) {
                            throw new \RuntimeException('Undeclared variable ' . $variable);
                        }
                        if ($declared[$variable] === 'array') {
                            throw new \RuntimeException('Array variables can only be looped over');
                        }
                    }
                    foreach ($analysis['loops'] as $source) {
                        if (($declared[$source] ?? '') !== 'array') {
                            throw new \RuntimeException('Loop source must be a declared array variable: ' . $source);
                        }
                    }
                    if ($part === 'html') {
                        $htmlPaths = $analysis['paths'];
                    }
                }
                if ($w['legal_class'] === 'commercial') {
                    foreach (self::COMMERCIAL_FOOTER as $required) {
                        if (!isset($declared[$required]) || !in_array($required, $htmlPaths, true)) {
                            throw new \RuntimeException('Missing commercial footer');
                        }
                    }
                }
            }
            foreach ($steps as $s) {
                if (($s['type'] !== 'exit' && !isset($steps[$s['next'] ?? ''])) || ($s['type'] === 'exit' && !empty($s['next']))) {
                    throw new \RuntimeException('Invalid graph');
                }
            }
            $visited = [];
            $current = $w['start_at'] ?? '';
            while (is_string($current) && isset($steps[$current])) {
                if (isset($visited[$current])) {
                    throw new \RuntimeException('Workflow cycle');
                }
                $visited[$current] = true;
                $current = $steps[$current]['type'] === 'exit' ? '' : $steps[$current]['next'];
            }
            if (count($visited) !== count($steps)) {
                throw new \RuntimeException('Unreachable steps');
            }
        }
        return $bundle;
    }
}
