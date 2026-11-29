import csv
import json

from seo_agents.seo_reporting.performance_report_writer import CSV_COLUMNS, PerformanceReportWriter, row

HEADER = ('url,template,device,measured_by,lcp_ms,cls,tbt_ms,inp_ms_field,ttfb_ms,fcp_ms,total_bytes,js_bytes,image_bytes,'
          'font_bytes,requests,lcp_element,render_blocking,perf_score,seo_score,budget_status,budget_failures')

PROBE = {'status': 'success', 'lcp': {'time_ms': 1800, 'element': 'img.hero'}, 'cls': 0.02, 'fcp_ms': 900,
         'navigation': {'ttfb_ms': 120}, 'total_blocking_ms': 40}
LAB = {'status': 'success', 'metrics': {'lcp_ms': 3100, 'cls': 0.2, 'tbt_ms': 150}, 'scores': {'performance': 0.7, 'seo': 0.92},
       'resource_summary': {'script': {'transfer_bytes': 200000}, 'total': {'requests': 40}},
       'opportunities': [{'topic': 'render_blocking', 'items': [{'url': 'https://x/app.css'}]}]}


def test_csv_header_is_the_contract(tmp_path):
    assert ','.join(CSV_COLUMNS) == HEADER
    PerformanceReportWriter(environment={}).write(tmp_path, [{'url': '/', 'template': '/'}], {})
    assert (tmp_path / 'performance' / 'pages.csv').read_text().splitlines()[0] == HEADER


def test_probe_only_page():
    out = row({'url': '/a', 'template': '/a', 'runtime_performance': {'mobile': PROBE}}, 'mobile')
    assert out['measured_by'] == 'probe' and out['lcp_ms'] == 1800 and out['inp_ms_field'] is None
    assert out['budget_status'] == 'pass'


def test_exceeded_budget_rows_fail():
    perf = {'mobile': LAB, 'budget': {'mobile': [{'metric': 'lcp_ms', 'status': 'exceeded'},
                                                 {'metric': 'cls', 'status': 'exceeded'},
                                                 {'metric': 'tbt_ms', 'status': 'within'}]}}
    out = row({'url': '/', 'template': '/', 'performance': perf}, 'mobile')
    assert out['measured_by'] == 'lighthouse' and out['budget_status'] == 'fail'
    assert out['budget_failures'] == 'lcp_ms;cls' and out['render_blocking'] == 'https://x/app.css'


def test_client_budgets_and_home_only_image_cap():
    budgets = {'mobile': {'lcp_ms': 2500, 'script_bytes': 174080}}
    per_url = [{'pattern': r'^https?://[^/]+/?(\?.*)?$', 'budgets': {'image_bytes': 10}}]
    lab = {**LAB, 'resource_summary': {**LAB['resource_summary'], 'image': {'transfer_bytes': 50}}}
    home = row({'url': '/', 'template': '/', 'performance': {'mobile': lab}}, 'mobile', budgets, per_url)
    other = row({'url': '/about', 'template': '/about', 'performance': {'mobile': lab}}, 'mobile', budgets, per_url)
    assert home['budget_failures'] == 'image_bytes;lcp_ms;script_bytes'
    assert other['budget_failures'] == 'lcp_ms;script_bytes'


def test_field_inp_only_from_crux():
    perf = {'mobile': LAB, 'field_data': {'mobile': {'metrics': {'inp_ms': {'p75': 180}}}}}
    assert row({'url': '/', 'template': '/', 'performance': perf}, 'mobile')['inp_ms_field'] == 180


def test_unmeasured_page_and_missing_inputs(tmp_path):
    pages = [{'url': '/', 'template': '/', 'rendering': {'method': 'source-only'}},
             {'url': '/products/:handle', 'template': '/products/:handle', 'instance_status': 'template'}]
    paths = PerformanceReportWriter(environment={}).write(tmp_path, pages, {})
    rows = list(csv.DictReader(paths['pages.csv'].open()))
    assert len(rows) == 4 and {r['budget_status'] for r in rows} == {'not-measured'}
    data = json.loads(paths['pages.json'].read_text())
    assert data['rows'][0]['not_measured_reason'].startswith('source-only')
    assert any('CRUX_API_KEY' in m for m in data['missing_inputs'])
    assert '## Missing inputs' in paths['summary.md'].read_text()
