<?php

declare(strict_types=1);
// bin/validate-email-workflow-package.php --out: writes bundle.json (0600), refuses to overwrite without --force,
// and keeps the validate-only mode. Plain PHP; runs the real CLI in a child process. Exits non-zero on failure.
// Run: php modules/email-automation/tests/email-package-export-cli-tests.php

$count = 0;
$check = static function (bool $condition, string $label) use (&$count): void {
    if (!$condition) {
        fwrite(STDERR, 'FAIL: ' . $label . "\n");
        exit(1);
    }
    echo 'PASS: ' . $label . "\n";
    $count++;
};
$cli = static function (array $args): array {
    $command = escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg(__DIR__ . '/../bin/validate-email-workflow-package.php') . ' ' . implode(' ', array_map('escapeshellarg', $args)) . ' 2>&1';
    exec($command, $output, $status);
    return [$status, implode("\n", $output)];
};

$root = sys_get_temp_dir() . '/agency-email-export-' . bin2hex(random_bytes(5));
mkdir("$root/package/workflows", 0777, true);
mkdir("$root/package/content");
mkdir("$root/package/templates/hello/en", 0777, true);
mkdir("$root/out");
$email = ['subject' => 'Hi {{ customer.first_name }}', 'html' => '<p>{{ customer.first_name }}</p><p>{{ store.postal_address }}</p><a href="{{ unsubscribe_url | url }}">Unsubscribe</a><a href="{{ preferences_url | url }}">Preferences</a>', 'text' => 'Hi {{ customer.first_name }}'];
$workflow = ['schema' => 'urn:emailkit:workflow', 'schema_version' => '1-0-0', 'status' => 'validated', 'workflow_id' => 'welcome', 'trigger' => ['event' => 'customer.login'], 'legal_class' => 'commercial', 'guard' => ['all' => [['fact' => 'consent.marketing_email', 'op' => 'eq', 'value' => true]]], 'variables' => array_map(fn ($path) => ['path' => $path, 'required' => true], ['customer.first_name', 'store.postal_address', 'unsubscribe_url', 'preferences_url']), 'start_at' => 'send', 'steps' => [['id' => 'send', 'type' => 'send_email', 'email_id' => 'hello', 'next' => 'end'], ['id' => 'end', 'type' => 'exit']]];
file_put_contents("$root/package/workflows/welcome.workflow.json", json_encode($workflow));
file_put_contents("$root/package/content/hello.en.content.json", json_encode(['subject' => $email['subject']]));
file_put_contents("$root/package/templates/hello/en/email.html", $email['html']);
file_put_contents("$root/package/templates/hello/en/email.txt", $email['text']);
$out = "$root/out/bundle.json";

try {
    [$status, $text] = $cli(["$root/package"]);
    $check($status === 0 && str_contains($text, '1 supported workflows; 1 templates') && !file_exists($out), 'validate-only mode still writes nothing');
    [$status, $text] = $cli(["$root/package", '--out', $out]);
    $check($status === 0 && is_file($out), '--out writes the bundle');
    $check((fileperms($out) & 0777) === 0600, 'bundle.json is owner-only (0600)');
    $bundle = json_decode((string) file_get_contents($out), true);
    $check(($bundle['schema'] ?? '') === 'agency-email-bundle/v1' && count($bundle['workflows']) === 1 && isset($bundle['emails']['hello']['html']), 'bundle uses the agency-email-bundle/v1 shape the editor imports');
    file_put_contents($out, 'previous');
    [$status, $text] = $cli(["$root/package", '--out', $out]);
    $check($status === 1 && str_contains($text, '--force') && file_get_contents($out) === 'previous', 'an existing file is not overwritten without --force');
    [$status] = $cli(["$root/package", '--out', $out, '--force']);
    $check($status === 0 && json_decode((string) file_get_contents($out), true)['schema'] === 'agency-email-bundle/v1' && (fileperms($out) & 0777) === 0600, '--force overwrites and keeps 0600');
    [$status, $text] = $cli(["$root/package", '--out']);
    $check($status === 1 && str_contains($text, '--out needs a file path'), '--out without a path is refused');
    [$status] = $cli(["$root/package", '--out', "$root/out"]);
    $check($status === 1, 'a directory is not a valid --out target');
    unlink("$root/package/templates/hello/en/email.txt");
    [$status] = $cli(["$root/package", '--out', "$root/out/broken.json"]);
    $check($status === 1 && !file_exists("$root/out/broken.json"), 'an invalid package writes no bundle');
    $check(glob("$root/out/*.tmp-*") === [], 'no temporary files are left behind');
} finally {
    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST) as $p) {
        $p->isDir() ? rmdir($p->getPathname()) : unlink($p->getPathname());
    }
    rmdir($root);
}
echo "Email package export CLI: {$count} assertions passed\n";
