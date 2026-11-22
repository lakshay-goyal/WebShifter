<?php

declare(strict_types=1);

namespace Agency\Modules\EmailAutomation;

/** The bounded runtime profile is intentionally smaller than emailkit's authoring schema. */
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


    public static function renderEmailTemplateWithCustomerValues(string $input, array $values, bool $html): string
    {
        $out = preg_replace_callback('/{{\s*([a-zA-Z_][a-zA-Z0-9_.]*)(?:\s*\|\s*(?:default:\s*"([^"]*)"|(url)))?\s*}}/', static function (array $m) use ($values, $html): string {
            $value = (string) ($values[$m[1]] ?? '');
            if ($value === '') {
                $value = $m[2] ?? '';
            }
            if ($value === '' && !preg_match('/\|\s*default:/', $m[0])) {
                throw new \RuntimeException('Missing template variable: ' . $m[1]);
            }
            if (!empty($m[3]) && $value !== '' && !preg_match('~^https://~i', $value)) {
                throw new \RuntimeException('Unsafe template URL');
            }
            return $html ? htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') : $value;
        }, $input);
        if (str_contains((string) $out, '{{') || str_contains((string) $out, '{%')) {
            throw new \RuntimeException('Unsupported template syntax');
        }
        return (string) $out;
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


    public static function validateEmailAutomationRuntimePackage(array $bundle): array
    {
        if (($bundle['schema'] ?? '') !== 'agency-email-bundle/v1' || empty($bundle['workflows']) || !is_array($bundle['workflows']) || count($bundle['workflows']) > 30 || !is_array($bundle['emails'] ?? null) || count($bundle['emails']) > 100) {
            throw new \RuntimeException('Invalid email bundle');
        }
        $seenWorkflows = [];
        foreach ($bundle['workflows'] as $w) {
            $id = $w['workflow_id'] ?? '';
            if (!is_string($id) || !preg_match('/^[a-zA-Z0-9_-]{1,100}$/', $id) || isset($seenWorkflows[$id]) || ($w['schema'] ?? '') !== 'urn:emailkit:workflow' || ($w['schema_version'] ?? '') !== '1-0-0' || ($w['status'] ?? '') !== 'validated'
                || !in_array($w['trigger']['event'] ?? '', ['customer.login', 'customer.created', 'customer.subscribed', 'cart.abandoned', 'checkout.abandoned', 'order.placed'], true)
                || !in_array($w['legal_class'] ?? '', ['commercial', 'transactional'], true) || empty($w['steps']) || !is_array($w['steps']) || count($w['steps']) > 30) {
                throw new \RuntimeException('Unsupported workflow: ' . (string) $id);
            }
            if (isset($w['enabled']) && !is_bool($w['enabled'])) {
                throw new \RuntimeException('Invalid workflow enabled flag');
            }
            $seenWorkflows[$id] = true;
            if (isset($w['priority'])) {
                throw new \RuntimeException('Priority is unsupported');
            }
            foreach ([$w['trigger']['derivation'] ?? null, $w['trigger']['offset'] ?? null, $w['trigger']['at_local_time'] ?? null, $w['mutually_exclusive_with'] ?? null, $w['entry']['reentry']['min_interval'] ?? null, $w['audience']['segment'] ?? null, $w['send_window'] ?? null, $w['frequency']['respect_global_cap'] ?? null, $w['frequency']['min_gap_between_marketing_emails'] ?? null] as $unsupported) {
                if ($unsupported) {
                    throw new \RuntimeException('Unsupported workflow semantics: ' . $id);
                }
            }
            if (in_array($w['trigger']['event'], ['cart.abandoned', 'checkout.abandoned'], true) && $w['legal_class'] !== 'commercial') {
                throw new \RuntimeException('Recovery must be commercial');
            }
            $scope = explode('.', $w['trigger']['event'])[0];
            if (!empty($w['max_duration']) && !self::parseEmailSequenceDelayInSeconds($w['max_duration'])) {
                throw new \RuntimeException('Unsupported maximum duration');
            }
            if (!empty($w['entry']['filter']) && (!in_array($w['trigger']['event'], ['cart.abandoned', 'checkout.abandoned'], true) || $w['entry']['filter'] != ['all' => [['fact' => $scope . '.line_items_count', 'op' => 'gt', 'value' => 0]]])) {
                throw new \RuntimeException('Unsupported entry filter');
            }
            foreach ($w['exit_conditions'] ?? [] as $exit) {
                $expected = ['event_occurred' => ['event' => 'order.placed', 'since' => 'trigger_time', 'match' => ['customer.id' => '$customer.id']]];
                if (!in_array($w['trigger']['event'], ['cart.abandoned', 'checkout.abandoned'], true) || ($exit['when'] ?? []) != $expected) {
                    throw new \RuntimeException('Unsupported exit condition');
                }
            }
            $handling = $w['error_handling'] ?? null;
            if ($handling && (($handling['missing_required_variable'] ?? '') !== 'skip_send_and_exit' || ($handling['send_failure']['retry']['max_attempts'] ?? 0) !== 3 || ($handling['send_failure']['retry']['backoff'] ?? '') !== 'exponential' || ($handling['send_failure']['retry']['initial'] ?? '') !== 'PT1M' || ($handling['send_failure']['then'] ?? '') !== 'exit' || !empty($handling['late_wake']) && (($handling['late_wake']['max_lateness'] ?? '') !== 'PT6H' || ($handling['late_wake']['then'] ?? '') !== 'exit') || ($handling['idempotency_key'] ?? '') !== '{workflow_id}:{step_id}:{' . $scope . '.id}')) {
                throw new \RuntimeException('Unsupported error handling');
            }
            $reentryScope = $w['entry']['reentry']['scope'] ?? 'subject';
            if ($reentryScope !== 'subject' && !($scope === 'customer' && $reentryScope === 'customer')) {
                throw new \RuntimeException('Unsupported reentry scope');
            }
            if (isset($w['entry']['dedupe_key']) && $w['entry']['dedupe_key'] !== "$scope.id") {
                throw new \RuntimeException('Unsupported dedupe key');
            }
            if (isset($w['entry']['reentry']['policy']) && $w['entry']['reentry']['policy'] !== 'once_per_subject') {
                throw new \RuntimeException('Unsupported reentry');
            }
            $hasConsent = false;
            if (isset($w['guard']) && (array_diff(array_keys($w['guard']), ['all']) || !is_array($w['guard']['all'] ?? null))) {
                throw new \RuntimeException('Unsupported guard');
            }
            foreach ($w['guard']['all'] ?? [] as $guard) {
                if (($guard['op'] ?? '') !== 'eq' || !(($guard['fact'] ?? '') === 'consent.marketing_email' && ($guard['value'] ?? null) === true || ($guard['fact'] ?? '') === 'recipient.suppressed' && ($guard['value'] ?? null) === false)) {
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
            if (array_diff($w['suppression']['states'] ?? [], ['unsubscribed', 'bounced', 'complained'])) {
                throw new \RuntimeException('Unsupported suppression');
            }
            $declared = [];
            foreach ($w['variables'] ?? [] as $v) {
                if (!is_string($v['path'] ?? null) || !preg_match('/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*$/', $v['path']) || array_intersect(explode('.', $v['path']), ['constructor', 'prototype', '__proto__']) || ($v['type'] ?? '') === 'array' || isset($declared[$v['path']])) {
                    throw new \RuntimeException('Unsupported variable');
                }
                $declared[$v['path']] = true;
            }
            $steps = [];
            foreach ($w['steps'] as $s) {
                if (!is_string($s['id'] ?? null) || !preg_match('/^[a-zA-Z0-9_-]{1,100}$/', $s['id']) || isset($steps[$s['id']]) || !in_array($s['type'] ?? '', ['wait', 'send_email', 'exit'], true)) {
                    throw new \RuntimeException('Invalid step');
                }
                if ($s['type'] === 'wait' && ((!empty($s['calendar']) && $s['calendar'] !== 'elapsed') || !self::parseEmailSequenceDelayInSeconds((string) ($s['duration'] ?? '')))) {
                    throw new \RuntimeException('Invalid wait');
                }
                $steps[$s['id']] = $s;
                if ($s['type'] !== 'send_email') {
                    continue;
                }
                $email = $bundle['emails'][$s['email_id'] ?? ''] ?? null;
                if (!$email || !is_string($email['subject'] ?? null) || preg_match('/[\r\n]/', $email['subject'])) {
                    throw new \RuntimeException('Invalid template');
                }
                foreach (['subject', 'html', 'text'] as $part) {
                    $template = $email[$part] ?? '';
                    if (!is_string($template) || !$template || strlen($template) > 500000) {
                        throw new \RuntimeException('Invalid template');
                    }
                    // Render with a complete dummy registry to check syntax without accepting undeclared paths.
                    preg_match_all('/{{\s*([a-zA-Z_][a-zA-Z0-9_.]*)/', $template, $matches);
                    foreach ($matches[1] as $variable) {
                        if (!isset($declared[$variable])) {
                            throw new \RuntimeException('Undeclared variable');
                        }
                    }
                    self::renderEmailTemplateWithCustomerValues($template, array_fill_keys(array_keys($declared), 'https://example.invalid/value'), false);
                }
                if ($w['legal_class'] === 'commercial') {
                    foreach (['unsubscribe_url', 'preferences_url', 'store.postal_address'] as $required) {
                        if (!isset($declared[$required]) || !str_contains($email['html'], '{{ ' . $required)) {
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
            while (isset($steps[$current])) {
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
