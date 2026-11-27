/* Category carousel: optional progressive enhancement. Without it the rail is a native scroll area. */
(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  for (const root of document.querySelectorAll('[data-carousel]')) {
    if (root.dataset.carouselReady) continue;
    const track = root.querySelector('[data-carousel-track]');
    const controls = root.querySelector('[data-carousel-controls]');
    const prev = root.querySelector('[data-carousel-prev]');
    const next = root.querySelector('[data-carousel-next]');
    if (!track || !controls || !prev || !next) continue;
    root.dataset.carouselReady = 'true';
    const rtl = () => getComputedStyle(track).direction === 'rtl';
    const step = () => {
      const item = track.querySelector('li');
      const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      return item ? item.getBoundingClientRect().width + gap : track.clientWidth * 0.8;
    };
    const update = () => {
      const max = track.scrollWidth - track.clientWidth;
      const position = Math.abs(track.scrollLeft);
      controls.hidden = max <= 1;
      prev.disabled = position <= 1;
      next.disabled = position >= max - 1;
    };
    const move = (direction) => {
      const sign = rtl() ? -direction : direction;
      track.scrollBy({ left: sign * step(), behavior: reduce.matches ? 'auto' : 'smooth' });
    };
    prev.addEventListener('click', () => move(-1));
    next.addEventListener('click', () => move(1));
    track.addEventListener('scroll', update, { passive: true });
    new ResizeObserver(update).observe(track);
    update();
  }
})();
