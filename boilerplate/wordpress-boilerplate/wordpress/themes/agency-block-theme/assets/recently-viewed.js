/**
 * Recently viewed products, kept in the shopper's browser like the Shopify storefront
 * (apps/storefront/app/lib/recently-viewed.ts). No cookie, so pages stay cacheable.
 * Product pages record their id; each [data-agency-recently-viewed] placeholder is filled
 * from GET agency/v1/recently-viewed and stays hidden when there is nothing to show.
 */
(() => {
  const config = window.agencyRecentlyViewed;
  if (!config || !config.endpoint) return;
  const KEY = 'agency:recently-viewed';
  const max = Number(config.max) || 15;

  const storage = (() => {
    try { const s = window.localStorage; s.getItem(KEY); return s; } catch { return null; }
  })();

  const read = () => {
    if (!storage) return [];
    try {
      const parsed = JSON.parse(storage.getItem(KEY) || '[]');
      return Array.isArray(parsed) ? parsed.filter((id) => Number.isInteger(id) && id > 0).slice(0, max) : [];
    } catch { return []; }
  };

  const record = (id) => {
    if (!storage || !Number.isInteger(id) || id <= 0) return;
    const next = [id, ...read().filter((value) => value !== id)].slice(0, max);
    try { storage.setItem(KEY, JSON.stringify(next)); } catch { /* storage full or blocked: skip */ }
  };

  const fill = async (slot, history) => {
    const exclude = Number(slot.dataset.exclude) || 0;
    const ids = history.filter((id) => id !== exclude);
    if (!ids.length) return;
    const url = new URL(config.endpoint, window.location.href);
    url.searchParams.set('ids', ids.join(','));
    url.searchParams.set('exclude', String(exclude));
    url.searchParams.set('limit', slot.dataset.limit || '4');
    url.searchParams.set('columns', slot.dataset.columns || '4');
    try {
      const response = await fetch(url, { credentials: 'omit', headers: { Accept: 'application/json' } });
      if (!response.ok) return;
      const data = await response.json();
      if (typeof data.html !== 'string' || !data.html.trim()) return;
      slot.innerHTML = data.html;
      slot.hidden = false;
    } catch { /* network error: leave the section hidden */ }
  };

  const start = () => {
    // Read before recording so the current product never lists itself.
    const history = read();
    document.querySelectorAll('[data-agency-recently-viewed]').forEach((slot) => { fill(slot, history); });
    record(Number(config.current));
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
