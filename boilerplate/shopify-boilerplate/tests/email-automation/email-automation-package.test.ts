import { describe, expect, test } from "bun:test";
import {
  parseEmailSequenceDelayInMilliseconds,
  parseEmailRecoveryInactivityInMilliseconds,
  validateEmailAutomationRuntimePackage,
  renderEmailTemplateWithCustomerValues,
} from "../../apps/admin/app/features/email-marketing/email-workflow-package-validation";
export function fixture(event = "customer.login") {
  const footer =
    '<p>{{ store.postal_address }}</p><a href="{{ unsubscribe_url | url }}">Unsubscribe</a><a href="{{ preferences_url | url }}">Preferences</a>';
  return {
    schema: "agency-email-bundle/v1",
    workflows: [
      {
        schema: "urn:emailkit:workflow",
        schema_version: "1-0-0",
        status: "validated",
        workflow_id: "welcome",
        trigger: { event },
        legal_class: "commercial",
        guard: {
          all: [{ fact: "consent.marketing_email", op: "eq", value: true }],
        },
        variables: [
          "customer.first_name",
          "store.postal_address",
          "unsubscribe_url",
          "preferences_url",
        ].map((path) => ({ path, required: true })),
        start_at: "send",
        steps: [
          { id: "send", type: "send_email", email_id: "hello", next: "end" },
          { id: "end", type: "exit" },
        ],
      },
    ],
    emails: {
      hello: {
        subject: "Hi {{ customer.first_name }}",
        html: `<p>{{ customer.first_name }}</p>${footer}`,
        text: "Hi {{ customer.first_name }}",
      },
    },
  };
}
describe("email automation package", () => {
  test("accepts reviewed sequences for each wired trigger", () => {
    for (const event of [
      "customer.login",
      "cart.abandoned",
      "checkout.abandoned",
      "order.placed",
    ])
      expect(
        validateEmailAutomationRuntimePackage(fixture(event)).workflows,
      ).toHaveLength(1);
  });
  for (const key of [
    "exit_conditions",
    "send_window",
    "frequency",
    "audience",
    "error_handling",
  ])
    test(`rejects unsupported ${key}`, () => {
      const bundle = fixture();
      const value =
        key === "exit_conditions"
          ? [{ event: "order.placed" }]
          : key === "frequency"
            ? { respect_global_cap: true, min_gap_between_marketing_emails: "P1D" }
            : key === "audience"
              ? { segment: {} }
              : { unsupported: true };
      Object.assign(bundle.workflows[0], { [key]: value });
      expect(() => validateEmailAutomationRuntimePackage(bundle)).toThrow();
    });
  test("rejects cycles and unreachable nodes", () => {
    const b = fixture();
    b.workflows[0].steps[0].next = "send";
    expect(() => validateEmailAutomationRuntimePackage(b)).toThrow();
  });
  test("rejects duplicate workflow IDs", () => {
    const b = fixture();
    b.workflows.push(b.workflows[0]);
    expect(() => validateEmailAutomationRuntimePackage(b)).toThrow();
  });
  test("rejects undeclared variables", () => {
    const b = fixture();
    b.emails.hello.subject = "{{ other }}";
    expect(() => validateEmailAutomationRuntimePackage(b)).toThrow();
  });
  test("rejects loops and missing footer", () => {
    const b = fixture();
    b.emails.hello.html = "{% for x in items %}{% endfor %}";
    expect(() => validateEmailAutomationRuntimePackage(b)).toThrow();
    b.emails.hello.html = "Hello";
    expect(() => validateEmailAutomationRuntimePackage(b)).toThrow();
  });
  test("bounds waits and rejects years", () => {
    expect(parseEmailSequenceDelayInMilliseconds("PT1H")).toBe(3600000);
    for (const d of ["P1Y", "P31D", "P", "PT0S"])
      expect(parseEmailSequenceDelayInMilliseconds(d)).toBe(0);
  });
  test("escapes buyer data, applies fallbacks, rejects missing variables and unsafe URLs", () => {
    expect(
      renderEmailTemplateWithCustomerValues(
        "<p>{{ customer.first_name }}</p>",
        { "customer.first_name": "<script>" },
        true,
      ),
    ).toBe("<p>&lt;script&gt;</p>");
    expect(
      renderEmailTemplateWithCustomerValues(
        '{{ name | default: "friend" }}',
        {},
        false,
      ),
    ).toBe("friend");
    expect(() =>
      renderEmailTemplateWithCustomerValues("{{ missing }}", {}, true),
    ).toThrow();
    expect(() =>
      renderEmailTemplateWithCustomerValues(
        "{{ link | url }}",
        { link: "javascript:alert(1)" },
        true,
      ),
    ).toThrow();
  });
});

test("canonical agent fixture exports privately and invalid packages do not write output", async () => {
  const {
    mkdtempSync,
    readFileSync,
    rmSync,
    statSync,
    existsSync,
    cpSync,
    writeFileSync,
  } = await import("node:fs");
  const { spawnSync } = await import("node:child_process");
  const { tmpdir } = await import("node:os");
  const { join, resolve } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "agency-export-"));
  const root = resolve(import.meta.dir, "../..");
  const source = join(import.meta.dir, "fixtures/canonical-package");
  try {
    const dest = join(dir, "bundle.json");
    let result = spawnSync(
      process.execPath,
      [join(root, "scripts/email-automation-export.mjs"), source, dest],
      { encoding: "utf8" },
    );
    expect(result.status).toBe(0);
    expect(
      validateEmailAutomationRuntimePackage(
        JSON.parse(readFileSync(dest, "utf8")),
      ).workflows,
    ).toHaveLength(1);
    expect(statSync(dest).mode & 0o777).toBe(0o600);
    const invalid = join(dir, "draft");
    cpSync(source, invalid, { recursive: true });
    const wf = join(invalid, "workflows/wf_abandoned_checkout.workflow.json");
    const workflow = JSON.parse(readFileSync(wf, "utf8"));
    workflow.status = "draft";
    writeFileSync(wf, JSON.stringify(workflow));
    result = spawnSync(
      process.execPath,
      [
        join(root, "scripts/email-automation-export.mjs"),
        invalid,
        join(dir, "invalid.json"),
      ],
      { encoding: "utf8" },
    );
    expect(result.status).not.toBe(0);
    expect(existsSync(join(dir, "invalid.json"))).toBe(false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("client inactivity threshold is configurable and bounded", () => {
  expect(parseEmailRecoveryInactivityInMilliseconds("900")).toBe(900000);
  expect(() => parseEmailRecoveryInactivityInMilliseconds("0")).toThrow();
  expect(() => parseEmailRecoveryInactivityInMilliseconds("invalid")).toThrow();
});
