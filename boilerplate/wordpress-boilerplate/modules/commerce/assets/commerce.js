/**
 * Commerce progressive enhancement.
 *
 * The server-rendered sections work without this file: every add-to-cart and
 * checkout form has a real action. This script upgrades the experience with
 * REST cart mutations, a drawer, wishlist toggles and inline feedback.
 */
(function () {
  'use strict';

  var config = window.agencyCommerce || {};
  if (!config.restUrl) {
    return;
  }

  var strings = config.strings || {};

  function qs(selector, root) {
    return (root || document).querySelector(selector);
  }

  function qsa(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function text(key, fallback) {
    return strings[key] || fallback || '';
  }

  function setBusy(element, busy) {
    if (!element) {
      return;
    }
    if (busy) {
      element.setAttribute('aria-busy', 'true');
      element.classList.add('agency-commerce-is-busy');
    } else {
      element.removeAttribute('aria-busy');
      element.classList.remove('agency-commerce-is-busy');
    }
  }

  function toast(message, tone) {
    var existing = qs('[data-agency-commerce-toast]');
    if (existing) {
      existing.remove();
    }

    var node = document.createElement('div');
    node.className = 'agency-commerce-toast';
    node.setAttribute('data-agency-commerce-toast', '');
    node.setAttribute('role', 'status');
    node.setAttribute('aria-live', 'polite');
    if (tone) {
      node.setAttribute('data-tone', tone);
    }
    node.textContent = message;
    document.body.appendChild(node);

    window.setTimeout(function () {
      node.classList.add('is-leaving');
      window.setTimeout(function () {
        node.remove();
      }, 220);
    }, 3200);
  }

  function errorMessage(error) {
    if (error && error.message) {
      return error.message;
    }
    return text('error', 'Something went wrong. Please try again.');
  }

  function request(path, options) {
    var settings = options || {};
    var headers = {
      'Content-Type': 'application/json',
      'X-WP-Nonce': config.nonce || ''
    };

    return fetch(config.restUrl.replace(/\/$/, '') + path, {
      method: settings.method || 'GET',
      credentials: 'same-origin',
      headers: headers,
      body: settings.body ? JSON.stringify(settings.body) : undefined
    }).then(function (response) {
      return response.json().catch(function () {
        return {};
      }).then(function (payload) {
        if (!response.ok || payload.code || payload.error) {
          var error = new Error(payload.message || text('error', 'Something went wrong. Please try again.'));
          error.status = response.status;
          error.payload = payload;
          throw error;
        }
        return payload;
      });
    });
  }

  function updateCartCounts(summary) {
    if (!summary || typeof summary.item_count === 'undefined') {
      return;
    }
    qsa('[data-agency-commerce-cart-count]').forEach(function (node) {
      node.textContent = String(summary.item_count);
    });
    qsa('[data-agency-commerce-cart-total]').forEach(function (node) {
      node.textContent = summary.total || '';
    });
    document.dispatchEvent(new CustomEvent('agency:cart-updated', { detail: summary }));
  }

  function afterCartMutation(summary, message) {
    updateCartCounts(summary);
    toast(message, 'success');
    if (config.addToCartRedirect === 'cart' && config.cartUrl) {
      window.location.href = config.cartUrl;
      return;
    }
    if (config.addToCartRedirect === 'checkout' && config.checkoutUrl) {
      window.location.href = config.checkoutUrl;
      return;
    }
    if (config.addToCartRedirect === 'url' && config.addToCartRedirectUrl) {
      window.location.href = config.addToCartRedirectUrl;
      return;
    }
    if (config.miniCartMode === 'drawer') {
      openCart();
    }
  }

  function openCart() {
    var drawer = qs('[data-agency-commerce-cart-drawer]');
    if (!drawer) {
      return;
    }
    drawer.setAttribute('data-state', 'open');
    drawer.setAttribute('aria-hidden', 'false');
    var focusable = qs('button, a[href], input, select, textarea', drawer);
    if (focusable) {
      focusable.focus();
    }
    document.documentElement.classList.add('agency-commerce-drawer-open');
  }

  function closeCart() {
    var drawer = qs('[data-agency-commerce-cart-drawer]');
    if (!drawer) {
      return;
    }
    drawer.setAttribute('data-state', 'closed');
    drawer.setAttribute('aria-hidden', 'true');
    document.documentElement.classList.remove('agency-commerce-drawer-open');
    var trigger = qs('[data-agency-commerce-cart-open]');
    if (trigger) {
      trigger.focus();
    }
  }

  function addToCart(productId, quantity, variation) {
    return request('/cart/items', {
      method: 'POST',
      body: {
        product_id: Number(productId) || 0,
        quantity: Number(quantity) || 1,
        variation: variation || {}
      }
    });
  }

  document.addEventListener('submit', function (event) {
    var form = event.target;
    if (!(form instanceof HTMLFormElement)) {
      return;
    }

    if (form.matches('[data-agency-commerce-add-to-cart]')) {
      event.preventDefault();
      setBusy(form, true);
      var productId = form.querySelector('[name="add-to-cart"], [name="product_id"]');
      var quantity = form.querySelector('[name="quantity"]');
      addToCart(productId ? productId.value : 0, quantity ? quantity.value : 1, {})
        .then(function (summary) {
          afterCartMutation(summary, text('added', 'Added to cart.'));
        })
        .catch(function (error) {
          toast(errorMessage(error), 'error');
        })
        .finally(function () {
          setBusy(form, false);
        });
      return;
    }

    if (form.matches('[data-agency-commerce-detail]')) {
      // Variable products need WooCommerce's own variation resolver. Let the
      // native product form submit when the form exposes attribute radios.
      if (form.querySelector('input[type="radio"][name^="attribute_"]')) {
        return;
      }

      event.preventDefault();
      setBusy(form, true);
      var id = form.getAttribute('data-product-id') || (form.querySelector('[name="product_id"]') || {}).value;
      var qty = form.querySelector('[name="quantity"]');
      var variation = {};
      qsa('input[type="radio"]:checked', form).forEach(function (input) {
        if (input.name && input.name.indexOf('attribute_') === 0) {
          variation[input.name] = input.value;
        }
      });
      addToCart(id, qty ? qty.value : 1, variation)
        .then(function (summary) {
          afterCartMutation(summary, text('added', 'Added to cart.'));
        })
        .catch(function (error) {
          toast(errorMessage(error), 'error');
        })
        .finally(function () {
          setBusy(form, false);
        });
      return;
    }

    if (form.matches('[data-agency-commerce-coupon]')) {
      event.preventDefault();
      var couponInput = form.querySelector('[name="coupon_code"]');
      if (couponInput && couponInput.value) {
        setBusy(form, true);
        request('/cart/coupons', { method: 'POST', body: { code: couponInput.value } })
          .then(function (summary) {
            updateCartCounts(summary);
            toast(text('updated', 'Cart updated.'), 'success');
            window.location.reload();
          })
          .catch(function (error) {
            toast(errorMessage(error), 'error');
          })
          .finally(function () {
            setBusy(form, false);
          });
      }
      return;
    }

    if (form.matches('[data-agency-commerce-auth]')) {
      event.preventDefault();
      setBusy(form, true);
      var mode = form.getAttribute('data-mode') || 'login';
      var data = Object.fromEntries(new FormData(form).entries());
      var path = mode === 'register' ? '/auth/register' : (mode === 'lost' ? '/auth/lost-password' : '/auth/login');

      request(path, { method: 'POST', body: data })
        .then(function (payload) {
          if (payload && payload.nonce) {
            config.nonce = payload.nonce;
          }
          toast(mode === 'register' ? text('registerSuccess', 'Account created.') : text('loginSuccess', 'Signed in.'), 'success');
          if (payload && payload.redirect) {
            window.location.href = payload.redirect;
          } else {
            window.location.reload();
          }
        })
        .catch(function (error) {
          toast(errorMessage(error), 'error');
        })
        .finally(function () {
          setBusy(form, false);
        });
    }
  });

  document.addEventListener('change', function (event) {
    var input = event.target;
    if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement)) {
      return;
    }

    var line = input.closest('[data-line-key]');
    if (line && input.name && input.name.indexOf('quantity[') === 0) {
      var lineKey = line.getAttribute('data-line-key');
      setBusy(line, true);
      request('/cart/items/' + encodeURIComponent(lineKey), {
        method: 'PATCH',
        body: { quantity: Number(input.value) || 0 }
      })
        .then(function (summary) {
          updateCartCounts(summary);
          toast(text('updated', 'Cart updated.'), 'success');
          window.location.reload();
        })
        .catch(function (error) {
          toast(errorMessage(error), 'error');
        })
        .finally(function () {
          setBusy(line, false);
        });
      return;
    }

    var sort = input.closest('[data-agency-commerce-sort], [data-agency-commerce-review-sort]');
    if (sort) {
      var sortForm = sort.closest('form');
      if (sortForm) {
        if (sortForm.requestSubmit) {
          sortForm.requestSubmit();
        } else {
          sortForm.submit();
        }
      }
      return;
    }

    var filterForm = input.closest('form[data-agency-commerce-filters]');
    if (filterForm && filterForm.getAttribute('data-auto-submit') !== 'false') {
      if (filterForm.requestSubmit) {
        filterForm.requestSubmit();
      }
    }
  });

  document.addEventListener('click', function (event) {
    var target = event.target;
    if (!(target instanceof Element)) {
      return;
    }

    var open = target.closest('[data-agency-commerce-cart-open]');
    if (open) {
      event.preventDefault();
      openCart();
      return;
    }

    var close = target.closest('[data-agency-commerce-cart-close], [data-agency-commerce-cart-drawer] [data-dialog-close]');
    if (close) {
      event.preventDefault();
      closeCart();
      return;
    }

    var remove = target.closest('.agency-ui-cart-item__remove');
    if (remove) {
      var line = remove.closest('[data-line-key]');
      if (line) {
        event.preventDefault();
        var key = line.getAttribute('data-line-key');
        setBusy(line, true);
        request('/cart/items/' + encodeURIComponent(key), { method: 'DELETE' })
          .then(function (summary) {
            updateCartCounts(summary);
            toast(text('removed', 'Removed from cart.'), 'success');
            window.location.reload();
          })
          .catch(function (error) {
            toast(errorMessage(error), 'error');
          })
          .finally(function () {
            setBusy(line, false);
          });
      }
      return;
    }

    var wishlist = target.closest('.agency-ui-product-card__wishlist, [data-agency-commerce-wishlist]');
    if (wishlist) {
      var card = wishlist.closest('[data-product-id]');
      var productId = wishlist.getAttribute('data-product-id') || (card ? card.getAttribute('data-product-id') : '');
      if (!productId) {
        return;
      }
      event.preventDefault();
      setBusy(wishlist, true);
      request('/wishlist', { method: 'POST', body: { product_id: Number(productId), action: 'toggle' } })
        .then(function (payload) {
          var saved = (payload.ids || []).indexOf(Number(productId)) !== -1;
          wishlist.setAttribute('aria-pressed', saved ? 'true' : 'false');
          toast(saved ? text('wishlistAdded', 'Saved to your wishlist.') : text('wishlistRemoved', 'Removed from your wishlist.'), 'success');
        })
        .catch(function (error) {
          toast(errorMessage(error), 'error');
        })
        .finally(function () {
          setBusy(wishlist, false);
        });
      return;
    }

    var couponApply = target.closest('[data-agency-commerce-coupon-apply]');
    if (couponApply) {
      var couponRoot = couponApply.closest('[data-agency-commerce-coupon]');
      var couponField = couponRoot ? couponRoot.querySelector('[name="coupon_code"]') : null;
      if (couponField && couponField.value) {
        event.preventDefault();
        setBusy(couponRoot, true);
        request('/cart/coupons', { method: 'POST', body: { code: couponField.value } })
          .then(function (summary) {
            updateCartCounts(summary);
            toast(text('updated', 'Cart updated.'), 'success');
            window.location.reload();
          })
          .catch(function (error) {
            toast(errorMessage(error), 'error');
          })
          .finally(function () {
            setBusy(couponRoot, false);
          });
      }
      return;
    }

    var dismiss = target.closest('[data-agency-commerce-dismiss]');
    if (dismiss) {
      var bar = dismiss.closest('[data-agency-commerce-announcement]');
      if (bar) {
        bar.setAttribute('hidden', 'hidden');
        try {
          window.localStorage.setItem('agency-commerce-announcement-dismissed', '1');
        } catch (ignore) {
          // Storage can be unavailable in private contexts.
        }
      }
    }
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      closeCart();
    }
  });

  try {
    if (window.localStorage.getItem('agency-commerce-announcement-dismissed') === '1') {
      qsa('[data-agency-commerce-announcement]').forEach(function (bar) {
        bar.setAttribute('hidden', 'hidden');
      });
    }
  } catch (ignore) {
    // Storage can be unavailable in private contexts.
  }

  window.agencyCommerceApi = {
    request: request,
    cart: function () { return request('/cart'); },
    addToCart: addToCart,
    updateCart: function (key, quantity) {
      return request('/cart/items/' + encodeURIComponent(key), { method: 'PATCH', body: { quantity: quantity } });
    },
    removeCart: function (key) {
      return request('/cart/items/' + encodeURIComponent(key), { method: 'DELETE' });
    },
    applyCoupon: function (code) {
      return request('/cart/coupons', { method: 'POST', body: { code: code } });
    },
    removeCoupon: function (code) {
      return request('/cart/coupons/' + encodeURIComponent(code), { method: 'DELETE' });
    },
    wishlist: function () { return request('/wishlist'); },
    wishlistToggle: function (productId) {
      return request('/wishlist', { method: 'POST', body: { product_id: productId, action: 'toggle' } });
    },
    openCart: openCart,
    closeCart: closeCart
  };
})();
