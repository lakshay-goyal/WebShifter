// One finding shape for every validator, linter and the audit report (PRD §23.3).
import { sha256 } from './hash.mjs';

export const SEVERITIES = ['critical', 'warning', 'info'];
export const AREAS = ['workflow', 'content', 'template', 'tokens', 'integration', 'compliance', 'profile', 'plan', 'site', 'workbook', 'handoff', 'package'];

/**
 * @param {{check:string, severity:'critical'|'warning'|'info', area:string, artifact:string, location?:string,
 *          message:string, recommended_fix?:string, owner_skill:string, source?:'deterministic'|'review'}} f
 *   `artifact` is a POSIX path relative to the store directory.
 */
export function finding(f) {
  if (!f.check || !SEVERITIES.includes(f.severity) || !f.artifact || !f.message || !f.owner_skill) {
    throw new Error(`Malformed finding: ${JSON.stringify(f)}`);
  }
  const location = f.location ?? '';
  const key = (f.artifact.match(/(em_[a-z0-9_]+|wf_[a-z0-9_]+)/) || [f.artifact.split('/').pop()])[0];
  return {
    id: `${f.check}:${key}:${sha256(`${f.check}|${f.artifact}|${location}|${f.message}`).slice(0, 4)}`,
    check: f.check,
    severity: f.severity,
    area: f.area ?? 'package',
    artifact: f.artifact,
    location,
    message: f.message,
    recommended_fix: f.recommended_fix ?? '',
    blocks_deployment: f.severity === 'critical',
    owner_skill: f.owner_skill,
    source: f.source ?? 'deterministic',
  };
}

export function countBySeverity(findings) {
  const c = { critical: 0, warning: 0, info: 0 };
  for (const f of findings) c[f.severity] = (c[f.severity] || 0) + 1;
  return c;
}

/** Stable order: severity, then artifact, then check, then location. */
export function sortFindings(findings) {
  const rank = (s) => SEVERITIES.indexOf(s);
  return [...findings].sort((a, b) => rank(a.severity) - rank(b.severity)
    || a.artifact.localeCompare(b.artifact) || a.check.localeCompare(b.check)
    || String(a.location).localeCompare(String(b.location)) || a.message.localeCompare(b.message));
}

/** Result object for a command that reports findings. Exit code 1 only when a critical finding exists. */
export function findingsResult(findings, { label = 'check', data = {}, max = 40 } = {}) {
  const sorted = sortFindings(findings);
  const c = countBySeverity(sorted);
  const summary = [`${label}: ${c.critical} critical, ${c.warning} warning, ${c.info} info`];
  for (const f of sorted.slice(0, max)) {
    summary.push(`  [${f.severity}] ${f.check} ${f.artifact}${f.location ? ` (${f.location})` : ''} — ${f.message}`);
    if (f.recommended_fix && f.severity !== 'info') summary.push(`      fix: ${f.recommended_fix}`);
  }
  if (sorted.length > max) summary.push(`  … ${sorted.length - max} more (use --json for all)`);
  return { code: c.critical > 0 ? 1 : 0, summary, data: { counts: c, ...data }, findings: sorted };
}
