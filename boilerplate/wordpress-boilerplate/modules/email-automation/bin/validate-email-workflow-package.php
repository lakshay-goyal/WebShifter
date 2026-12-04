<?php

declare(strict_types=1);
// Validate a private email_agent package directory and, with --out, export it as one bundle.json for the
// email editor's "Import package" action (WordPress counterpart of the Shopify email-automation-export script).
// Usage: php modules/email-automation/bin/validate-email-workflow-package.php <package-directory> [--out <bundle.json>] [--force]
require __DIR__ . '/../src/email-workflow-package-validation.php';
try {
    $args = array_slice($argv, 1);
    $root = '';
    $out = '';
    $force = false;
    for ($i = 0; $i < count($args); $i++) {
        if ($args[$i] === '--force') {
            $force = true;
        } elseif ($args[$i] === '--out') {
            $out = (string) ($args[++$i] ?? '');
            if ($out === '' || str_starts_with($out, '--')) {
                throw new RuntimeException('--out needs a file path.');
            }
        } elseif (str_starts_with($args[$i], '--')) {
            throw new RuntimeException('Unknown option ' . $args[$i]);
        } elseif ($root === '') {
            $root = $args[$i];
        } else {
            throw new RuntimeException('Give one package directory.');
        }
    }
    if (!$root) {
        throw new RuntimeException('Usage: php modules/email-automation/bin/validate-email-workflow-package.php <private-package-directory> [--out <bundle.json>] [--force]');
    }
    $bundle = Agency\Modules\EmailAutomation\EmailWorkflowPackageValidator::loadEmailAutomationPackageFromDirectory($root);
    if ($out === '') {
        echo count($bundle['workflows']) . " supported workflows; " . count($bundle['emails']) . " templates. No email sent.\n";
        exit(0);
    }
    if (is_dir($out)) {
        throw new RuntimeException("$out is a directory. Give a file path such as $out/bundle.json.");
    }
    if (file_exists($out) && !$force) {
        throw new RuntimeException("$out already exists. Pass --force to overwrite it.");
    }
    if (!is_dir(dirname($out))) {
        throw new RuntimeException('The folder ' . dirname($out) . ' does not exist.');
    }
    $json = json_encode($bundle, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    // Owner-only from the first byte: the bundle holds the client's private email content.
    $previous = umask(0077);
    try {
        $tmp = $out . '.tmp-' . bin2hex(random_bytes(4));
        if (file_put_contents($tmp, $json, LOCK_EX) !== strlen($json) || !chmod($tmp, 0600) || !rename($tmp, $out)) {
            @unlink($tmp);
            throw new RuntimeException("Could not write $out.");
        }
    } finally {
        umask($previous);
    }
    chmod($out, 0600);
    echo 'Wrote ' . count($bundle['workflows']) . ' workflows and ' . count($bundle['emails']) . " templates to $out (mode 0600). Import it in the email editor; sending stays off until the owner activates it.\n";
} catch (Throwable $error) {
    fwrite(STDERR, $error->getMessage() . "\n");
    exit(1);
}
