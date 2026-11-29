<?php

declare(strict_types=1);

namespace Agency\Modules\WhatsAppEngine;

require_once __DIR__ . '/whatsapp-messaging-primitives.php';

/** Validate current Meta-approved text templates, record explicit consent and prepare reviewed campaigns. */
final class ApprovedWhatsAppTemplateCampaignManager
{

    public function __construct(private readonly WhatsAppConversationRecordRepository $store)
    {
    }

    public static function compileApprovedWhatsAppTextTemplate(array $template, array $body, string $header = ''): array
    {
        if (($template['status'] ?? '') !== 'APPROVED' || !in_array($template['category'] ?? '', ['MARKETING','UTILITY'], true) || count($body) > 30 || strlen($header) > 60) {
            throw new \InvalidArgumentException('Use an approved marketing/utility template with bounded text parameters');
        }foreach ($body as $v) {
            if (!is_string($v) || strlen($v) > 1024) {
                throw new \InvalidArgumentException('Text parameter too long');
            }
        }
        $components = [];
        $copy = [];
        foreach ($template['components'] ?? [] as $c) {
            if ($c['type'] === 'BUTTONS') {
                foreach ($c['buttons'] ?? [] as $b) {
                    if (str_contains($b['url'] ?? '', '{{')) {
                        throw new \InvalidArgumentException('Dynamic URL buttons need a reviewed adapter');
                    }
                }continue;
            }if ($c['type'] === 'HEADER' && ($c['format'] ?? '') !== 'TEXT') {
                throw new \InvalidArgumentException('Only text headers are supported');
            }if (!in_array($c['type'], ['HEADER','BODY','FOOTER'], true)) {
                throw new \InvalidArgumentException('Unsupported component');
            }$params = $c['type'] === 'BODY' ? $body : ($c['type'] === 'HEADER' && $header !== '' ? [$header] : []);
            preg_match_all('/{{\s*(\d+)\s*}}/', $c['text'] ?? '', $matches);
            $needed = $matches[1] ? max(array_map('intval', $matches[1])) : 0;
            if ($needed !== count($params)) {
                throw new \InvalidArgumentException('Template parameter count does not match');
            }if ($needed) {
                $components[] = ['type' => strtolower($c['type']),'parameters' => array_map(static fn ($v) => ['type' => 'text','text' => $v], $params)];
            }$copy[] = preg_replace_callback('/{{\s*(\d+)\s*}}/', static fn ($m) => $params[(int)$m[1] - 1] ?? '', $c['text'] ?? '');
        }
        $payload = ['name' => $template['name'],'language' => ['code' => $template['language']]];
        if ($components) {
            $payload['components'] = $components;
        }return ['template' => $payload,'body' => implode("\n\n", $copy),'templateId' => (string)$template['id']];
    }

    public function recordWhatsAppMarketingConsent(string $id, bool $optedIn, string $evidence, string $actor): void
    {
        if (!preg_match('/^conversation:[a-f0-9]{64}$/D', $id) || strlen(trim($evidence)) < 3 || strlen($evidence) > 1000) {
            throw new \InvalidArgumentException('Choose a conversation and record consent evidence');
        }$this->store->runWithExclusiveWorkerLock(function () use ($id, $optedIn, $evidence, $actor) {
            $chat = $this->store->findRecordById($id);
            if (!$chat) {
                throw new \RuntimeException('Conversation not found');
            }if ($optedIn && $chat['status'] === 'suppressed') {
                throw new \RuntimeException('STOP cannot be overridden by an admin consent checkbox');
            }$this->store->saveRecord('consent:'.$id, 'consent', $id, ['optedIn' => $optedIn,'evidence' => $evidence,'actor' => $actor,'account' => $chat['account'],'at' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds()]);
        });
    }

    public function createApprovedWhatsAppCampaignReview(array $input, string $actor, ?callable $lookup = null): array
    {
        if (!preg_match('/^[a-z0-9_]{1,512}$/D', $input['name']) || !preg_match('/^\w{2,12}$/D', $input['language']) || count($input['recipients']) < 1 || count($input['recipients']) > 100) {
            throw new \InvalidArgumentException('Choose a template, language and 1–100 conversations');
        }$connection = $this->store->findRecordById('connection');
        if (empty($connection['active'])) {
            throw new \RuntimeException('Activate the verified connection first');
        }$credentials = WhatsAppCloudApiClient::decryptWhatsAppCloudApiCredentials($connection['credentials']);
        $lookup ??= [WhatsAppCloudApiClient::class,'requestWhatsAppGraphApi'];
        $result = $lookup($credentials, $credentials['wabaId'].'/message_templates', 'GET', ['name' => $input['name'],'fields' => 'id,name,language,status,category,components','limit' => '100']);
        $template = null;
        foreach ($result['data'] ?? [] as $t) {
            if ($t['name'] === $input['name'] && $t['language'] === $input['language']) {
                $template = $t;
            }
        }if (!$template) {
            throw new \RuntimeException('Template not found');
        }$compiled = self::compileApprovedWhatsAppTextTemplate($template, $input['body'], $input['header']);
        return $this->store->runWithExclusiveWorkerLock(fn () => $this->store->runInDatabaseTransaction(function () use ($input, $actor, $connection, $compiled) {
            $current = $this->store->findRecordById('connection');
            if (empty($current['active']) || $current['generation'] !== $connection['generation']) {
                throw new \RuntimeException('Connection changed');
            }foreach (array_unique($input['recipients']) as $id) {
                $chat = $this->store->findRecordById($id);
                $consent = $this->store->findRecordById('consent:'.$id);
                if (!$chat || !str_starts_with($id, 'conversation:') || $chat['account'] !== $current['accountKey'] || $chat['status'] === 'suppressed' || empty($consent['optedIn']) || $consent['account'] !== $chat['account']) {
                    throw new \RuntimeException('Every recipient needs recorded WhatsApp marketing consent');
                }
            }$review = $compiled + ['id' => bin2hex(random_bytes(16)),'recipients' => array_values(array_unique($input['recipients'])),'generation' => $current['generation'],'actor' => $actor,'at' => WhatsAppMessagingPrimitives::getCurrentTimeInMilliseconds()];
            $this->store->saveRecord('campaign-review:'.$review['id'],'campaign-review','',$review);
            return $review;
        }));
    }
}
