#!/usr/bin/env node
// Independent visual judge. Sends the build + reference contact-sheet panels, plus the agency's
// quality-bar exemplars (the owner's 12 annotated reference images), to a SEPARATE
// vision-model session (model claude-opus-5-5) with none of the builder's context: only the
// screenshots, the client's industry facts and judge-prompt.md. Runs N (default 3, odd) independent
// requests, takes the per-category median and writes a runner-signed
// context/evidence/quality/judge.json. quality.py takes art direction, distinctiveness, reference
// translation and brand from this record, never from review.json.
//
// Backends (--backend, or AGENCY_JUDGE_BACKEND):
//   claude-cli (default): the logged-in Claude Code CLI, one isolated `claude -p` process per run
//                         (lib/claude-cli.mjs). No ANTHROPIC_API_KEY needed.
//   api:                  the Anthropic Messages API through @anthropic-ai/sdk, key from ANTHROPIC_API_KEY
//                         (CI uses this).
//
//   node packages/verify/visual-judge.mjs [--runs 3] [--effort high] [--backend claude-cli|api] [--exemplars <dir>] [--dry-run]
//
// Exemplars are found by findExemplars(): .agents/harness/exemplars/ in a client repo, else the
// monorepo's boilerplate/ folder; --exemplars <dir> overrides. They go in their own labelled block
// with a reserved budget (EXEMPLAR_LIMITS in lib/common.mjs); images over 2000px on a side are downscaled in the
// Playwright Chromium already used by capture.mjs (skipped and recorded if it is unavailable).
// Their file hashes are recorded in judge.json `exemplars`.
//
// Exit 0: record written and the visual bar is cleared. Exit 2: record written, bar not cleared.
// SYNC: identical in shopify-boilerplate and wordpress-boilerplate.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  CONTACT_SHEETS, JUDGE, OBSERVATIONS, loadPlan, anthropicClient, findExemplars, selectExemplars, harnessFingerprints, main, now, packageDir,
  parseArgs, projectInfo, readJson, rel, repoRoot, runnerKey, sha256, sign, verify, writeJson,
} from './lib/common.mjs';
import { runClaudeCliJudge } from './lib/claude-cli.mjs';

export const MODEL = 'claude-opus-5-5';
export const BACKENDS = ['claude-cli', 'api'];
export const CATEGORIES = ['distinctiveness', 'industry_fit', 'reference_translation', 'typography', 'imagery', 'rhythm'];
// Must match TEMPLATE_SIGNS in .agents/harness/quality.py.
export const TEMPLATE_SIGNS = ['starter_hero_composition', 'starter_section_order', 'default_palette', 'default_typography', 'placeholder_or_stock_imagery', 'generic_copy', 'uniform_card_grid', 'unchanged_header_footer', 'default_spacing_rhythm', 'no_signature_moment'];
// Request budget (API: <=100 images, 32 MB body; base64 adds a third, so raw bytes stay <= 22 MB in total).
// Exemplars get a reserved slice so they never starve build panels; panels get what remains.
const MAX_IMAGES = 60; const MAX_TOTAL_BYTES = 22 * 1024 * 1024;
export const EXEMPLAR_HEADER = "AGENCY QUALITY BAR EXEMPLARS. These are NOT the client's references and NOT the build. They are third-party study images showing the agency's minimum level of bold, industry-specific art direction. Judge the build's ambition against them; never reward copying their branding, artwork or copy.";

const schema = {
  type: 'object', additionalProperties: false, required: ['scores', 'template_signs', 'rationale', 'fixes'],
  properties: {
    scores: { type: 'object', additionalProperties: false, required: CATEGORIES, properties: Object.fromEntries(CATEGORIES.map((c) => [c, { type: 'number' }])) },
    template_signs: { type: 'object', additionalProperties: false, required: TEMPLATE_SIGNS, properties: Object.fromEntries(TEMPLATE_SIGNS.map((s) => [s, { type: 'boolean' }])) },
    rationale: { type: 'string' },
    fixes: { type: 'array', items: { type: 'string' } },
  },
};
const half = (v) => Math.min(4, Math.max(0, Math.round(Number(v) * 2) / 2));
export const median = (values) => { const s = [...values].sort((a, b) => a - b); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };

/** Same derivation quality.py applies (validate_judge). */
export function derive(med, signs) {
  return {
    distinctiveness: signs.length ? Math.min(med.distinctiveness, 2) : med.distinctiveness,
    art_direction: Math.floor(((med.typography + med.imagery + med.rhythm) / 3) * 2) / 2,
    references: med.reference_translation,
    brand: med.industry_fit,
  };
}

function selectImages(root, manifest, budget = MAX_TOTAL_BYTES) {
  // Priority: first slice of every build/reference panel, then deeper slices; stop at the budget.
  const queue = [];
  for (let depth = 0; depth < 4; depth += 1) {
    for (const sheet of manifest.sheets) {
      for (const [role, rows] of [['BUILD', sheet.build], ['REFERENCE', sheet.references]]) {
        for (const row of rows) if (row.panels[depth]) queue.push({ label: `${sheet.kind === 'key-states' ? 'KEY STATE' : role} | page type: ${sheet.kind} | ${row.caption} | ${row.width}px | slice ${depth + 1}`, ref: row.panels[depth] });
      }
    }
  }
  for (const image of manifest.moodboard || []) queue.push({ label: 'REFERENCE | moodboard image', ref: image });
  const chosen = []; let bytes = 0;
  for (const item of queue) {
    const file = path.join(root, item.ref.path); if (!existsSync(file)) continue;
    const data = readFileSync(file); if (sha256(data) !== item.ref.sha256) throw new Error('contact-sheet panel changed after it was built: ' + item.ref.path);
    if (chosen.length >= MAX_IMAGES || bytes + data.length > budget) break;
    const ext = path.extname(file).toLowerCase();
    chosen.push({ ...item, data, media_type: ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg' }); bytes += data.length;
  }
  return chosen;
}

function exemplarDirLabel(root, found) {
  if (!found.dir) return null;
  const relative = rel(root, found.dir);
  return found.source === 'override' && relative.startsWith('../..') ? path.basename(found.dir) : relative || '.';
}

/** Messages API backend: returns a function that makes one fresh request per call. */
async function apiJudge(request) {
  const { Anthropic, client } = await anthropicClient();
  return async () => {
    let response;
    try { response = await client.beta.messages.create(request); } catch (error) {
      if (error instanceof Anthropic.AuthenticationError) throw new Error('ANTHROPIC_API_KEY is missing or invalid (or drop --backend api to use the logged-in Claude CLI)');
      if (error instanceof Anthropic.RateLimitError) throw new Error('rate limited by the Anthropic API; retry later');
      if (error instanceof Anthropic.APIError) throw new Error(`Anthropic API error ${error.status}: ${error.message}`);
      throw error;
    }
    if (response.stop_reason === 'refusal') throw new Error('judge request was refused: ' + JSON.stringify(response.stop_details));
    if (response.stop_reason === 'max_tokens') throw new Error('judge response hit max_tokens');
    const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    return { parsed: JSON.parse(text), served_model: response.model, usage: { input_tokens: response.usage.input_tokens, output_tokens: response.usage.output_tokens } };
  };
}

main(async () => {
  const args = parseArgs(); const root = repoRoot(); const key = runnerKey(root);
  const runs = Number(args.runs || 3); if (runs < 3 || runs % 2 === 0) throw new Error('--runs must be an odd number >= 3');
  const backend = String(args.backend || process.env.AGENCY_JUDGE_BACKEND || 'claude-cli');
  if (!BACKENDS.includes(backend)) throw new Error(`--backend must be one of: ${BACKENDS.join(', ')}`);
  const observations = readJson(path.join(root, OBSERVATIONS));
  if (!verify(observations, key, ['capture'])) throw new Error('observations.json is not signed by the capture runner');
  const manifest = readJson(path.join(root, CONTACT_SHEETS));
  const observationsSha = sha256(readFileSync(path.join(root, OBSERVATIONS)));
  if (manifest.observations_sha256 !== observationsSha) throw new Error('contact sheets are stale; rerun reference-diff.mjs after capture.mjs');
  const { plan } = loadPlan(root); const pre = plan.preflight || {};
  const brief = [`Industry: ${pre.industry}`, `Positioning: ${pre.positioning}`, `Locale: ${pre.locale}`, `Audience jobs: ${(pre.audience_jobs || []).join('; ')}`].join('\n');
  const promptTemplate = readFileSync(path.join(packageDir, 'judge-prompt.md'), 'utf8');
  const prompt = promptTemplate.replace('{{BRIEF}}', brief);
  const found = findExemplars({ root, dir: typeof args.exemplars === 'string' ? args.exemplars : undefined });
  if (!found.files.length) console.error('warning: no agency exemplars found (.agents/harness/exemplars/ or ../); judging without the quality-bar block');
  const exemplars = await selectExemplars(found);
  const images = selectImages(root, manifest, MAX_TOTAL_BYTES - exemplars.bytes);
  if (!images.some((i) => i.label.startsWith('BUILD'))) throw new Error('no build panels to judge');
  const exemplarRecord = { source: found.source, dir: exemplarDirLabel(root, found), files: exemplars.chosen.map((e) => e.record), skipped: exemplars.skipped };
  const content = [];
  if (exemplars.chosen.length) {
    content.push({ type: 'text', text: EXEMPLAR_HEADER });
    for (const image of exemplars.chosen) {
      content.push({ type: 'text', text: image.label });
      content.push({ type: 'image', source: { type: 'base64', media_type: image.media_type, data: image.data.toString('base64') } });
    }
    content.push({ type: 'text', text: 'END OF EXEMPLARS. The images below are the client build under review and the client\'s own references.' });
  }
  for (const image of images) {
    content.push({ type: 'text', text: image.label });
    content.push({ type: 'image', source: { type: 'base64', media_type: image.media_type, data: image.data.toString('base64') } });
  }
  content.push({ type: 'text', text: prompt });
  const request = {
    model: MODEL, max_tokens: 16000,
    thinking: { type: 'adaptive' },
    output_config: { effort: args.effort || 'high', format: { type: 'json_schema', schema } },
    // Refusal fallback: the API reroutes a declined request server-side; the served model is recorded.
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    messages: [{ role: 'user', content }],
  };
  if (args['dry-run']) {
    console.log(JSON.stringify({ outcome: 'dry_run', model: MODEL, backend, exemplars: { ...exemplarRecord, labels: exemplars.chosen.map((e) => e.label) }, images: images.map((i) => i.label), prompt }, null, 2));
    return;
  }

  const judgeOnce = backend === 'api' ? await apiJudge(request) : () => runClaudeCliJudge({ content, schema, model: MODEL, effort: args.effort || 'high' });
  const results = [];
  for (let i = 0; i < runs; i += 1) {
    // Each run is a fresh, stateless request: no shared conversation, no builder transcript.
    const { parsed, served_model, usage } = await judgeOnce();
    if (!parsed?.scores || !parsed?.template_signs) throw new Error('judge answer is missing scores or template_signs');
    results.push({
      scores: Object.fromEntries(CATEGORIES.map((c) => [c, half(parsed.scores[c])])),
      template_signs: Object.fromEntries(TEMPLATE_SIGNS.map((s) => [s, parsed.template_signs[s] === true])),
      rationale: String(parsed.rationale || ''), fixes: (parsed.fixes || []).map(String).slice(0, 5),
      served_model, usage,
    });
  }
  const med = Object.fromEntries(CATEGORIES.map((c) => [c, median(results.map((r) => r.scores[c]))]));
  const signs = TEMPLATE_SIGNS.filter((s) => results.filter((r) => r.template_signs[s]).length * 2 > results.length).sort();
  const derived = derive(med, signs);
  const hasReferences = manifest.sheets.some((s) => s.references.length) || (manifest.moodboard || []).length > 0;
  const blockers = [
    derived.art_direction < 3 && 'art_direction below 3', derived.distinctiveness < 3 && 'distinctiveness below 3',
    hasReferences && derived.references < 3 && 'reference translation below 3', derived.brand < 2.5 && 'industry fit below 2.5',
  ].filter(Boolean);
  const { clientId } = projectInfo(root); const fingerprints = harnessFingerprints(root);
  const record = {
    schema_version: 1, client_id: clientId, recorded_at: now(), model: MODEL, backend, builder_context: false,
    prompt_sha256: sha256(promptTemplate), brief, observations_sha256: observationsSha,
    source_fingerprint: fingerprints.source_fingerprint, input_fingerprint: fingerprints.input_fingerprint,
    contact_sheets: manifest.sheets.map((s) => s.sheet), images_sent: images.map((i) => ({ label: i.label, ...i.ref })), exemplars: exemplarRecord,
    runs: results, median: med, template_signs_present: signs, derived, blockers,
  };
  writeJson(path.join(root, JUDGE), sign(record, key, 'visual-judge'));
  console.log(JSON.stringify({ outcome: blockers.length ? 'below_bar' : 'cleared', median: med, derived, template_signs_present: signs, blockers, fixes: results.flatMap((r) => r.fixes).slice(0, 8) }, null, 2));
  if (blockers.length) process.exitCode = 2;
});
