<?php

declare(strict_types=1);

namespace Agency\Agents;

/**
 * Starter packages, uploads and raw JSON drafts for the email and WhatsApp agents.
 *
 * Starter packages: <site root or project>/agent-packages/{email,whatsapp}/*.bundle.json (the convention
 * create-client.sh writes), or AGENCY_AGENTS_PACKAGES_DIR. Samples: the vendored contract fixtures shipped with the
 * plugin (contracts/agency/{email,whatsapp}/fixtures). Every import goes through the channel's own importer and
 * lands as a DRAFT; nothing is published or activated here.
 */
final class AgentPackageLibrary
{
    public const CHANNELS = ['email', 'whatsapp'];
    public const MAX_BYTES = ['email' => 5000000, 'whatsapp' => 2000000];
    /** Vendored fixtures that are safe to show as samples (no client business data). */
    public const SAMPLE_FILES = ['northwind-b1-runtime.bundle.json', 'northstar-demo.bundle.json'];

    /** @return list<string> existing directories that may contain agent-packages/ or contracts/agency/ */
    public static function searchRoots(): array
    {
        $roots = [];
        if (defined('AGENCY_AGENTS_PLUGIN_DIR')) {
            $roots[] = (string) AGENCY_AGENTS_PLUGIN_DIR;
        }
        $base = defined('ABSPATH') ? rtrim((string) ABSPATH, '/\\') : '';
        for ($i = 0; $i <= 4 && $base !== '' && $base !== '/' && $base !== '.'; $i++) {
            $roots[] = $base;
            $base = dirname($base);
        }
        $roots[] = dirname(__DIR__, 3);
        $roots = array_values(array_unique(array_filter(array_map(static fn ($p) => realpath($p) ?: '', $roots))));
        return function_exists('apply_filters') ? (array) apply_filters('agency_agents_package_roots', $roots) : $roots;
    }

    public static function starterDirectory(): ?string
    {
        if (defined('AGENCY_AGENTS_PACKAGES_DIR') && is_dir((string) AGENCY_AGENTS_PACKAGES_DIR)) {
            return realpath((string) AGENCY_AGENTS_PACKAGES_DIR) ?: null;
        }
        foreach (self::searchRoots() as $root) {
            if (is_dir($root . '/agent-packages')) {
                return realpath($root . '/agent-packages') ?: null;
            }
        }
        return null;
    }

    /** True when $path is inside the directory the web server publishes. */
    public static function isPubliclyServed(string $path): bool
    {
        $public = defined('ABSPATH') ? realpath((string) ABSPATH) : false;
        if (defined('WP_CONTENT_DIR') && ($content = realpath(dirname((string) WP_CONTENT_DIR)))) {
            $public = $public && strlen($public) < strlen($content) ? $public : $content;
        }
        return $public !== false && $public !== '' && str_starts_with($path . DIRECTORY_SEPARATOR, rtrim($public, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR);
    }

    /** @return list<array{id:string,channel:string,label:string,source:string,path:string,bytes:int,public:bool,meta:array,error:?string}> */
    public static function listPackages(): array
    {
        $found = [];
        $starter = self::starterDirectory();
        foreach (self::CHANNELS as $channel) {
            if ($starter) {
                foreach (glob($starter . '/' . $channel . '/*.bundle.json') ?: [] as $file) {
                    $found[] = self::describe($file, $channel, 'starter');
                }
            }
            foreach (self::searchRoots() as $root) {
                $dir = $root . '/contracts/agency/' . $channel . '/fixtures';
                if (!is_dir($dir)) {
                    continue;
                }
                foreach (self::SAMPLE_FILES as $name) {
                    if (is_file($dir . '/' . $name)) {
                        $found[] = self::describe($dir . '/' . $name, $channel, 'sample');
                    }
                }
                break;
            }
        }
        $unique = [];
        foreach ($found as $package) {
            $unique[$package['id']] ??= $package;
        }
        return array_values($unique);
    }

    private static function describe(string $file, string $channel, string $source): array
    {
        $real = realpath($file) ?: $file;
        $bytes = (int) @filesize($real);
        $meta = [];
        $error = null;
        if ($bytes > self::MAX_BYTES[$channel]) {
            $error = 'File is larger than the import limit.';
        } else {
            $decoded = json_decode((string) @file_get_contents($real), true);
            if (!is_array($decoded)) {
                $error = 'Not valid JSON.';
            } else {
                $meta = is_array($decoded['meta'] ?? null) ? array_intersect_key($decoded['meta'], array_flip(['tenant', 'package_revision', 'generated_at', 'runtime_profile'])) : [];
                $meta['workflows'] = $channel === 'email' ? count((array) ($decoded['workflows'] ?? [])) : count((array) ($decoded['graph']['nodes'] ?? []));
            }
        }
        return [
            'id' => substr(hash('sha256', $channel . ':' . $real), 0, 16),
            'channel' => $channel,
            'label' => basename($real, '.bundle.json'),
            'source' => $source,
            'path' => $real,
            'bytes' => $bytes,
            // Samples are demo data shipped with the plugin; only client starter folders warrant the warning.
            'public' => $source === 'starter' && self::isPubliclyServed($real),
            'meta' => $meta,
            'error' => $error,
        ];
    }

    public static function findPackage(string $id): ?array
    {
        foreach (self::listPackages() as $package) {
            if (hash_equals($package['id'], $id)) {
                return $package;
            }
        }
        return null;
    }

    /** Decode JSON with a readable error; never trusts the size the client claims. */
    public static function decode(string $raw, string $channel): array
    {
        if (strlen($raw) > self::MAX_BYTES[$channel]) {
            throw new AgentPackageValidationError([['path' => '$', 'message' => sprintf('The JSON is larger than %d MB.', intdiv(self::MAX_BYTES[$channel], 1000000))]]);
        }
        try {
            $value = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
        } catch (\JsonException $error) {
            throw new AgentPackageValidationError([['path' => '$', 'message' => 'JSON syntax error: ' . $error->getMessage() . self::syntaxPosition($raw)]]);
        }
        if (!is_array($value) || array_is_list($value)) {
            throw new AgentPackageValidationError([['path' => '$', 'message' => 'The top level must be a JSON object.']]);
        }
        return $value;
    }

    /** Best-effort line/column of the first JSON syntax error (bracket and string scan). */
    private static function syntaxPosition(string $raw): string
    {
        $line = 1;
        $column = 0;
        $inString = false;
        $escape = false;
        $stack = [];
        $len = strlen($raw);
        for ($i = 0; $i < $len; $i++) {
            $c = $raw[$i];
            $column++;
            if ($c === "\n") {
                $line++;
                $column = 0;
            }
            if ($inString) {
                if ($escape) {
                    $escape = false;
                } elseif ($c === '\\') {
                    $escape = true;
                } elseif ($c === '"') {
                    $inString = false;
                } elseif ($c === "\n") {
                    return " (line $line: unterminated string)";
                }
                continue;
            }
            if ($c === '"') {
                $inString = true;
            } elseif ($c === '{' || $c === '[') {
                $stack[] = $c;
            } elseif ($c === '}' || $c === ']') {
                $open = array_pop($stack);
                if (($c === '}' && $open !== '{') || ($c === ']' && $open !== '[')) {
                    return " (line $line, column $column)";
                }
                $next = ltrim(substr($raw, $i + 1, 40));
                if ($next !== '' && !in_array($next[0], [',', '}', ']'], true) && $stack) {
                    return " (after line $line, column $column: missing comma?)";
                }
            } elseif ($c === ',') {
                $next = ltrim(substr($raw, $i + 1, 40));
                if ($next !== '' && in_array($next[0], ['}', ']'], true)) {
                    return " (line $line, column $column: trailing comma)";
                }
            }
        }
        return $inString ? ' (unterminated string at the end)' : ($stack ? ' (missing closing bracket at the end)' : '');
    }

    // ---- Email ---------------------------------------------------------------------------------------------------

    private static function emailRepository(): object
    {
        if (!class_exists('Agency\\Modules\\EmailAutomation\\EmailMarketingWorkspaceRepository')) {
            throw new \RuntimeException('The email automation module is not loaded on this site.');
        }
        return new \Agency\Modules\EmailAutomation\EmailMarketingWorkspaceRepository();
    }

    private static function whatsappService(): object
    {
        // Chatbot bundles are a one-time (whatsapp-automation) feature; Premium sites run the engine without them.
        if (!class_exists('Agency\\Modules\\WhatsAppEngine\\WhatsAppConversationOrchestrator') || !class_exists('Agency\\Modules\\WhatsAppAutomation\\WhatsAppChatbotConversationResponder')) {
            throw new \RuntimeException('The WhatsApp automation module is not loaded on this site.');
        }
        return new \Agency\Modules\WhatsAppEngine\WhatsAppConversationOrchestrator(new \Agency\Modules\WhatsAppEngine\WhatsAppConversationRecordRepository());
    }

    /** Import a decoded bundle as a draft through the channel's importer. */
    public static function importBundle(string $channel, array $bundle, bool $replace, string $label = 'upload'): array
    {
        if ($channel === 'email') {
            $errors = self::emailBundleErrors($bundle);
            if ($errors) {
                throw new AgentPackageValidationError($errors);
            }
            $repo = self::emailRepository();
            $state = $repo->loadEmailEditorWorkspace();
            try {
                $result = $repo->importAgentPackageIntoEmailDraft((int) $state['version'], $bundle, $replace);
            } catch (\RuntimeException $error) {
                throw new AgentPackageValidationError([['path' => '$', 'message' => $error->getMessage()]]);
            }
        } elseif ($channel === 'whatsapp') {
            $service = self::whatsappService();
            $draft = $service->store->findRecordById('draft');
            if ($draft && !$replace) {
                throw new AgentPackageValidationError([['path' => '$', 'message' => 'Your WhatsApp draft is preserved. Confirm replacement before importing another package.']]);
            }
            $errors = self::whatsappBundleErrors($bundle);
            if ($errors) {
                throw new AgentPackageValidationError($errors);
            }
            $result = $service->saveWhatsAppWorkflowDraft($bundle, (string) ($draft['etag'] ?? ''));
        } else {
            throw new \InvalidArgumentException('Unknown channel');
        }
        if ($channel !== 'whatsapp') {
            return $result; // The email repository records package_imported itself (importAgentPackageIntoEmailDraft).
        }
        AgentEventRecorder::record([
            'agent' => $channel, 'type' => 'package_imported',
            'package_rev' => is_string($bundle['meta']['package_revision'] ?? null) ? $bundle['meta']['package_revision'] : 'sha256:' . hash('sha256', (string) json_encode($bundle)),
            'attrs' => array_filter(['source' => $label, 'agent_version' => $bundle['meta']['agent']['version'] ?? null, 'runtime_profile' => $bundle['meta']['runtime_profile'] ?? null]),
        ]);
        return $result;
    }

    public static function importStarter(string $id, bool $replace): array
    {
        $package = self::findPackage($id);
        if (!$package || $package['error']) {
            throw new AgentPackageValidationError([['path' => '$', 'message' => $package['error'] ?? 'Package not found. Reload the list.']]);
        }
        return self::importBundle($package['channel'], self::decode((string) file_get_contents($package['path']), $package['channel']), $replace, $package['source'] . ':' . $package['label']);
    }

    /** @return array{channel:string, json:string, version:int|string, kind:string} the current draft as editable JSON */
    public static function currentDraft(string $channel): array
    {
        if ($channel === 'email') {
            $state = self::emailRepository()->loadEmailEditorWorkspace();
            return ['channel' => 'email', 'json' => (string) wp_json_encode($state['document'], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), 'version' => (int) $state['version'], 'kind' => 'agency-email-editor/v1'];
        }
        $draft = self::whatsappService()->store->findRecordById('draft');
        $bundle = $draft ? \Agency\Modules\WhatsAppAutomation\WhatsAppChatbotWorkflowEngine::serializeWhatsAppWorkflowForFingerprint($draft['bundle']) : new \stdClass();
        return ['channel' => 'whatsapp', 'json' => (string) wp_json_encode($bundle, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), 'version' => (string) ($draft['etag'] ?? ''), 'kind' => 'whatsapp-runtime-bundle'];
    }

    /**
     * Save edited JSON as a new draft revision. Email accepts the editor document (agency-email-editor/v1) or a full
     * bundle (agency-email-bundle/v1, imported as a draft); WhatsApp accepts the runtime bundle.
     */
    public static function saveRawDraft(string $channel, string $raw, string $version, bool $replace = false): array
    {
        $doc = self::decode($raw, $channel);
        if ($channel === 'email') {
            if (($doc['schema'] ?? '') === 'agency-email-bundle/v1') {
                return self::importBundle('email', $doc, true, 'raw-json');
            }
            $errors = self::emailDraftErrors($doc);
            if ($errors) {
                throw new AgentPackageValidationError($errors);
            }
            try {
                return self::emailRepository()->saveEmailEditorDraft((int) $version, $doc);
            } catch (\RuntimeException $error) {
                throw new AgentPackageValidationError([['path' => '$', 'message' => $error->getMessage()]]);
            }
        }
        if ($channel !== 'whatsapp') {
            throw new \InvalidArgumentException('Unknown channel');
        }
        $errors = self::whatsappBundleErrors($doc);
        if ($errors) {
            throw new AgentPackageValidationError($errors);
        }
        try {
            return self::whatsappService()->saveWhatsAppWorkflowDraft($doc, $version);
        } catch (\RuntimeException $error) {
            throw new AgentPackageValidationError([['path' => '$', 'message' => $error->getMessage()]]);
        }
    }

    // ---- Path-level validation -----------------------------------------------------------------------------------

    /** Run the email runtime validator on the bundle, then on each workflow alone to point at the failing one. */
    public static function emailBundleErrors(array $bundle): array
    {
        $validator = '\\Agency\\Modules\\EmailAutomation\\EmailWorkflowPackageValidator';
        if (!class_exists($validator)) {
            return [['path' => '$', 'message' => 'The email automation module is not loaded on this site.']];
        }
        try {
            $validator::validateEmailAutomationRuntimePackage($bundle);
            return [];
        } catch (\Throwable $whole) {
            $errors = [];
            if (($bundle['schema'] ?? '') !== 'agency-email-bundle/v1') {
                return [['path' => 'schema', 'message' => 'Use an agency-email-bundle/v1 package exported by the email agent.']];
            }
            if (!is_array($bundle['emails'] ?? null)) {
                $errors[] = ['path' => 'emails', 'message' => 'emails must be an object of templates.'];
            }
            if (array_key_exists('meta', $bundle)) {
                try {
                    $validator::validateEmailAutomationRuntimePackage(['schema' => 'agency-email-bundle/v1', 'meta' => $bundle['meta'], 'workflows' => [['workflow_id' => '__probe__']], 'emails' => []]);
                } catch (\Throwable $e) {
                    if ($e->getMessage() === 'Invalid bundle meta') {
                        $errors[] = ['path' => 'meta', 'message' => 'meta has an invalid tenant, package_revision (sha256:<64 hex>), agent, generated_at or runtime_profile.'];
                    }
                }
            }
            foreach (is_array($bundle['workflows'] ?? null) ? $bundle['workflows'] : [] as $i => $workflow) {
                try {
                    $validator::validateEmailAutomationRuntimePackage(['schema' => 'agency-email-bundle/v1', 'workflows' => [$workflow], 'emails' => is_array($bundle['emails'] ?? null) ? $bundle['emails'] : []]);
                } catch (\Throwable $e) {
                    $errors[] = ['path' => 'workflows[' . $i . ']' . (is_array($workflow) && isset($workflow['workflow_id']) ? ' (' . (string) $workflow['workflow_id'] . ')' : ''), 'message' => $e->getMessage()];
                }
            }
            return $errors ?: [['path' => '$', 'message' => $whole->getMessage()]];
        }
    }

    /** Validate an editor document: structure, sender settings, each template, then each flow alone. */
    public static function emailDraftErrors(array $doc): array
    {
        $compiler = '\\Agency\\Modules\\EmailAutomation\\EmailTemplateAndSequenceDraftCompiler';
        if (!class_exists($compiler)) {
            return [['path' => '$', 'message' => 'The email automation module is not loaded on this site.']];
        }
        try {
            $compiler::compileEmailEditorDraftForDelivery($doc);
            return [];
        } catch (\Throwable $whole) {
            $errors = [];
            if (($doc['schema'] ?? '') !== 'agency-email-editor/v1') {
                return [['path' => 'schema', 'message' => 'Use "agency-email-editor/v1" (the email draft) or paste an agency-email-bundle/v1 package to import it.']];
            }
            foreach (['flows' => 'a list of 1–30 sequences', 'templates' => 'an object of templates', 'base' => 'the imported package (keep it unchanged)'] as $key => $hint) {
                if (!isset($doc[$key]) || !is_array($doc[$key])) {
                    $errors[] = ['path' => $key, 'message' => "$key must be $hint."];
                }
            }
            if ($errors) {
                return $errors;
            }
            try {
                $compiler::validateEmailSenderAndDeliverySettings(is_array($doc['delivery'] ?? null) ? $doc['delivery'] : []);
            } catch (\Throwable $e) {
                foreach ((array) ($doc['delivery'] ?? []) as $key => $value) {
                    try {
                        $compiler::validateEmailSenderAndDeliverySettings([$key => $value]);
                    } catch (\Throwable $inner) {
                        $errors[] = ['path' => 'delivery.' . $key, 'message' => $inner->getMessage()];
                    }
                }
                $errors = $errors ?: [['path' => 'delivery', 'message' => $e->getMessage()]];
            }
            foreach ($doc['templates'] as $id => $template) {
                try {
                    $compiler::validateEditableEmailTemplate(is_array($template) ? $template : []);
                } catch (\Throwable $e) {
                    $errors[] = ['path' => 'templates.' . $id, 'message' => $e->getMessage()];
                }
            }
            if (!array_is_list($doc['flows']) || count($doc['flows']) < 1 || count($doc['flows']) > 30) {
                $errors[] = ['path' => 'flows', 'message' => 'flows must be a list of 1–30 sequences.'];
            } elseif (!$errors) {
                foreach ($doc['flows'] as $i => $flow) {
                    $single = $doc;
                    $single['flows'] = [$flow];
                    try {
                        $compiler::compileEmailEditorDraftForDelivery($single);
                    } catch (\Throwable $e) {
                        $errors[] = ['path' => 'flows[' . $i . ']' . (is_array($flow) && isset($flow['id']) ? ' (' . (string) $flow['id'] . ')' : ''), 'message' => $e->getMessage()];
                    }
                }
            }
            return $errors ?: [['path' => '$', 'message' => $whole->getMessage()]];
        }
    }

    /** Structural checks with JSON paths for the common mistakes, then the WhatsApp runtime validator. */
    public static function whatsappBundleErrors(array $b): array
    {
        $engine = '\\Agency\\Modules\\WhatsAppAutomation\\WhatsAppChatbotWorkflowEngine';
        if (!class_exists($engine)) {
            return [['path' => '$', 'message' => 'The WhatsApp automation module is not loaded on this site.']];
        }
        try {
            $engine::validateWhatsAppChatbotWorkflowPackage($b);
            return [];
        } catch (\Throwable $whole) {
            $errors = [];
            $id = static fn ($v) => is_string($v) && preg_match('/^[a-z][a-z0-9_]{0,79}$/D', $v);
            if (($b['version'] ?? null) !== '1.0.0') {
                $errors[] = ['path' => 'version', 'message' => 'version must be "1.0.0" (a WhatsApp runtime bundle).'];
            }
            $languages = $b['profile']['languages'] ?? null;
            if (!is_array($languages) || !$languages) {
                $errors[] = ['path' => 'profile.languages', 'message' => 'List at least one language.'];
                $languages = [];
            } elseif (!in_array($b['profile']['default_language'] ?? null, $languages, true)) {
                $errors[] = ['path' => 'profile.default_language', 'message' => 'default_language must be one of profile.languages.'];
            }
            $facts = [];
            foreach ((array) ($b['profile']['facts'] ?? []) as $i => $fact) {
                if (!is_array($fact) || !$id($fact['id'] ?? null) || !is_string($fact['text'] ?? null) || trim((string) $fact['text']) === '') {
                    $errors[] = ['path' => "profile.facts[$i]", 'message' => 'Each fact needs a lowercase id and non-empty text.'];
                } else {
                    $facts[$fact['id']] = true;
                }
            }
            $nodes = [];
            $nodeList = is_array($b['graph']['nodes'] ?? null) ? $b['graph']['nodes'] : [];
            if (!$nodeList) {
                $errors[] = ['path' => 'graph.nodes', 'message' => 'Add 1–200 steps.'];
            }
            foreach ($nodeList as $i => $node) {
                if (!is_array($node) || !$id($node['id'] ?? null) || isset($nodes[$node['id']])) {
                    $errors[] = ['path' => "graph.nodes[$i].id", 'message' => 'Step ids must be unique lowercase identifiers (a–z, 0–9, _), at most 80 characters.'];
                    continue;
                }
                $nodes[$node['id']] = $i;
                if (!in_array($node['type'] ?? '', ['message', 'menu', 'input', 'lookup', 'decision', 'handoff', 'end'], true)) {
                    $errors[] = ['path' => "graph.nodes[$i].type", 'message' => 'Unsupported step type.'];
                }
            }
            $refCheck = static function ($target, string $path) use (&$errors, $nodes): void {
                if (!is_string($target) || !isset($nodes[$target])) {
                    $errors[] = ['path' => $path, 'message' => 'Points to a step that does not exist: ' . (is_string($target) ? $target : json_encode($target))];
                }
            };
            if ($nodes) {
                $refCheck($b['graph']['entry'] ?? null, 'graph.entry');
                foreach (['menu', 'human', 'stop', 'unknown', 'timeout', 'expired', 'after_hours', 'unsupported'] as $handler) {
                    $refCheck($b['graph']['handlers'][$handler] ?? null, "graph.handlers.$handler");
                }
                foreach ($nodeList as $i => $node) {
                    if (!is_array($node)) {
                        continue;
                    }
                    if (isset($node['next'])) {
                        $refCheck($node['next'], "graph.nodes[$i].next");
                    }
                    foreach ((array) ($node['options'] ?? []) as $j => $option) {
                        $refCheck($option['to'] ?? null, "graph.nodes[$i].options[$j].to");
                    }
                    foreach ((array) ($node['outcomes'] ?? []) as $outcome => $target) {
                        $refCheck($target, "graph.nodes[$i].outcomes.$outcome");
                    }
                    if (in_array($node['type'] ?? '', ['lookup', 'decision'], true) && !isset($node['outcomes']['unavailable'])) {
                        $errors[] = ['path' => "graph.nodes[$i].outcomes.unavailable", 'message' => 'Lookup and decision steps need an "unavailable" outcome.'];
                    }
                }
            }
            $max = $b['graph']['max_auto_steps'] ?? null;
            if (!is_int($max) || $max < 1 || $max > 50) {
                $errors[] = ['path' => 'graph.max_auto_steps', 'message' => 'Use a whole number from 1 to 50.'];
            }
            foreach ((array) ($b['graph']['keywords'] ?? []) as $command => $aliases) {
                if (!in_array($command, ['menu', 'human', 'stop', 'opt_in'], true)) {
                    $errors[] = ['path' => "graph.keywords.$command", 'message' => 'Global commands are menu, human, stop and optional opt_in.'];
                    continue;
                }
                foreach ((array) $aliases as $j => $word) {
                    if (!is_string($word) || trim($word) === '' || mb_strlen($word) > 40) {
                        $errors[] = ['path' => "graph.keywords.$command[$j]", 'message' => 'Keywords must be 1–40 characters.'];
                    }
                }
            }
            $copies = [];
            foreach ((array) ($b['messages'] ?? []) as $i => $message) {
                if (!is_array($message) || !$id($message['id'] ?? null) || !in_array($message['locale'] ?? '', $languages, true)) {
                    $errors[] = ['path' => "messages[$i]", 'message' => 'Each message needs a lowercase id and a locale from profile.languages.'];
                    continue;
                }
                $copies[$message['id'] . ':' . $message['locale']] = true;
                foreach ((array) ($message['fact_ids'] ?? []) as $j => $factId) {
                    if (!isset($facts[$factId])) {
                        $errors[] = ['path' => "messages[$i].fact_ids[$j]", 'message' => 'Unknown fact: ' . (string) $factId];
                    }
                }
            }
            foreach ($nodeList as $i => $node) {
                if (is_array($node) && in_array($node['type'] ?? '', ['message', 'menu', 'input', 'handoff', 'end'], true)) {
                    foreach ($languages as $locale) {
                        if (!isset($copies[($node['message_id'] ?? '') . ':' . $locale])) {
                            $errors[] = ['path' => "graph.nodes[$i].message_id", 'message' => "No \"$locale\" message for " . (string) ($node['message_id'] ?? '(missing message_id)') . '.'];
                        }
                    }
                }
            }
            if (!$errors) {
                $errors[] = ['path' => '$', 'message' => $whole->getMessage()];
            } else {
                $errors[] = ['path' => '$', 'message' => 'Runtime validator: ' . $whole->getMessage()];
            }
            return $errors;
        }
    }
}

/** Validation failure with path-level errors: list<array{path:string,message:string}>. */
final class AgentPackageValidationError extends \RuntimeException
{
    public function __construct(public readonly array $errors)
    {
        parent::__construct(implode('; ', array_map(static fn ($e) => ($e['path'] === '$' ? '' : $e['path'] . ': ') . $e['message'], $errors)));
    }
}
