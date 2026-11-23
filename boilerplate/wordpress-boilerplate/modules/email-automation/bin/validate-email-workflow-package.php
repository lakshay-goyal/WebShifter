<?php

declare(strict_types=1);
require __DIR__ . '/../src/email-workflow-package-validation.php';
try {
    $root = $argv[1] ?? '';
    if (!$root) {
        throw new RuntimeException('Usage: php modules/email-automation/bin/validate.php <private-package-directory>');
    }
    $bundle = Agency\Modules\EmailAutomation\EmailWorkflowPackageValidator::loadEmailAutomationPackageFromDirectory($root);
    echo count($bundle['workflows']) . " supported workflows; " . count($bundle['emails']) . " templates. No email sent.\n";
} catch (Throwable $error) {
    fwrite(STDERR, $error->getMessage() . "\n");
    exit(1);
}
