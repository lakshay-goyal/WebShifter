// Parse checks for transpiled templates, one per target syntax (blueprint §3.10: "the transpiled template parses in
// the target syntax"). Liquid output is parsed by LiquidJS; Django-style and Handlebars output is checked by strict
// structural checkers that accept exactly the forms kit/lib/transpile.mjs can emit and nothing else.
import { Liquid } from 'liquidjs';
import { parsePlaceholders, resolvePlaceholders } from './placeholders.mjs';

const IDENT = '[A-Za-z_][A-Za-z0-9_]*';
const PATH = `${IDENT}(?:\\.${IDENT})*`;
const STR = `"[^"]*"|'[^']*'`;
const NUM = '-?\\d+(?:\\.\\d+)?';

let liquidEngines = null;
function liquidEngine(syntax) {
  if (!liquidEngines) {
    const make = (extra) => {
      const e = new Liquid({ strictFilters: true, cache: false });
      for (const name of extra) e.registerFilter(name, (v) => v);
      return e;
    };
    // `money` is a Shopify filter; `money` and `url` are filters of the neutral syntax. LiquidJS knows neither.
    liquidEngines = { 'shopify-liquid': make(['money']), neutral: make(['money', 'url']) };
  }
  return liquidEngines[syntax];
}

function checkLiquid(text, syntax) {
  const errors = [];
  try { liquidEngine(syntax).parse(String(text)); } catch (err) { errors.push(`LiquidJS: ${String(err.message ?? err).split('\n')[0]}`); }
  if (syntax === 'neutral') {
    const p = parsePlaceholders(String(text));
    for (const e of [...p.errors, ...resolvePlaceholders(p.nodes).errors]) errors.push(e.message);
  }
  return errors;
}

const DJANGO_FILTER = `(?:default:(?:${STR})|upper|slice:':\\d+')`;
const DJANGO_OUTPUT = new RegExp(`^${PATH}(?:\\|${DJANGO_FILTER})*$`);
const DJANGO_IF = new RegExp(`^if ${PATH}(?: (?:==|!=|>=|<=|>|<) (?:${STR}|${NUM}|True|False))?$`);
const DJANGO_FOR = new RegExp(`^for ${IDENT} in ${PATH}(?:\\|slice:':\\d+')?$`);

function checkDjango(text) {
  const errors = [];
  const stack = [];
  const re = /\{\{([\s\S]*?)\}\}|\{%([\s\S]*?)%\}|\{#[^\n]*?#\}/g; // a Django comment is single-line
  let m;
  while ((m = re.exec(text))) {
    const raw = m[0];
    if (m[1] !== undefined) {
      if (!DJANGO_OUTPUT.test(m[1].trim())) errors.push(`Output is not a form the transpiler emits: ${raw}`);
    } else if (m[2] !== undefined) {
      const body = m[2].trim().replace(/\s+/g, ' ');
      if (DJANGO_IF.test(body)) stack.push({ tag: 'if', raw, inElse: false });
      else if (DJANGO_FOR.test(body)) stack.push({ tag: 'for', raw });
      else if (body === 'else') {
        const top = stack[stack.length - 1];
        if (!top || top.tag !== 'if' || top.inElse) errors.push('{% else %} without a matching {% if %}'); else top.inElse = true;
      } else if (body === 'endif' || body === 'endfor') {
        const want = body === 'endif' ? 'if' : 'for';
        const top = stack[stack.length - 1];
        if (!top || top.tag !== want) errors.push(`${raw} does not close a matching {% ${want} %}`); else stack.pop();
      } else errors.push(`Tag is not a form the transpiler emits: ${raw}`);
    } else errors.push(`Template comment is not allowed: ${raw.slice(0, 40)}`);
  }
  for (const open of stack) errors.push(`${open.raw} is never closed`);
  const stray = /\{\{|\}\}|\{%|%\}/.exec(text.replace(re, ''));
  if (stray) errors.push(`Unbalanced template delimiter "${stray[0]}"`);
  return errors;
}

const HBS_PATH = `(?:this(?:\\.${PATH})?|${PATH})`;
const HBS_OUTPUT = new RegExp(`^${HBS_PATH}$`);
const HBS_OPEN = new RegExp(`^#(if|each) ${HBS_PATH}$`);
const HBS_RESERVED = /^(else|if|each|unless|with|lookup|log)$/;

function checkHandlebars(text) {
  const errors = [];
  const stack = [];
  const re = /\{\{\{[\s\S]*?\}\}\}|\{\{([\s\S]*?)\}\}/g;
  let m;
  while ((m = re.exec(text))) {
    const raw = m[0];
    if (m[1] === undefined) { errors.push(`Unescaped output is not a form the transpiler emits: ${raw}`); continue; }
    const body = m[1];
    let t;
    if ((t = HBS_OPEN.exec(body))) stack.push({ tag: t[1], raw, inElse: false });
    else if (body === 'else') {
      const top = stack[stack.length - 1];
      if (!top || top.tag !== 'if' || top.inElse) errors.push('{{else}} without a matching {{#if}}'); else top.inElse = true;
    } else if (body === '/if' || body === '/each') {
      const want = body.slice(1);
      const top = stack[stack.length - 1];
      if (!top || top.tag !== want) errors.push(`${raw} does not close a matching {{#${want}}}`); else stack.pop();
    } else if (!HBS_OUTPUT.test(body) || HBS_RESERVED.test(body)) errors.push(`Expression is not a form the transpiler emits: ${raw}`);
  }
  for (const open of stack) errors.push(`${open.raw} is never closed`);
  const stray = /\{\{|\}\}/.exec(text.replace(re, ''));
  if (stray) errors.push(`Unbalanced template delimiter "${stray[0]}"`);
  return errors;
}

/**
 * Parse-check a transpiled text in its target syntax.
 * @param {string} text
 * @param {'neutral'|'shopify-liquid'|'klaviyo-django'|'handlebars'} syntax
 * @returns {{ok:boolean, errors:string[]}}
 */
export function checkSyntax(text, syntax) {
  const s = String(text);
  let errors;
  if (syntax === 'shopify-liquid' || syntax === 'neutral') errors = checkLiquid(s, syntax);
  else if (syntax === 'klaviyo-django') errors = checkDjango(s);
  else if (syntax === 'handlebars') errors = checkHandlebars(s);
  else throw new Error(`Unknown template syntax "${syntax}"`);
  return { ok: errors.length === 0, errors };
}
