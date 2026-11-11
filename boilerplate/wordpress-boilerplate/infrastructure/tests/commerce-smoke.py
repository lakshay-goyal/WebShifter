#!/usr/bin/env python3
"""Local-only purchase-path integration check. Creates fixtures; trashes them afterward."""
import http.cookiejar
import json
import re
import subprocess
import urllib.error
import urllib.parse
import urllib.request
import uuid

BASE = 'http://localhost:8080'

def wp(code):
    r = subprocess.run(['docker', 'compose', 'exec', '-T', 'wordpress', 'wp', 'eval', code, '--allow-root'], capture_output=True, text=True, check=True)
    return r.stdout.strip()

assert wp('echo wp_get_environment_type();') == 'development', 'Commerce smoke is restricted to the local development site.'
code = 'agency-smoke-' + uuid.uuid4().hex[:10]
fixtures = json.loads(wp('''
$p = new WC_Product_Simple(); $p->set_name('Commerce smoke fixture'); $p->set_status('publish');
$p->set_regular_price('20'); $p->set_manage_stock(true); $p->set_stock_quantity(5); $id = $p->save();
$c = new WC_Coupon(); $c->set_code('%s'); $c->set_discount_type('percent'); $c->set_amount(10); $coupon = $c->save();
$variable = wc_get_product_id_by_sku('agency-demo-sweater');
$variations = $variable ? wc_get_product($variable)->get_children() : [];
echo wp_json_encode(['product' => $id, 'coupon' => $coupon, 'variation' => $variations[0] ?? 0]);
''' % code))
jar = http.cookiejar.CookieJar()
client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
nonce = ''
order = 0

def request(path, data=None, expected=200, valid_nonce=True):
    global nonce
    headers = {'Content-Type': 'application/json'}
    if valid_nonce and nonce:
        headers['Nonce'] = nonce
    req = urllib.request.Request(BASE + path, data=json.dumps(data).encode() if data is not None else None, headers=headers)
    try:
        response = client.open(req, timeout=30)
    except urllib.error.HTTPError as error:
        response = error
    body = response.read().decode()
    assert response.code == expected, f'{path}: expected {expected}, got {response.code}: {body[:350]}'
    nonce = response.headers.get('Nonce') or nonce
    return json.loads(body)

try:
    request('/wp-json/wc/store/v1/cart')
    denied = request('/wp-json/wc/store/v1/cart/add-item', {'id': fixtures['product'], 'quantity': 1}, expected=401, valid_nonce=False)
    assert 'nonce' in denied['code']
    products = request('/wp-json/agency/v1/products?per_page=8')
    assert products['items']
    request('/wp-json/agency/v1/account', expected=401)
    request('/wp-json/agency/v1/account/orders', expected=401)
    request('/wp-json/agency/v1/cart/items', {'product_id': fixtures['product'], 'quantity': 1}, expected=401, valid_nonce=False)
    cart = request('/wp-json/wc/store/v1/cart/add-item', {'id': fixtures['product'], 'quantity': 2}, expected=201)
    assert cart['items_count'] == 2
    key = cart['items'][0]['key']
    cart = request('/wp-json/wc/store/v1/cart/update-item', {'key': key, 'quantity': 3})
    assert cart['items_count'] == 3
    request('/wp-json/wc/store/v1/cart/update-item', {'key': key, 'quantity': 99}, expected=400)
    cart = request('/wp-json/wc/store/v1/cart/update-item', {'key': key, 'quantity': 2})
    if fixtures['variation']:
        cart = request('/wp-json/wc/store/v1/cart/add-item', {'id': fixtures['variation'], 'quantity': 1}, expected=201)
        assert cart['items_count'] == 3
        variation_key = next(i['key'] for i in cart['items'] if i['id'] == fixtures['variation'])
        cart = request('/wp-json/wc/store/v1/cart/remove-item', {'key': variation_key})
        assert cart['items_count'] == 2
    cart = request('/wp-json/wc/store/v1/cart/apply-coupon', {'code': code})
    assert cart['totals']['total_discount'] == '400'
    address = {'first_name': 'Local', 'last_name': 'Test', 'address_1': '123 Test Street', 'city': 'Los Angeles', 'state': 'CA', 'postcode': '90001', 'country': 'US'}
    cart = request('/wp-json/wc/store/v1/cart/update-customer', {'billing_address': {**address, 'email': 'commerce-smoke@example.test'}, 'shipping_address': address})
    rates = cart['shipping_rates'][0]['shipping_rates']
    assert rates, 'Configure a local demo shipping rate first.'
    cart = request('/wp-json/wc/store/v1/cart/select-shipping-rate', {'package_id': 0, 'rate_id': rates[0]['rate_id']})
    assert cart['totals']['total_shipping'] == '500'
    assert cart['totals']['total_price'] == '4100'
    checkout = request('/wp-json/wc/store/v1/checkout', {'billing_address': {**address, 'email': 'commerce-smoke@example.test'}, 'shipping_address': address, 'payment_method': 'cod', 'payment_data': [], 'create_account': False})
    order = checkout['order_id']
    assert order > 0 and checkout['status'] in ['processing', 'on-hold', 'completed']
    persisted = json.loads(wp('$o=wc_get_order(%d);echo wp_json_encode(["total"=>$o->get_total(),"method"=>$o->get_payment_method(),"items"=>count($o->get_items())]);' % order))
    assert persisted == {'total': '41.00', 'method': 'cod', 'items': 1}, persisted
    received_url = wp('$o=wc_get_order(%d);echo $o->get_checkout_order_received_url();' % order)
    received = client.open(received_url, timeout=30).read().decode()
    assert 'Commerce smoke fixture' in received and 'storefront-page' in received, 'Native order confirmation must render the authorized order.'
    invalid_url = urllib.parse.urlsplit(received_url)
    invalid_query = urllib.parse.parse_qs(invalid_url.query)
    invalid_query['key'] = ['invalid-test-key']
    denied_url = urllib.parse.urlunsplit(invalid_url._replace(query=urllib.parse.urlencode(invalid_query, doseq=True)))
    denied_confirmation = client.open(denied_url, timeout=30).read().decode()
    assert 'Commerce smoke fixture' not in denied_confirmation, 'Invalid order keys must not reveal order items.'
    assert not request('/wp-json/wc/store/v1/cart')['items']
    print('PASS: nonce/auth denial, catalogue, cart add/update/remove, stock limit, variation, coupon, shipping, native checkout, persisted Woo order, authorized/invalid-key confirmation, emptied cart.')
finally:
    if order:
        wp('$o=wc_get_order(%d);if($o){$o->update_status("cancelled","Local smoke cleanup");$o->delete(false);}' % order)
    wp('wp_trash_post(%d);wp_trash_post(%d);' % (fixtures['product'], fixtures['coupon']))
