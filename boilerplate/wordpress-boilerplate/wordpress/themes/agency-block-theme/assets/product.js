/* Presentation enhancements over Woo's real selects, quantities and gallery. */
(function ($) {
  'use strict';
  var labels = window.agencyProduct || {};
  // swatches="auto" on the purchase block: colour attributes become circles.
  // Colours come from term meta (data-swatch-colors) or a CSS colour name.
  function swatchColor(host, select, choice) {
    if (!host || host.dataset.swatches === 'pill') return '';
    var name = (select.getAttribute('name') || '') + ' ' + (select.id || '');
    if (!/colou?r/i.test(name)) return '';
    var map = {};
    try { map = JSON.parse(host.dataset.swatchColors || '{}'); } catch (error) { map = {}; }
    if (map[choice.value]) return map[choice.value];
    var plain = choice.label.trim().toLowerCase().replace(/\s+/g, '');
    return window.CSS && CSS.supports && CSS.supports('color', plain) ? plain : '';
  }
  function enhance(form) {
    var host = form.closest('[data-swatches]');
    form.querySelectorAll('.variations select').forEach(function (select) {
      if (select.dataset.storefrontEnhanced) return;
      var choices = Array.from(select.options).filter(function (option) { return option.value !== ''; }).map(function (option) { return {value: option.value, label: option.text}; });
      // Large option lists and visual-attribute plugins keep their own controls.
      if (!choices.length || choices.length > 12 || select.closest('[data-wc-visual-attribute]')) return;
      select.dataset.storefrontEnhanced = 'true';
      var label = form.querySelector('label[for="' + CSS.escape(select.id) + '"]');
      var group = document.createElement('div');
      group.className = 'storefront-options'; group.setAttribute('role', 'radiogroup');
      group.setAttribute('aria-label', label ? label.textContent.trim() : labels.selection);
      // Swatches only when every choice has a colour; otherwise keep text pills.
      var colors = choices.map(function (choice) { return swatchColor(host, select, choice); });
      var swatches = colors.every(Boolean);
      choices.forEach(function (choice, index) {
        var button = document.createElement('button');
        button.type = 'button'; button.className = 'storefront-option'; button.setAttribute('role', 'radio');
        button.dataset.value = choice.value;
        if (swatches) {
          button.classList.add('storefront-option--swatch'); button.style.setProperty('--storefront-swatch', colors[index]);
          button.title = choice.label;
          var text = document.createElement('span'); text.className = 'storefront-option-swatch-label'; text.textContent = choice.label;
          button.appendChild(text);
        } else { button.textContent = choice.label; }
        button.addEventListener('click', function () { select.value = choice.value; select.dispatchEvent(new Event('change', {bubbles: true})); update(); });
        button.addEventListener('keydown', function (event) {
          if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          var buttons = Array.from(group.querySelectorAll('button:not(:disabled)'));
          var index = buttons.indexOf(button);
          if (event.key === 'Home') index = 0;
          else if (event.key === 'End') index = buttons.length - 1;
          else index = (index + (event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length;
          if (buttons[index]) { buttons[index].focus(); buttons[index].click(); }
        });
        group.appendChild(button);
      });
      select.after(group); select.classList.add('storefront-native-variation');
      select.tabIndex = -1; select.setAttribute('aria-hidden', 'true');
      function update() {
        var first = true;
        group.querySelectorAll('button').forEach(function (button) {
          var option = Array.from(select.options).find(function (item) { return item.value === button.dataset.value; });
          var checked = select.value === button.dataset.value;
          button.disabled = !option || option.disabled;
          button.setAttribute('aria-checked', String(checked));
          button.tabIndex = !button.disabled && (checked || (!select.value && first)) ? 0 : -1;
          if (!button.disabled) first = false;
        });
      }
      select.addEventListener('change', update);
      $(form).on('woocommerce_update_variation_values reset_data found_variation', update);
      update();
    });
    form.querySelectorAll('.quantity input.qty[type="number"]').forEach(function (input) {
      if (input.dataset.storefrontEnhanced || input.step === 'any') return;
      input.dataset.storefrontEnhanced = 'true';
      var wrapper = input.closest('.quantity');
      var caption = document.createElement('span'); caption.className = 'storefront-quantity-label'; caption.textContent = labels.quantity; caption.setAttribute('aria-hidden', 'true');
      wrapper.prepend(caption);
      function step(direction) {
        if (input.disabled || input.readOnly) return;
        if (input.value === '') input.value = input.min || '1';
        if (direction < 0) input.stepDown(); else input.stepUp();
        input.dispatchEvent(new Event('input', {bubbles: true}));
        input.dispatchEvent(new Event('change', {bubbles: true}));
        update();
      }
      function button(label, text, direction) {
        var node = document.createElement('button'); node.type = 'button'; node.className = 'storefront-quantity-button'; node.setAttribute('aria-label', label); node.textContent = text;
        node.addEventListener('click', function () { step(direction); }); return node;
      }
      var minus = button(labels.decrease, '−', -1), plus = button(labels.increase, '+', 1);
      input.before(minus); input.after(plus); wrapper.classList.add('storefront-quantity');
      function update() {
        minus.disabled = input.disabled || input.readOnly || (input.min !== '' && Number(input.value) <= Number(input.min));
        plus.disabled = input.disabled || input.readOnly || (input.max !== '' && Number(input.value) >= Number(input.max));
      }
      input.addEventListener('input', update); input.addEventListener('change', update);
      $(form).on('found_variation reset_data', function () { window.setTimeout(update, 0); });
      update();
    });
  }
  $(function () { document.querySelectorAll('.storefront-purchase form.cart, .storefront-product-buy form.cart').forEach(enhance); });
})(window.jQuery);
