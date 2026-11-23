import {
  Button,
  Cluster,
  Container,
  Grid,
  Section,
  Sidebar,
  SidebarAside,
  SidebarPrimary,
  Stack,
  cn,
} from "@agency/components";

import { Example, GalleryGroup, GallerySection } from "./shared";

function LayoutBox({
  label,
  tone = "muted",
  className,
}: {
  label: string;
  tone?: "muted" | "accent";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid min-h-12 min-w-0 place-items-center rounded-[var(--ui-radius-md)] border border-dashed px-3 py-3 text-center text-xs font-medium",
        tone === "accent"
          ? "border-[var(--ui-primary)] bg-[var(--ui-accent)] text-[var(--ui-accent-foreground)]"
          : "border-[var(--ui-border-strong)] bg-[var(--ui-muted)] text-[var(--ui-muted-foreground)]",
        className,
      )}
    >
      {label}
    </div>
  );
}

export function LayoutsSection() {
  return (
    <GallerySection
      id="layouts"
      title="Layouts"
      description="Composition primitives with visible child boxes so the spacing, wrapping and column behaviour is easy to read at any width."
    >
      <GalleryGroup id="layouts-container" title="Container">
        <Example title="Width presets" wide>
          <div className="grid gap-3 rounded-[var(--ui-radius-md)] border border-dashed border-[var(--ui-border)] p-2">
            {(
              [
                { max: "prose", label: "max=prose · 65ch" },
                { max: "content", label: "max=content · 48rem" },
                { max: "wide", label: "max=wide · container max" },
                { max: "full", label: "max=full" },
              ] as const
            ).map((preset) => (
              <Container key={preset.max} max={preset.max} gutter="none">
                <LayoutBox label={preset.label} tone={preset.max === "wide" ? "accent" : "muted"} />
              </Container>
            ))}
          </div>
        </Example>

        <Example title="Gutter presets">
          <div className="grid gap-3">
            {(
              [
                { gutter: "sm", label: "gutter=sm" },
                { gutter: "md", label: "gutter=md" },
                { gutter: "lg", label: "gutter=lg" },
              ] as const
            ).map((preset) => (
              <div
                key={preset.gutter}
                className="rounded-[var(--ui-radius-md)] border border-dashed border-[var(--ui-border)] bg-[var(--ui-subtle)]"
              >
                <Container max="full" gutter={preset.gutter}>
                  <LayoutBox label={preset.label} />
                </Container>
              </div>
            ))}
          </div>
        </Example>
      </GalleryGroup>

      <GalleryGroup id="layouts-stack" title="Stack">
        <Example title="Gap rhythm">
          <div className="grid gap-6 sm:grid-cols-2">
            <Stack gap="xs">
              <LayoutBox label="gap=xs" />
              <LayoutBox label="Second child" />
              <LayoutBox label="Third child" />
            </Stack>
            <Stack gap="lg">
              <LayoutBox label="gap=lg" tone="accent" />
              <LayoutBox label="Second child" />
              <LayoutBox label="Third child" />
            </Stack>
          </div>
        </Example>

        <Example title="Alignment">
          <Stack gap="md" align="center">
            <LayoutBox label="align=center" className="w-full max-w-64" />
            <LayoutBox label="Narrow child" className="w-40" />
            <LayoutBox label="Narrow child" className="w-24" />
          </Stack>
        </Example>
      </GalleryGroup>

      <GalleryGroup id="layouts-cluster" title="Cluster">
        <Example title="Wrapping row with justify">
          <Cluster gap="md" justify="between" className="rounded-[var(--ui-radius-md)] border border-dashed border-[var(--ui-border)] p-3">
            <Cluster gap="xs">
              <LayoutBox label="Chip" className="min-h-9 px-3 py-1" />
              <LayoutBox label="Chip" className="min-h-9 px-3 py-1" />
              <LayoutBox label="Chip" className="min-h-9 px-3 py-1" />
            </Cluster>
            <LayoutBox label="End action" tone="accent" className="min-h-9 px-3 py-1" />
          </Cluster>

          <Cluster gap="sm" justify="center" className="mt-4">
            {Array.from({ length: 6 }, (_, index) => (
              <LayoutBox
                key={index}
                label={`Item ${index + 1}`}
                className="min-h-9 w-20 px-2 py-1"
              />
            ))}
          </Cluster>
        </Example>
      </GalleryGroup>

      <GalleryGroup id="layouts-grid" title="Grid">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Example title="columns=2">
            <Grid columns={2} gap="sm">
              {Array.from({ length: 4 }, (_, index) => (
                <LayoutBox key={index} label={`Cell ${index + 1}`} />
              ))}
            </Grid>
          </Example>

          <Example title="columns=4">
            <Grid columns={4} gap="sm">
              {Array.from({ length: 8 }, (_, index) => (
                <LayoutBox key={index} label={`Cell ${index + 1}`} />
              ))}
            </Grid>
          </Example>

          <Example title="Auto columns">
            <Grid columns="auto" minColumn="7rem" gap="sm">
              {Array.from({ length: 6 }, (_, index) => (
                <LayoutBox key={index} label={`Auto ${index + 1}`} tone={index === 0 ? "accent" : "muted"} />
              ))}
            </Grid>
          </Example>
        </div>
      </GalleryGroup>

      <GalleryGroup id="layouts-sidebar" title="Sidebar">
        <Example title="Aside at the end">
          <Sidebar side="end" collapse="md" gap="md">
            <SidebarPrimary>
              <LayoutBox label="SidebarPrimary · main content" tone="accent" />
            </SidebarPrimary>
            <SidebarAside aria-label="Fictional sidebar at the end">
              <LayoutBox label="SidebarAside" />
            </SidebarAside>
          </Sidebar>
        </Example>

        <Example title="Aside at the start">
          <Sidebar side="start" collapse="md" gap="md" basis="12rem">
            <SidebarPrimary>
              <LayoutBox label="SidebarPrimary · main content" tone="accent" />
            </SidebarPrimary>
            <SidebarAside aria-label="Fictional sidebar at the start">
              <LayoutBox label="SidebarAside" />
            </SidebarAside>
          </Sidebar>
        </Example>
      </GalleryGroup>

      <GalleryGroup id="layouts-section" title="Section">
        <Example title="Muted tone with heading and action" wide>
          <Section
            tone="muted"
            spacing="sm"
            heading="Fictional section heading"
            headingAs="h4"
            description="Fictional section copy that explains the composed content below."
            actions={
              <Button size="sm" variant="outline">
                Sample action
              </Button>
            }
            container="none"
          >
            <Grid columns={3} gap="sm">
              <LayoutBox label="Section child" />
              <LayoutBox label="Section child" tone="accent" />
              <LayoutBox label="Section child" />
            </Grid>
          </Section>
        </Example>

        <Example title="Brand tone">
          <Section
            tone="brand"
            spacing="sm"
            heading="Fictional brand-toned section"
            headingAs="h4"
            container="none"
          >
            <div className="grid gap-3 sm:grid-cols-3">
              {Array.from({ length: 3 }, (_, index) => (
                <div
                  key={index}
                  className="rounded-[var(--ui-radius-md)] border border-current/30 px-3 py-4 text-center text-xs font-medium"
                >
                  Brand child {index + 1}
                </div>
              ))}
            </div>
          </Section>
        </Example>
      </GalleryGroup>
    </GallerySection>
  );
}
