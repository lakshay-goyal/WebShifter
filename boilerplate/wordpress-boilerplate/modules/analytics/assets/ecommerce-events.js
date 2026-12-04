/**
 * GA4 ecommerce events for WooCommerce.
 *
 * Reads the JSON data island printed by the analytics module and sends each
 * event through window.agencyTrack(), which applies the consent gate.
 * Also reports AJAX add-to-cart from classic WooCommerce buttons, WooCommerce
 * Blocks and the agency commerce module. One add fires one event.
 */
(function () {
  'use strict';

  var DATA_ID = 'agency-ecommerce-events';
  var INTENT_TTL = 10000;
  var data = { currency: '', events: [], products: {} };
  var intent = null;
  var lastAdd = { key: '', at: 0 };

  function readData() {
    var node = document.getElementById(DATA_ID);
    if (!node) { return; }
    try {
      var parsed = JSON.parse(node.textContent || '{}');
      data.currency = String(parsed.currency || '');
      data.events = Array.isArray(parsed.events) ? parsed.events : [];
      data.products = parsed.products && typeof parsed.products === 'object' ? parsed.products : {};
    } catch (error) {
      /* A broken payload must never break the page. */
    }
  }

  function provider() {
    return window.agencyTrack && window.agencyTrack.provider ? window.agencyTrack.provider : '';
  }

  function allowed() {
    if (typeof window.agencyTrack !== 'function') { return false; }
    return typeof window.agencyTrack.allowed !== 'function' || window.agencyTrack.allowed();
  }

  // GA4 wants the ecommerce object as-is. GTM's ecommerce model wants it
  // under `ecommerce`, cleared first. Plausible props must be flat values.
  function send(name, params) {
    if (!allowed()) { return false; }
    var kind = provider();
    if (kind === 'gtm') {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ ecommerce: null });
      return window.agencyTrack(name, { ecommerce: params });
    }
    if (kind === 'plausible') {
      var first = (params.items && params.items[0]) || {};
      return window.agencyTrack(name, {
        currency: params.currency || '',
        value: params.value || 0,
        item_id: first.item_id || '',
        item_name: first.item_name || '',
        items: params.items ? params.items.length : 0
      });
    }
    return window.agencyTrack(name, params);
  }

  function firePageEvents() {
    var pending = data.events.slice();
    if (!pending.length) { return; }
    var sent = pending.every(function (event) {
      return event && event.name ? send(String(event.name), event.params || {}) : true;
    });
    if (sent) { return; }
    // Consent is not given yet. Send this page's events once if the visitor
    // allows analytics while still on the page. Nothing is stored.
    var retry = function () {
      if (!allowed()) { return; }
      window.removeEventListener('agency:consent', retry);
      pending.forEach(function (event) {
        if (event && event.name) { send(String(event.name), event.params || {}); }
      });
    };
    window.addEventListener('agency:consent', retry);
  }

  function itemFor(productId, quantity, sku, name) {
    var known = data.products[String(productId)];
    var item = {};
    if (known) {
      Object.keys(known).forEach(function (key) { item[key] = known[key]; });
    } else {
      item.item_id = sku || String(productId);
      if (name) { item.item_name = String(name).slice(0, 100); }
    }
    item.quantity = Math.max(1, parseInt(quantity, 10) || 1);
    delete item.index;
    delete item.item_list_id;
    delete item.item_list_name;
    return item;
  }

  function addToCart(productId, quantity, sku, name) {
    if (!productId) { return; }
    // WooCommerce Blocks re-dispatches jQuery added_to_cart as a DOM event
    // (and back), so the same add can arrive twice in a row.
    var key = String(productId) + ':' + String(quantity);
    if (lastAdd.key === key && Date.now() - lastAdd.at < 1500) { return; }
    lastAdd = { key: key, at: Date.now() };
    var item = itemFor(productId, quantity, sku, name);
    var value = typeof item.price === 'number' ? Math.round(item.price * item.quantity * 100) / 100 : undefined;
    var params = { currency: data.currency, items: [item] };
    if (value !== undefined) { params.value = value; }
    send('add_to_cart', params);
  }

  function contextProductId(node) {
    var holder = node.closest('[data-wc-context]');
    if (!holder) { return ''; }
    try {
      var context = JSON.parse(holder.getAttribute('data-wc-context') || '{}');
      return context.productId ? String(context.productId) : '';
    } catch (error) {
      return '';
    }
  }

  // Remember what the visitor asked to add. The first success signal
  // (jQuery added_to_cart, wc-blocks_added_to_cart or agency:cart-updated)
  // reports it and clears it, so translated duplicate events are ignored.
  function rememberIntent(productId, quantity, sku, name) {
    intent = productId ? { id: String(productId), qty: quantity || 1, sku: sku || '', name: name || '', at: Date.now() } : null;
  }

  function consumeIntent() {
    var current = intent;
    intent = null;
    if (!current || Date.now() - current.at > INTENT_TTL) { return; }
    addToCart(current.id, current.qty, current.sku, current.name);
  }

  document.addEventListener('click', function (event) {
    var target = event.target && event.target.closest ? event.target : null;
    if (!target) { return; }
    var button = target.closest('.add_to_cart_button, .ajax_add_to_cart, [data-wc-on--click*="addToCart"], [data-wc-on--click*="addCartItem"]');
    if (!button) { return; }
    var id = button.getAttribute('data-product_id') || contextProductId(button);
    rememberIntent(id, button.getAttribute('data-quantity') || 1, button.getAttribute('data-product_sku') || '', button.getAttribute('data-product_name') || '');
  }, true);

  document.addEventListener('submit', function (event) {
    var form = event.target;
    if (!form || !form.matches || !form.matches('[data-agency-commerce-detail]')) { return; }
    var idInput = form.querySelector('[name="product_id"]');
    var qtyInput = form.querySelector('[name="quantity"]');
    rememberIntent(form.getAttribute('data-product-id') || (idInput ? idInput.value : ''), qtyInput ? qtyInput.value : 1, '', '');
  }, true);

  if (window.jQuery) {
    window.jQuery(document.body).on('added_to_cart', function (event, fragments, hash, $button) {
      var button = $button && $button[0];
      if (button && button.getAttribute && button.getAttribute('data-product_id')) {
        intent = null;
        addToCart(button.getAttribute('data-product_id'), button.getAttribute('data-quantity') || 1, button.getAttribute('data-product_sku') || '', '');
        return;
      }
      consumeIntent();
    });
  }
  (document.body || document).addEventListener('wc-blocks_added_to_cart', consumeIntent);
  document.addEventListener('agency:cart-updated', consumeIntent);

  function start() {
    readData();
    firePageEvents();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
