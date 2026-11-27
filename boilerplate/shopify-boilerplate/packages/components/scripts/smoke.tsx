import { renderToString } from "react-dom/server";
import type { ReactElement } from "react";
import * as UI from "../src/index";

const nodes: Array<[string, ReactElement]> = [
  ["Button", <UI.Button>Add to cart</UI.Button>],
  ["ButtonGroup", <UI.ButtonGroup><UI.Button>One</UI.Button><UI.Button variant="outline">Two</UI.Button></UI.ButtonGroup>],
  ["Link", <UI.Link href="/collections">Collections</UI.Link>],
  ["IconButton", <UI.IconButton label="Search"><UI.Search /></UI.IconButton>],
  ["Price", <UI.Price amount={129.5} compareAt={159} />],
  ["Rating", <UI.Rating value={4.5} count={128} />],
  ["QuantitySelector", <UI.QuantitySelector value={1} />],
  ["VariantPicker", <UI.VariantPicker options={[{ value: "s", label: "Small" }, { value: "m", label: "Medium", available: false }]} />],
  ["ProductCard", <UI.ProductCard href="/products/x" title="Product" image={{ src: "/x.jpg", alt: "" }} price={<UI.Price amount={20} />} />],
  ["CartItem", <UI.CartItem title="Item" quantity={1} price={<UI.Price amount={20} />} />],
  ["DeliveryPromise", <UI.DeliveryPromise state="unknown" />],
  ["Badge", <UI.Badge>New</UI.Badge>],
  ["Avatar", <UI.Avatar><UI.AvatarFallback>AB</UI.AvatarFallback></UI.Avatar>],
  ["Icon", <UI.Icon><UI.Star /></UI.Icon>],
  ["Image", <UI.Image src="/x.jpg" alt="" />],
  ["Card", <UI.Card><UI.CardHeader><UI.CardTitle>Title</UI.CardTitle></UI.CardHeader><UI.CardContent>Body</UI.CardContent></UI.Card>],
  ["Accordion", <UI.Accordion><UI.AccordionItem value="a"><UI.AccordionTrigger>Q</UI.AccordionTrigger><UI.AccordionContent>A</UI.AccordionContent></UI.AccordionItem></UI.Accordion>],
  ["Divider", <UI.Divider />],
  ["Table", <UI.Table><UI.TableHeader><UI.TableRow><UI.TableHead>H</UI.TableHead></UI.TableRow></UI.TableHeader><UI.TableBody><UI.TableRow><UI.TableCell>C</UI.TableCell></UI.TableRow></UI.TableBody></UI.Table>],
  ["Stat", <UI.Stat label="Revenue" value="$1,000" />],
  ["List", <UI.List as="ul"><UI.ListItem>One</UI.ListItem></UI.List>],
  ["Alert", <UI.Alert title="Heads up">Message</UI.Alert>],
  ["Toast", <UI.Toast title="Saved">Done</UI.Toast>],
  ["Progress", <UI.Progress value={40} />],
  ["Skeleton", <UI.Skeleton />],
  ["EmptyState", <UI.EmptyState title="Nothing here" />],
  ["Field", <UI.Field label="Email"><UI.TextInput type="email" /></UI.Field>],
  ["TextInput", <UI.TextInput placeholder="Name" />],
  ["Textarea", <UI.Textarea />],
  ["Select", <UI.Select options={[{ value: "a", label: "A" }]} />],
  ["Checkbox", <UI.Checkbox label="Agree" />],
  ["Radio", <UI.Radio name="r" value="a" label="A" />],
  ["Switch", <UI.Switch label="On" />],
  ["FileInput", <UI.FileInput />],
  ["Range", <UI.Range />],
  ["DateInput", <UI.DateInput />],
  ["SearchInput", <UI.SearchInput />],
  ["Header", <UI.Header><UI.HeaderBrand>Brand</UI.HeaderBrand><UI.HeaderNav><UI.HeaderNavLink href="/">Home</UI.HeaderNavLink></UI.HeaderNav></UI.Header>],
  ["Breadcrumbs", <UI.Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Page", current: true }]} />],
  ["Pagination", <UI.Pagination page={2} pageCount={5} />],
  ["Tabs", <UI.Tabs defaultValue="a"><UI.TabsList><UI.TabsTrigger value="a">A</UI.TabsTrigger></UI.TabsList><UI.TabsContent value="a">Panel</UI.TabsContent></UI.Tabs>],
  ["DisclosureNav", <UI.DisclosureNav><UI.DisclosureNavItem><UI.DisclosureNavTrigger>Menu</UI.DisclosureNavTrigger><UI.DisclosureNavContent><a href="/">Link</a></UI.DisclosureNavContent></UI.DisclosureNavItem></UI.DisclosureNav>],
  ["Stepper", <UI.Stepper items={[{ label: "Cart", state: "complete" }, { label: "Payment", state: "current" }]} />],
  ["Dialog", <UI.Dialog><UI.DialogTrigger>Open</UI.DialogTrigger><UI.DialogContent><UI.DialogTitle>Title</UI.DialogTitle></UI.DialogContent></UI.Dialog>],
  ["Drawer", <UI.Drawer><UI.DrawerTrigger>Open</UI.DrawerTrigger><UI.DrawerContent><UI.DrawerTitle>Title</UI.DrawerTitle></UI.DrawerContent></UI.Drawer>],
  ["Tooltip", <UI.Tooltip><UI.TooltipTrigger>Hover</UI.TooltipTrigger><UI.TooltipContent>Tip</UI.TooltipContent></UI.Tooltip>],
  ["Container", <UI.Container>Content</UI.Container>],
  ["Stack", <UI.Stack><span>One</span><span>Two</span></UI.Stack>],
  ["Cluster", <UI.Cluster><UI.Badge>One</UI.Badge><UI.Badge>Two</UI.Badge></UI.Cluster>],
  ["Grid", <UI.Grid><span>One</span><span>Two</span></UI.Grid>],
  ["Sidebar", <UI.Sidebar><UI.SidebarPrimary>Main</UI.SidebarPrimary><UI.SidebarAside>Aside</UI.SidebarAside></UI.Sidebar>],
  ["Section", <UI.Section heading="Section"><p>Body</p></UI.Section>],
  ["Hero", <UI.Hero title="Hero" description="Description" primaryAction={<UI.Button>Start</UI.Button>} />],
  ["FeatureGrid", <UI.FeatureGrid features={[{ title: "One", description: "First" }, { title: "Two" }]} />],
  ["PricingComparison", <UI.PricingComparison plans={[{ name: "Plan", price: 10, features: [{ label: "Feature" }], action: <UI.Button>Choose</UI.Button> }]} />],
  ["TestimonialSection", <UI.TestimonialSection items={[{ quote: "Great", name: "Person" }]} />],
  ["SiteFooter", <UI.SiteFooter brand={{ name: "Brand" }} groups={[{ title: "Shop", links: [{ label: "All", href: "/collections" }] }]} />],
  ["PurchasePanel", <UI.PurchasePanel title="Product" price={20} availability="in-stock" />],
  ["CollectionFilters", <UI.CollectionFilters groups={[{ id: "size", label: "Size", options: [{ value: "s", label: "Small", selected: true }] }]} />],
  ["CartSummary", <UI.CartSummary lines={[]} subtotal="$0" checkoutHref="/cart" />],
  ["MediaGallery", <UI.MediaGallery media={[{ type: "image", src: "/x.jpg", alt: "" }]} />],
  ["OrderStatus", <UI.OrderStatus orderNumber="#1001" status="processing" />],
  ["FormValidation", <UI.FormValidation errors={[]} onSubmit={() => {}}><UI.Field label="Email"><UI.TextInput /></UI.Field></UI.FormValidation>],
  ["FormErrorSummary", <UI.FormErrorSummary errors={[{ field: "email", message: "Enter an email" }]} />],
  ["FormStatus", <UI.FormStatus tone="success">Saved</UI.FormStatus>],
  ["AuthForm", <UI.AuthForm title="Sign in" onSubmit={() => {}} />],
  ["DashboardToolbar", <UI.DashboardToolbar heading="Dashboard" />],
  ["ConsentBanner", <UI.ConsentBanner title="Cookies" description="Choose" onAccept={() => {}} onReject={() => {}} />],
  ["ProductGrid", <UI.ProductGrid heading="Products" items={[<UI.Badge key="one">One</UI.Badge>]} />],
  ["Faq", <UI.Faq heading="Questions" items={[{ question: "What?", answer: "This." }]} />],
  ["TrustSignals", <UI.TrustSignals heading="Service" signals={[{ title: "Delivery", description: "Real facts only." }]} />],
  ["CollectionGrid", <UI.CollectionGrid collections={[{ title: "Collection", href: "/collections/example" }]} />],
  ["EditorialStory", <UI.EditorialStory blocks={[{ title: "Story", body: "Supplied copy" }]} />],
  ["LogoCloud", <UI.LogoCloud items={[{ name: "Supplied brand" }]} />],
  ["Marquee", <UI.Marquee items={[{ content: "Supplied highlight" }]} />],
  ["Newsletter", <UI.Newsletter title="Updates" form={<form aria-label="Example signup" />} />],
  ["ProductComparison", <UI.ProductComparison products={[{ id: "a", name: "Product A" }, { id: "b", name: "Product B" }]} features={[{ id: "feature", label: "Feature", values: { a: true } }]} />],
  ["ProductDetail", <UI.ProductDetail media={<div>Media</div>} info={<h2>Product</h2>} purchase={<div>Purchase</div>} />],
  ["ProductSpotlight", <UI.ProductSpotlight title="Product" media={<img src="/x.jpg" alt="" />} />],
  ["PromoShowcase", <UI.PromoShowcase title="Campaign" />],
  ["PurchaseOptions", <UI.PurchaseOptions label="Purchase option" options={[{ id: "one-time", kind: "one-time", label: "One-time" }]} />],
  ["ReviewsSection", <UI.ReviewsSection reviews={[{ id: "review", author: "Author", body: "Supplied review" }]} />],
  ["ShapeDivider", <UI.ShapeDivider shape="wave" fill="#ffd966" />],
  ["Sticker", <UI.Sticker rotate={-12}>Limited edition</UI.Sticker>],
  ["Motif", <UI.Motif name="burst" />],
  ["DisplayHeading", <UI.DisplayHeading as="h1" size="mega" outlineLine="Citrus">Zest</UI.DisplayHeading>],
  ["LayeredMedia", <UI.LayeredMedia product={{ src: "https://cdn.shopify.com/can.png", alt: "Can", width: 800 }} backdropText="Zest" field="linear-gradient(#4caf50,#2e7d32)" priority />],
  ["ProductCardTone", <UI.ProductCard href="/products/x" title="Product" tone="#ffd966" image={{ src: "https://cdn.shopify.com/x.png", alt: "" }} />],
];

// Art-direction contracts: decorative layers stay out of the accessibility
// tree, labels stay real text, LCP media is prioritised and Shopify media is
// responsive.
{
  const divider = renderToString(<UI.ShapeDivider shape="drip" fill="#000" position="top" />);
  if (!divider.includes('aria-hidden="true"') || !divider.includes("<path")) throw new Error("ShapeDivider must be inline, aria-hidden SVG");
  if (renderToString(<UI.ShapeDivider shape="none" fill="#000" />) !== "") throw new Error("ShapeDivider none must render nothing");
  const sticker = renderToString(<UI.Sticker rotate={90}>New</UI.Sticker>);
  if (sticker.includes("aria-hidden") || !sticker.includes("New") || !sticker.includes("rotate:45deg")) throw new Error("Sticker must expose its label and clamp rotation");
  const layered = renderToString(<UI.LayeredMedia product={{ src: "https://cdn.shopify.com/can.png", alt: "Citrus can", width: 1200 }} backdropText="Zest" priority />);
  if (!layered.includes('fetchPriority="high"') && !layered.includes('fetchpriority="high"')) throw new Error("Priority LayeredMedia must request high fetch priority");
  if (!layered.includes("1080w") || !layered.includes('alt="Citrus can"')) throw new Error("LayeredMedia must emit srcset and product alt");
  if (!/aria-hidden="true"[^>]*data-slot="layered-media-backdrop"/.test(layered)) throw new Error("Backdrop type must be decorative");
  const image = renderToString(<UI.Image src="https://cdn.shopify.com/a.jpg" alt="A" width={640} sizes="50vw" />);
  if (!image.includes("640w") || image.includes("1080w") || !image.includes('loading="lazy"')) throw new Error("Image must emit a capped srcset and lazy-load by default");
  const foreign = renderToString(<UI.Image src="https://images.example.com/a.jpg" alt="A" priority />);
  if (foreign.includes("srcSet") || foreign.includes("srcset") || !foreign.includes('loading="eager"')) throw new Error("Foreign hosts get no srcset; priority loads eagerly");
  const heading = renderToString(<UI.DisplayHeading as="h1">Bold</UI.DisplayHeading>);
  if (!heading.startsWith("<h1")) throw new Error("DisplayHeading must keep a real heading element");
}

let failed = 0;
for (const [name, node] of nodes) {
  try {
    const html = renderToString(node);
    if (!html) throw new Error("empty render");
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}:`, error);
  }
}
if (failed > 0) {
  console.error(`${failed} component(s) failed`);
  process.exit(1);
}
console.log(`Rendered ${nodes.length} component families without errors.`);
