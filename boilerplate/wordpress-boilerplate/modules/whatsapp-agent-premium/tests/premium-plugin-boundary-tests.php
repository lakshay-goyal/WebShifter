<?php
declare(strict_types=1);
use Agency\Modules\WhatsAppAgentPremium\{PremiumOperationRequestFactory,PremiumServerConnection,PremiumStoreEvidenceFeed};
require_once __DIR__ . '/../src/premium-operation-request-factory.php';
require_once __DIR__ . '/../src/tenant-bound-premium-api-client.php';
require_once __DIR__ . '/../src/premium-store-evidence-feed.php';
function checkPremiumBoundary(bool $condition, string $message): void { if (!$condition) { throw new RuntimeException($message); } }
function rejectsPremiumRequest(callable $callback): void { try { $callback(); } catch (Throwable) { return; } throw new RuntimeException('Unsafe request accepted'); }
$factory = new PremiumOperationRequestFactory('store', 'admin:7');
rejectsPremiumRequest(fn () => $factory->createRequest('https://attacker.example', []));
rejectsPremiumRequest(fn () => $factory->createRequest('approve_campaign', ['campaign_id' => '../other', 'digest' => str_repeat('a', 64)]));
$approval = $factory->createRequest('approve_campaign', ['campaign_id' => 'reviewed', 'digest' => str_repeat('a',64), 'reviewer' => 'fake']);
checkPremiumBoundary($approval['body']->reviewer === 'admin:7', 'Reviewer must be authenticated');
$experiment = $factory->createRequest('experiment', ['id'=>'e','contact_ids'=>"a\nb",'window_start'=>'2026-01-01T00:00:00Z','window_end'=>'2026-02-01T00:00:00Z','min_sample'=>'30']);
checkPremiumBoundary($experiment['body']->window['start'] === '2026-01-01T00:00:00Z', 'PHP-normalized form names must produce a report window');
foreach (['http://premium.example','https://user:pass@premium.example','https://localhost','https://127.0.0.1','https://premium.example/?tenant=other'] as $url) { rejectsPremiumRequest(fn () => new PremiumServerConnection($url,'store',str_repeat('v',40),str_repeat('o',40),str_repeat('f',40))); }
checkPremiumBoundary(PremiumStoreEvidenceFeed::readFeedCursor('8:100') === [8,100], 'WooCommerce phase must paginate');
rejectsPremiumRequest(fn () => PremiumStoreEvidenceFeed::readFeedCursor('9:0'));
rejectsPremiumRequest(fn () => PremiumStoreEvidenceFeed::readFeedCursor('0:-1'));
echo "Premium plugin boundaries passed\n";

// Exercise the real feed controller against read-only repositories containing synthetic evidence.
final class PremiumSyntheticEvidenceReader implements \Agency\Modules\WhatsAppAgentPremium\PremiumConversationEvidenceReader
{
    public function findRecordById(string $id): ?array { return $id === 'connection' ? ['accountKey'=>'123:456'] : null; }
    public function listRecords(string $kind, ?string $parent, int $limit, int $offset, bool $oldest): array
    {
        if ($offset) { return []; }
        $values = [
            'conversation'=>['id'=>'conversation:abc','account'=>'123:456','phone'=>'919876543210','contact'=>'919876543210','status'=>'human_active','lastCustomerAt'=>1769900000000,'credentials'=>'MUST_NOT_EXPORT'],
            'consent'=>['account'=>'123:456','optedIn'=>true,'evidence'=>'signed form','at'=>1769900000000],
            'message'=>['id'=>'m1','actor'=>'customer','occurredAt'=>1769900000000,'body'=>'MUST_NOT_EXPORT','status'=>'received','payload'=>['token'=>'MUST_NOT_EXPORT']],
        ];
        return isset($values[$kind]) ? [['id'=>$kind==='conversation'?'conversation:abc':$kind.':1','kind'=>$kind,'parent'=>$kind==='conversation'?'':'conversation:abc','value'=>$values[$kind]]] : [];
    }
}
final class PremiumSyntheticLinkReader implements \Agency\Modules\WhatsAppAgentPremium\PremiumVerifiedCustomerLinkReader
{
    public function findRecordById(string $id): ?array { return ['method'=>'account_code','customerId'=>'17']; }
}
$feed = new PremiumStoreEvidenceFeed(new PremiumSyntheticEvidenceReader(), new PremiumSyntheticLinkReader());
$pages = []; $cursor = null;
do { $page = $feed->collectEvidencePage('client', $cursor); $pages[] = $page; $cursor = $page['next_cursor']; } while ($cursor !== null);
checkPremiumBoundary(count($pages) === 9, 'Every conversation and WooCommerce phase must be visited');
checkPremiumBoundary(!str_contains(json_encode($pages), 'MUST_NOT_EXPORT'), 'Feed must exclude credentials and message bodies');
checkPremiumBoundary($pages[0]['records'][0]['value']->verified_customer_id === '17', 'Only authenticated account link is exported');
if (getenv('PREMIUM_TEST_FEED_OUTPUT')) { file_put_contents(getenv('PREMIUM_TEST_FEED_OUTPUT'), json_encode($pages)); }
echo "Premium paginated evidence and redaction passed\n";
