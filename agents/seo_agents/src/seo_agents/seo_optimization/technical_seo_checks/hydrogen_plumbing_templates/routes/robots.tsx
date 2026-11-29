import type { Route } from "./+types/robots";

/** Disallows only routes that are never content. Filter and sort URLs stay crawlable so crawlers see their noindex. */
export function loader({ request }: Route.LoaderArgs) {
  const origin = new URL(request.url).origin;
  const body = [
    "User-agent: *",
    "Disallow: /cart",
    "Disallow: /account",
    "Disallow: /checkouts/",
    "Disallow: /api/",
    "Disallow: /design-preview",
    "Disallow: /design-system",
    "Disallow: /sections",
    "Disallow: /email-automation/",
    "",
    `Sitemap: ${origin}/sitemap.xml`,
  ].join("\n");
  return new Response(body, {
    headers: { "Content-Type": "text/plain", "Cache-Control": "public, max-age=86400" },
  });
}
