<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/engine.php';
try {
    if (count($argv) !== 2) { throw new InvalidArgumentException('Usage: php bin/validate.php <runtime-bundle.json>'); }
    $raw = file_get_contents($argv[1]);
    if ($raw === false || strlen($raw) > 2000000) { throw new InvalidArgumentException('Choose a readable bundle below 2 MB'); }
    $bundle = \Agency\Modules\WhatsAppAutomation\Engine::parse(json_decode($raw, true, 512, JSON_THROW_ON_ERROR));
    echo count($bundle['graph']['nodes']) . " valid steps; import as a draft.\n";
} catch (Throwable $error) { fwrite(STDERR, $error->getMessage() . "\n"); exit(1); }
