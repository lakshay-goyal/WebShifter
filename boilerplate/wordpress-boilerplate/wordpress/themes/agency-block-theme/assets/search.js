/**
 * Search as you type for the storefront search forms.
 *
 * Progressive enhancement: without this script (or when the request fails) the
 * form is a plain GET search. With it, the input becomes an ARIA 1.2 combobox
 * with a listbox of product and category suggestions from
 * GET agency/v1/search/suggest. Arrow keys move through options, Enter opens the
 * active option (or submits the form when none is active), Escape closes the
 * list, and a polite live region announces the settled result count.
 */
(function () {
  'use strict';

  var config = window.agencySearch || {};
  var endpoint = config.endpoint || '';
  var text = config.i18n || {};
  var DEBOUNCE_MS = 200;
  var MIN_LENGTH = 2;
  var MAX_LENGTH = 100;
  var counter = 0;

  if (!endpoint || !window.fetch) return;

  function t(key, fallback) {
    return typeof text[key] === 'string' && text[key] ? text[key] : fallback;
  }

  function format(template, values) {
    return template.replace(/%(\w+)%/g, function (match, key) {
      return Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match;
    });
  }

  function el(tag, className, content) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (content) node.textContent = content;
    return node;
  }

  function enhance(form) {
    var input = form.querySelector('input[type="search"][name="s"]');
    if (!input || form.hasAttribute('data-agency-suggest-ready')) return;
    form.setAttribute('data-agency-suggest-ready', '');

    var id = 'agency-search-' + ++counter;
    var listbox = el('div', 'storefront-suggest');
    listbox.id = id + '-listbox';
    listbox.setAttribute('role', 'listbox');
    listbox.setAttribute('aria-label', t('label', 'Search suggestions'));
    listbox.hidden = true;

    var status = el('p', 'storefront-suggest__status screen-reader-text');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('aria-atomic', 'true');

    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', listbox.id);
    input.setAttribute('autocomplete', 'off');
    form.appendChild(listbox);
    form.appendChild(status);

    var options = [];
    var active = -1;
    var timer = 0;
    var controller = null;
    var lastTerm = '';

    function setActive(index) {
      if (active > -1 && options[active]) {
        options[active].classList.remove('is-active');
        options[active].setAttribute('aria-selected', 'false');
      }
      active = index;
      if (active > -1 && options[active]) {
        var option = options[active];
        option.classList.add('is-active');
        option.setAttribute('aria-selected', 'true');
        input.setAttribute('aria-activedescendant', option.id);
        if (option.scrollIntoView) option.scrollIntoView({ block: 'nearest' });
      } else {
        input.removeAttribute('aria-activedescendant');
      }
    }

    function close() {
      setActive(-1);
      listbox.hidden = true;
      input.setAttribute('aria-expanded', 'false');
    }

    function open() {
      if (!options.length) return;
      listbox.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    }

    function addOption(group, url, build) {
      var option = el('div', 'storefront-suggest__option');
      option.id = id + '-option-' + options.length;
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', 'false');
      option.setAttribute('data-url', url);
      build(option);
      group.appendChild(option);
      options.push(option);
    }

    function addGroup(label) {
      var group = el('div', 'storefront-suggest__group');
      group.setAttribute('role', 'group');
      var heading = el('div', 'storefront-suggest__heading', label);
      heading.id = id + '-group-' + listbox.children.length;
      heading.setAttribute('role', 'presentation');
      group.setAttribute('aria-labelledby', heading.id);
      group.appendChild(heading);
      listbox.appendChild(group);
      return group;
    }

    function render(data, term) {
      listbox.textContent = '';
      options = [];
      active = -1;
      input.removeAttribute('aria-activedescendant');
      var products = Array.isArray(data.products) ? data.products : [];
      var categories = Array.isArray(data.categories) ? data.categories : [];

      if (products.length) {
        var productGroup = addGroup(t('products', 'Products'));
        products.forEach(function (product) {
          if (!product || !product.url) return;
          addOption(productGroup, product.url, function (option) {
            if (product.image && product.image.src) {
              var image = el('img', 'storefront-suggest__image');
              image.src = product.image.src;
              image.alt = '';
              image.loading = 'lazy';
              image.width = 48;
              image.height = 48;
              option.appendChild(image);
            } else {
              option.appendChild(el('span', 'storefront-suggest__image'));
            }
            var body = el('span', 'storefront-suggest__body');
            body.appendChild(el('span', 'storefront-suggest__name', product.name || ''));
            var price = el('span', 'storefront-suggest__price', product.price || '');
            if (product.regular_price) {
              var was = el('s', '', product.regular_price);
              price.appendChild(document.createTextNode(' '));
              price.appendChild(was);
            }
            if (product.in_stock === false) {
              price.appendChild(document.createTextNode(' · ' + t('soldOut', 'Sold out')));
            }
            body.appendChild(price);
            option.appendChild(body);
          });
        });
      }

      if (categories.length) {
        var categoryGroup = addGroup(t('categories', 'Categories'));
        categories.forEach(function (category) {
          if (!category || !category.url) return;
          addOption(categoryGroup, category.url, function (option) {
            option.appendChild(el('span', 'storefront-suggest__name', category.name || ''));
          });
        });
      }

      if (data.url) {
        var footer = addGroup(t('more', 'More'));
        addOption(footer, data.url, function (option) {
          option.classList.add('storefront-suggest__all');
          option.textContent = format(t('viewAll', 'View all results for “%term%”'), { term: term });
        });
      }

      var count = products.length;
      status.textContent = count === 0
        ? format(t('none', 'No suggestions for “%term%”'), { term: term })
        : format(count === 1 ? t('one', '%count% suggestion for “%term%”') : t('many', '%count% suggestions for “%term%”'), { count: count, term: term });

      if (document.activeElement === input) open();
    }

    function search(term) {
      if (controller) controller.abort();
      controller = window.AbortController ? new AbortController() : null;
      listbox.setAttribute('aria-busy', 'true');
      var url = endpoint + (endpoint.indexOf('?') === -1 ? '?' : '&') + 'q=' + encodeURIComponent(term);
      fetch(url, { headers: { Accept: 'application/json' }, credentials: 'omit', signal: controller ? controller.signal : undefined })
        .then(function (response) {
          if (!response.ok) throw new Error('suggest ' + response.status);
          return response.json();
        })
        .then(function (data) {
          if (term !== lastTerm) return;
          render(data || {}, term);
        })
        .catch(function (error) {
          // Aborted or failed: the plain form still works, so stay quiet.
          if (error && error.name === 'AbortError') return;
          close();
        })
        .then(function () {
          listbox.removeAttribute('aria-busy');
        });
    }

    input.addEventListener('input', function () {
      var term = input.value.replace(/\s+/g, ' ').trim().slice(0, MAX_LENGTH);
      window.clearTimeout(timer);
      if (term.length < MIN_LENGTH) {
        lastTerm = '';
        if (controller) controller.abort();
        close();
        listbox.textContent = '';
        options = [];
        status.textContent = '';
        return;
      }
      if (term === lastTerm) return;
      lastTerm = term;
      timer = window.setTimeout(function () {
        search(term);
      }, DEBOUNCE_MS);
    });

    input.addEventListener('keydown', function (event) {
      var expanded = !listbox.hidden;
      switch (event.key) {
        case 'ArrowDown':
          if (!options.length) return;
          event.preventDefault();
          if (!expanded) open();
          setActive(active + 1 >= options.length ? 0 : active + 1);
          break;
        case 'ArrowUp':
          if (!options.length) return;
          event.preventDefault();
          if (!expanded) open();
          setActive(active <= 0 ? options.length - 1 : active - 1);
          break;
        case 'Enter':
          if (expanded && active > -1 && options[active]) {
            event.preventDefault();
            window.location.assign(options[active].getAttribute('data-url'));
          }
          break;
        case 'Escape':
          if (expanded) {
            event.preventDefault();
            close();
          } else if (input.value) {
            event.preventDefault();
            input.value = '';
            lastTerm = '';
            listbox.textContent = '';
            options = [];
            status.textContent = '';
          }
          break;
        case 'Tab':
          close();
          break;
        default:
          break;
      }
    });

    input.addEventListener('focus', open);
    input.addEventListener('blur', function () {
      window.setTimeout(function () {
        if (!form.contains(document.activeElement)) close();
      }, 120);
    });

    // Keep focus in the input while choosing with a pointer.
    listbox.addEventListener('mousedown', function (event) {
      event.preventDefault();
    });
    listbox.addEventListener('click', function (event) {
      var option = event.target.closest ? event.target.closest('[role="option"]') : null;
      if (option && option.getAttribute('data-url')) window.location.assign(option.getAttribute('data-url'));
    });
    listbox.addEventListener('mousemove', function (event) {
      var option = event.target.closest ? event.target.closest('[role="option"]') : null;
      var index = option ? options.indexOf(option) : -1;
      if (index > -1 && index !== active) setActive(index);
    });

    document.addEventListener('click', function (event) {
      if (!form.contains(event.target)) close();
    });
  }

  function init() {
    Array.prototype.forEach.call(document.querySelectorAll('form.storefront-search'), enhance);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
