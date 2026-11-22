<?php
declare(strict_types=1);
namespace Agency\Modules\WhatsAppAgentPremium;

/** Turn named dashboard actions into fixed API paths and explicit validated fields. */
final class PremiumOperationRequestFactory
{
    public function __construct(private readonly string $tenantId, private readonly string $reviewer) {}

    public static function listAvailableOperations(): array
    {
        return json_decode(file_get_contents(__DIR__ . '/../premium-operation-catalog.json'), true, 64, JSON_THROW_ON_ERROR);
    }

    public function createRequest(string $operationId, array $input): array
    {
        $operation = null;
        foreach (self::listAvailableOperations() as $candidate) {
            if ($candidate['id'] === $operationId) { $operation = $candidate; break; }
        }
        if (!$operation) { throw new \InvalidArgumentException('Choose a supported Premium service'); }
        $path = $operation['path'];
        $body = $operation['body'];
        foreach ($operation['fields'] as $field) {
            if (isset($input[$field['name']]) && !is_scalar($input[$field['name']])) { throw new \InvalidArgumentException('Invalid form value'); }
            $raw = trim((string) ($input[$field['name']] ?? ''));
            if (strlen($raw) > 64000 || ($raw === '' && !str_starts_with($field['type'], 'optional_'))) { throw new \InvalidArgumentException('Enter ' . $field['label']); }
            if ($raw === '' && str_starts_with($field['type'], 'optional_') && $field['type'] !== 'optional_list') { continue; }
            if (str_contains($path, '{' . $field['name'] . '}')) {
                if (!preg_match('/^[A-Za-z0-9_:-]{1,200}$/D', $raw)) { throw new \InvalidArgumentException('Invalid record identifier'); }
                $path = str_replace('{' . $field['name'] . '}', rawurlencode($raw), $path);
                continue;
            }
            $value = $raw;
            if (str_ends_with($field['type'], 'list')) { $value = array_values(array_filter(array_map('trim', preg_split('/\r?\n/', $raw)), static fn ($v) => $v !== '')); }
            if ($field['type'] === 'json') { $value = json_decode($raw, false, 32, JSON_THROW_ON_ERROR); }
            if (str_ends_with($field['type'], 'number')) {
                if (!is_numeric($raw) || !is_finite((float) $raw) || (float) $raw < 0) { throw new \InvalidArgumentException('Enter a valid non-negative amount or sample size'); }
                $value = (float) $raw;
            }
            if (str_starts_with($field['name'], 'window_')) { $body['window'][substr($field['name'], 7)] = $value; }
            else { $body[$field['name']] = $value; }
        }
        if ($operationId === 'approve_campaign') { $body['reviewer'] = $this->reviewer; }
        if ($operationId === 'draft_campaign') { $body['tenant_id'] = $this->tenantId; }
        return ['method' => $operation['method'], 'path' => $path, 'body' => (object) $body, 'operation' => $operation];
    }
}
