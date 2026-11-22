<?php

declare(strict_types=1);
require_once __DIR__ . '/../src/whatsapp-chatbot-workflow-engine.php';
use Agency\Modules\WhatsAppAutomation\WhatsAppChatbotWorkflowEngine;

try {
    if (count($argv) !== 3 || !($root = realpath($argv[1])) || !is_dir($root)) {
        throw new InvalidArgumentException('Usage: php bin/export.php <canonical-directory> <new-bundle.json>');
    }
    $load = static function (string $path) use ($root): array {
        $cursor = $root;
        foreach (explode('/', $path) as $part) {
            $cursor .= DIRECTORY_SEPARATOR . $part;
            if (is_link($cursor)) {
                throw new InvalidArgumentException('Symlink artifacts are refused');
            }
        }
        if (!is_file($cursor) || filesize($cursor) > 2000000) {
            throw new InvalidArgumentException('Required artifact missing or exceeds 2 MB: ' . $path);
        }
        return json_decode(file_get_contents($cursor), true, 512, JSON_THROW_ON_ERROR);
    };
    $profile = $load('business-profile.json');
    $facts = array_values(array_map(static fn ($f) => ['id' => $f['id'], 'text' => $f['text'], 'status' => $f['status']], array_filter($profile['facts'], static fn ($f) => $f['status'] === 'confirmed')));
    $bundle = WhatsAppChatbotWorkflowEngine::validateWhatsAppChatbotWorkflowPackage(['version' => '1.0.0', 'profile' => ['name' => $profile['name'], 'languages' => $profile['languages'], 'default_language' => $profile['default_language'], 'facts' => $facts], 'graph' => $load('workflows/chatbot.json'), 'messages' => $load('messages/catalogue.json')['messages'], 'templates' => $load('templates/catalogue.json')['templates']]);
    $json = json_encode(WhatsAppChatbotWorkflowEngine::serializeWhatsAppWorkflowForFingerprint($bundle), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR) . "\n";
    $file = @fopen($argv[2], 'x');
    if ($file === false) {
        throw new RuntimeException('Output exists or cannot be created; refusing to overwrite');
    }
    chmod($argv[2], 0600);
    if (fwrite($file, $json) !== strlen($json)) {
        fclose($file);
        throw new RuntimeException('Output write failed');
    } fclose($file);
    echo count($bundle['graph']['nodes']) . " valid steps exported as a draft.\n";
} catch (Throwable $error) {
    fwrite(STDERR, $error->getMessage() . "\n");
    exit(1);
}
