// MJML compile wrapper (PRD §14.1–14.3). Verified against mjml 5.4.1:
//  - strict validation throws a ValidationError listing every problem with its line;
//  - mj-include is ignored unless `ignoreIncludes: false` (the PRD's "allowIncludes" name does not exist);
//  - includes resolve only through `includePath`, which we restrict to the store's design/ directory;
//  - with beautify and minify off, Liquid placeholders ({{ }}, {% %}) pass through unaltered, including in href attributes.
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
export const MJML_VERSION = require('mjml/package.json').version;
/** The one include every email source uses, relative to templates/<email_id>/<lang>/source.mjml. */
export const THEME_INCLUDE = '<mj-include path="../../../design/theme.mjml" />';

/**
 * Compile MJML in strict mode.
 * @param {string} source MJML text
 * @param {{filePath:string, designDir?:string}} opts filePath: absolute path of the source (for error lines and
 *   relative includes); designDir: absolute path of the store's design/ directory (the only allowed include root).
 * @returns {Promise<{ok:true, html:string} | {ok:false, errors:{line:number|null, tag:string|null, message:string}[]}>}
 */
export async function compileMjml(source, { filePath, designDir } = {}) {
  const mjml2html = require('mjml');
  try {
    const res = await mjml2html(source, {
      validationLevel: 'strict', beautify: false, minify: false, keepComments: false,
      filePath: filePath ?? path.join(process.cwd(), 'source.mjml'),
      ignoreIncludes: !designDir, ...(designDir ? { includePath: [designDir] } : {}),
    });
    return { ok: true, html: res.html };
  } catch (err) {
    const list = Array.isArray(err.errors) && err.errors.length ? err.errors : null;
    if (list) return { ok: false, errors: list.map((e) => ({ line: e.line ?? null, tag: e.tagName ?? null, message: e.message ?? String(e.formattedMessage) })) };
    const lines = String(err.message).split('\n').map((l) => l.trim()).filter((l) => l && !/^ValidationError:?$/.test(l));
    return { ok: false, errors: lines.map((l) => ({ line: Number(/Line (\d+)/.exec(l)?.[1]) || null, tag: /\((mj-[a-z-]+)\)/.exec(l)?.[1] ?? null, message: l.replace(/^Line \d+ of .*?\(/, '(') })) };
  }
}
