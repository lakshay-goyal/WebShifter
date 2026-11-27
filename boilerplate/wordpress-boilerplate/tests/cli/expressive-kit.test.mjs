import { describe, expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = resolve(import.meta.dir, '../..');
const THEME = join(ROOT, 'wordpress/themes/agency-block-theme');
const COMPONENTS = join(ROOT, 'modules/components/components');
const read = (path) => readFileSync(path, 'utf8');
const json = (path) => JSON.parse(read(path));
const styleFiles = readdirSync(join(THEME, 'styles')).filter((name) => name.endsWith('.json'));
const themeSources = [['theme.json', json(join(THEME, 'theme.json'))], ...styleFiles.map((name) => [`styles/${name}`, json(join(THEME, 'styles', name))])];

function families(theme) {
  return theme.settings?.typography?.fontFamilies ?? [];
}

function luminance(hex) {
  const channels = [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255)
    .map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe('self-hosted fonts', () => {
  const registry = json(join(THEME, 'assets/fonts/fonts.json'));

  test('every registry font ships a woff2 file and an OFL licence', () => {
    expect(registry.fonts.length).toBeGreaterThanOrEqual(8);
    for (const font of registry.fonts) {
      expect(font.license).toBe('OFL-1.1');
      expect(font.file).toMatch(/^[a-z0-9-]+\/[a-z0-9.-]+\.woff2$/);
      expect(existsSync(join(THEME, 'assets/fonts', font.file))).toBe(true);
      const licence = join(THEME, 'assets/fonts', font.id, 'LICENSE');
      expect(existsSync(licence)).toBe(true);
      expect(read(licence)).toContain('SIL Open Font License');
    }
  });

  test('theme.json and every style variation reference only existing, swap-displayed local files', () => {
    for (const [label, theme] of themeSources) {
      for (const family of families(theme)) {
        for (const face of family.fontFace ?? []) {
          expect(face.fontDisplay, `${label} ${family.slug}`).toBe('swap');
          for (const src of face.src) {
            expect(src, label).toMatch(/^file:\.\/assets\/fonts\/[a-z0-9-]+\/[a-z0-9.-]+\.woff2$/);
            expect(existsSync(join(THEME, src.slice('file:./'.length))), `${label} → ${src}`).toBe(true);
          }
          // The family stack must name the face first and keep a system fallback.
          expect(family.fontFamily).toContain(face.fontFamily);
          expect(family.fontFamily).toMatch(/(sans-serif|serif|monospace)\s*$/);
        }
      }
    }
  });

  test('headings read the display slug so a variation can swap all display type', () => {
    const theme = json(join(THEME, 'theme.json'));
    expect(theme.styles.elements.heading.typography.fontFamily).toBe('var:preset|font-family|display');
    expect(families(theme).find((family) => family.slug === 'body').fontFace.length).toBe(1);
  });

  test('the token generator rejects remote or non-woff2 font sources', () => {
    const dir = mkdtempSync(join(tmpdir(), 'agency-font-tokens-'));
    try {
      const tokens = json(join(ROOT, 'packages/design-tokens/tokens.json'));
      for (const src of ['https://fonts.example.com/inter.woff2', 'file:./assets/fonts/inter/inter.ttf', 'file:./../../secret.woff2']) {
        tokens.fontFace = { display: [{ fontFamily: 'Inter', src: [src] }] };
        writeFileSync(join(dir, 'tokens.json'), JSON.stringify(tokens));
        const result = spawnSync(process.execPath, [join(ROOT, 'packages/design-tokens/bin/generate.mjs'), '--tokens', join(dir, 'tokens.json'), '--out', join(dir, 'out')], { encoding: 'utf8' });
        expect(result.status, src).not.toBe(0);
        expect(result.stderr + result.stdout).toMatch(/woff2/);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('style variations', () => {
  test('ships at least bold-dtc, editorial and playful with real display type, palette and shape', () => {
    for (const slug of ['bold-dtc', 'editorial', 'playful']) expect(styleFiles).toContain(`${slug}.json`);
    const basePalette = json(join(THEME, 'theme.json')).settings.color.palette.map((color) => color.slug);
    for (const name of styleFiles) {
      const variation = json(join(THEME, 'styles', name));
      expect(variation.version).toBe(3);
      expect(typeof variation.title).toBe('string');
      const slugs = families(variation).map((family) => family.slug);
      expect(slugs).toEqual(['body', 'display', 'mono']);
      const display = families(variation).find((family) => family.slug === 'display');
      expect(display.fontFace?.length, name).toBeGreaterThan(0);
      expect(display.fontFamily.startsWith('Inter') || display.fontFamily.startsWith("'Inter'"), `${name} display must not be the template Inter`).toBe(false);
      expect(variation.settings.color.palette.map((color) => color.slug)).toEqual(basePalette);
      expect(variation.settings.custom.radius).toBeDefined();
      expect(variation.styles.elements.heading.typography.fontFamily).toBe('var:preset|font-family|display');
      expect(variation.styles.elements.button.border.radius).toBeDefined();
    }
  });

  test('variation palettes keep WCAG AA text contrast', () => {
    for (const name of styleFiles) {
      const colors = Object.fromEntries(json(join(THEME, 'styles', name)).settings.color.palette.map((color) => [color.slug, color.color]));
      for (const [fg, bg] of [['contrast', 'surface'], ['contrast', 'base'], ['muted', 'surface'], ['base', 'primary'], ['base', 'primary-hover'], ['primary', 'surface'], ['contrast', 'tertiary'], ['contrast', 'secondary']]) {
        expect(contrast(colors[fg], colors[bg]), `${name}: ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe('expressive block styles and patterns', () => {
  const css = read(join(THEME, 'style.css'));
  const registration = read(join(THEME, 'inc/expressive.php'));

  test('every registered block style has CSS and the theme loads the registration', () => {
    expect(read(join(THEME, 'functions.php'))).toContain("inc/expressive.php");
    const names = [...registration.matchAll(/'(agency-[a-z-]+)' => __\(/g), ...registration.matchAll(/'name' => '(agency-[a-z-]+)'/g)].map((match) => match[1]);
    expect(names).toEqual(expect.arrayContaining(['agency-wave-bottom', 'agency-wave-top', 'agency-blob', 'agency-sticker', 'agency-stat-chip']));
    for (const name of new Set(names)) expect(css, name).toContain(`.is-style-${name}`);
    expect(css).toMatch(/prefers-reduced-motion: no-preference[\s\S]*is-style-agency-sticker:hover/);
  });

  const patterns = ['store-bold-dtc.php', 'store-poster-drop.php', 'store-playful-campaign.php'];
  const storefrontRegistry = read(join(THEME, 'inc/storefront.php'));

  test.each(patterns)('%s uses real blocks, valid attributes and only marked slot copy', (file) => {
    // Only the rendered block markup, not the PHP header that documents the rules.
    const source = read(join(THEME, 'patterns', file)).split('?>').slice(1).join('?>');
    expect(source).not.toMatch(/lorem|ipsum|dolor sit/i);
    expect(source).not.toMatch(/★|\b\d(\.\d)? ?stars?\b|\d+ reviews|countdown|ends in|only \d+ left/i);
    expect(source).toContain('[Slot:');
    for (const match of source.matchAll(/<!-- wp:([a-z-]+\/[a-z-]+) (\{.*?\}) \/?-->/g)) {
      const [, block, raw] = match;
      const attributes = JSON.parse(raw);
      if (block.startsWith('agency-ui/')) {
        const id = block.slice('agency-ui/'.length);
        const manifestPath = join(COMPONENTS, id, 'component.json');
        expect(existsSync(manifestPath), block).toBe(true);
        const manifest = json(manifestPath);
        const names = new Set([...manifest.props.map((prop) => prop.name), ...Object.keys(manifest.slots)]);
        for (const key of Object.keys(attributes)) expect(names.has(key), `${block}.${key}`).toBe(true);
        for (const prop of manifest.props) {
          if (prop.values && attributes[prop.name] !== undefined) expect(prop.values, `${block}.${prop.name}`).toContain(attributes[prop.name]);
        }
      }
      if (block.startsWith('agency-storefront/')) {
        expect(storefrontRegistry, block).toContain(`'${block.slice('agency-storefront/'.length)}' =>`);
      }
    }
  });
});

describe('expressive components', () => {
  test('new primitives exist and keep decoration out of the accessibility tree', () => {
    const decorative = {
      'shape-divider': 'aria-hidden="true"',
      'layered-media': 'agency-ui-layered-media__type" aria-hidden="true"',
      'display-heading': 'agency-ui-display-heading__echo" aria-hidden="true"',
    };
    for (const [id, marker] of Object.entries(decorative)) {
      expect(read(join(COMPONENTS, id, 'render.php'))).toContain(marker);
    }
    expect(existsSync(join(COMPONENTS, 'sticker/component.json'))).toBe(true);
    expect(json(join(COMPONENTS, 'shape-divider/component.json')).props.find((prop) => prop.name === 'shape').values)
      .toEqual(['wave', 'drip', 'blob', 'zigzag', 'curve']);
    expect(json(join(COMPONENTS, 'product-card/component.json')).props.find((prop) => prop.name === 'tone').values).toContain('accent');
  });

  test('marquee autoplay is opt-in, announced once, pausable and reduced-motion safe', () => {
    const manifest = json(join(COMPONENTS, 'marquee/component.json'));
    expect(manifest.props.find((prop) => prop.name === 'autoplay').default).toBe(false);
    const render = read(join(COMPONENTS, 'marquee/render.php'));
    expect(render).toContain("' aria-hidden=\"true\"'");
    expect(render).toContain('tabindex="-1"');
    expect(render).toContain('agency-ui-marquee__toggle');
    const css = read(join(COMPONENTS, 'marquee/style.css'));
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*agency-ui-marquee__track \{ animation: none/);
    expect(css).toMatch(/:focus-within \.agency-ui-marquee__track/);
    expect(css).toMatch(/__toggle:checked ~ \.agency-ui-marquee__viewport \.agency-ui-marquee__track/);
  });

  test('image-bearing renderers emit srcset through wp_get_attachment_image()', () => {
    for (const id of ['image', 'hero', 'media-gallery', 'collection-grid', 'layered-media']) {
      expect(read(join(COMPONENTS, id, 'render.php')), id).toContain('wp_get_attachment_image(');
    }
    for (const dir of readdirSync(COMPONENTS)) {
      expect(read(join(COMPONENTS, dir, 'render.php')), dir).not.toContain('wp_get_attachment_image_url');
    }
    expect(read(join(THEME, 'sections/product-gallery.php'))).toContain("'id' => (int) $imageId");
    expect(read(join(ROOT, 'modules/commerce/lib/Templates.php'))).toContain("'imageId' => (int) ($product['image']['id'] ?? 0)");
  });
});
