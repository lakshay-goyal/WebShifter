import { Button, ButtonGroup } from "@agency/components";
import { useState } from "react";

import { ActionsSection } from "~/design-system/actions";
import { CommerceSection } from "~/design-system/commerce";
import { ContentSection } from "~/design-system/content";
import { FeedbackSection } from "~/design-system/feedback";
import { FormsSection } from "~/design-system/forms";
import { LayoutsSection } from "~/design-system/layouts";
import { NavigationSection } from "~/design-system/navigation";
import { OverlaysSection } from "~/design-system/overlays";
import { PatternsSection } from "~/design-system/patterns";

import type { Route } from "./+types/design-system";

export function meta(_: Route.MetaArgs) {
  return [
    { title: "Design system" },
    {
      name: "description",
      content:
        "Internal visual gallery for the @agency/components primitive library, previewed inside the Hydrogen storefront.",
    },
    { name: "robots", content: "noindex, nofollow" },
  ];
}

const themeOptions = [
  { value: "default", label: "Default" },
  { value: "boutique", label: "Boutique" },
  { value: "editorial", label: "Editorial" },
  { value: "marketplace", label: "Marketplace" },
  { value: "b2b", label: "B2B" },
  { value: "dark", label: "Dark" },
] as const;

const densityOptions = [
  { value: "comfortable", label: "Comfortable" },
  { value: "compact", label: "Compact" },
] as const;

type ThemeName = (typeof themeOptions)[number]["value"];
type DensityName = (typeof densityOptions)[number]["value"];

const sections = [
  { id: "actions", label: "Actions" },
  { id: "forms", label: "Forms" },
  { id: "content", label: "Content" },
  { id: "feedback", label: "Feedback" },
  { id: "navigation", label: "Navigation" },
  { id: "overlays", label: "Overlays" },
  { id: "commerce", label: "Commerce" },
  { id: "layouts", label: "Layouts" },
  { id: "patterns", label: "Patterns" },
] as const;

const navLinkClass =
  "border-border bg-surface text-on-surface hover:bg-surface-secondary inline-flex min-h-11 items-center rounded-button border px-3 text-sm font-medium motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current";

export default function DesignSystemRoute() {
  const [theme, setTheme] = useState<ThemeName>("default");
  const [density, setDensity] = useState<DensityName>("comfortable");

  const themeLabel = themeOptions.find((option) => option.value === theme)?.label ?? "Default";
  const densityLabel =
    densityOptions.find((option) => option.value === density)?.label ?? "Comfortable";

  return (
    <main id="main-content" tabIndex={-1} className="flex-1">
      <a
        href="#gallery"
        className="focus-visible:bg-interactive focus-visible:text-interactive-text sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:start-4 focus-visible:top-4 focus-visible:z-50 focus-visible:rounded focus-visible:px-4 focus-visible:py-2 focus-visible:text-sm focus-visible:font-medium"
      >
        Skip to component gallery
      </a>

      <div className="max-w-page px-margin mx-auto w-full py-8 md:py-12">
        <header className="max-w-3xl">
          <p className="type-overline text-on-surface-secondary">Internal tool</p>
          <h1 className="type-display text-on-surface mt-2">Design system</h1>
          <p className="type-body text-on-surface-secondary mt-4">
            A visual gallery of the <code className="text-on-surface">@agency/components</code>{" "}
            primitives, layouts and patterns, rendered through the storefront&apos;s real Hydrogen
            and Tailwind pipeline. Switch the preview theme and density to see the same markup
            re-skin without a rebuild.
          </p>
          <dl className="text-on-surface-secondary mt-6 flex flex-wrap gap-x-8 gap-y-3 text-sm">
            <div>
              <dt className="text-on-surface font-medium">Scope</dt>
              <dd className="m-0">Primitives, layouts and patterns</dd>
            </div>
            <div>
              <dt className="text-on-surface font-medium">Surface</dt>
              <dd className="m-0">Storefront · desktop and mobile</dd>
            </div>
            <div>
              <dt className="text-on-surface font-medium">Indexing</dt>
              <dd className="m-0">Noindex internal preview</dd>
            </div>
          </dl>
        </header>

        <section
          aria-labelledby="preview-controls-heading"
          className="border-border bg-surface mt-8 rounded-card border p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="preview-controls-heading" className="type-heading-sm text-on-surface">
              Preview controls
            </h2>
            <p className="text-on-surface-secondary text-xs">
              Sets <code>data-ui-theme</code> and <code>data-ui-density</code> on the gallery stage
            </p>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-start lg:gap-8">
            <div>
              <p id="theme-control-label" className="text-on-surface text-sm font-medium">
                Theme
              </p>
              <ButtonGroup aria-labelledby="theme-control-label" className="mt-2">
                {themeOptions.map((option) => (
                  <Button
                    key={option.value}
                    size="sm"
                    variant={theme === option.value ? "primary" : "outline"}
                    aria-pressed={theme === option.value}
                    onClick={() => setTheme(option.value)}
                  >
                    {option.label}
                  </Button>
                ))}
              </ButtonGroup>
            </div>

            <div>
              <p id="density-control-label" className="text-on-surface text-sm font-medium">
                Density
              </p>
              <ButtonGroup aria-labelledby="density-control-label" className="mt-2">
                {densityOptions.map((option) => (
                  <Button
                    key={option.value}
                    size="sm"
                    variant={density === option.value ? "primary" : "outline"}
                    aria-pressed={density === option.value}
                    onClick={() => setDensity(option.value)}
                  >
                    {option.label}
                  </Button>
                ))}
              </ButtonGroup>
            </div>
          </div>

          <p className="text-on-surface-secondary mt-4 text-sm" role="status" aria-live="polite">
            Previewing the <strong className="text-on-surface">{themeLabel}</strong> theme at{" "}
            <strong className="text-on-surface">{densityLabel.toLowerCase()}</strong> density.
          </p>
        </section>

        <nav aria-label="Design system sections" className="mt-6">
          <ul role="list" className="m-0 flex list-none flex-wrap gap-2 p-0">
            {sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`} className={navLinkClass}>
                  {section.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div
          id="gallery"
          data-ui-theme={theme}
          data-ui-density={density}
          className="border-border mt-8 scroll-mt-6 rounded-card border bg-[var(--ui-background)] p-4 text-[var(--ui-foreground)] sm:p-6"
        >
          <ActionsSection />
          <FormsSection />
          <ContentSection />
          <FeedbackSection />
          <NavigationSection />
          <OverlaysSection />
          <CommerceSection />
          <LayoutsSection />
          <PatternsSection />
        </div>
      </div>
    </main>
  );
}
