<?php
// Test-only boundary store; never loaded by the module entry point.
declare(strict_types=1);
require_once dirname(__DIR__).'/ledger.php';
final class MarketingTestStore implements \Agency\Modules\MarketingData\RecordStore {
    private array $data=[];
    public function get(string $id): ?array {return $this->data[$id]['value']??null;}
    public function put(string $id,string $kind,string $parent,array $value): void {$this->data[$id]=['id'=>$id,'kind'=>$kind,'parent'=>$parent,'value'=>$value,'createdAt'=>$this->data[$id]['createdAt']??(int)(microtime(true)*1000)];}
    public function insert(string $id,string $kind,string $parent,array $value): bool {if(isset($this->data[$id]))return false;$this->put($id,$kind,$parent,$value);return true;}
    public function rows(string $kind,?string $parent=null,int $limit=50,int $offset=0): array {return array_slice(array_values(array_filter($this->data,static fn($r)=>$r['kind']===$kind&&($parent===null||$r['parent']===$parent))),$offset,$limit);}
    public function remove(string $id): void {unset($this->data[$id]);}
    public function removeParent(string $parent): void {foreach($this->data as $id=>$r)if($r['parent']===$parent)unset($this->data[$id]);}
    public function transaction(callable $callback): mixed {$copy=$this->data;try{return $callback($this);}catch(Throwable $e){$this->data=$copy;throw $e;}}
}
