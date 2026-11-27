// @ts-expect-error The repository executes this fixture with Bun; storefront app types stay runtime-agnostic.
import { describe, expect, test } from "bun:test";

import { NO_STORE, pageCacheControl } from "./cache-policy";

const ok = (headers: HeadersInit = {}) => new Response("<html>", { status: 200, headers });
const get = (path: string, headers: HeadersInit = {}, method = "GET") =>
  new Request(`https://shop.example${path}`, { method, headers });

describe("page cache policy", () => {
  test.each(["/", "/products/chair", "/collections", "/collections/chairs", "/search?q=chair", "/pages/about"])(
    "anonymous catalogue page %s gets a short shared cache with SWR",
    (path: string) => {
      const value = pageCacheControl(get(path, { Cookie: "_shopify_y=analytics" }), ok());
      expect(value).toStartWith("public");
      expect(value).toContain("max-age=");
      expect(value).toContain("stale-while-revalidate=");
    },
  );

  test.each([
    ["account", get("/account")],
    ["cart", get("/cart")],
    ["api", get("/api/cart")],
    ["email checkout", get("/email-automation/checkout")],
    ["mutation", get("/products/chair", {}, "POST")],
    ["cart cookie", get("/products/chair", { Cookie: "cart=abc" })],
    ["customer session", get("/", { Cookie: "a=1; __Host-session=xyz" })],
    ["authorization", get("/", { Authorization: "Bearer x" })],
  ])("personal or mutable responses stay no-store (%s)", (_: string, request: Request) => {
    expect(pageCacheControl(request, ok())).toBe(NO_STORE);
  });

  test("responses that set cookies, errors and stricter route choices are never shared", () => {
    expect(pageCacheControl(get("/"), ok({ "Set-Cookie": "cart=1" }))).toBe(NO_STORE);
    expect(pageCacheControl(get("/products/missing"), new Response("", { status: 404 }))).toBe(NO_STORE);
    expect(pageCacheControl(get("/"), ok({ "Cache-Control": "private, max-age=0" }))).toBe("private, max-age=0");
  });
});
