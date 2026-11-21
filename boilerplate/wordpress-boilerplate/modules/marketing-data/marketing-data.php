<?php
/** Plugin Name: Agency Customer Marketing History */
declare(strict_types=1);
namespace Agency\Modules\MarketingData;
if(!defined('ABSPATH'))exit;
require_once __DIR__.'/admin.php';require_once __DIR__.'/links.php';require_once __DIR__.'/incoming.php';
final class Plugin {
    public function boot(): void {
        add_shortcode('agency_whatsapp_link',fn()=>AccountLinks::widget());
        add_action('woocommerce_account_dashboard',static function(){echo AccountLinks::widget();});
        add_filter('cron_schedules',static function($s){$s['agency_marketing_minute']=['interval'=>60,'display'=>'Every minute (marketing inbox)'];return $s;});
        add_action('agency_marketing_incoming',fn()=>(new Incoming())->work());
        add_action('init',[$this,'init']);add_action('rest_api_init',[$this,'routes']);add_action('agency_marketing_maintenance',[$this,'maintenance']);
        add_filter('wp_privacy_personal_data_exporters',function(array $exporters):array{$exporters['agency-marketing']=['exporter_friendly_name'=>'Customer marketing history','callback'=>[$this,'privacyExport']];return $exporters;});
        add_filter('wp_privacy_personal_data_erasers',function(array $erasers):array{$erasers['agency-marketing']=['eraser_friendly_name'=>'Customer marketing history','callback'=>[$this,'privacyErase']];return $erasers;});
        add_action('delete_user',fn(int $id)=>$this->erase((string)$id));(new Admin())->boot();
    }
    public function init(): void {(new Store())->install();if(!wp_next_scheduled('agency_marketing_incoming'))wp_schedule_event(time()+30,'agency_marketing_minute','agency_marketing_incoming');if(!wp_next_scheduled('agency_marketing_maintenance'))wp_schedule_event(time()+60,'hourly','agency_marketing_maintenance');}
    public function permission(\WP_REST_Request $request): bool {
        $headers=[];foreach(['svix-id','svix-timestamp','svix-signature'] as $h)$headers[$h]=(string)$request->get_header($h);
        return Ledger::verify($request->get_body(),$headers,(string)agency_setting('marketing-data','webhook_secret',''));
    }
    public function routes(): void {register_rest_route('agency-marketing/v1','/receipts',['methods'=>'POST','permission_callback'=>[$this,'permission'],'callback'=>[$this,'receipt']]);}
    public function receipt(\WP_REST_Request $request): \WP_REST_Response {
        if(!$this->permission($request))return new \WP_REST_Response(['error'=>'Forbidden'],403);
        try{$input=json_decode($request->get_body(),true,64,JSON_THROW_ON_ERROR);if((new Incoming())->receive($input))return new \WP_REST_Response(null,204);$event=Ledger::normalize($input,(string)$request->get_header('svix-id'));if($event)(new Ledger())->receive($event);return new \WP_REST_Response(null,204);}
        catch(\InvalidArgumentException|\JsonException $e){return new \WP_REST_Response(['error'=>'Invalid event'],400);}
        catch(\Throwable $e){agency_log('marketing-data','Event persistence unavailable');return new \WP_REST_Response(['error'=>'Persistence unavailable'],503);}
    }
    public function erase(string $id): void {
        $store=new Store();$links=[];for($offset=0;;$offset+=1000){$batch=$store->rows('link',$id,1000,$offset);array_push($links,...$batch);if(count($batch)<1000)break;}
        foreach($links as $l)if(class_exists('Agency\\Modules\\WhatsAppAutomation\\Service'))(new \Agency\Modules\WhatsAppAutomation\Service(new \Agency\Modules\WhatsAppAutomation\Store()))->erase($l['id']);
        (new Ledger($store))->eraseCustomer($id);
    }
    public function privacyExport(string $email,int $page=1): array {
        $user=get_user_by('email',$email);if(!$user)return ['data'=>[],'done'=>true];$store=new Store();$rows=$store->rows('email',(string)$user->ID,50,(max(1,$page)-1)*50);$data=[];
        $incoming=$store->rows('incoming',(string)$user->ID,50,(max(1,$page)-1)*50);foreach($incoming as $r)$data[]=['group_id'=>'agency-marketing-incoming','group_label'=>'Incoming customer queries','item_id'=>$r['id'],'data'=>[['name'=>'Incoming query','value'=>wp_json_encode($r['value'])]]];
        $links=$store->rows('link',(string)$user->ID,50,(max(1,$page)-1)*50);
        if(class_exists('Agency\\Modules\\WhatsAppAutomation\\Store')){
            $chatStore=new \Agency\Modules\WhatsAppAutomation\Store();
            foreach($links as $link){
                $chat=$chatStore->get($link['id']);if(!$chat)continue;
                $history=['conversation'=>$chat,'link'=>$link['value']];
                foreach(['message','query','interaction','transition'] as $kind){$history[$kind]=[];for($p=0;;$p+=1000){$batch=$chatStore->rows($kind,$link['id'],1000,$p);foreach($batch as $row)$history[$kind][]=$row['value'];if(count($batch)<1000)break;}}
                $data[]=['group_id'=>'agency-marketing-whatsapp','group_label'=>'Linked WhatsApp history','item_id'=>$link['id'],'data'=>[['name'=>'Conversation and interactions','value'=>wp_json_encode($history)]]];
            }
        }
        foreach($rows as $r){$m=$r['value'];$events=[];for($p=0;;$p+=1000){$batch=$store->rows('event',$m['id'],1000,$p);foreach($batch as $e)$events[]=$e['value'];if(count($batch)<1000)break;}$data[]=['group_id'=>'agency-marketing','group_label'=>'Customer marketing history','item_id'=>$m['id'],'data'=>[['name'=>'Message and metrics','value'=>wp_json_encode($m+Ledger::metrics($m))],['name'=>'Events','value'=>wp_json_encode($events)]]];}
        return ['data'=>$data,'done'=>count($rows)<50&&count($incoming)<50&&count($links)<50];
    }
    public function privacyErase(string $email,int $page=1): array {$user=get_user_by('email',$email);if($user)$this->erase((string)$user->ID);return ['items_removed'=>(bool)$user,'items_retained'=>false,'messages'=>[],'done'=>true];}
    public function maintenance(): void {
        try {
            $store=new Store();$ledger=new Ledger($store);$settings=$store->get('settings');$cutoff=Ledger::now()-max(1,min(3650,(int)($settings['retentionDays']??365)))*86400000;
            $cursor=$store->get('maintenance-cursor')??['emails'=>0,'receipts'=>0];$rows=$store->rows('email',null,100,$cursor['emails']);$removed=0;
            foreach($rows as $r)if($r['value']['createdAt']<$cutoff){$ledger->eraseMessage($r['value']);$removed++;}
            $cursor['emails']=count($rows)<100?0:$cursor['emails']+count($rows)-$removed;
            $receipts=$store->rows('receipt',null,100,$cursor['receipts']);$removed=0;
            foreach($receipts as $r){if($r['value']['receivedAt']<Ledger::now()-14*86400000){$store->remove($r['id']);$removed++;}else{$ledger->reconcile($r['value']['providerId']);if(!in_array($r['id'],array_column($store->rows('receipt',$r['value']['providerId'],1000),'id'),true))$removed++;}}
            $cursor['receipts']=count($receipts)<100?0:max(0,$cursor['receipts']+count($receipts)-$removed);$store->put('maintenance-cursor','maintenance','',$cursor);
            foreach(['incoming','link-code','link-rate'] as $kind){$key='cleanup:'.$kind;$position=$store->get($key)??['offset'=>0];$batch=$store->rows($kind,null,100,$position['offset']);$removed=0;foreach($batch as $r){$v=$r['value'];$expired=$kind==='link-code'?$v['expiresAt']<Ledger::now():($kind==='link-rate'?$v['at']<Ledger::now()-3600000:$v['receivedAt']<$cutoff);if($expired){$store->remove($r['id']);$removed++;}}$store->put($key,'maintenance','',['offset'=>count($batch)<100?0:$position['offset']+count($batch)-$removed]);}
            (new Incoming($store))->work();
        }catch(\Throwable $e){agency_log('marketing-data','Maintenance stopped; inspect database and scheduler');}
    }
}
(new Plugin())->boot();
