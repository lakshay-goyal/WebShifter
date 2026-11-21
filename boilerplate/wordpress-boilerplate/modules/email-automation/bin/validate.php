<?php
declare(strict_types=1);
require dirname(__DIR__) . '/package.php';
try {
    $root = $argv[1] ?? '';
    if (!$root) { throw new RuntimeException('Usage: php modules/email-automation/bin/validate.php <private-package-directory>'); }
    $bundle = Agency\Modules\EmailAutomation\Package::load($root);
    echo count($bundle['workflows']) . " supported workflows; " . count($bundle['emails']) . " templates. No email sent.\n";
} catch (Throwable $error) { fwrite(STDERR, $error->getMessage() . "\n"); exit(1); }
