/* Marquee: opt-in motion. Runs only for data-mode="motion" when prefers-reduced-motion allows it.
   Without this script (or with reduced motion) the list stays static and wraps. Initializes once. */
(function () {
  var query = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function setPaused(root, toggle, paused) {
    root.dataset.state = paused ? 'paused' : 'running';
    toggle.setAttribute('aria-pressed', paused ? 'true' : 'false');
    toggle.textContent = paused ? (toggle.dataset.resumeLabel || 'Resume animation') : (toggle.dataset.pauseLabel || 'Pause animation');
  }
  function apply(root, toggle) {
    var items = root.querySelectorAll('.ss-marquee-list:not([data-marquee-repeat]) > .ss-marquee-item').length;
    if ((query && query.matches) || items < 2) {
      root.dataset.state = 'static';
      toggle.hidden = true;
      return;
    }
    toggle.hidden = false;
    setPaused(root, toggle, root.dataset.state === 'paused');
  }
  document.querySelectorAll('.ss-marquee[data-mode="motion"]').forEach(function (root) {
    if (root.dataset.ssReady) return;
    root.dataset.ssReady = 'true';
    var toggle = root.querySelector('[data-marquee-toggle]');
    if (!toggle) return;
    toggle.addEventListener('click', function () { setPaused(root, toggle, root.dataset.state !== 'paused'); });
    apply(root, toggle);
    if (query && query.addEventListener) query.addEventListener('change', function () { apply(root, toggle); });
  });
})();
