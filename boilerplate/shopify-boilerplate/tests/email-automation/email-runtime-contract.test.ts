/** Contract parity: the TS runtime against the vendored agency contracts (render vectors, profile, fixtures). */
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import {
  renderEmailTemplateWithCustomerValues,
  validateEmailAutomationRuntimePackage,
  SUPPORTED_EMAIL_AUTOMATION_EVENTS,
} from "../../apps/admin/app/features/email-marketing/email-workflow-package-validation";
import {
  EmailRuntimeRenderError,
  tagStoreLinks,
  EMAIL_LOOP_ITEM_FIELDS,
  EMAIL_LOOP_LIMIT_MAX,
  EMAIL_LOOP_SOURCES,
  EMAIL_MONEY_SYMBOLS,
  EMAIL_MONEY_ZERO_DECIMAL,
} from "../../apps/admin/app/features/email-marketing/email-runtime-template-renderer";
import * as P from "../../apps/admin/app/features/email-marketing/email-runtime-profile";
import { createEmailEditorDraftFromAgentPackage } from "../../apps/admin/app/features/email-marketing/email-template-and-sequence-draft-model";

const contracts = join(import.meta.dir, "../../contracts/agency/email");
const vectors = JSON.parse(readFileSync(join(contracts, "render-vectors.json"), "utf8"));
const profile = JSON.parse(readFileSync(join(contracts, "runtime-profile.v2.json"), "utf8"));

describe("render vectors", () => {
  expect(vectors.cases.length).toBeGreaterThanOrEqual(25);
  for (const c of vectors.cases)
    test(c.id, () => {
      if (c.error) {
        let thrown: unknown;
        try {
          renderEmailTemplateWithCustomerValues(c.template, c.values, c.html);
        } catch (error) {
          thrown = error;
        }
        expect(thrown).toBeInstanceOf(EmailRuntimeRenderError);
        expect((thrown as Error).message.startsWith(`${c.error}:`)).toBe(true);
      } else
        expect(renderEmailTemplateWithCustomerValues(c.template, c.values, c.html)).toBe(c.expected);
    });
  for (const c of vectors.link_cases)
    test(`link ${c.id}`, () => {
      expect(
        tagStoreLinks(c.body, {
          storeUrl: c.store_url,
          workflowId: c.workflow_id,
          stepId: c.step_id,
          messageId: c.message_id,
          html: c.html,
        }),
      ).toBe(c.expected);
    });
});

describe("runtime profile parity", () => {
  test("triggers and their rules", () => {
    expect([...SUPPORTED_EMAIL_AUTOMATION_EVENTS].sort()).toEqual(Object.keys(profile.triggers).sort());
    for (const [event, t] of Object.entries<Record<string, unknown>>(profile.triggers)) {
      const mine = P.EMAIL_TRIGGER_PROFILES[event];
      expect(mine.scope).toBe(t.scope as string);
      expect([...mine.legalClasses].sort()).toEqual([...(t.legal_classes as string[])].sort());
      expect([...mine.reentryScopes].sort()).toEqual([...(t.reentry_scopes as string[])].sort());
      expect(mine.entryFilter).toBe(t.entry_filter as never);
      expect(mine.orderExit).toBe(t.order_exit as boolean);
      expect(mine.lineItems).toBe(t.line_items as boolean);
      const d = t.derivation as null | string | Record<string, unknown>;
      if (d === null || typeof d === "string") expect(mine.derivation).toBe(d as never);
      else {
        const m = mine.derivation as Exclude<P.EmailTriggerDerivation, null | string>;
        expect(m.required).toBe(d.required as boolean);
        if (d.field) expect([m.field, m.min, m.max]).toEqual([d.field, d.min, d.max] as never);
      }
    }
    expect(P.EMAIL_DERIVATION_DESCRIPTIVE_KEYS).toEqual(profile.derivation_object.descriptive_keys);
  });
  test("guards, suppression, footer, unsupported fields, limits", () => {
    expect(P.EMAIL_ALLOWED_GUARDS).toEqual(profile.guards.allowed);
    expect(P.EMAIL_SUPPRESSION_STATES).toEqual(profile.suppression.states);
    expect(P.EMAIL_COMMERCIAL_FOOTER_VARIABLES).toEqual(profile.commercial_footer);
    expect(P.EMAIL_UNSUPPORTED_FIELDS).toEqual(profile.unsupported_fields);
    for (const [key, value] of Object.entries(P.EMAIL_RUNTIME_LIMITS))
      expect(profile.limits[key]).toBe(value);
    expect(P.EMAIL_PROCESSING_LEASE_MS).toBe(profile.error_policy.processing_lease_seconds * 1000);
    expect(P.EMAIL_BUNDLE_META_RUNTIME_PROFILES).toEqual(profile.bundle.meta.fields.runtime_profile.enum);
    expect(P.EMAIL_ORDER_EXIT_CONDITION).toEqual(profile.exit_conditions.order_placed.when);
  });
  test("templates and error handling", () => {
    const loop = profile.templates.loop;
    expect(EMAIL_LOOP_ITEM_FIELDS).toEqual(loop.item_fields);
    expect(EMAIL_LOOP_LIMIT_MAX).toBe(loop.limit_max);
    expect(EMAIL_LOOP_SOURCES).toEqual(loop.sources);
    expect(EMAIL_MONEY_SYMBOLS).toEqual(profile.templates.money_symbols);
    expect(EMAIL_MONEY_ZERO_DECIMAL).toEqual(profile.templates.money_zero_decimal_currencies);
    expect(P.EMAIL_REQUIRED_ERROR_HANDLING).toEqual(profile.error_policy.error_handling);
    expect(P.EMAIL_GLOBAL_BUILTIN_VARIABLES).toEqual(
      Object.fromEntries(Object.entries<{ guaranteed: boolean }>(profile.variables.global).map(([k, v]) => [k, v.guaranteed])),
    );
    const s = profile.settings;
    expect(P.EMAIL_RUNTIME_SETTINGS_DEFAULTS).toEqual({
      timezone: s.timezone.default,
      globalCapCount: s.global_cap_count.default,
      globalCapDays: s.global_cap_days.default,
      quietHoursStart: s.quiet_hours_start.default,
      quietHoursEnd: s.quiet_hours_end.default,
    });
  });
});

describe("agent fixtures", () => {
  const dir = join(contracts, "fixtures");
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".bundle.json")) : [];
  if (!files.length)
    test.skip("no fixtures in contracts/agency/email/fixtures yet (populated by the email agent export)", () => {});
  for (const file of files)
    test(`${file} validates and imports as a draft`, () => {
      const bundle = JSON.parse(readFileSync(join(dir, file), "utf8"));
      expect(validateEmailAutomationRuntimePackage(bundle).workflows.length).toBeGreaterThan(0);
      const draft = createEmailEditorDraftFromAgentPackage(bundle);
      expect(draft.base.workflows.length).toBe(bundle.workflows.length);
      const { meta: _meta, ...withoutMeta } = bundle;
      expect(validateEmailAutomationRuntimePackage(withoutMeta).workflows.length).toBe(bundle.workflows.length);
    });
  test("in-repo synthetic dashboard package still validates", async () => {
    const mod = await import("../../scripts/dashboard-preview/synthetic-email-package");
    const candidates = Object.values(mod).map((v) => (typeof v === "function" ? (v as () => unknown)() : v));
    const bundle = candidates.find((v) => (v as { schema?: string })?.schema === "agency-email-bundle/v1");
    expect(bundle).toBeDefined();
    expect(validateEmailAutomationRuntimePackage(bundle).workflows.length).toBeGreaterThan(0);
  });
});
