import {
  AuthForm,
  Badge,
  Button,
  CartSummary,
  Checkbox,
  CheckCircle,
  CollectionFilters,
  ConsentBanner,
  DashboardToolbar,
  DeliveryPromise,
  Faq,
  FeatureGrid,
  Field,
  FormErrorSummary,
  FormStatus,
  FormValidation,
  Hero,
  Lock,
  MediaGallery,
  OrderStatus,
  Package,
  Pagination,
  Price,
  PricingComparison,
  ProductCard,
  ProductGrid,
  PurchasePanel,
  SearchInput,
  SiteFooter,
  Sparkles,
  TestimonialSection,
  TextInput,
  TrustSignals,
  Truck,
  type CartSummaryLine,
  type CollectionFilterGroup,
  type CollectionFilterSortOption,
  type FormValidationError,
  type MediaGalleryMedia,
  type PricingPlan,
  type TestimonialItem,
} from "@agency/components";
import { useState } from "react";

import { Example, GalleryGroup, GallerySection, SAMPLE_IMAGE } from "./shared";

/* -------------------------------------------------------------------------- */
/* Fictional sample data                                                       */
/* -------------------------------------------------------------------------- */

const pricingPlans: PricingPlan[] = [
  {
    id: "sample-starter",
    name: "Sample Starter",
    description: "Fictional entry plan for layout review.",
    price: "$0",
    period: "per fictional month",
    features: [
      { label: "Fictional one storefront" },
      { label: "Fictional sample support" },
      { label: "Fictional analytics", included: false },
    ],
    action: (
      <Button size="sm" variant="outline">
        Choose sample plan
      </Button>
    ),
  },
  {
    id: "sample-studio",
    name: "Sample Studio",
    description: "Fictional featured plan for this gallery.",
    price: "$24",
    period: "per fictional month",
    featured: true,
    badge: "Sample featured",
    features: [
      { label: "Fictional three storefronts" },
      { label: "Fictional priority support" },
      { label: "Fictional analytics" },
    ],
    action: (
      <Button size="sm">
        Choose sample plan
      </Button>
    ),
  },
  {
    id: "sample-scale",
    name: "Sample Scale",
    description: "Fictional larger plan for layout review.",
    price: "Custom",
    period: "fictional quote",
    features: [
      { label: "Fictional unlimited storefronts" },
      { label: "Fictional dedicated support" },
      { label: "Fictional analytics", note: "sample add-on" },
    ],
    action: (
      <Button size="sm" variant="outline">
        Request sample quote
      </Button>
    ),
  },
];

const testimonialItems: TestimonialItem[] = [
  {
    quote:
      "This is fictional sample copy for a design gallery. It is not a real customer statement or an endorsement.",
    name: "Sample Customer A",
    role: "Fictional sample role",
    avatar: { src: SAMPLE_IMAGE, alt: "" },
    source: { label: "Fictional sample source" },
  },
  {
    quote:
      "A second fictional quote used only to show the card layout. No real person said this.",
    name: "Sample Customer B",
    role: "Fictional sample role",
    avatar: { src: SAMPLE_IMAGE, alt: "" },
    source: { label: "Fictional sample source" },
  },
  {
    quote:
      "Third fictional sample quote for the grid variant. Nothing here is a real testimonial.",
    name: "Sample Customer C",
    role: "Fictional sample role",
  },
];

const mediaItems: MediaGalleryMedia[] = [
  {
    type: "image",
    src: SAMPLE_IMAGE,
    alt: "Fictional sample product view one",
    thumbnailLabel: "Fictional view one",
    caption: "Fictional sample view one.",
  },
  {
    type: "image",
    src: SAMPLE_IMAGE,
    alt: "Fictional sample product view two",
    thumbnailLabel: "Fictional view two",
    caption: "Fictional sample view two.",
  },
  {
    type: "image",
    src: SAMPLE_IMAGE,
    alt: "Fictional sample product view three",
    thumbnailLabel: "Fictional view three",
    caption: "Fictional sample view three.",
  },
];

const footerGroups = [
  {
    title: "Sample shop",
    links: [
      { label: "Sample collections", href: "/collections" },
      { label: "Sample search", href: "/search" },
      { label: "Sample cart", href: "/cart" },
    ],
  },
  {
    title: "Sample help",
    links: [
      { label: "Sample account", href: "/account" },
      { label: "Sample support", href: "#patterns" },
      { label: "Sample delivery", href: "#patterns" },
    ],
  },
  {
    title: "Sample company",
    links: [
      { label: "Sample story", href: "#patterns" },
      { label: "Sample journal", href: "#patterns" },
      { label: "Sample contact", href: "#patterns" },
    ],
  },
];

const megaFooterGroups = [
  ...footerGroups,
  {
    title: "Sample journal",
    links: [
      { label: "Fictional field notes", href: "#patterns" },
      { label: "Fictional studio diary", href: "#patterns" },
      { label: "Fictional archive", href: "#patterns" },
    ],
  },
];

const filterGroups: CollectionFilterGroup[] = [
  {
    id: "sample-category",
    label: "Sample category",
    type: "checkbox",
    options: [
      { value: "apparel", label: "Fictional apparel", count: 8, selected: true },
      { value: "home", label: "Fictional home", count: 3 },
      { value: "travel", label: "Fictional travel", count: 1 },
    ],
  },
  {
    id: "sample-size",
    label: "Sample size",
    type: "radio",
    options: [
      { value: "s", label: "Small", count: 4 },
      { value: "m", label: "Medium", count: 6 },
      { value: "l", label: "Large", count: 2, disabled: true },
    ],
  },
];

const sortOptions: CollectionFilterSortOption[] = [
  { value: "featured", label: "Fictional featured" },
  { value: "newest", label: "Fictional newest" },
  { value: "price", label: "Fictional price" },
];

type CartLineState = {
  id: string;
  title: string;
  amount: number;
  quantity: number;
};

const cartSeed: CartLineState[] = [
  { id: "sample-cart-1", title: "Sample canvas weekender", amount: 148, quantity: 1 },
  { id: "sample-cart-2", title: "Sample linen camp shirt", amount: 68, quantity: 2 },
];

/* -------------------------------------------------------------------------- */
/* Small stateful demos                                                        */
/* -------------------------------------------------------------------------- */

function NewsletterDemo() {
  const [status, setStatus] = useState<string | null>(null);

  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        setStatus("Demo only — no email was sent or stored.");
      }}
    >
      <Field label="Fictional email address" description="Used only to show the signup layout.">
        <TextInput type="email" name="sample-newsletter" autoComplete="email" placeholder="sample@example.com" />
      </Field>
      <Button type="submit" size="md" className="w-full sm:w-auto">
        Join fictional sample list
      </Button>
      <p role="status" className="m-0 text-xs text-[var(--ui-muted-foreground)]">
        {status ?? "No email is stored by this gallery."}
      </p>
    </form>
  );
}

function StatefulPricing({ variant }: { variant: "cards" | "table" | "compact" }) {
  const [billing, setBilling] = useState<"monthly" | "yearly">("monthly");

  return (
    <div className="grid gap-3">
      <PricingComparison
        variant={variant}
        heading="Fictional sample plans"
        description="Sample plans for layout review only. Amounts are static strings, not real agency pricing."
        plans={pricingPlans}
        billing={billing}
        onBillingChange={setBilling}
        billingLabel="Fictional billing period"
        billingLabels={{ monthly: "Sample monthly", yearly: "Sample yearly" }}
        footnote="Fictional sample prices. Toggling the period does not calculate or charge anything."
        className="py-5 lg:py-5"
      />
      <p role="status" className="text-xs text-[var(--ui-muted-foreground)]">
        Fictional billing preview: {billing}. No plan or payment is selected.
      </p>
    </div>
  );
}

function PurchaseDemo({
  variant,
  soldOut = false,
}: {
  variant: "standard" | "sticky" | "compact";
  soldOut?: boolean;
}) {
  const [quantity, setQuantity] = useState(1);
  const [size, setSize] = useState("m");
  const [colour, setColour] = useState("stone");

  return (
    <PurchasePanel
      variant={variant}
      title="Sample linen camp shirt"
      titleAs="h3"
      vendor="Fictional Atelier"
      price={68}
      currency="USD"
      locale="en-US"
      compareAtPrice={84}
      discountLabel="Sample compare"
      priceNote="Fictional sample price"
      rating={{ value: 4, count: 128, label: "Fictional rating" }}
      availability={
        soldOut
          ? { state: "out-of-stock", label: "Fictional sold out" }
          : { state: "in-stock", label: "Fictional in stock" }
      }
      variants={[
        {
          name: "sample-size",
          label: "Fictional size",
          options: [
            { value: "s", label: "S" },
            { value: "m", label: "M" },
            { value: "l", label: "L", available: false },
          ],
          selected: size,
          onValueChange: (value) =>
            setSize(typeof value === "string" ? value : "m"),
        },
        {
          name: "sample-colour",
          label: "Fictional colour",
          variant: "swatches",
          options: [
            { value: "stone", label: "Stone", color: "#d6d3d1" },
            { value: "clay", label: "Clay", color: "#b45309" },
            { value: "ink", label: "Ink", color: "#1e293b" },
          ],
          selected: colour,
          onValueChange: (value) =>
            setColour(typeof value === "string" ? value : "stone"),
        },
      ]}
      quantity={quantity}
      minQuantity={1}
      maxQuantity={5}
      onQuantityChange={setQuantity}
      submitLabel="Add sample to cart"
      note="Demo form only — no cart is mutated and nothing is ordered."
      delivery={
        <DeliveryPromise
          variant="inline"
          state="free-shipping"
          copy="Fictional free delivery over a sample threshold"
        />
      }
      description="Fictional purchase-panel copy for layout review. The selected sample state stays local to this demo."
    />
  );
}

function FilterResults() {
  return (
    <div className="grid min-w-0 gap-3 sm:grid-cols-2">
      {[24, 38, 52, 64].map((amount, index) => (
        <div
          key={amount}
          className="grid min-w-0 gap-2 rounded-[var(--ui-radius-md)] border border-[var(--ui-border)] bg-[var(--ui-subtle)] p-3"
        >
          <div
            aria-hidden="true"
            className="aspect-[4/3] rounded-[var(--ui-radius-sm)] bg-[linear-gradient(135deg,var(--ui-muted),var(--ui-accent))]"
          />
          <p className="m-0 text-sm font-medium text-[var(--ui-foreground)]">
            Fictional sample result {index + 1}
          </p>
          <Price locale="en-US" variant="compact" amount={amount} />
        </div>
      ))}
    </div>
  );
}

function CollectionFiltersDemo({
  variant,
}: {
  variant: "sidebar" | "inline" | "drawer";
}) {
  const [sort, setSort] = useState("featured");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  return (
    <div className="grid gap-3">
      <CollectionFilters
        variant={variant}
        groups={filterGroups}
        sort={sortOptions}
        sortValue={sort}
        onSortChange={setSort}
        resultCount={12}
        heading="Fictional sample results"
        headingAs="h3"
        mobileOpen={mobileOpen}
        onMobileOpenChange={setMobileOpen}
        onApply={() => setStatus("Applied in this demo; no results were reloaded.")}
        onReset={() => setStatus("Reset in this demo; no results were reloaded.")}
        filtersLabel={`${variant} fictional filters`}
        resultsLabel={`${variant} fictional results`}
        pagination={
          <Pagination
            pageCount={3}
            current={1}
            onPageChange={() => undefined}
            aria-label={`Fictional ${variant} filter pages`}
          />
        }
      >
        <FilterResults />
      </CollectionFilters>
      <p role="status" className="text-xs text-[var(--ui-muted-foreground)]">
        {status ?? "Fictional filter state only; no collection is queried."}
      </p>
    </div>
  );
}

function StatefulCartSummary({
  variant,
  totals = "known",
}: {
  variant: "panel" | "inline" | "drawer";
  totals?: "known" | "unknown";
}) {
  const [lines, setLines] = useState<CartLineState[]>(cartSeed);
  const subtotal = lines.reduce((sum, line) => sum + line.amount * line.quantity, 0);
  const shipping = 12;
  const tax = Math.round(subtotal * 0.08);
  const discount = 10;
  const total = subtotal + shipping + tax - discount;

  const summaryLines: CartSummaryLine[] = lines.map((line) => ({
    id: line.id,
    title: line.title,
    href: "/cart",
    image: { src: SAMPLE_IMAGE, alt: "" },
    options: [{ label: "Sample option", value: "Fictional value" }],
    quantity: line.quantity,
    min: 1,
    max: 6,
    price: (
      <Price locale="en-US" variant="compact" amount={line.amount * line.quantity} />
    ),
    onQuantityChange: (value) =>
      setLines((previous) =>
        previous.map((entry) =>
          entry.id === line.id ? { ...entry, quantity: value } : entry,
        ),
      ),
    onRemove: () =>
      setLines((previous) => previous.filter((entry) => entry.id !== line.id)),
    removeLabel: "Remove fictional line",
  }));

  return (
    <div className="grid gap-3">
      <CartSummary
        variant={variant}
        heading="Fictional sample cart"
        headingAs="h3"
        lines={summaryLines}
        subtotal={<Price locale="en-US" amount={subtotal} />}
        discounts={totals === "known" ? <span>–$10.00 sample</span> : undefined}
        discountLabel="Sample discount"
        shipping={totals === "known" ? <Price locale="en-US" amount={shipping} /> : undefined}
        tax={totals === "known" ? <Price locale="en-US" amount={tax} /> : undefined}
        total={totals === "known" ? <Price locale="en-US" amount={total} /> : undefined}
        checkoutHref="/cart"
        checkoutLabel="View sample cart"
        note="Fictional cart. No order, total or payment is created."
        drawerTriggerLabel="Open sample cart drawer"
        drawerTitle="Fictional sample cart drawer"
      />
      {lines.length === 0 ? (
        <Button size="sm" variant="outline" onClick={() => setLines(cartSeed)}>
          Restore fictional sample cart
        </Button>
      ) : null}
    </div>
  );
}

function GalleryDemo({
  variant,
}: {
  variant: "thumbnails-start" | "thumbnails-bottom" | "carousel" | "stacked";
}) {
  const [index, setIndex] = useState(0);

  return (
    <div className="grid gap-2">
      <MediaGallery
        variant={variant}
        media={mediaItems}
        selectedIndex={index}
        onSelectedIndexChange={setIndex}
        ratio={variant === "stacked" ? "wide" : "square"}
        thumbnailsLabel={`Fictional product media, ${variant}`}
        previousLabel="Previous fictional media"
        nextLabel="Next fictional media"
      />
      <p role="status" className="text-xs text-[var(--ui-muted-foreground)]">
        Fictional media selection: view {index + 1} of {mediaItems.length}.
      </p>
    </div>
  );
}

function ValidationDemo() {
  const [submitted, setSubmitted] = useState(false);
  const errors: FormValidationError[] = submitted
    ? [
        { field: "pattern-sample-name", message: "Enter a fictional sample name." },
        { field: "pattern-sample-email", message: "Enter a fictional sample email." },
      ]
    : [];

  return (
    <FormValidation
      title="Fictional validation demo"
      description="Submitting runs local validation only. Nothing is sent or stored."
      errors={errors}
      errorSummaryTitle="Check these fictional fields"
      submitLabel="Validate sample fields"
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(true);
      }}
    >
      <Field
        label="Sample name"
        htmlFor="pattern-sample-name"
        required
        state={submitted ? "error" : "default"}
        error={submitted ? "Enter a fictional sample name." : undefined}
      >
        <TextInput
          id="pattern-sample-name"
          name="sample-name"
          placeholder="Sample name"
          invalid={submitted}
        />
      </Field>
      <Field
        label="Sample email"
        htmlFor="pattern-sample-email"
        required
        state={submitted ? "error" : "default"}
        error={submitted ? "Enter a fictional sample email." : undefined}
      >
        <TextInput
          id="pattern-sample-email"
          name="sample-email"
          type="email"
          placeholder="sample@example.com"
          invalid={submitted}
        />
      </Field>
      <FormStatus tone="info">This form never sends the fields above.</FormStatus>
    </FormValidation>
  );
}

function ConsentDemo({
  variant,
}: {
  variant: "bottom" | "top" | "inline" | "card";
}) {
  const [open, setOpen] = useState(true);
  const [choice, setChoice] = useState<string | null>(null);
  const isFixed = variant === "bottom" || variant === "top";

  const banner = (
    <ConsentBanner
      variant={variant}
      open={open}
      onOpenChange={setOpen}
      onAccept={() => setChoice("Accepted in this demo only; no preference was stored.")}
      onReject={() => setChoice("Rejected in this demo only; no preference was stored.")}
      title={`Fictional consent banner (${variant})`}
      description="Sample copy for layout review. No cookies are read, set or stored by this gallery."
      acceptLabel="Accept sample"
      rejectLabel="Reject sample"
      manageLabel="Manage sample preferences"
      managePanel={
        <div className="grid gap-2">
          <Checkbox label="Fictional necessary storage" defaultChecked disabled />
          <Checkbox label="Fictional analytics storage" />
        </div>
      }
    />
  );

  const status = (
    <div className="grid gap-2">
      <p role="status" className="m-0 text-xs text-[var(--ui-muted-foreground)]">
        {choice ?? "No fictional consent choice made yet."}
      </p>
      {!open ? (
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setChoice(null);
            setOpen(true);
          }}
        >
          Show sample banner again
        </Button>
      ) : null}
    </div>
  );

  if (isFixed) {
    return (
      <div className="grid gap-2">
        <div className="relative min-h-[30rem] overflow-hidden rounded-[var(--ui-radius-md)] border border-[var(--ui-border)] bg-[var(--ui-muted)] p-3 [transform:translateZ(0)]">
          <p className="m-0 text-xs font-medium uppercase tracking-[0.08em] text-[var(--ui-muted-foreground)]">
            Fictional page preview
          </p>
          {banner}
        </div>
        {status}
      </div>
    );
  }

  return (
    <div className="grid gap-2">
      {banner}
      {status}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Section                                                                     */
/* -------------------------------------------------------------------------- */

export function PatternsSection() {
  return (
    <GallerySection
      id="patterns"
      title="Patterns"
      description="Composed marketing, commerce, account and trust surfaces. Every example uses clearly fictional copy, and no demo claims a real order, payment, testimonial or authentication outcome."
    >
      <GalleryGroup id="patterns-hero" title="Hero" headingAs="p">
        <div className="grid gap-4">
          <Example title="Split · media at the end">
            <Hero
              variant="split"
              titleAs="h3"
              eyebrow="Fictional sample collection"
              title="A fictional hero for sample review"
              description="Sample copy for a layout gallery. This is not a live campaign or a real offer."
              badges={<Badge tone="info">Sample badge</Badge>}
              primaryAction={<Button size="sm">Sample primary action</Button>}
              secondaryAction={
                <Button size="sm" variant="outline">
                  Sample secondary
                </Button>
              }
              media={
                <div className="grid h-full min-h-48 place-items-center bg-[linear-gradient(135deg,var(--ui-accent),var(--ui-muted))] text-xs font-medium text-[var(--ui-muted-foreground)]">
                  Fictional split media
                </div>
              }
              className="py-6"
            />
          </Example>

          <Example title="Split · media at the start">
            <Hero
              variant="split"
              mediaPosition="start"
              titleAs="h3"
              title="Another fictional split hero"
              description="Fictional copy showing the media-first reading order on wide screens."
              primaryAction={<Button size="sm">Sample action</Button>}
              media={{
                src: SAMPLE_IMAGE,
                alt: "Fictional sample hero image",
              }}
              className="py-6"
            />
          </Example>

          <Example title="Centered" wide>
            <Hero
              variant="centered"
              align="center"
              tone="muted"
              titleAs="h3"
              eyebrow="Fictional centered hero"
              title="Sample centered hero for a fictional storefront"
              description="A fictional supporting sentence. No real product, price or promise is attached."
              primaryAction={<Button size="sm">Sample action</Button>}
              secondaryAction={
                <Button size="sm" variant="outline">
                  Sample secondary
                </Button>
              }
              media={
                <div className="grid h-full min-h-48 place-items-center bg-[linear-gradient(135deg,var(--ui-muted),var(--ui-accent))] text-xs font-medium text-[var(--ui-muted-foreground)]">
                  Fictional centered media
                </div>
              }
              className="py-6"
            />
          </Example>

          <Example title="Overlay" wide>
            <Hero
              variant="overlay"
              align="center"
              titleAs="h3"
              eyebrow="Fictional overlay"
              title="Sample overlay hero on a fictional background"
              description="Fictional overlay copy. The scrim and content are demonstrated with local CSS and an inline SVG only."
              primaryAction={<Button size="sm">Sample action</Button>}
              media={
                <div className="h-full w-full bg-[linear-gradient(135deg,var(--ui-primary),var(--ui-overlay))]" />
              }
            />
          </Example>

          <Example title="Minimal">
            <Hero
              variant="minimal"
              titleAs="h3"
              title="Fictional minimal hero"
              description="A compact fictional hero without media."
              primaryAction={<Button size="sm" variant="outline">Sample action</Button>}
              className="py-5 lg:py-5"
            />
          </Example>

          <Example title="Compact">
            <Hero
              variant="compact"
              titleAs="h3"
              eyebrow="Fictional compact"
              title="Sample compact hero"
              description="Fictional compact copy for smaller surfaces."
              primaryAction={<Button size="sm">Sample action</Button>}
              media={
                <div className="grid h-full min-h-32 place-items-center bg-[linear-gradient(135deg,var(--ui-accent),var(--ui-muted))] text-xs font-medium text-[var(--ui-muted-foreground)]">
                  Fictional compact media
                </div>
              }
              className="py-5 lg:py-5"
            />
          </Example>
        </div>
      </GalleryGroup>

      <GalleryGroup id="patterns-features" title="FeatureGrid" headingAs="p">
        <div className="grid gap-4">
          <Example title="Cards" wide>
            <FeatureGrid
              variant="cards"
              eyebrow="Fictional sample features"
              heading="Fictional feature cards"
              description="Sample features used only to review spacing and composition."
              columns={3}
              className="py-5 lg:py-5"
              features={[
                {
                  icon: <Truck />,
                  title: "Fictional delivery",
                  description: "Sample delivery copy for the gallery.",
                  href: "/search",
                  actionLabel: "Learn about sample delivery",
                },
                {
                  icon: <Lock />,
                  title: "Fictional security",
                  description: "Sample security copy. No payment is processed.",
                  href: "/account",
                  actionLabel: "View sample account",
                },
                {
                  icon: <Sparkles />,
                  title: "Fictional finish",
                  description: "Sample finishing details for this fictional item.",
                },
              ]}
            />
          </Example>

          <div className="grid gap-4 sm:grid-cols-2">
            <Example title="Minimal">
              <FeatureGrid
                variant="minimal"
                heading="Fictional minimal features"
                columns={2}
                className="py-4"
                features={[
                  {
                    icon: <Package />,
                    title: "Sample packaging",
                    description: "Fictional packaging copy.",
                  },
                  {
                    icon: <Sparkles />,
                    title: "Sample detail",
                    description: "Fictional detail copy.",
                  },
                ]}
              />
            </Example>

            <Example title="Bordered">
              <FeatureGrid
                variant="bordered"
                heading="Fictional bordered features"
                columns={2}
                className="py-4"
                features={[
                  {
                    icon: <CheckCircle />,
                    title: "Sample checked",
                    description: "Fictional checked feature.",
                  },
                  {
                    icon: <Lock />,
                    title: "Sample protected",
                    description: "Fictional protected feature.",
                  },
                ]}
              />
            </Example>
          </div>

          <Example title="Icon left" wide>
            <FeatureGrid
              variant="icon-left"
              heading="Fictional icon-left features"
              description="Fictional rows with the decorative icon before the copy."
              columns={2}
              className="py-5 lg:py-5"
              features={[
                {
                  icon: <Truck />,
                  title: "Fictional dispatch",
                  description: "Sample dispatch copy for this row.",
                  href: "/cart",
                  actionLabel: "Open sample cart",
                },
                {
                  icon: <Package />,
                  title: "Fictional returns",
                  description: "Sample returns copy for this row.",
                },
              ]}
            />
          </Example>
        </div>
      </GalleryGroup>

      <GalleryGroup id="patterns-pricing" title="PricingComparison" headingAs="p">
        <div className="grid gap-4">
          <Example title="Cards with controlled billing" wide>
            <StatefulPricing variant="cards" />
          </Example>
          <Example title="Table" wide>
            <StatefulPricing variant="table" />
          </Example>
          <Example title="Compact" wide>
            <StatefulPricing variant="compact" />
          </Example>
        </div>
      </GalleryGroup>

      <GalleryGroup id="patterns-testimonials" title="TestimonialSection" headingAs="p">
        <div className="grid gap-4">
          <Example title="Quote" wide>
            <TestimonialSection
              variant="quote"
              heading="Fictional sample quote"
              description="Not a real customer testimonial."
              items={[testimonialItems[0]]}
              className="py-5 lg:py-5"
            />
          </Example>
          <Example title="Card" wide>
            <TestimonialSection
              variant="card"
              heading="Fictional sample cards"
              description="Fictional quotes for layout review only."
              columns={2}
              items={testimonialItems.slice(0, 2)}
              className="py-5 lg:py-5"
            />
          </Example>
          <Example title="Grid" wide>
            <TestimonialSection
              variant="grid"
              heading="Fictional sample grid"
              description="Fictional quotes for the grid composition."
              columns={3}
              items={testimonialItems}
              className="py-5 lg:py-5"
            />
          </Example>
        </div>
      </GalleryGroup>

      <GalleryGroup id="patterns-footer" title="SiteFooter" headingAs="p">
        <div className="grid gap-4">
          <Example title="Columns" wide>
            <SiteFooter
              variant="columns"
              brand={{
                name: "Fictional Sample Store",
                logo: { src: SAMPLE_IMAGE, alt: "Fictional sample store mark" },
                description: "Fictional store description for footer review.",
                href: "/",
              }}
              groups={footerGroups}
              contact={{
                label: "Fictional contact",
                email: "sample@example.com",
                phone: "+1 555 0100",
                address: "1 Fictional Way, Sample City",
              }}
              social={[
                {
                  label: "Fictional sample link",
                  href: "https://example.com",
                  external: true,
                  icon: <Sparkles />,
                },
              ]}
              legalLinks={[
                { label: "Fictional privacy note", href: "#patterns" },
                { label: "Fictional terms note", href: "#patterns" },
              ]}
              copyright="© 2026 Fictional Sample Store"
            />
          </Example>

          <Example title="Minimal" wide>
            <SiteFooter
              variant="minimal"
              brand={{
                name: "Fictional Minimal Store",
                description: "Fictional minimal footer copy.",
                href: "/",
              }}
              groups={footerGroups.slice(0, 2)}
              copyright="© 2026 Fictional Minimal Store"
            />
          </Example>

          <Example title="Mega" wide>
            <SiteFooter
              variant="mega"
              brand={{
                name: "Fictional Mega Store",
                description: "Fictional mega-footer description.",
                href: "/",
              }}
              groups={megaFooterGroups}
              social={[
                { label: "Fictional sample link", href: "https://example.com", external: true },
              ]}
              copyright="© 2026 Fictional Mega Store"
            />
          </Example>

          <Example title="Newsletter" wide>
            <SiteFooter
              variant="newsletter"
              brand={{
                name: "Fictional Newsletter Store",
                description: "Fictional newsletter footer copy.",
                href: "/",
              }}
              groups={footerGroups}
              newsletter={<NewsletterDemo />}
              copyright="© 2026 Fictional Newsletter Store"
            />
          </Example>
        </div>
      </GalleryGroup>

      <GalleryGroup id="patterns-purchase" title="PurchasePanel" headingAs="p">
        <div className="grid gap-4">
          <Example title="Standard" wide>
            <PurchaseDemo variant="standard" />
          </Example>
          <Example title="Sticky">
            <PurchaseDemo variant="sticky" />
          </Example>
          <Example title="Compact">
            <PurchaseDemo variant="compact" />
          </Example>
          <Example title="Out of stock">
            <PurchaseDemo variant="compact" soldOut />
          </Example>
        </div>
      </GalleryGroup>

      <GalleryGroup id="patterns-filters" title="CollectionFilters" headingAs="p">
        <div className="grid gap-4">
          <Example title="Sidebar" wide>
            <CollectionFiltersDemo variant="sidebar" />
          </Example>
          <Example title="Inline" wide>
            <CollectionFiltersDemo variant="inline" />
          </Example>
          <Example title="Drawer" wide>
            <CollectionFiltersDemo variant="drawer" />
          </Example>
        </div>
      </GalleryGroup>

      <GalleryGroup id="patterns-cart" title="CartSummary" headingAs="p">
        <div className="grid gap-4">
          <Example title="Panel with known totals">
            <StatefulCartSummary variant="panel" />
          </Example>
          <Example title="Inline">
            <StatefulCartSummary variant="inline" />
          </Example>
          <Example title="Drawer">
            <StatefulCartSummary variant="drawer" />
          </Example>
          <Example title="Unknown totals">
            <StatefulCartSummary variant="panel" totals="unknown" />
          </Example>
          <Example title="Empty">
            <CartSummary
              heading="Fictional empty cart"
              headingAs="h3"
              lines={[]}
              checkoutHref="/cart"
              checkoutLabel="View sample cart"
            />
          </Example>
          <Example title="Loading">
            <CartSummary
              heading="Fictional loading cart"
              headingAs="h3"
              lines={[]}
              loading
              loadingLabel="Loading the fictional sample cart"
            />
          </Example>
        </div>
      </GalleryGroup>

      <GalleryGroup id="patterns-media" title="MediaGallery" headingAs="p">
        <div className="grid gap-4 sm:grid-cols-2">
          <Example title="Thumbnails at the start">
            <GalleryDemo variant="thumbnails-start" />
          </Example>
          <Example title="Thumbnails at the bottom">
            <GalleryDemo variant="thumbnails-bottom" />
          </Example>
          <Example title="Carousel">
            <GalleryDemo variant="carousel" />
          </Example>
          <Example title="Stacked">
            <GalleryDemo variant="stacked" />
          </Example>
        </div>
      </GalleryGroup>

      <GalleryGroup id="patterns-order" title="OrderStatus" headingAs="p">
        <div className="grid gap-4">
          <Example title="Timeline" wide>
            <OrderStatus
              variant="timeline"
              orderNumber="SAMPLE-1042"
              orderLabel="Fictional order"
              status="shipped"
              heading="Fictional shipped order"
              headingAs="h3"
              description="Fictional sample order timeline. No real order exists."
              events={[
                {
                  label: "Fictional order placed",
                  description: "Sample order recorded for this gallery.",
                  state: "complete",
                  timestamp: "2026-11-01T09:00:00Z",
                  timestampLabel: "1 Nov 2026, 09:00 UTC",
                },
                {
                  label: "Fictional packing",
                  description: "Sample items prepared.",
                  state: "complete",
                  timestamp: "2026-11-03T12:30:00Z",
                  timestampLabel: "3 Nov 2026, 12:30 UTC",
                },
                {
                  label: "Fictional dispatch",
                  description: "Sample parcel handed to a fictional carrier.",
                  state: "current",
                  timestamp: "2026-11-05T08:00:00Z",
                  timestampLabel: "5 Nov 2026, 08:00 UTC",
                },
                { label: "Fictional delivery", state: "upcoming" },
              ]}
              estimatedWindow="Fictional delivery: 9–12 November"
              updatedAt="2026-11-05T08:00:00Z"
              updatedAtLabel="5 Nov 2026, 08:00 UTC"
              supportAction={
                <Button size="sm" variant="outline">
                  Sample support
                </Button>
              }
            />
          </Example>

          <Example title="Panel">
            <OrderStatus
              variant="panel"
              orderNumber="SAMPLE-1043"
              orderLabel="Fictional order"
              status="delivered"
              heading="Fictional delivered order"
              headingAs="h3"
              description="Fictional delivered state for layout review."
              events={[
                {
                  label: "Fictional order placed",
                  state: "complete",
                  timestampLabel: "20 Oct 2026, 10:00 UTC",
                },
                {
                  label: "Fictional delivered",
                  state: "complete",
                  timestampLabel: "24 Oct 2026, 15:00 UTC",
                },
              ]}
              estimatedWindow="Fictional delivery completed"
              updatedAt="2026-10-24T15:00:00Z"
              updatedAtLabel="24 Oct 2026, 15:00 UTC"
            />
          </Example>

          <Example title="Compact">
            <OrderStatus
              variant="compact"
              orderNumber="SAMPLE-1044"
              orderLabel="Fictional order"
              status="processing"
              heading="Fictional processing order"
              headingAs="h3"
              events={[
                { label: "Fictional order placed", state: "complete" },
                { label: "Fictional processing", state: "current" },
                { label: "Fictional dispatch", state: "upcoming" },
              ]}
              estimatedWindow="Fictional dispatch: 7–9 November"
              updatedAt="2026-11-07T09:30:00Z"
              updatedAtLabel="7 Nov 2026, 09:30 UTC"
            />
          </Example>

          <Example title="Unknown">
            <OrderStatus
              variant="panel"
              orderNumber="SAMPLE-1045"
              orderLabel="Fictional order"
              status="unknown"
              heading="Fictional unknown order"
              headingAs="h3"
              description="No latest status is supplied in this fictional demo."
              unknownMessage="Fictional status is unavailable. Nothing is retried or fetched."
              estimatedWindow="Not available in this demo"
              updatedAtLabel="Not available in this demo"
            />
          </Example>
        </div>
      </GalleryGroup>

      <GalleryGroup id="patterns-form-validation" title="FormValidation" headingAs="p">
        <div className="grid gap-4">
          <Example title="Stateful validation">
            <ValidationDemo />
          </Example>

          <Example title="Pending">
            <FormValidation
              title="Fictional pending form"
              description="A sample pending state. Nothing is submitted."
              errors={[]}
              pending
              pendingLabel="Running fictional validation…"
              submitLabel="Sample submit"
              onSubmit={(event) => event.preventDefault()}
            >
              <Field label="Sample note">
                <TextInput placeholder="Fictional note" />
              </Field>
            </FormValidation>
          </Example>

          <Example title="Standalone error summary">
            <div className="grid gap-4">
              <FormErrorSummary
                title="Sample form summary"
                errors={[
                  {
                    field: "pattern-summary-field",
                    message: "Choose a fictional sample option.",
                  },
                ]}
              />
              <Field
                label="Sample option"
                htmlFor="pattern-summary-field"
                state="error"
                error="Choose a fictional sample option."
              >
                <TextInput id="pattern-summary-field" placeholder="Sample option" invalid />
              </Field>
            </div>
          </Example>

          <Example title="Standalone FormStatus tones" wide>
            <div className="grid gap-3">
              <FormStatus tone="info">Fictional informational status only.</FormStatus>
              <FormStatus tone="pending">Fictional pending status only.</FormStatus>
              <FormStatus tone="error">Fictional error status; nothing failed.</FormStatus>
              <FormStatus tone="success">
                Fictional success styling only — no form was submitted.
              </FormStatus>
            </div>
          </Example>
        </div>
      </GalleryGroup>

      <GalleryGroup id="patterns-auth" title="AuthForm" headingAs="p">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Example title="Sign in">
            <AuthForm
              variant="sign-in"
              headingAs="h3"
              title="Fictional sample sign in"
              description="Demo form only. No credentials are sent, verified or stored."
              onSubmit={(event) => event.preventDefault()}
              recoveryHref="/account"
              recoveryLabel="Fictional recovery link"
              footer="No authentication outcome is claimed by this gallery."
            />
          </Example>

          <Example title="Sign up">
            <AuthForm
              variant="sign-up"
              headingAs="h3"
              title="Fictional sample sign up"
              description="Demo form only. No account is created."
              submitLabel="Create sample account"
              onSubmit={(event) => event.preventDefault()}
              footer="No account, email or password is sent or stored."
            />
          </Example>

          <Example title="Reset">
            <AuthForm
              variant="reset"
              headingAs="h3"
              title="Fictional sample reset"
              description="Demo form only. No reset email is sent."
              submitLabel="Send sample reset link"
              onSubmit={(event) => event.preventDefault()}
              recoveryHref="/account"
              recoveryLabel="Back to fictional account"
              footer="No reset link is generated by this gallery."
            />
          </Example>
        </div>
      </GalleryGroup>

      <GalleryGroup id="patterns-toolbar" title="DashboardToolbar" headingAs="p">
        <div className="grid gap-4">
          <Example title="Default" wide>
            <DashboardToolbar
              variant="default"
              heading="Fictional sample orders"
              headingAs="h3"
              description="Fictional dashboard copy for toolbar review."
              resultCount={24}
              search={
                <SearchInput
                  label="Search fictional sample orders"
                  placeholder="Search sample orders"
                  onSubmit={() => undefined}
                />
              }
              filters={<Button variant="outline">Sample filter</Button>}
              primaryAction={<Button>Sample export</Button>}
              selectedCount={2}
              bulkActions={
                <>
                  <Button size="sm" variant="outline">
                    Archive sample
                  </Button>
                  <Button size="sm" variant="outline">
                    Tag sample
                  </Button>
                </>
              }
            />
          </Example>

          <Example title="Compact">
            <DashboardToolbar
              variant="compact"
              heading="Fictional compact toolbar"
              headingAs="h3"
              resultCount={6}
              search={
                <SearchInput
                  label="Search fictional compact orders"
                  placeholder="Search sample rows"
                  onSubmit={() => undefined}
                />
              }
              filters={<Button size="sm" variant="outline">Sample filter</Button>}
            />
          </Example>

          <Example title="Sticky" wide>
            <DashboardToolbar
              variant="sticky"
              heading="Fictional sticky toolbar"
              headingAs="h3"
              description="Sticky inside its own gallery tile on larger screens."
              resultCount={12}
              search={
                <SearchInput
                  label="Search fictional sticky orders"
                  placeholder="Search sample rows"
                  onSubmit={() => undefined}
                />
              }
              primaryAction={<Button size="sm">Sample action</Button>}
            />
          </Example>
        </div>
      </GalleryGroup>

      <GalleryGroup id="patterns-product-grid" title="ProductGrid" headingAs="p">
        <div className="grid gap-4">
          <Example title="Grid" wide>
            <ProductGrid
              eyebrow="Gallery"
              heading="Sample product set"
              description="Fictional cards exercising the shared card contract."
              action={
                <Button size="sm" variant="outline">
                  View all
                </Button>
              }
              items={[1, 2, 3, 4].map((index) => (
                <ProductCard
                  key={index}
                  href="#sample-product"
                  image={{ src: SAMPLE_IMAGE, alt: "" }}
                  title={`Sample product ${index}`}
                  price={
                    <Price
                      variant="compact"
                      amount={index * 24}
                      formatted={`$${index * 24}.00`}
                    />
                  }
                />
              ))}
            />
          </Example>
          <Example title="Rail" wide>
            <ProductGrid
              variant="rail"
              heading="Recently viewed"
              listLabel="Recently viewed sample products"
              items={[1, 2, 3, 4].map((index) => (
                <ProductCard
                  key={index}
                  href="#sample-rail-product"
                  image={{ src: SAMPLE_IMAGE, alt: "" }}
                  title={`Sample rail product ${index}`}
                  price={
                    <Price
                      variant="compact"
                      amount={index * 18}
                      formatted={`$${index * 18}.00`}
                    />
                  }
                />
              ))}
            />
          </Example>
        </div>
      </GalleryGroup>

      <GalleryGroup id="patterns-faq" title="Faq" headingAs="p">
        <Example title="Split" wide>
          <Faq
            eyebrow="Support"
            heading="Sample questions"
            description="Sample copy only. Real policy, stock and delivery facts stay outside the disclosure."
            supportAction={<Button size="sm" variant="outline">Contact support</Button>}
            items={[
              {
                question: "How long does sample delivery take?",
                answer: "The estimate comes from the destination and the carrier, not from this gallery.",
              },
              {
                question: "Can I return a sample item?",
                answer: "The client policy owns the return window and the label destination.",
              },
            ]}
          />
        </Example>
      </GalleryGroup>

      <GalleryGroup id="patterns-trust" title="TrustSignals" headingAs="p">
        <Example title="Band" wide>
          <TrustSignals
            heading="Sample service facts"
            signals={[
              { icon: <Truck />, title: "Delivery", description: "Real threshold and destination rules only." },
              { icon: <Package />, title: "Returns", description: "The client policy owns the window." },
              { icon: <Lock />, title: "Payment", description: "Card details stay in platform checkout." },
            ]}
          />
        </Example>
      </GalleryGroup>

      <GalleryGroup id="patterns-consent" title="ConsentBanner" headingAs="p">
        <div className="grid gap-4">
          <Example title="Bottom" wide>
            <ConsentDemo variant="bottom" />
          </Example>
          <Example title="Top" wide>
            <ConsentDemo variant="top" />
          </Example>
          <Example title="Inline">
            <ConsentDemo variant="inline" />
          </Example>
          <Example title="Card">
            <ConsentDemo variant="card" />
          </Example>
        </div>
      </GalleryGroup>
    </GallerySection>
  );
}
