/** Runtime profile email/2 validator rules. */
import { describe, expect, test } from "bun:test";
import { validateEmailAutomationRuntimePackage } from "../../apps/admin/app/features/email-marketing/email-workflow-package-validation";
import { EMAIL_TRIGGER_PROFILES } from "../../apps/admin/app/features/email-marketing/email-runtime-profile";
import { v2Bundle } from "./email-runtime-v2-fixtures";

const ok = (b: unknown) => expect(validateEmailAutomationRuntimePackage(b).workflows).toHaveLength(1);
const bad = (b: unknown) => expect(() => validateEmailAutomationRuntimePackage(b)).toThrow();
const order = {
  id: "order_placed",
  when: { event_occurred: { event: "order.placed", since: "trigger_time", match: { "customer.id": "$customer.id" } } },
  outcome: "converted",
};

describe("profile email/2 triggers", () => {
  for (const event of Object.keys(EMAIL_TRIGGER_PROFILES))
    test(`accepts ${event}`, () => ok(v2Bundle(event)));
  test("derived customer triggers need their bounded day count", () => {
    bad(v2Bundle("customer.inactive", { trigger: { event: "customer.inactive" } }));
    bad(v2Bundle("customer.inactive", { trigger: { event: "customer.inactive", derivation: { inactive_days: 29 } } }));
    bad(v2Bundle("customer.inactive", { trigger: { event: "customer.inactive", derivation: { inactive_days: 366 } } }));
    bad(v2Bundle("customer.unengaged", { trigger: { event: "customer.unengaged", derivation: { inactive_days: 90 } } }));
    ok(v2Bundle("customer.inactive", { trigger: { event: "customer.inactive", derivation: { from: "order.placed", window: "P90D", description: "x", inactive_days: 365 } } }));
    ok(v2Bundle("customer.birthday", { trigger: { event: "customer.birthday", derivation: { description: "metafield" } } }));
    bad(v2Bundle("customer.birthday", { trigger: { event: "customer.birthday", derivation: { inactive_days: 40 } } }));
    bad(v2Bundle("cart.abandoned", { trigger: { event: "cart.abandoned", derivation: { from: "cart.updated" } } }));
    bad(v2Bundle("product.viewed", { trigger: { event: "product.viewed", derivation: { from: "product.viewed" } } }));
  });
  test("legal class per trigger", () => {
    ok(v2Bundle("fulfillment.shipped", { legal_class: "transactional", guard: undefined }));
    bad(v2Bundle("customer.birthday", { legal_class: "transactional", guard: undefined }));
    bad(v2Bundle("product.viewed", { legal_class: "transactional", guard: undefined }));
  });
  test("order exit only where the profile allows it", () => {
    for (const event of ["cart.abandoned", "customer.inactive", "inventory.back_in_stock", "product.viewed"])
      ok(v2Bundle(event, { exit_conditions: [order] }));
    for (const event of ["order.placed", "customer.birthday", "fulfillment.shipped"])
      bad(v2Bundle(event, { exit_conditions: [order] }));
  });
  test("entry filter only for line-item recovery", () => {
    const filter = (s: string) => ({ all: [{ fact: `${s}.line_items_count`, op: "gt", value: 0 }] });
    ok(v2Bundle("checkout.abandoned", { entry: { dedupe_key: "checkout.id", filter: filter("checkout") } }));
    bad(v2Bundle("product.viewed", { entry: { dedupe_key: "product.id", filter: filter("product") } }));
  });
  test("global cap opt-in is allowed; minimum gap is not", () => {
    ok(v2Bundle("customer.login", { frequency: { respect_global_cap: true } }));
    bad(v2Bundle("customer.login", { frequency: { respect_global_cap: "yes" } }));
    bad(v2Bundle("customer.login", { frequency: { respect_global_cap: true, min_gap_between_marketing_emails: "P1D" } }));
  });
  test("idempotency key and dedupe key follow the trigger scope", () => {
    const b = v2Bundle("inventory.back_in_stock");
    (b.workflows[0] as { error_handling: { idempotency_key: string } }).error_handling.idempotency_key = "{workflow_id}:{step_id}:{product.id}";
    bad(b);
    bad(v2Bundle("inventory.back_in_stock", { entry: { dedupe_key: "product.id" } }));
  });
});

describe("profile email/2 templates and variables", () => {
  const loop = '{% for item in order.line_items limit:3 %}{{ item.title }} {{ item.price | money }}{% endfor %} {{ order.total_price | money | default: "-" }}';
  test("loops over the trigger's declared line_items", () => {
    ok(v2Bundle("order.placed", {}, loop));
    bad(v2Bundle("cart.abandoned", {}, loop));
    const undeclared = v2Bundle("order.placed", {}, loop);
    (undeclared.workflows[0] as { variables: { path: string }[] }).variables = (undeclared.workflows[0] as { variables: { path: string }[] }).variables.filter((v) => v.path !== "order.line_items");
    bad(undeclared);
  });
  test("array variables only for <scope>.line_items", () => {
    const b = v2Bundle("customer.login");
    (b.workflows[0] as { variables: unknown[] }).variables.push({ path: "customer.tags", type: "array" });
    bad(b);
    const c = v2Bundle("product.viewed");
    (c.workflows[0] as { variables: unknown[] }).variables.push({ path: "product.line_items", type: "array" });
    bad(c);
  });
  test("syntax errors are rejected", () => {
    bad(v2Bundle("order.placed", {}, "{{ item.title }}"));
    bad(v2Bundle("order.placed", {}, "{% for item in order.line_items limit:13 %}x{% endfor %}"));
    bad(v2Bundle("order.placed", {}, "{% if x %}{% endif %}"));
    bad(v2Bundle("customer.login", {}, '{{ customer.id | upcase }}'));
    ok(v2Bundle("customer.login", {}, '{{ customer.id | date: "long" | default: "soon" }}'.replace("customer.id", "store.postal_address")));
  });
});

describe("bundle meta", () => {
  const meta = {
    tenant: "northwind",
    package_revision: `sha256:${"a".repeat(64)}`,
    agent: { name: "email_agent", version: "1.1.0" },
    generated_at: "2026-11-28T10:00:00Z",
    runtime_profile: "email/2",
  };
  test("accepts bundles with and without meta", () => {
    ok({ ...v2Bundle("customer.login"), meta });
    ok(v2Bundle("customer.login"));
  });
  test("rejects malformed meta", () => {
    for (const m of [
      { ...meta, runtime_profile: "email/3" },
      { ...meta, package_revision: "abc" },
      { ...meta, generated_at: "yesterday" },
      { ...meta, agent: "email_agent" },
      [],
    ])
      bad({ ...v2Bundle("customer.login"), meta: m });
  });
});
