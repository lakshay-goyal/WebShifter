/* Execute this function through the host's authorized read-only browser evaluator.
 * It does not navigate, write files, submit forms or claim screenshots/focus tests.
 * Save the returned JSON with the current source_fingerprint supplied by the agent.
 * data-quality-* attributes describe semantic roles, not styles or client content.
 */
function observeQualityPage() {
  const visible = (el) => {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.display !== "none" && s.visibility !== "hidden";
  };
  const hex = (value) => {
    const m = value.match(/^rgba?\(\s*(\d+)[, ]+\s*(\d+)[, ]+\s*(\d+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/);
    if (!m || (m[4] !== undefined && Number(m[4]) !== 1)) return null;
    return "#" + m.slice(1, 4).map(v => Number(v).toString(16).padStart(2, "0")).join("");
  };
  const background = (el) => {
    for (let p = el; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.backgroundImage !== "none" || (s.opacity && Number(s.opacity) !== 1)) return null;
      const c = hex(s.backgroundColor); if (c) return c;
    }
    return null; // A reviewer must resolve transparent/overlaid backgrounds; never assume white.
  };
  const root = document.querySelector("main") || document.body;
  const control_groups = {}, fonts = {}, regions = {}, color_pairs = [], unresolved_colors = [];
  for (const group of root.querySelectorAll("[data-quality-control-group]")) {
    const controls = [...group.querySelectorAll("input:not([type=hidden]),select,button,textarea,[role=button]")].filter(visible);
    control_groups[group.getAttribute("data-quality-control-group")] = controls.map(el => el.getBoundingClientRect().height);
  }
  for (const el of root.querySelectorAll("[data-quality-font-role]")) {
    if (visible(el)) fonts[el.getAttribute("data-quality-font-role")] = getComputedStyle(el).fontFamily;
  }
  for (const el of root.querySelectorAll("[data-quality-content]")) {
    if (visible(el)) regions[el.getAttribute("data-quality-content")] = el.innerText;
  }
  for (const el of root.querySelectorAll("[data-quality-contrast]")) {
    if (!visible(el)) continue;
    const fg = hex(getComputedStyle(el).color), bg = background(el), kind = el.getAttribute("data-quality-contrast");
    if (fg && bg) color_pairs.push({kind, foreground:fg, background:bg, font_size:Number(getComputedStyle(el).fontSize.replace('px','')), font_weight:Number(getComputedStyle(el).fontWeight)});
    else unresolved_colors.push({kind, text:el.textContent.slice(0, 80)});
  }
  const images = [...root.querySelectorAll("img")].filter(visible);
  return {
    url: location.href,
    viewport: {width: innerWidth, height: innerHeight},
    document_width: document.documentElement.scrollWidth,
    text: root.innerText,
    headings: [...root.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter(visible).map(el => ({level:Number(el.tagName[1]),text:el.innerText})),
    media_roles: [...new Set(images.map(el => el.getAttribute("data-media-role")).filter(Boolean))],
    media_source_hashes: [...new Set(images.map(el => el.getAttribute("data-source-sha256")).filter(Boolean))],
    broken_images: images.filter(el => !el.complete || el.naturalWidth === 0).map(el => ({src:el.currentSrc,alt:el.alt})),
    overflowing_images: images.filter(el => {const r=el.getBoundingClientRect();if (!(r.left < -1 || r.right > innerWidth+1)) return false; for (let p=el.parentElement;p && p!==root;p=p.parentElement){const s=getComputedStyle(p);if (['hidden','clip','auto','scroll'].includes(s.overflowX)){const b=p.getBoundingClientRect();if(b.left>=-1 && b.right<=innerWidth+1)return false;}} return true;}).map(el => ({src:el.currentSrc,alt:el.alt})),
    control_groups, fonts, regions, color_pairs, unresolved_colors,
    limitation: "DOM measurements only. Scroll/loaded assets, focus, keyboard, zoom, crop accuracy, native behavior, truth and real provider outcomes need actual tests and review."
  };
}
