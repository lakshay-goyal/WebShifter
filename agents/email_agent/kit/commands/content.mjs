// content lint --store <id> [--email <id>[,<id>…]]
// The same findings as `validate content` (schema plus kit/lib/rules/content.mjs), optionally limited to the content
// files of one or more emails. Read only.
import { UsageError, need, listFlag, runCommand } from '../lib/cli.mjs';
import { findingsResult } from '../lib/findings.mjs';

export const meta = {
  summary: 'Lint content files: claims, uncited facts, time expressions, variables, footer, tier limits',
  usage: ['content lint --store <id> [--email <email_id>[,<email_id>…]]'],
};

async function lint({ args }) {
  const store = need(args, 'store');
  const emails = listFlag(args, 'email');
  const res = await runCommand(['validate', 'content', '--store', store]);
  if (res.code >= 2) return res;
  const allFiles = res.data.files ?? [];
  if (!emails) return findingsResult(res.findings, { label: `content lint (${allFiles.length} file${allFiles.length === 1 ? '' : 's'})`, data: { store, files: allFiles } });
  const belongs = (artifact) => emails.some((id) => artifact.startsWith(`content/${id}.`));
  const files = allFiles.filter(belongs);
  const without = emails.filter((id) => !allFiles.some((f) => f.startsWith(`content/${id}.`)));
  if (without.length) throw new UsageError(`No content file for: ${without.join(', ')} (expected content/<email_id>.<lang>.content.json).`);
  return findingsResult(res.findings.filter((f) => belongs(f.artifact)), { label: `content lint (${files.length} file${files.length === 1 ? '' : 's'}: ${emails.join(', ')})`, data: { store, emails, files } });
}

export async function run({ args }) {
  const sub = args._[0];
  if (sub === 'lint') return lint({ args });
  throw new UsageError(sub ? `Unknown subcommand "content ${sub}".` : 'Say what to do: content lint.');
}
