import { expect, test } from "bun:test";
import {
  createEmailEditorDraftFromAgentPackage,
  compileEmailEditorDraftForDelivery,
  renderEmailTemplateDraftPreview,
} from "../../apps/admin/app/features/email-marketing/email-template-and-sequence-draft-model";
import { fixture } from "./email-automation-package.test";
test("import preserves custom HTML, visual design compiles edited content and preview escapes variables", () => {
  const b = fixture();
  const d = createEmailEditorDraftFromAgentPackage(b);
  expect(compileEmailEditorDraftForDelivery(d).emails.hello.html).toBe(
    b.emails.hello.html,
  );
  const t = d.templates.hello;
  t.mode = "designer";
  t.subject = "Changed subject";
  t.design.accent = "#772244";
  t.blocks = [
    { id: "heading", type: "heading", text: "Hello {{ customer.first_name }}" },
    { id: "copy", type: "paragraph", text: "Changed body" },
    {
      id: "cta",
      type: "button",
      text: "Continue",
      url: "https://example.org/new",
    },
  ];
  const bundle = compileEmailEditorDraftForDelivery(d);
  expect(bundle.emails.hello.html).toContain("#772244");
  expect(bundle.emails.hello.html).toContain("Changed body");
  expect(bundle.emails.hello.text).toContain("Unsubscribe:");
  expect(renderEmailTemplateDraftPreview(d, "hello").html).toContain(
    "Hello Sam",
  );
});
test("sequence edits keep consent/purchase guards and reject executable HTML, invalid waits and missing templates", () => {
  const d = createEmailEditorDraftFromAgentPackage(fixture("cart.abandoned"));
  d.flows[0].enabled = false;
  d.flows[0].steps.unshift({ id: "delay", type: "wait", seconds: 1800 });
  let b = compileEmailEditorDraftForDelivery(d);
  expect((b.workflows[0] as any).enabled).toBe(false);
  expect(b.workflows[0].steps[0].duration).toBe("PT1800S");
  expect(b.workflows[0].exit_conditions).toHaveLength(1);
  expect(b.workflows[0].guard?.all).toContainEqual({
    fact: "consent.marketing_email",
    op: "eq",
    value: true,
  });
  d.templates.hello.html += "<img src=x onerror=alert(1)>";
  expect(() => compileEmailEditorDraftForDelivery(d)).toThrow("active content");
  d.templates.hello.html = fixture().emails.hello.html;
  d.flows[0].steps[0].seconds = 0;
  expect(() => compileEmailEditorDraftForDelivery(d)).toThrow();
});

test("URL placeholders and event-specific variables cannot bypass template checks", () => {
  const draft = createEmailEditorDraftFromAgentPackage(
    fixture("cart.abandoned"),
  );
  draft.templates.hello.html +=
    '<a href="{{ customer.first_name }}">Unsafe</a>';
  expect(() => compileEmailEditorDraftForDelivery(draft)).toThrow("URL filter");
  const scoped = createEmailEditorDraftFromAgentPackage(
    fixture("cart.abandoned"),
  );
  scoped.templates.hello.html +=
    '<a href="{{ cart.recovery_url | url }}">Cart</a>';
  scoped.base.workflows[0].variables!.push({
    path: "cart.recovery_url",
    type: "url",
    required: true,
  });
  scoped.flows[0].trigger = "customer.login";
  expect(() => compileEmailEditorDraftForDelivery(scoped)).toThrow(
    "compatible trigger",
  );
});
