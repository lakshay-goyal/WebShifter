import {
  ArrowRight,
  Button,
  ButtonGroup,
  Check,
  Heart,
  IconButton,
  Link,
  Plus,
  Search,
  ShoppingBag,
  Trash,
  type ButtonShape,
  type ButtonSize,
  type ButtonVariant,
} from "@agency/components";

import { Example, GalleryGroup, GallerySection, Row } from "./shared";

const buttonVariants: { variant: ButtonVariant; label: string }[] = [
  { variant: "primary", label: "Primary" },
  { variant: "secondary", label: "Secondary" },
  { variant: "soft", label: "Soft" },
  { variant: "outline", label: "Outline" },
  { variant: "ghost", label: "Ghost" },
  { variant: "link", label: "Link" },
  { variant: "express", label: "Express" },
  { variant: "sale", label: "Sale" },
  { variant: "danger", label: "Danger" },
];

const buttonSizes: ButtonSize[] = ["xs", "sm", "md", "lg", "xl"];
const buttonShapes: ButtonShape[] = ["default", "pill", "square"];

const iconButtonVariants = [
  "solid",
  "soft",
  "outline",
  "quiet",
  "contrast",
  "floating",
  "danger",
] as const;

const iconButtonSizes = ["xs", "sm", "md", "lg"] as const;

export function ActionsSection() {
  return (
    <GallerySection
      id="actions"
      title="Actions"
      description="Buttons, grouped controls, links and icon-only actions. Every recipe keeps the same focus ring, disabled treatment and touch target."
    >
      <GalleryGroup id="actions-buttons" title="Button">
        <Example title="All nine variants">
          <Row>
            {buttonVariants.map(({ variant, label }) => (
              <Button key={variant} variant={variant}>
                {label}
              </Button>
            ))}
          </Row>
        </Example>

        <Example title="Sizes">
          <Row>
            {buttonSizes.map((size) => (
              <Button key={size} size={size}>
                Size {size}
              </Button>
            ))}
          </Row>
        </Example>

        <Example title="Shapes">
          <Row>
            {buttonShapes.map((shape) => (
              <Button key={shape} shape={shape} variant="outline">
                {shape === "default" ? "Default" : shape === "pill" ? "Pill" : "Square"}
              </Button>
            ))}
          </Row>
        </Example>

        <Example
          title="Icons"
          note="`icon` tightens the padding on the side that holds a decorative glyph."
        >
          <Row>
            <Button startIcon={<ShoppingBag />} icon="inline-start">
              Add to cart
            </Button>
            <Button variant="outline" endIcon={<ArrowRight />} icon="inline-end">
              Continue
            </Button>
            <Button variant="soft" startIcon={<Check />} icon="inline-start">
              Approved
            </Button>
          </Row>
        </Example>

        <Example
          title="Loading and success"
          note="Loading sets aria-busy and disables the control; success swaps the label for a confirmed state."
        >
          <Row>
            <Button loading loadingLabel="Saving your sample order">
              Saving
            </Button>
            <Button state="success" successLabel="Saved">
              Save sample order
            </Button>
            <Button variant="secondary" loading>
              Loading
            </Button>
          </Row>
        </Example>

        <Example title="Block">
          <div className="max-w-sm">
            <Button block size="lg">
              Checkout sample cart
            </Button>
          </div>
        </Example>

        <Example title="Icon only" note="Always give the square button an accessible name.">
          <Row>
            <Button iconOnly aria-label="Add a sample item" size="md">
              <Plus className="size-5" />
            </Button>
            <Button
              iconOnly
              aria-label="Search the catalogue"
              variant="outline"
              size="lg"
            >
              <Search className="size-5" />
            </Button>
            <Button iconOnly aria-label="Delete sample order" variant="danger" size="sm">
              <Trash className="size-4" />
            </Button>
          </Row>
        </Example>

        <Example title="Disabled">
          <Row>
            <Button disabled>Disabled primary</Button>
            <Button disabled variant="outline">
              Disabled outline
            </Button>
          </Row>
        </Example>
      </GalleryGroup>

      <GalleryGroup id="actions-groups" title="ButtonGroup">
        <Example title="Row, attached and stacked">
          <div className="grid gap-4">
            <ButtonGroup aria-label="Row actions">
              <Button variant="outline">Today</Button>
              <Button variant="outline">Last 7 days</Button>
              <Button variant="outline">Last 30 days</Button>
            </ButtonGroup>

            <ButtonGroup attached aria-label="Attached actions">
              <Button variant="outline">Month</Button>
              <Button variant="outline">Quarter</Button>
              <Button variant="outline">Year</Button>
            </ButtonGroup>

            <ButtonGroup direction="stack" aria-label="Stacked actions">
              <Button variant="primary">Primary action</Button>
              <Button variant="secondary">Secondary action</Button>
            </ButtonGroup>
          </div>
        </Example>
      </GalleryGroup>

      <GalleryGroup id="actions-links" title="Link">
        <Example
          title="Variants and states"
          note="Navigation links expose aria-current; action-style links can be disabled without leaving the tab order."
        >
          <div className="grid gap-3">
            <p className="text-sm text-[var(--ui-foreground)]">
              An <Link href="#actions-links">inline link</Link> inside a sentence.
            </p>
            <Row>
              <Link href="#actions" variant="navigation">
                Navigation link
              </Link>
              <Link href="#actions-links" variant="navigation" current>
                Current page
              </Link>
              <Link href="#actions-links" variant="subtle">
                Subtle link
              </Link>
            </Row>
            <Row>
              <Link href="#actions-links" variant="cta" endIcon={<ArrowRight />}>
                Call to action
              </Link>
              <Link href="#actions-links" variant="muted">
                Muted link
              </Link>
              <Link href="#actions-links" tone="sale">
                Sale tone
              </Link>
            </Row>
            <Row>
              <Link href="#actions-links" size="sm">
                Small inline
              </Link>
              <Link
                href="https://shopify.dev/docs/storefronts/headless/hydrogen"
                external
                externalLabel="opens the Hydrogen documentation in a new tab"
                target="_blank"
                rel="noreferrer"
              >
                External documentation
              </Link>
              <Link href="#actions-links" disabled>
                Disabled action link
              </Link>
            </Row>
          </div>
        </Example>
      </GalleryGroup>

      <GalleryGroup id="actions-icon-buttons" title="IconButton">
        <Example title="All seven variants">
          <Row>
            {iconButtonVariants.map((variant) => (
              <IconButton key={variant} variant={variant} label={`${variant} icon button`}>
                <Heart className="size-5" />
              </IconButton>
            ))}
          </Row>
        </Example>

        <Example title="Sizes and shapes">
          <Row>
            {iconButtonSizes.map((size) => (
              <IconButton
                key={size}
                size={size}
                shape="square"
                variant="outline"
                label={`Square ${size} icon button`}
              >
                <Search />
              </IconButton>
            ))}
            <IconButton shape="circle" variant="soft" label="Circular icon button">
              <Heart />
            </IconButton>
          </Row>
        </Example>

        <Example title="Tooltip, badge, loading and pressed">
          <Row>
            <IconButton
              variant="floating"
              label="Saved items"
              tooltip="Saved items"
              badge="3"
            >
              <Heart />
            </IconButton>
            <IconButton variant="outline" label="Loading saved items" loading>
              <Heart />
            </IconButton>
            <IconButton
              variant="quiet"
              label="Pin this sample collection"
              aria-pressed
            >
              <Check />
            </IconButton>
          </Row>
        </Example>
      </GalleryGroup>
    </GallerySection>
  );
}
