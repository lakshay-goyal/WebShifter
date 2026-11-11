// Compliance constants applied mechanically by the plan, workflow and content rules. Every value is copied from
// PRD §12.2 (consent matrix and its "consequences encoded in the planner") and §22.2 (SEC-5); nothing is added.
// These are recorded rules, not legal advice: markets outside the launch matrix always carry a review flag.
import path from 'node:path';
import { KIT_DIR, readJson } from './paths.mjs';

/** Launch compliance matrix: US, UK, Canada, Germany (PRD §12.2 rows marked [V]). `UK` is accepted as an alias of `GB`. */
export const LAUNCH_MARKETS = { US: 'LG-1', GB: 'LG-3, LG-4', CA: 'LG-5, LG-6', DE: 'LG-2' };
export const normaliseMarket = (m) => (m === 'UK' ? 'GB' : m);
export const inLaunchMatrix = (m) => Object.hasOwn(LAUNCH_MARKETS, normaliseMarket(m));

/**
 * Consent bases a commercial workflow may record for a launch market. Anything outside the list contradicts the
 * matrix row for that market. `needs_review` is always allowed (it defers the decision to a person).
 */
export const COMMERCIAL_BASES = {
  US: ['opt_out_regime', 'soft_opt_in', 'implied_consent', 'express_opt_in', 'needs_review'], // no prior consent needed; stricter is allowed
  GB: ['express_opt_in', 'soft_opt_in', 'corporate_subscriber_exempt', 'needs_review'], // consent, soft opt-in, or corporate subscribers
  DE: ['express_opt_in', 'soft_opt_in', 'needs_review'], // prior express consent, or the existing-customer exception; same for businesses
  CA: ['express_opt_in', 'implied_consent', 'corporate_subscriber_exempt', 'needs_review'], // express or implied consent; narrow B2B exemption
};

/** PRD §12.2: an abandoned_checkout workflow targeting Germany or Canada uses express opt-in and is flagged for review. */
export const SCENARIO_CONSENT_RULES = [
  { scenario: 'abandoned_checkout', markets: ['DE', 'CA'], basis: 'express_opt_in', review_required: true },
];

/** SEC-5: every commercial email carries these footer elements. */
export const COMMERCIAL_FOOTER = ['sender_identity', 'postal_address', 'unsubscribe_link', 'preferences_link'];
/** PRD §12.2: a workflow targeting Canada adds identification and unsubscribe to transactional email as well. */
export const TRANSACTIONAL_FOOTER_BY_MARKET = { CA: ['sender_identity', 'unsubscribe_link'] };

/**
 * Footer elements an email must carry, from its legal class, target markets and whatever the plan and workflow add.
 * @param {{legalClass:string, markets:string[], planFooter?:string[], workflowFooter?:string[]}} o
 * @returns {string[]} sorted, unique
 */
export function requiredFooter({ legalClass, markets = [], planFooter = [], workflowFooter = [] }) {
  const out = new Set([...planFooter, ...workflowFooter]);
  if (legalClass === 'commercial') COMMERCIAL_FOOTER.forEach((e) => out.add(e));
  for (const m of markets) for (const e of TRANSACTIONAL_FOOTER_BY_MARKET[normaliseMarket(m)] ?? []) out.add(e);
  return [...out].sort();
}

let scenarioCache = null;
/** The machine-readable scenario library (kit/lib/plan-scenarios.json). */
export function scenarioLibrary() {
  scenarioCache = scenarioCache ?? readJson(path.join(KIT_DIR, 'lib', 'plan-scenarios.json'));
  return scenarioCache;
}

let eventCache = null;
/** The event catalogue (kit/catalogue/events.json). */
export function eventCatalogue() {
  eventCache = eventCache ?? readJson(path.join(KIT_DIR, 'catalogue', 'events.json'));
  return eventCache;
}

/** Availability class of an event on a commerce platform, as the catalogue records it; null when the event is unknown. */
export function eventAvailability(eventName, platform) {
  const ev = eventCatalogue().events[eventName];
  if (!ev) return null;
  return ev.platforms?.[String(platform ?? '').toLowerCase()]?.availability ?? ev.default_availability ?? 'unknown';
}
