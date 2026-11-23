// Track C test stores. templateStore() = the Wave 0 fixture package plus the shared fixture templates
// (kit/test/fixtures/track-c/templates). With { extended: true } it also adds a welcome workflow with a T3 email that
// has a product row (em_welcome_1) and a T4 plain letter (em_welcome_2): the plan patch is merged over the base plan,
// so the base package is never edited or duplicated.
import fs from 'node:fs';
import path from 'node:path';
import { makeStore, FIXTURES } from '../../helpers.mjs';

export const TRACK_C = path.join(FIXTURES, 'track-c');

export function templateStore({ extended = false, templates = true } = {}) {
  const s = makeStore();
  if (templates) fs.cpSync(path.join(TRACK_C, 'templates'), path.join(s.root, 'templates'), { recursive: true });
  if (extended) {
    for (const dir of ['workflows', 'content', ...(templates ? ['templates'] : [])]) fs.cpSync(path.join(TRACK_C, 'extended', dir), path.join(s.root, dir), { recursive: true });
    const patch = JSON.parse(fs.readFileSync(path.join(TRACK_C, 'extended', 'plan.patch.json'), 'utf8'));
    const plan = s.readJson('plan/email-plan.json');
    for (const key of ['scenarios', 'workflows', 'emails']) Object.assign(plan[key], patch[key]);
    s.writeJson('plan/email-plan.json', plan);
  }
  return s;
}
