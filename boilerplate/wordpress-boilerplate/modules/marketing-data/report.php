<?php
declare(strict_types=1);
namespace Agency\Modules\MarketingData;
require_once __DIR__.'/ledger.php';
final class Report {
    public function __construct(public readonly Store $store=new Store()) {}
    public static function filters(array $input): array {
        $to=isset($input['to'])&&$input['to']!==''?strtotime((string)$input['to'].'T23:59:59Z'):time();
        $from=isset($input['from'])&&$input['from']!==''?strtotime((string)$input['from'].'T00:00:00Z'):$to-30*86400;
        if($from===false||$to===false||$from>$to)throw new \InvalidArgumentException('Invalid dates');
        return ['from'=>$from*1000,'to'=>$to*1000+999,'customer'=>substr((string)($input['customer']??''),0,191),'workflow'=>substr((string)($input['workflow']??''),0,100),'page'=>max(0,min(100000,(int)($input['historyPage']??0)))];
    }
    private function where(array $f): string {
        global $wpdb;return $wpdb->prepare("kind='email' AND (%s='' OR parent=%s) AND (%s='' OR JSON_UNQUOTE(JSON_EXTRACT(payload,'$.workflowId'))=%s) AND created_at>=%d AND created_at<=%d",$f['customer'],$f['customer'],$f['workflow'],$f['workflow'],$f['from'],$f['to']);
    }
    public function emails(array $f,int $offset,int $limit=50): array {
        global $wpdb;$t=$this->store->table();$where=$this->where($f);$rows=$wpdb->get_results($wpdb->prepare("SELECT payload FROM $t WHERE $where ORDER BY created_at DESC,id DESC LIMIT %d OFFSET %d",max(1,min(1000,$limit)),max(0,$offset)),ARRAY_A);if($wpdb->last_error)throw new \RuntimeException('Marketing report unavailable');return array_map(static fn($r)=>json_decode($r['payload'],true,512,JSON_THROW_ON_ERROR),$rows);
    }
    public function incoming(array $f,int $offset,int $limit=50): array {
        global $wpdb;$t=$this->store->table();
        $rows=$wpdb->get_results($wpdb->prepare("SELECT id,payload FROM $t WHERE kind='incoming' AND (%s='' OR parent=%s) AND created_at>=%d AND created_at<=%d ORDER BY created_at DESC,id DESC LIMIT %d OFFSET %d",$f['customer'],$f['customer'],$f['from'],$f['to'],max(1,min(1000,$limit)),max(0,$offset)),ARRAY_A);
        if($wpdb->last_error)throw new \RuntimeException('Incoming report unavailable');
        return array_map(static fn($r)=>['id'=>$r['id'],'value'=>json_decode($r['payload'],true,512,JSON_THROW_ON_ERROR)],$rows);
    }
    public function summary(array $f): array {
        global $wpdb;$t=$this->store->table();$where=$this->where($f);
        $rows=$wpdb->get_results("SELECT JSON_UNQUOTE(JSON_EXTRACT(payload,'$.workflowId')) workflow,COUNT(*) total,
        SUM(CASE WHEN JSON_EXTRACT(payload,'$.sentAt') != 'null' THEN 1 ELSE 0 END) sent,
        SUM(CASE WHEN JSON_EXTRACT(payload,'$.deliveredAt') != 'null' THEN 1 ELSE 0 END) delivered,
        SUM(CASE WHEN JSON_EXTRACT(payload,'$.firstOpenedAt') != 'null' THEN 1 ELSE 0 END) opened,
        SUM(CASE WHEN JSON_EXTRACT(payload,'$.clicks') > 0 THEN 1 ELSE 0 END) clicked,
        SUM(CASE WHEN JSON_UNQUOTE(JSON_EXTRACT(payload,'$.bounced')) = 'true' THEN 1 ELSE 0 END) bounced,
        SUM(CASE WHEN JSON_UNQUOTE(JSON_EXTRACT(payload,'$.complained')) = 'true' THEN 1 ELSE 0 END) complained
        FROM $t WHERE $where GROUP BY JSON_UNQUOTE(JSON_EXTRACT(payload,'$.workflowId'))",ARRAY_A);
        if($wpdb->last_error)throw new \RuntimeException('Marketing report unavailable');return $rows;
    }
    public function whatsapp(array $f): array {
        global $wpdb;$t=$wpdb->prefix.'agency_whatsapp';
        if(!$wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s',$wpdb->esc_like($t))))return ['buttons'=>[],'paths'=>[]];
        $mt=$this->store->table();$where=$wpdb->prepare("kind='interaction' AND created_at>=%d AND created_at<=%d AND (%s='' OR parent IN (SELECT id FROM $mt WHERE kind='link' AND parent=%s))",$f['from'],$f['to'],$f['customer'],$f['customer']);
        $buttons=$wpdb->get_results("SELECT JSON_UNQUOTE(JSON_EXTRACT(payload,'$.sourceNode')) node,JSON_UNQUOTE(JSON_EXTRACT(payload,'$.selection.label')) label,JSON_UNQUOTE(JSON_EXTRACT(payload,'$.selection.optionId')) option_id,JSON_EXTRACT(payload,'$.selection.accepted') accepted,COUNT(*) count FROM $t WHERE $where AND JSON_UNQUOTE(JSON_EXTRACT(payload,'$.kind'))='choice' GROUP BY node,label,option_id,accepted",ARRAY_A);
        $paths=$wpdb->get_results("SELECT JSON_UNQUOTE(JSON_EXTRACT(payload,'$.sourceNode')) source,JSON_UNQUOTE(JSON_EXTRACT(payload,'$.destinationNode')) destination,COUNT(*) count FROM $t WHERE $where GROUP BY source,destination",ARRAY_A);
        if($wpdb->last_error)throw new \RuntimeException('WhatsApp report unavailable');return ['buttons'=>$buttons,'paths'=>$paths];
    }
}
