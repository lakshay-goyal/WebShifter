/* Scroll reveal: arms .ss-reveal elements only when IntersectionObserver exists and motion is allowed.
   Content is never hidden from assistive technology; focus inside reveals immediately. Initializes once. */
(function () {
  if (!('IntersectionObserver' in window) || !window.matchMedia || !window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
  var items = Array.prototype.slice.call(document.querySelectorAll('.ss-reveal:not([data-ss-ready])'));
  if (!items.length) return;
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.setAttribute('data-revealed', '');
      observer.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -10% 0px', threshold: 0.1 });
  items.forEach(function (el) {
    el.dataset.ssReady = 'true';
    // Never hide or animate content that is already on screen at load: no flash, no mid-fade state.
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    var group = el.closest('[data-reveal-stagger]');
    if (group) {
      var index = Array.prototype.indexOf.call(group.querySelectorAll('.ss-reveal'), el);
      el.style.setProperty('--ss-reveal-delay', Math.min(index, 6) * 80 + 'ms');
    }
    el.setAttribute('data-reveal-armed', '');
    el.addEventListener('focusin', function () { el.setAttribute('data-revealed', ''); observer.unobserve(el); });
    observer.observe(el);
  });
})();
