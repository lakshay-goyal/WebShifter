<?php

declare(strict_types=1);

namespace Agency\Modules\EmailAutomation;

require_once __DIR__ . '/email-workflow-package-validation.php';
/** Validate editable email templates/design and compile deterministic sequence definitions for delivery. */
final class EmailTemplateAndSequenceDraftCompiler
{

    public const EVENTS = EmailWorkflowPackageValidator::TRIGGERS;

    public static function validateEmailSenderAndDeliverySettings(array $v = [], bool $required = false): array
    {
        $out = ['storeName' => '','storeUrl' => '','fromName' => '','fromAddress' => '','replyTo' => '','postalAddress' => '','preferencesUrl' => '','inactivitySeconds' => 3600];
        foreach ($out as $key => $default) {
            $value = $v[$key] ?? $default;
            if ($key === 'inactivitySeconds') {
                if (!is_int($value) || $value < 1 || $value > 2592000) {
                    throw new \RuntimeException('Invalid inactivity delay');
                }
            } else {
                if (!is_string($value) || strlen($value) > ($key === 'postalAddress' ? 1000 : 500) || preg_match('/[\r\n]/', $value)) {
                    throw new \RuntimeException('Invalid sender setting');
                }
                $value = trim($value);
            }
            $out[$key] = $value;
        }
        foreach (['storeUrl','preferencesUrl'] as $k) {
            if ($out[$k]) {
                self::validateEmailEditorLinkUrl($out[$k], false);
            }
        }
        foreach (['fromAddress','replyTo'] as $k) {
            if ($out[$k] && !filter_var($out[$k], FILTER_VALIDATE_EMAIL)) {
                throw new \RuntimeException('Invalid sender email');
            }
        }
        if ($required && in_array('', array_values($out), true)) {
            throw new \RuntimeException('Complete sender, reply-to, postal address and public URLs before activation');
        }
        return $out;
    }

    public static function empty(): array
    {
        return ['schema' => 'agency-email-editor/v1','delivery' => self::validateEmailSenderAndDeliverySettings(),'base' => ['schema' => 'agency-email-bundle/v1','workflows' => [],'emails' => (object)[]],'templates' => (object)[],'flows' => []];
    }

    public static function validateEmailTemplateDesign(): array
    {
        return ['background' => '#f4f4f5','surface' => '#ffffff','text' => '#202223','accent' => '#3158c9','font' => 'Arial, Helvetica, sans-serif','width' => 600,'radius' => 4,'align' => 'left','logoUrl' => '','logoAlt' => ''];
    }

    public static function createEmailEditorDraftFromAgentPackage(array $input): array
    {
        $b = EmailWorkflowPackageValidator::validateEmailAutomationRuntimePackage($input);
        $d = self::empty();
        $d['base'] = $b;
        $d['delivery'] = self::validateEmailSenderAndDeliverySettings($b['delivery'] ?? []);
        $d['templates'] = [];
        foreach ($b['workflows'] as $w) {
            // Service notifications (transactional) are carried through unchanged in `base`; the editor manages
            // marketing sequences only. compileEmailEditorDraftForDelivery() re-appends them (Shopify parity).
            if (($w['legal_class'] ?? '') !== 'commercial') {
                continue;
            }
            $steps = [];
            $next = $w['start_at'];
            $map = array_column($w['steps'], null, 'id');
            for ($i = 0;$i < 30;$i++) {
                $s = $map[$next];
                if ($s['type'] === 'exit') {
                    break;
                }
                $steps[] = $s['type'] === 'wait' ? ['id' => $s['id'],'type' => 'wait','seconds' => EmailWorkflowPackageValidator::parseEmailSequenceDelayInSeconds($s['duration'])] : ['id' => $s['id'],'type' => 'send_email','emailId' => $s['email_id']];
                $next = $s['next'];
            }
            $d['flows'][] = ['id' => $w['workflow_id'],'name' => $w['name'] ?? $w['workflow_id'],'enabled' => ($w['enabled'] ?? true) !== false,'trigger' => $w['trigger']['event'],'steps' => $steps];
        }
        foreach ($b['emails'] as $id => $t) {
            self::validateEmailEditorIdentifier($id);
            $d['templates'][$id] = array_merge(['mode' => 'html','design' => self::validateEmailTemplateDesign(),'blocks' => []], $t);
        }
        return $d;
    }

    private static function validateEmailEditorIdentifier(mixed $v): string
    {
        if (!is_string($v) || !preg_match('/^[a-zA-Z0-9_-]{1,100}$/', $v) || in_array($v, ['__proto__','constructor','prototype'], true)) {
            throw new \RuntimeException('Invalid identifier');
        }
        return $v;
    }

    private static function validateEmailEditorText(mixed $v, int $max = 20000): string
    {
        if (!is_string($v) || strlen($v) > $max) {
            throw new \RuntimeException('Text is missing or too long');
        }
        return $v;
    }

    private static function escapeEmailHtmlValue(string $v): string
    {
        return htmlspecialchars($v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    private static function escapeEmailTemplateHtml(string $s): string
    {
        return implode('', array_map(static fn ($p) => str_starts_with($p, '{{') ? $p : self::escapeEmailHtmlValue($p), preg_split('/({{[^{}]*}})/', $s, -1, PREG_SPLIT_DELIM_CAPTURE)));
    }

    private static function validateEmailEditorLinkUrl(mixed $v, bool $variable = true): string
    {
        $s = self::validateEmailEditorText($v, 2000);
        if ($variable && preg_match('/^{{\s*[a-z][a-z0-9_.]*\s*\|\s*url\s*}}$/', $s)) {
            return $s;
        }
        $u = parse_url($s);
        if (!$u || ($u['scheme'] ?? '') !== 'https' || empty($u['host']) || isset($u['user']) || isset($u['pass'])) {
            throw new \RuntimeException('Use an HTTPS URL without credentials, or a complete URL variable');
        }
        return $s;
    }

    private static function validateEmailTemplateHtmlSafety(string $html): string
    {
        $decoded = $html;
        for ($i = 0;$i < 3;$i++) {
            $decoded = html_entity_decode($decoded, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        }
        if (preg_match('~<\s*/?\s*(?:script|iframe|object|embed|form|input|button|textarea|select|svg|math|video|audio|base|link)\b|\bon[\w:-]+\s*=|(?:javascript|vbscript)\s*:|data\s*:\s*text/html|@import|expression\s*\(|-moz-binding|behavior\s*:|<meta\b[^>]*http-equiv\s*=\s*["\x27]?refresh~i', $decoded)) {
            throw new \RuntimeException('Email HTML contains executable or unsupported active content');
        }
        preg_match_all('~url\s*\(([^)]*)\)~i', $decoded, $resources);
        foreach ($resources[1] as $resource) {
            $resource = trim($resource, " \t\n\r\0\x0B\"'");
            if (!preg_match('~^(https:|data:image/)~i', $resource) || str_contains($resource, '\\')) {
                throw new \RuntimeException('CSS resource URLs must use HTTPS');
            }
        }
        // Runtime profile email/2 allows `{{ path | url | default: "https://…" }}` (agent packages use it for image
        // fallbacks). Accept it as a complete URL variable when the default is itself a plain HTTPS URL.
        $decoded = (string)preg_replace('~{{\s*([a-z][a-z0-9_.]*)\s*\|\s*url\s*\|\s*default\s*:\s*"https://[^"\s\\\\<>{}]+"\s*}}~i', '{{ $1 | url }}', $decoded);
        preg_match_all('~\b(?:href|src|background)\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s>]+))~i', $decoded, $attributes, PREG_SET_ORDER);
        foreach ($attributes as $attribute) {
            $value = $attribute[1] ?: ($attribute[2] ?: ($attribute[3] ?? ''));
            if (str_contains($value, '{{')) {
                if (!preg_match('/^{{\s*[a-z][a-z0-9_.]*\s*\|\s*url\s*}}$/', $value)) {
                    throw new \RuntimeException('URL variables must use the URL filter as the complete attribute value');
                }
            } elseif ($value && !preg_match('~^(https://|mailto:|tel:|\#|data:image/)~i', $value)) {
                throw new \RuntimeException('Email resource attributes need safe absolute URLs');
            }
        }
        return $html;
    }

    private static function buildEmailUnsubscribeFooterText(): string
    {
        return "{{ store.name }}\n{{ store.postal_address }}\nUnsubscribe: {{ unsubscribe_url | url }}\nEmail preferences: {{ preferences_url | url }}";
    }

    /** Public validation entry for one editable template (raw JSON editor, package library); returns the compiled template. */
    public static function validateEditableEmailTemplate(array $t): array
    {
        return self::compileEditableEmailTemplate($t, ($t['legal_class'] ?? null) !== 'transactional');
    }

    /** Base workflows the editor does not manage (transactional service notifications), carried through unchanged. */
    private static function passthroughTransactionalWorkflows(array $baseWorkflows, array $edited): array
    {
        $out = [];
        foreach ($baseWorkflows as $w) {
            if (is_array($w) && ($w['legal_class'] ?? '') === 'transactional' && !isset($edited[$w['workflow_id'] ?? ''])) {
                $out[] = $w;
            }
        }
        return $out;
    }

    /** $marketing=false (templates sent only by transactional workflows) skips the marketing unsubscribe footer. */
    private static function compileEditableEmailTemplate(array $t, bool $marketing = true): array
    {
        $subject = self::validateEmailEditorText($t['subject'] ?? null, 150);
        if (!trim($subject) || preg_match('/[\r\n]/', $subject)) {
            throw new \RuntimeException('Enter a subject without line breaks');
        }
        if (($t['mode'] ?? '') === 'html') {
            $html = self::validateEmailTemplateHtmlSafety(self::validateEmailEditorText($t['html'] ?? null, 500000));
            $plain = self::validateEmailEditorText($t['text'] ?? null, 500000);
            if (!$html || !trim($plain)) {
                throw new \RuntimeException('HTML and plain text are required');
            }
            foreach ($marketing ? ['store.name','store.postal_address','unsubscribe_url','preferences_url'] : [] as $v) {
                if (!str_contains($plain, '{{ '.$v)) {
                    $plain .= "\n\n".self::buildEmailUnsubscribeFooterText();
                    break;
                }
            }
            return ['subject' => $subject,'html' => $html,'text' => $plain];
        }
        if (($t['mode'] ?? '') !== 'designer') {
            throw new \RuntimeException('Choose an editor mode');
        }
        $d = $t['design'] ?? [];
        foreach (['background','surface','text','accent'] as $k) {
            if (!preg_match('/^#[0-9a-f]{6}$/i', $d[$k] ?? '')) {
                throw new \RuntimeException('Choose six-digit hex colors');
            }
        }
        if (!in_array($d['font'] ?? '', ['Arial, Helvetica, sans-serif','Georgia, serif','Verdana, Geneva, sans-serif'], true) || !is_int($d['width'] ?? null) || $d['width'] < 320 || $d['width'] > 800 || !is_int($d['radius'] ?? null) || $d['radius'] < 0 || $d['radius'] > 32 || !in_array($d['align'] ?? '', ['left','center'], true)) {
            throw new \RuntimeException('Invalid template dimensions, alignment or font');
        }
        if (!empty($d['logoUrl'])) {
            self::validateEmailEditorLinkUrl($d['logoUrl']);
        }
        self::validateEmailEditorText($d['logoAlt'] ?? '', 200);
        if (empty($t['blocks']) || !is_array($t['blocks']) || count($t['blocks']) > 30) {
            throw new \RuntimeException('Add between 1 and 30 blocks');
        }
        $body = '';
        $plain = '';
        foreach ($t['blocks'] as $b) {
            self::validateEmailEditorIdentifier($b['id'] ?? null);
            $raw = self::validateEmailEditorText($b['text'] ?? '');
            $words = self::escapeEmailTemplateHtml($raw);
            switch ($b['type'] ?? '') {
                case 'heading':$body .= '<h1 style="font-size:28px;line-height:1.25;margin:0 0 20px">'.$words.'</h1>';
                    $plain .= $raw."\n\n";
                    break;
                case 'paragraph':$body .= '<p style="font-size:16px;line-height:1.6;margin:0 0 20px">'.str_replace("\n", '<br>', $words).'</p>';
                    $plain .= $raw."\n\n";
                    break;
                case 'button':$url = self::validateEmailEditorLinkUrl($b['url'] ?? null);
                    $body .= '<table role="presentation" cellspacing="0" cellpadding="0" style="margin:20px '.($d['align'] === 'center' ? 'auto' : '0').'"><tr><td bgcolor="'.$d['accent'].'" style="border-radius:'.$d['radius'].'px"><a href="'.self::escapeEmailHtmlValue($url).'" style="display:inline-block;color:#ffffff;text-decoration:none;padding:14px 24px;font:600 16px '.$d['font'].';border-radius:'.$d['radius'].'px">'.$words.'</a></td></tr></table>';
                    $plain .= $raw.': '.$url."\n\n";
                    break;
                case 'image':$alt = self::validateEmailEditorText($b['alt'] ?? null, 300);
                    $body .= '<img src="'.self::escapeEmailHtmlValue(self::validateEmailEditorLinkUrl($b['url'] ?? null)).'" alt="'.self::escapeEmailHtmlValue($alt).'" width="'.($d['width'] - 64).'" style="display:block;width:100%;height:auto;margin:0 0 20px">';
                    $plain .= $alt."\n\n";
                    break;
                case 'divider':$body .= '<hr style="border:0;border-top:1px solid #d6d6d6;margin:24px 0">';
                    break;
                default:throw new \RuntimeException('Unsupported content block');
            }
        }
        $logo = !empty($d['logoUrl']) ? '<img src="'.self::escapeEmailHtmlValue($d['logoUrl']).'" alt="'.self::escapeEmailHtmlValue($d['logoAlt']).'" width="160" style="max-width:160px;height:auto;margin-bottom:24px">' : '<p style="font-weight:bold;margin:0 0 24px">{{ store.name }}</p>';
        $html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'.self::escapeEmailTemplateHtml($subject).'</title></head><body style="margin:0;background:'.$d['background'].';color:'.$d['text'].';font-family:'.$d['font'].'"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="'.$d['background'].'"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="'.$d['width'].'" cellspacing="0" cellpadding="0" style="width:100%;max-width:'.$d['width'].'px;background:'.$d['surface'].';border-radius:'.$d['radius'].'px"><tr><td style="padding:32px;text-align:'.$d['align'].';color:'.$d['text'].'">'.$logo.$body.'<p style="font-size:12px;line-height:1.6;margin-top:32px">{{ store.name }}<br>{{ store.postal_address }}<br><a href="{{ unsubscribe_url | url }}" style="color:'.$d['text'].'">Unsubscribe</a> · <a href="{{ preferences_url | url }}" style="color:'.$d['text'].'">Email preferences</a></p></td></tr></table></td></tr></table></body></html>';
        return ['subject' => $subject,'html' => $html,'text' => $plain.self::buildEmailUnsubscribeFooterText()];
    }

    public static function compileEmailEditorDraftForDelivery(array $d): array
    {
        // Shopify requires at least one marketing flow. WordPress also accepts a draft with no marketing flows when its
        // base carries at least one transactional workflow, so a transactional-only agent package imports and publishes.
        $transactional = is_array($d['base']['workflows'] ?? null) ? self::passthroughTransactionalWorkflows($d['base']['workflows'], []) : [];
        if (($d['schema'] ?? '') !== 'agency-email-editor/v1' || !is_array($d['flows'] ?? null) || (!$d['flows'] && !$transactional) || count($d['flows']) > 30 || !is_array($d['templates'] ?? null) || !is_array($d['base']['workflows'] ?? null) || strlen((string)json_encode($d)) > 10000000) {
            throw new \RuntimeException('Invalid email draft');
        }
        // Templates sent only by carried-through transactional workflows are service notifications: no marketing footer.
        $flowIds = [];
        $marketingEmails = [];
        foreach ($d['flows'] as $f) {
            $flowIds[is_array($f) && is_string($f['id'] ?? null) ? $f['id'] : ''] = true;
            foreach (is_array($f['steps'] ?? null) ? $f['steps'] : [] as $step) {
                $marketingEmails[is_array($step) && is_string($step['emailId'] ?? null) ? $step['emailId'] : ''] = true;
            }
        }
        $serviceEmails = [];
        foreach (self::passthroughTransactionalWorkflows($d['base']['workflows'], $flowIds) as $w) {
            foreach ($w['steps'] ?? [] as $step) {
                if (is_string($step['email_id'] ?? null) && !isset($marketingEmails[$step['email_id']])) {
                    $serviceEmails[$step['email_id']] = true;
                }
            }
        }
        $emails = [];
        foreach ($d['templates'] as $id => $t) {
            self::validateEmailEditorIdentifier($id);
            $emails[$id] = self::compileEditableEmailTemplate($t, !isset($serviceEmails[$id]));
        }
        if (count($emails) > 100) {
            throw new \RuntimeException('Too many templates');
        }
        $workflows = [];
        $bases = array_column($d['base']['workflows'], null, 'workflow_id');
        foreach ($d['flows'] as $f) {
            $id = self::validateEmailEditorIdentifier($f['id'] ?? null);
            self::validateEmailEditorText($f['name'] ?? null, 200);
            if (!is_bool($f['enabled'] ?? null) || !in_array($f['trigger'] ?? '', self::EVENTS, true) || empty($f['steps']) || count($f['steps']) > 29) {
                throw new \RuntimeException('Invalid workflow');
            }
            $base = $bases[$id] ?? null;
            if (!$base || ($base['legal_class'] ?? '') !== 'commercial') {
                throw new \RuntimeException('Marketing workflows require a commercial definition');
            }
            $rule = EmailWorkflowPackageValidator::TRIGGER_RULES[$f['trigger']];
            $scope = $rule['scope'];
            $recovery = $rule['entry_filter'];
            $total = 0;
            $last = false;
            $steps = [];
            $ids = [];
            $sent = false;
            foreach ($f['steps'] as $i => $s) {
                $sid = self::validateEmailEditorIdentifier($s['id'] ?? null);
                if ($sid === 'end' || isset($ids[$sid])) {
                    throw new \RuntimeException('Step IDs must be unique');
                }
                $ids[$sid] = true;
                $next = $f['steps'][$i + 1]['id'] ?? 'end';
                if (($s['type'] ?? '') === 'wait') {
                    if (!is_int($s['seconds'] ?? null) || $s['seconds'] < 1 || $s['seconds'] > 2592000) {
                        throw new \RuntimeException('Waits must be 1 second to 30 days');
                    }
                    $total += $s['seconds'];
                    $last = false;
                    $steps[] = ['id' => $sid,'type' => 'wait','duration' => 'PT'.$s['seconds'].'S','next' => $next];
                } else {
                    if (($s['type'] ?? '') !== 'send_email' || !isset($emails[$s['emailId'] ?? ''])) {
                        throw new \RuntimeException('Choose a template for each email step');
                    }
                    if ($last) {
                        throw new \RuntimeException('Put a wait between email steps');
                    }
                    $last = true;
                    $sent = true;
                    $steps[] = ['id' => $sid,'type' => 'send_email','email_id' => $s['emailId'],'next' => $next];
                }
            }
            if (!$sent || $total > 2592000 || isset($base['max_duration']) && $total > EmailWorkflowPackageValidator::parseEmailSequenceDelayInSeconds($base['max_duration'])) {
                throw new \RuntimeException('Sequence exceeds its maximum duration or has no email');
            }
            $entry = ['dedupe_key' => $scope.'.id','reentry' => ['policy' => 'once_per_subject','scope' => 'subject']];
            if ($recovery) {
                $entry['filter'] = ['all' => [['fact' => $scope.'.line_items_count','op' => 'gt','value' => 0]]];
            }
            $displayed = '';
            foreach ($f['steps'] as $step) {
                if (($step['type'] ?? '') === 'send_email') {
                    $displayed .= json_encode($emails[$step['emailId']]);
                }
            }
            $vars = [];
            foreach ($base['variables'] ?? [] as $v) {
                $prefix = explode('.', $v['path'])[0];
                if (in_array($prefix, ['cart','checkout','order','fulfillment','inventory','product'], true) && $prefix !== $scope) {
                    if (preg_match('/{{\s*'.preg_quote($v['path'], '/').'(?:\s|[|}])/', $displayed)) {
                        throw new \RuntimeException('Template variable '.$v['path'].' requires a compatible trigger');
                    }
                    continue;
                }
                $vars[] = $v;
            }
            $paths = array_column($vars, 'path');
            $common = ['store.name' => 'string','store.url' => 'url','store.postal_address' => 'string','customer.id' => 'string','customer.first_name' => 'string','unsubscribe_url' => 'url','preferences_url' => 'url',$scope.'.id' => 'string'];
            if ($recovery) {
                $common += [$scope.'.line_items_count' => 'number',$scope.'.recovery_url' => 'url'];
            }
            foreach ($common as $path => $type) {
                if (!in_array($path, $paths, true)) {
                    $vars[] = array_merge(['path' => $path,'type' => $type,'required' => $path !== 'customer.first_name'], $path === 'customer.first_name' ? ['fallback' => 'there'] : []);
                }
            }
            // Keep the authored trigger (including a daily-derivation threshold) when the client did not change the event.
            $trigger = ($base['trigger']['event'] ?? '') === $f['trigger'] ? $base['trigger'] : ['event' => $f['trigger']];
            $defaultExit = [['id' => 'order_placed','when' => ['event_occurred' => ['event' => 'order.placed','since' => 'trigger_time','match' => ['customer.id' => '$customer.id']]],'outcome' => 'converted']];
            $exits = $recovery ? $defaultExit : ($rule['order_exit'] && ($base['trigger']['event'] ?? '') === $f['trigger'] ? ($base['exit_conditions'] ?? []) : []);
            $w = array_merge($base, ['name' => $f['name'],'enabled' => $f['enabled'],'trigger' => $trigger,'entry' => $entry,'guard' => ['all' => [['fact' => 'consent.marketing_email','op' => 'eq','value' => true],['fact' => 'recipient.suppressed','op' => 'eq','value' => false]]],'suppression' => ['states' => ['unsubscribed','bounced','complained']],'exit_conditions' => $exits,'start_at' => $steps[0]['id'],'steps' => array_merge($steps, [['id' => 'end','type' => 'exit']]),'variables' => $vars,'status' => 'validated']);
            if (isset($w['error_handling'])) {
                $w['error_handling']['idempotency_key'] = '{workflow_id}:{step_id}:{'.$scope.'.id}';
            }
            $workflows[] = $w;
        }
        $edited = array_fill_keys(array_column($workflows, 'workflow_id'), true);
        array_push($workflows, ...self::passthroughTransactionalWorkflows($d['base']['workflows'], $edited));
        $meta = isset($d['base']['meta']) && is_array($d['base']['meta']) ? ['meta' => $d['base']['meta']] : [];
        $bundle = EmailWorkflowPackageValidator::validateEmailAutomationRuntimePackage(['schema' => 'agency-email-bundle/v1'] + $meta + ['workflows' => $workflows,'emails' => $emails,'delivery' => self::validateEmailSenderAndDeliverySettings($d['delivery'] ?? [])]);
        if (strlen((string)json_encode($bundle)) > 5000000) {
            throw new \RuntimeException('Published package must be under 5 MB');
        }
        return $bundle;
    }

    public static function renderEmailTemplateDraftPreview(array $doc, string $id): array
    {
        $b = self::compileEmailEditorDraftForDelivery($doc);
        $w = null;
        foreach ($b['workflows'] as $flow) {
            foreach ($flow['steps'] as $step) {
                if (($step['email_id'] ?? '') === $id) {
                    $w = $flow;
                }
            }
        }
        if (!$w) {
            throw new \RuntimeException('Choose a template used in a workflow');
        }
        $delivery = self::validateEmailSenderAndDeliverySettings($doc['delivery'] ?? []);
        $sampleItem = ['title' => 'Sample product','variant_title' => 'Default','quantity' => '1','price' => '24.00','image_url' => 'https://example.org/preview.png','url' => 'https://example.org/products/sample'];
        $values = ['store.currency' => 'USD','store.timezone' => 'UTC','store.name' => $delivery['storeName'] ?: 'Your store','store.postal_address' => $delivery['postalAddress'] ?: '[Preview postal address]','store.url' => $delivery['storeUrl'] ?: 'https://example.org','customer.id' => 'preview_customer','customer.email' => 'preview@example.org','customer.first_name' => 'Sam','unsubscribe_url' => 'https://example.org/unsubscribe','preferences_url' => 'https://example.org/preferences'];
        foreach ($w['variables'] ?? [] as $v) {
            if (!isset($values[$v['path']])) {
                $values[$v['path']] = (
                    $v['fallback'] ?? match($v['type'] ?? 'string') {
                        'url' => 'https://example.org/preview','number','money' => '1','date' => '2026-01-01T00:00:00Z','array' => [$sampleItem, $sampleItem],default => 'Preview'
                    }
                );
            }
        }
        $t = $b['emails'][$id];
        return ['subject' => EmailWorkflowPackageValidator::renderEmailTemplateWithCustomerValues($t['subject'],$values,false),'html' => EmailWorkflowPackageValidator::renderEmailTemplateWithCustomerValues($t['html'],$values,true),'text' => EmailWorkflowPackageValidator::renderEmailTemplateWithCustomerValues($t['text'],$values,false)];
    }
}
