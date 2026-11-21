<?php
declare(strict_types=1);
namespace Agency\Modules\MarketingData;
require_once __DIR__.'/ledger.php';
final class AccountLinks {
    public function __construct(private readonly RecordStore $store=new Store()) {}
    public function issue(string $customerId,?int $now=null): array {
        $now??=Ledger::now();$code=strtoupper(substr(bin2hex(random_bytes(9)),0,12));
        $this->store->transaction(function()use($customerId,$now,$code){$rate=$this->store->get('link-rate:'.$customerId);if($rate&&$now-$rate['at']<60000)throw new \RuntimeException('Wait one minute before generating another code');$this->store->put('link-rate:'.$customerId,'link-rate',$customerId,['at'=>$now]);$this->store->insert('link-code:'.hash('sha256',$code),'link-code',$customerId,['customerId'=>$customerId,'expiresAt'=>$now+600000]);});return ['code'=>$code,'expiresAt'=>$now+600000];
    }
    // Called under the serialized WhatsApp worker's InnoDB transaction.
    public function consume(string $conversationId,string $text,?int $now=null): ?array {
        $now??=Ledger::now();if(!preg_match('/^LINK ([A-F0-9]{12})$/iD',trim($text),$match))return null;
        $key='link-code:'.hash('sha256',strtoupper($match[1]));$value=$this->store->get($key);if(!$value||$value['expiresAt']<$now)return ['linked'=>false];
        $this->store->remove($key);$this->store->put($conversationId,'link',$value['customerId'],['conversationId'=>$conversationId,'customerId'=>$value['customerId'],'method'=>'account_code','at'=>$now]);return ['linked'=>true];
    }
    public static function widget(): string {
        $id=get_current_user_id();if(!$id)return '<p>Sign in to link WhatsApp support history.</p>';
        $html='<section><h2>Link WhatsApp support history</h2><p>Generate a code and send it to this store’s WhatsApp support chatbot. This links support history to your account and does not subscribe you to marketing.</p>';
        if(($_SERVER['REQUEST_METHOD']??'')==='POST'&&isset($_POST['agency_whatsapp_link'])) {
            if(!wp_verify_nonce(sanitize_text_field(wp_unslash($_POST['_agency_link_nonce']??'')),'agency_whatsapp_link'))return $html.'<p>Reload and try again.</p></section>';
            try{$code=(new self())->issue((string)$id);$html.='<p role="status">Send <strong>LINK '.esc_html($code['code']).'</strong> to this store’s WhatsApp support number within ten minutes. Keep this code private.</p>';}
            catch(\Throwable $e){$html.='<p role="alert">'.esc_html($e->getMessage()).'</p>';}
        }
        $html.='<form method="post">'.wp_nonce_field('agency_whatsapp_link','_agency_link_nonce',true,false).'<button name="agency_whatsapp_link" value="1">Generate link code</button></form></section>';return $html;
    }
}
