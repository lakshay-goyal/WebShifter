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
from tests.quality_fixture import seed_quality, png_bytes, page_png, judge_runs, write_judge, write_similarity, TEST_APPROVAL_TOKEN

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
        with mock.patch.dict(os.environ,{'AGENCY_RUNNER_KEY':'','AGENCY_RUNNER_KEY_FILE':str(inside),'XDG_CONFIG_HOME':self.tmp.name+'/none'}):
            with self.assertRaisesRegex(h.HarnessError,'outside the client repository'):h.validate_quality(self.root,'implementation')
        with mock.patch.dict(os.environ,{'AGENCY_RUNNER_KEY':'','AGENCY_RUNNER_KEY_FILE':self.tmp.name+'/missing.key'}):
            with self.assertRaisesRegex(h.HarnessError,'signing key unavailable'):h.validate_quality(self.root,'implementation')
    def test_runner_key_init_writes_private_key_outside_repo(self):
        with tempfile.TemporaryDirectory() as home, mock.patch.dict(os.environ,{'XDG_CONFIG_HOME':home,'AGENCY_RUNNER_KEY_FILE':''}):
            result=h.init_runner_key(self.root);path=Path(result['path'])
            self.assertTrue(path.is_relative_to(home));self.assertEqual(path.stat().st_mode&0o777,0o600)
            with self.assertRaisesRegex(h.HarnessError,'already exists'):h.init_runner_key(self.root)

    # ---- human approval needs a token from outside the run ----
    def test_self_typed_human_approval_from_the_old_fixture_fails(self):
        typed={'schema_version':1,'client_id':'pilot','recorded_at':h.now(),'actor_kind':'human','reviewer':'Agent pretending','status':'approved','subject_hashes':[h.digest((self.root/self.q.PLAN).read_bytes())]}
        self.put(APPROVAL,typed)
        with self.assertRaisesRegex(h.HarnessError,'out-of-band approval token'):h.validate_quality(self.root,'design',approved=True)
        typed['approval_token_sha256']=hashlib.sha256(TEST_APPROVAL_TOKEN.encode()).hexdigest();self.put(APPROVAL,typed)
        with self.assertRaisesRegex(h.HarnessError,'not runner-signed'):h.validate_quality(self.root,'design',approved=True)
    def test_unregistered_token_or_no_tty_cannot_approve(self):
        with mock.patch.dict(os.environ,{'AGENCY_APPROVAL_TOKEN':'agent-invented-token-123'}):
            with self.assertRaisesRegex(h.HarnessError,'not registered'):h.record_approval(self.root,'Agent',['0'*64],APPROVAL)
        env={k:v for k,v in os.environ.items() if k!='AGENCY_APPROVAL_TOKEN'}
        with mock.patch.dict(os.environ,env,clear=True),mock.patch.object(h.sys.stdin,'isatty',return_value=False):
            with self.assertRaisesRegex(h.HarnessError,'TTY prompt or AGENCY_APPROVAL_TOKEN'):h.record_approval(self.root,'Agent',['0'*64],APPROVAL)
            with redirect_stderr(io.StringIO()):self.assertEqual(h.main(['--root',str(self.root),'approve','--design','--reviewer','Agent']),1)
    def test_cli_approval_is_signed_and_widening_its_subjects_breaks_it(self):
        self.assertEqual(h.validate_quality(self.root,'design',approved=True)['outcome'],'passed')
        record=self.read(APPROVAL);self.assertEqual(record['method'],'env');self.assertNotIn(TEST_APPROVAL_TOKEN,(self.root/APPROVAL).read_text())
        record['subject_hashes'].append('f'*64);self.put(APPROVAL,record)
        with self.assertRaisesRegex(h.HarnessError,'signature mismatch'):h.validate_quality(self.root,'design',approved=True)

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
    def test_plan_cannot_waive_art_direction_or_distinctiveness(self):
        for k in ['art_direction','distinctiveness']:
            with self.subTest(category=k):
                plan=self.read(self.q.PLAN);plan['categories'][k]={'applicable':False,'reason':'Not needed'};self.put(self.q.PLAN,plan)
                with self.assertRaisesRegex(h.HarnessError,'art direction/starter distinctiveness'):h.validate_quality(self.root,'design')


if __name__=='__main__':unittest.main()
