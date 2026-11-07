import {
  Breadcrumbs,
  DisclosureNav,
  DisclosureNavContent,
  DisclosureNavItem,
  DisclosureNavTrigger,
  Header,
  HeaderActions,
  HeaderBrand,
  HeaderNav,
  HeaderNavLink,
  IconButton,
  Pagination,
  Search,
  ShoppingBag,
  Stepper,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  User,
} from "@agency/components";
import { useState } from "react";

import { Example, GalleryGrid, GalleryGroup, GallerySection } from "./shared";

function SampleNav({ label, current }: { label: string; current?: boolean }) {
  return (
    <HeaderNav label={label}>
      <li>
        <HeaderNavLink href="/collections" current={current}>
          Sample collections
        </HeaderNavLink>
      </li>
      <li>
        <HeaderNavLink href="/search">Sample search</HeaderNavLink>
      </li>
      <li>
        <HeaderNavLink href="/cart">Sample cart</HeaderNavLink>
      </li>
    </HeaderNav>
  );
}

function SampleActions() {
  return (
    <HeaderActions>
      <IconButton variant="quiet" label="Search the sample catalogue">
        <Search />
      </IconButton>
      <IconButton variant="quiet" label="Sample account">
        <User />
      </IconButton>
    </HeaderActions>
  );
}

function SampleCart() {
  return (
    <IconButton variant="quiet" label="Sample cart, 2 items" badge="2">
      <ShoppingBag />
    </IconButton>
  );
}

function PaginationDemo({
  variant,
  size,
}: {
  variant: "boxed" | "pill" | "minimal" | "load-more";
  size?: "sm" | "md";
}) {
  const [page, setPage] = useState(2);

  return (
    <Pagination
      variant={variant}
      size={size}
      page={page}
      pageCount={12}
      onPageChange={setPage}
      aria-label={`Fictional ${variant} pagination`}
      summary={`Fictional page ${page} of 12`}
      labels={{
        page: (value) => `Go to fictional page ${value}`,
        loadMore: "Load more sample orders",
        loading: "Loading sample orders…",
      }}
    />
  );
}

function SampleTabs({
  variant,
  size,
  label,
}: {
  variant: "underline" | "segmented" | "pills" | "chips";
  size?: "sm" | "md";
  label: string;
}) {
  return (
    <Tabs variant={variant} size={size} defaultValue="details">
      <TabsList label={label}>
        <TabsTrigger value="details">Details</TabsTrigger>
        <TabsTrigger value="delivery">Delivery</TabsTrigger>
        <TabsTrigger value="returns">Returns</TabsTrigger>
      </TabsList>
      <TabsContent value="details">
        <p className="m-0 text-sm text-[var(--ui-muted-foreground)]">
          Fictional product details for this sample tab set.
        </p>
      </TabsContent>
      <TabsContent value="delivery">
        <p className="m-0 text-sm text-[var(--ui-muted-foreground)]">
          Fictional delivery information for this sample tab set.
        </p>
      </TabsContent>
      <TabsContent value="returns">
        <p className="m-0 text-sm text-[var(--ui-muted-foreground)]">
          Fictional returns information for this sample tab set.
        </p>
      </TabsContent>
    </Tabs>
  );
}

export function NavigationSection() {
  return (
    <GallerySection
      id="navigation"
      title="Navigation"
      description="Storefront chrome and wayfinding primitives. Destinations point at real storefront routes, not dead links."
    >
      <GalleryGroup id="navigation-header" title="Header">
        <div className="grid gap-5">
          <Example title="Marketplace">
            <Header
              variant="marketplace"
              logo={<HeaderBrand href="/">Sample Store</HeaderBrand>}
              navigation={<SampleNav label="Sample marketplace navigation" current />}
              actions={<SampleActions />}
              cart={<SampleCart />}
              mobileMenu={<SampleNav label="Sample mobile navigation" />}
              mobileMenuLabel="Open sample menu"
            />
          </Example>

          <Example title="Boutique with announcement">
            <Header
              variant="boutique"
              logo={<HeaderBrand href="/">Sample Atelier</HeaderBrand>}
              announcement="Fictional announcement: sample delivery on every demo order."
              navigation={<SampleNav label="Sample boutique navigation" />}
              actions={<SampleActions />}
              cart={<SampleCart />}
            />
          </Example>

          <Example title="Minimal">
            <Header
              variant="minimal"
              logo={<HeaderBrand href="/">Sample Minimal</HeaderBrand>}
              actions={<SampleActions />}
              cart={<SampleCart />}
            />
          </Example>

          <Example title="Promo with dismissible announcement">
            <Header
              variant="promo"
              logo={<HeaderBrand href="/">Sample Promo</HeaderBrand>}
              announcement="Fictional sample promotion: demo copy only."
              dismissible
              dismissLabel="Dismiss the fictional sample promotion"
              navigation={<SampleNav label="Sample promo navigation" />}
              actions={<SampleActions />}
              cart={<SampleCart />}
            />
          </Example>
        </div>
      </GalleryGroup>

      <GalleryGroup id="navigation-breadcrumbs" title="Breadcrumbs">
        <GalleryGrid>
          <Example title="Plain, chevron separator">
            <Breadcrumbs
              aria-label="Fictional breadcrumb, plain"
              items={[
                { label: "Home", href: "/" },
                { label: "Sample collections", href: "/collections" },
                { label: "Sample collection", current: true },
              ]}
            />
          </Example>

          <Example title="Soft, slash separator">
            <Breadcrumbs
              variant="soft"
              separator="slash"
              aria-label="Fictional breadcrumb, soft"
              items={[
                { label: "Home", href: "/" },
                { label: "Sample search", href: "/search" },
                { label: "Sample result", current: true },
              ]}
            />
          </Example>

          <Example title="Bordered, dot separator">
            <Breadcrumbs
              variant="bordered"
              separator="dot"
              aria-label="Fictional breadcrumb, bordered"
              items={[
                { label: "Home", href: "/" },
                { label: "Sample cart", href: "/cart" },
                { label: "Sample checkout", current: true },
              ]}
            />
          </Example>

          <Example title="Mobile collapse">
            <Breadcrumbs
              collapse="mobile"
              aria-label="Fictional breadcrumb, collapsing"
              backLabel="Back to sample collections"
              items={[
                { label: "Home", href: "/" },
                { label: "Sample collections", href: "/collections" },
                { label: "Sample collection", current: true },
              ]}
            />
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="navigation-pagination" title="Pagination">
        <GalleryGrid>
          <Example title="Boxed">
            <PaginationDemo variant="boxed" />
          </Example>
          <Example title="Pill, small">
            <PaginationDemo variant="pill" size="sm" />
          </Example>
          <Example title="Minimal">
            <PaginationDemo variant="minimal" />
          </Example>
          <Example title="Load more">
            <PaginationDemo variant="load-more" />
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="navigation-tabs" title="Tabs">
        <GalleryGrid>
          <Example title="Underline">
            <SampleTabs variant="underline" label="Sample detail tabs" />
          </Example>
          <Example title="Segmented">
            <SampleTabs variant="segmented" label="Sample segmented tabs" />
          </Example>
          <Example title="Pills">
            <SampleTabs variant="pills" label="Sample pill tabs" size="sm" />
          </Example>
          <Example title="Chips, scrollable">
            <SampleTabs variant="chips" label="Sample chip tabs" />
          </Example>
          <Example title="Vertical" wide>
            <Tabs orientation="vertical" defaultValue="overview">
              <TabsList label="Sample vertical tabs">
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="specs">Specifications</TabsTrigger>
                <TabsTrigger value="shipping">Shipping</TabsTrigger>
              </TabsList>
              <TabsContent value="overview">
                <p className="m-0 text-sm text-[var(--ui-muted-foreground)]">
                  Fictional overview content in a vertical tab set.
                </p>
              </TabsContent>
              <TabsContent value="specs">
                <p className="m-0 text-sm text-[var(--ui-muted-foreground)]">
                  Fictional specification content.
                </p>
              </TabsContent>
              <TabsContent value="shipping">
                <p className="m-0 text-sm text-[var(--ui-muted-foreground)]">
                  Fictional shipping content.
                </p>
              </TabsContent>
            </Tabs>
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="navigation-disclosure" title="DisclosureNav">
        <GalleryGrid>
          <Example title="Bordered">
            <DisclosureNav defaultOpen>
              <DisclosureNavTrigger>Sample categories</DisclosureNavTrigger>
              <DisclosureNavContent>
                <DisclosureNavItem href="/collections">Sample collection one</DisclosureNavItem>
                <DisclosureNavItem href="/collections">Sample collection two</DisclosureNavItem>
              </DisclosureNavContent>
            </DisclosureNav>
          </Example>

          <Example title="Soft">
            <DisclosureNav variant="soft">
              <DisclosureNavTrigger>Sample help topics</DisclosureNavTrigger>
              <DisclosureNavContent>
                <DisclosureNavItem href="/search">Sample delivery help</DisclosureNavItem>
                <DisclosureNavItem href="/search">Sample returns help</DisclosureNavItem>
              </DisclosureNavContent>
            </DisclosureNav>
          </Example>

          <Example title="Rail">
            <DisclosureNav variant="rail">
              <DisclosureNavTrigger>Sample account links</DisclosureNavTrigger>
              <DisclosureNavContent>
                <DisclosureNavItem href="/account">Sample profile</DisclosureNavItem>
                <DisclosureNavItem href="/cart">Sample cart</DisclosureNavItem>
              </DisclosureNavContent>
            </DisclosureNav>
          </Example>

          <Example title="Columns">
            <DisclosureNav variant="columns" set defaultOpen>
              <DisclosureNavTrigger>Sample departments</DisclosureNavTrigger>
              <DisclosureNavContent>
                <DisclosureNavItem href="/collections">Sample apparel</DisclosureNavItem>
                <DisclosureNavItem href="/collections">Sample home</DisclosureNavItem>
                <DisclosureNavItem href="/collections">Sample travel</DisclosureNavItem>
                <DisclosureNavItem href="/collections">Sample gifts</DisclosureNavItem>
              </DisclosureNavContent>
            </DisclosureNav>
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="navigation-stepper" title="Stepper">
        <GalleryGrid>
          <Example title="Line">
            <Stepper
              current={2}
              items={[
                { label: "Sample cart", href: "/cart" },
                { label: "Sample details" },
                { label: "Sample review" },
                { label: "Sample confirmation" },
              ]}
            />
          </Example>

          <Example title="Cards">
            <Stepper
              variant="cards"
              current={2}
              items={[
                { label: "Sample order", description: "Fictional details captured." },
                { label: "Sample packing", description: "Fictional items prepared." },
                { label: "Sample dispatch", description: "Not started in this demo." },
              ]}
            />
          </Example>

          <Example title="Vertical with error">
            <Stepper
              variant="vertical"
              current={3}
              items={[
                { label: "Sample address", state: "complete" },
                { label: "Sample delivery", state: "complete" },
                { label: "Sample payment", state: "error", description: "A fictional field needs attention." },
                { label: "Sample review" },
              ]}
            />
          </Example>

          <Example title="Progress">
            <Stepper
              variant="progress"
              current={3}
              progressLabel="2 of 4 fictional steps complete"
              items={[
                { label: "Cart" },
                { label: "Details" },
                { label: "Payment" },
                { label: "Review" },
              ]}
            />
          </Example>

          <Example title="Compact">
            <Stepper
              size="compact"
              current={1}
              items={[{ label: "Sample start" }, { label: "Sample middle" }, { label: "Sample end" }]}
            />
          </Example>
        </GalleryGrid>
      </GalleryGroup>
    </GallerySection>
  );
}
