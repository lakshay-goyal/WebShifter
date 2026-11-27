// @ts-expect-error The repository executes this fixture with Bun; storefront app types stay runtime-agnostic.
import { expect, test } from "bun:test";
import { SIGNATURE_REGISTRY } from "@agency/commerce-core";

import { SIGNATURE_RENDERERS } from "./index";

test("every registered signature section has a renderer and vice versa", () => {
  const registered = SIGNATURE_REGISTRY.sections.map((section) => section.id).sort();
  expect(Object.keys(SIGNATURE_RENDERERS).sort()).toEqual(registered);
});
