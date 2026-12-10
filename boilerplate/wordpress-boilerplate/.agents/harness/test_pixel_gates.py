"""Paperwork must not pass: fake/blank PNGs, unsigned captures, typed approvals and self-scored visuals."""
import hashlib
import importlib.util
import io
import os
from pathlib import Path
import tempfile
import unittest
from unittest import mock
from contextlib import redirect_stderr
from tests.quality_fixture import seed_quality, png_bytes, page_png, judge_runs, write_judge, write_similarity, owner_sets, approve, TEST_RUNNER_KEY

HERE=Path(__file__).parent
spec=importlib.util.spec_from_file_location('pixel_gate_cli',HERE/'cli.py');h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
APPROVAL='context/evidence/quality/design-approval.json'
FAKE_PNG=lambda w,hh:b'\x89PNG\r\n\x1a\n'+b'\x00\x00\x00\rIHDR'+w.to_bytes(4,'big')+hh.to_bytes(4,'big')+b'synthetic-not-a-real-image'


class PixelGateTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name);h.initialize(self.root,'pilot','shopify')
        self.q=h.quality_module();self.plan=seed_quality(self.root,h)
    def tearDown(self):self.tmp.cleanup()
    def put(self,path,value):h.atomic_json(self.root/path,value);return {'path':path,'sha256':h.digest((self.root/path).read_bytes())}
    def read(self,path):return self.q.read(self.root/path)
    def sign(self,path,record,signer):h.atomic_json(self.root/path,self.q.sign_record(record,self.q.runner_key(self.root),signer))
    def set_preview(self,data,width=390):
        path=self.root/f'context/evidence/quality/design-{width}.png';path.write_bytes(data)
        for p in self.plan['previews']:
            if p['width']==width:p['screenshot']['sha256']=h.digest(data)
        self.put(self.q.PLAN,self.plan)
    def review(self):return h.validate_quality(self.root,'review')

    # ---- pixels are decoded, not sniffed ----
    def test_33_byte_fake_png_from_the_old_fixture_is_rejected(self):
        self.set_preview(FAKE_PNG(390,844))
        with self.assertRaisesRegex(h.HarnessError,'PNG'):h.validate_quality(self.root,'design')
    def test_blank_tiny_jpeg_corrupt_and_truncated_images_fail(self):
        blank=png_bytes(390,844,lambda y:b'\xff'*390*3)
        two_colour=png_bytes(390,844,lambda y:(b'\x00\x00\x00' if y%2 else b'\xff\xff\xff')*390)
        tiny=page_png(390,200)
        good=page_png(390,844)
        corrupt=bytearray(good);corrupt[40]^=0xff
        cases={'blank or near-uniform':blank,'blank or near-uniform ':two_colour,'minimum page-capture size':tiny,'not a PNG':b'\xff\xd8\xff\xe0'+b'\x00'*400,'CRC mismatch':bytes(corrupt),'truncated|trailing':good[:len(good)//2]}
        for message,data in cases.items():
            with self.subTest(message=message):
                self.set_preview(data)
                with self.assertRaisesRegex(h.HarnessError,message.strip()):h.validate_quality(self.root,'design')
    def test_decoder_reconstructs_every_png_filter(self):
        width,height=40,30
        rows=lambda y:bytes(v for x in range(width) for v in ((x*7+y*3)%256,(x*y)%256,(255-x*5)%256))
        expected=len({(r[i],r[i+1],r[i+2]) for y in range(height) for r in [rows(y)] for i in range(0,width*3,3)})
        info=self.q.decode_png(png_bytes(width,height,rows,filters=lambda y:y%5))
        self.assertEqual((info['width'],info['height'],info['colors']),(width,height,expected))
        rgba=self.q.decode_png(png_bytes(width,height,lambda y:bytes(v for x in range(width) for v in (x*6,y*8,99,255)),channels=4,filters=lambda y:(y+2)%5))
        self.assertEqual(rgba['colors'],width*height)
    def test_gray_alpha_counts_gray_samples_only(self):
        # One flat grey with a varying alpha channel is still a blank capture: alpha is not a colour.
        width,height=390,400
        flat=self.q.decode_png(png_bytes(width,height,lambda y:bytes(v for x in range(width) for v in (128,x%256)),channels=2,filters=lambda y:y%5))
        self.assertEqual((flat['colors'],flat['dominant_share']),(1,1.0))
        ramp=self.q.decode_png(png_bytes(width,height,lambda y:bytes(v for x in range(width) for v in (x%200,255)),channels=2))
        self.assertEqual(ramp['colors'],200)
    def test_capture_width_must_match_viewport(self):
        self.set_preview(page_png(400,844))
        with self.assertRaisesRegex(h.HarnessError,'width mismatch'):h.validate_quality(self.root,'design')

    # ---- browser observations need the runner signature ----
    def test_unsigned_tampered_or_foreign_key_observations_fail(self):
        record=self.read(self.q.OBSERVATIONS);record.pop('signature');self.put(self.q.OBSERVATIONS,record)
        with self.assertRaisesRegex(h.HarnessError,'not runner-signed'):h.validate_quality(self.root,'implementation')
        self.sign(self.q.OBSERVATIONS,record,'capture');tampered=self.read(self.q.OBSERVATIONS);tampered['recorded_at']=h.now();self.put(self.q.OBSERVATIONS,tampered)
        with self.assertRaisesRegex(h.HarnessError,'signature mismatch'):h.validate_quality(self.root,'implementation')
        h.atomic_json(self.root/self.q.OBSERVATIONS,self.q.sign_record(record,b'x'*40,'capture'))
        with self.assertRaisesRegex(h.HarnessError,'different runner key'):h.validate_quality(self.root,'implementation')
        self.sign(self.q.OBSERVATIONS,record,'visual-judge')
        with self.assertRaisesRegex(h.HarnessError,'not runner-signed'):h.validate_quality(self.root,'implementation')
    def test_missing_runner_key_fails_closed_and_key_cannot_live_in_repo(self):
        self.assertEqual(h.validate_quality(self.root,'implementation')['outcome'],'passed')
        inside=self.root/'context/runner.key';inside.write_text('k'*64)
        with mock.patch.dict(self.q.TEST_HOOKS,{'runner_key':None}):
            with mock.patch.dict(os.environ,{'CI':'true','AGENCY_RUNNER_KEY':'','AGENCY_RUNNER_KEY_FILE':str(inside),'XDG_CONFIG_HOME':self.tmp.name+'/none'}):
                with self.assertRaisesRegex(h.HarnessError,'outside the client repository'):h.validate_quality(self.root,'implementation')
            with mock.patch.dict(os.environ,{'CI':'true','AGENCY_RUNNER_KEY':'','AGENCY_RUNNER_KEY_FILE':self.tmp.name+'/missing.key','XDG_CONFIG_HOME':self.tmp.name+'/none'}):
                with self.assertRaisesRegex(h.HarnessError,'signing key unavailable'):h.validate_quality(self.root,'implementation')
    def test_runner_key_env_overrides_are_honoured_only_in_ci(self):
        with mock.patch.dict(self.q.TEST_HOOKS,{'runner_key':None}):
            # Outside CI an exported key (or key-file path) is ignored: the agent cannot pick the key.
            with mock.patch.dict(os.environ,{'CI':'','AGENCY_RUNNER_KEY':TEST_RUNNER_KEY,'AGENCY_RUNNER_KEY_FILE':'','XDG_CONFIG_HOME':self.tmp.name+'/none'}):
                with self.assertRaisesRegex(h.HarnessError,'signing key unavailable'):h.validate_quality(self.root,'implementation')
            with mock.patch.dict(os.environ,{'CI':'true','AGENCY_RUNNER_KEY':TEST_RUNNER_KEY}):
                self.assertEqual(h.validate_quality(self.root,'implementation')['outcome'],'passed')
    def test_runner_key_init_writes_private_key_outside_repo(self):
        with tempfile.TemporaryDirectory() as home, mock.patch.dict(os.environ,{'XDG_CONFIG_HOME':home,'AGENCY_RUNNER_KEY_FILE':home+'/ignored-outside-ci.key','CI':''}):
            result=h.init_runner_key(self.root);path=Path(result['path'])
            self.assertTrue(path.is_relative_to(home));self.assertEqual(path.name,'runner.key');self.assertEqual(path.stat().st_mode&0o777,0o600)
            with self.assertRaisesRegex(h.HarnessError,'already exists'):h.init_runner_key(self.root)

    # ---- human approval is a gate the owner sets to true in approvals.json ----
    def test_self_typed_human_approval_fails(self):
        typed={'schema_version':1,'client_id':'pilot','recorded_at':h.now(),'actor_kind':'human','reviewer':'agent@example.invalid','status':'approved','subject_hashes':[self.q.plan_hash(self.root)]}
        self.put(APPROVAL,typed)
        with self.assertRaisesRegex(h.HarnessError,'predates approvals.json'):h.validate_quality(self.root,'design',approved=True)
        # The old SSH-signed shape is not accepted either: the owner approves in approvals.json.
        self.put(APPROVAL,{**typed,'method':'ssh-signature','namespace':'agency-approval'})
        with self.assertRaisesRegex(h.HarnessError,'predates approvals.json'):h.validate_quality(self.root,'design',approved=True)
        # A typed record naming a gate the owner never set to true fails.
        self.put(APPROVAL,{**typed,'method':'approvals-json','gate':['concept']})
        with self.assertRaisesRegex(h.HarnessError,'concept is not true'):h.validate_quality(self.root,'design',approved=True)
    def test_withdrawn_or_missing_gate_fails(self):
        self.assertEqual(h.validate_quality(self.root,'design',approved=True)['outcome'],'passed')
        owner_sets(self.root,['design'],False)
        with self.assertRaisesRegex(h.HarnessError,'design is not true'):h.validate_quality(self.root,'design',approved=True)
        owner_sets(self.root,['design'],'yes')
        with self.assertRaisesRegex(h.HarnessError,'design is not true'):h.validate_quality(self.root,'design',approved=True)
        (self.root/'approvals.json').unlink()
        with self.assertRaisesRegex(h.HarnessError,'approvals.json missing'):h.validate_quality(self.root,'design',approved=True)
    def test_records_are_refused_while_the_gate_is_false(self):
        owner_sets(self.root,['design'],False);before=(self.root/APPROVAL).read_bytes()
        # The pre-SSH env overrides are not read at all, so exporting them grants nothing.
        with mock.patch.dict(os.environ,{'AGENCY_APPROVAL_TOKEN':'agent-invented-token-123','AGENCY_APPROVER_SHA256':hashlib.sha256(b'agent-invented-token-123').hexdigest()}):
            with self.assertRaisesRegex(h.HarnessError,'not true in approvals.json'):h.record_approval(self.root,['design'],[self.q.plan_hash(self.root)],APPROVAL)
        self.assertEqual((self.root/APPROVAL).read_bytes(),before)
    def test_sync_records_true_gates_and_resets_changed_work(self):
        (self.root/APPROVAL).unlink();owner_sets(self.root,['design'],False)
        status=h.approvals(self.root)
        self.assertEqual(next(r for r in status['gates'] if r['gate']=='design')['state'],'ready for your review')
        self.assertFalse((self.root/APPROVAL).exists())
        owner_sets(self.root,['design'])
        result=h.approvals(self.root,sync=True,reviewer='owner@example.invalid')
        self.assertEqual(next(r for r in result['gates'] if r['gate']=='design')['state'],'approved')
        record=self.read(APPROVAL);self.assertEqual(record['method'],'approvals-json');self.assertEqual(record['gate'],['design'])
        self.assertEqual(h.validate_quality(self.root,'design',approved=True)['outcome'],'passed')
        # A second sync changes nothing.
        before=(self.root/APPROVAL).read_bytes();h.approvals(self.root,sync=True);self.assertEqual((self.root/APPROVAL).read_bytes(),before)
        # The plan changes after approval: sync deletes the record and sets the gate back to false.
        self.plan['preflight']['primary_direction']='Changed after the owner approved';self.put(self.q.PLAN,self.plan)
        result=h.approvals(self.root,sync=True)
        self.assertEqual(next(r for r in result['gates'] if r['gate']=='design')['state'],'reset to false')
        self.assertFalse(self.q.read(self.root/'approvals.json')['design']);self.assertFalse((self.root/APPROVAL).exists())
    def test_sync_resets_a_gate_with_nothing_to_approve(self):
        owner_sets(self.root,['concept'])
        result=h.approvals(self.root,sync=True)
        row=next(r for r in result['gates'] if r['gate']=='concept')
        self.assertEqual(row['state'],'reset to false');self.assertIn('no concept yet',row['note'])
        self.assertIs(self.q.read(self.root/'approvals.json')['concept'],False)
    def test_approvals_command_lists_every_gate(self):
        with redirect_stderr(io.StringIO()),mock.patch('sys.stdout',new_callable=io.StringIO) as out:
            code=h.main(['--root',str(self.root),'approvals'])
        self.assertEqual(code,0,out.getvalue())
        self.assertLessEqual({'concept','design','catalog_values','seo_waiver'},{r['gate'] for r in __import__('json').loads(out.getvalue())['gates']})

    # ---- visual scores come from the signed, context-free judge ----
    def test_review_cannot_self_score_judge_owned_categories(self):
        record=self.read(self.q.REVIEW);record['scores'].append({'category':'art_direction','score':4,'rationale':'Looks great to me','evidence':record['scores'][0]['evidence']});self.put(self.q.REVIEW,record)
        with self.assertRaisesRegex(h.HarnessError,'judge-owned'):self.review()
    def test_judge_record_must_be_signed_current_and_self_consistent(self):
        (self.root/self.q.JUDGE).unlink()
        with self.assertRaisesRegex(h.HarnessError,'signed visual judge record required'):self.review()
        write_judge(self.root,h,judge_runs(self.q));record=self.read(self.q.JUDGE);record['median']['distinctiveness']=4;self.sign(self.q.JUDGE,record,'visual-judge')
        with self.assertRaisesRegex(h.HarnessError,'median does not match'):self.review()
        write_judge(self.root,h,judge_runs(self.q)[:2])
        with self.assertRaisesRegex(h.HarnessError,'odd number'):self.review()
        write_judge(self.root,h,judge_runs(self.q));record=self.read(self.q.JUDGE);record['median']['rhythm']=4;self.put(self.q.JUDGE,record)
        with self.assertRaisesRegex(h.HarnessError,'signature mismatch'):self.review()
    def test_template_signs_cap_distinctiveness_and_weak_art_direction_fails(self):
        write_judge(self.root,h,judge_runs(self.q,signs=('default_palette',)))
        with self.assertRaisesRegex(h.HarnessError,'below acceptance floor: distinctiveness'):self.review()
        write_judge(self.root,h,judge_runs(self.q,scores={'typography':2.5,'imagery':3,'rhythm':3}))
        with self.assertRaisesRegex(h.HarnessError,'below acceptance floor: art_direction'):self.review()
    def test_stale_judge_does_not_follow_new_captures(self):
        record=self.read(self.q.OBSERVATIONS);record['recorded_at']=h.now();self.sign(self.q.OBSERVATIONS,record,'capture')
        review=self.read(self.q.REVIEW);review['observations_sha256']=h.digest((self.root/self.q.OBSERVATIONS).read_bytes());self.put(self.q.REVIEW,review)
        with self.assertRaisesRegex(h.HarnessError,'judge record does not describe the current signed captures'):self.review()

    # ---- output that still looks like the starter fails ----
    def test_starter_similarity_blocks_template_lookalikes(self):
        write_similarity(self.root,h,visual=0.95)
        with self.assertRaisesRegex(h.HarnessError,'too similar to the unmodified starter'):self.review()
        write_similarity(self.root,h,structure=0.97)
        with self.assertRaisesRegex(h.HarnessError,'too similar to the unmodified starter'):self.review()
        write_similarity(self.root,h);record=self.read(self.q.SIMILARITY);record['thresholds']['visual_max']=0.99;self.sign(self.q.SIMILARITY,record,'starter-similarity')
        with self.assertRaisesRegex(h.HarnessError,'looser than policy'):self.review()
        (self.root/self.q.SIMILARITY).unlink()
        with self.assertRaisesRegex(h.HarnessError,'starter-similarity record required'):self.review()
    def test_starter_baseline_must_be_pinned_by_a_maintainer(self):
        from tests.quality_fixture import pin_version, refresh_quality_evidence
        self.assertEqual(self.review()['outcome'],'passed')
        pin_version(self.root,starter_baseline_sha256=None);refresh_quality_evidence(self.root,h)
        with self.assertRaisesRegex(h.HarnessError,'maintainer must capture the starter baseline'):self.review()
        # Only the visual-qa/verify (review) phase needs it; earlier phases are unaffected.
        self.assertEqual(h.validate_quality(self.root,'implementation')['outcome'],'passed')
        pin_version(self.root,starter_baseline_sha256='a'*64);refresh_quality_evidence(self.root,h)
        with self.assertRaisesRegex(h.HarnessError,'does not match the starter_baseline_sha256'):self.review()
        # The shipped boilerplate pin is null or a real hash, never a placeholder.
        shipped=self.q.read(HERE/'version.json').get('starter_baseline_sha256')
        self.assertTrue(shipped is None or len(shipped)==64)
    def test_plan_cannot_waive_art_direction_or_distinctiveness(self):
        for k in ['art_direction','distinctiveness']:
            with self.subTest(category=k):
                plan=self.read(self.q.PLAN);plan['categories'][k]={'applicable':False,'reason':'Not needed'};self.put(self.q.PLAN,plan)
                with self.assertRaisesRegex(h.HarnessError,'art direction/starter distinctiveness'):h.validate_quality(self.root,'design')


if __name__=='__main__':unittest.main()
