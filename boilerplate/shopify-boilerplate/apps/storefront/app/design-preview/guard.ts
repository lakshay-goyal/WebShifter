/**
 * The `/design-preview` route is a design-approval surface, never a shopper page.
 * It is available in development and `vite preview`, and returns 404 in a
 * production build unless `DESIGN_PREVIEW=1` is set (for a private staging
 * review). `DESIGN_PREVIEW=0` disables it everywhere.
 */
export type DesignPreviewEnv = { DESIGN_PREVIEW?: string };

export const DESIGN_PREVIEW_PAGES = ["all", "home", "pdp"] as const;
export type DesignPreviewPage = (typeof DESIGN_PREVIEW_PAGES)[number];

export const DESIGN_PREVIEW_HEADERS = {
  "X-Robots-Tag": "noindex, nofollow",
  "Cache-Control": "no-store",
} as const;

export function isDesignPreviewEnabled(
  env: DesignPreviewEnv | undefined,
  mode: string | undefined,
): boolean {
  const flag = env?.DESIGN_PREVIEW?.trim();
  if (flag === "0") return false;
  if (flag === "1") return true;
  return mode !== "production";
}

export function parseDesignPreviewPage(value: string | null | undefined): DesignPreviewPage {
  return (DESIGN_PREVIEW_PAGES as readonly string[]).includes(value ?? "")
    ? (value as DesignPreviewPage)
    : "all";
}
