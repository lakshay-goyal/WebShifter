import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarImage,
  Badge,
  Card,
  CardActions,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardMedia,
  CardTitle,
  Check,
  Divider,
  Icon,
  Image,
  List,
  ListDescription,
  ListItem,
  ListTerm,
  Package,
  Star,
  Stat,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Truck,
  getInitials,
} from "@agency/components";

import { Example, GalleryGrid, GalleryGroup, GallerySection, Row, SAMPLE_IMAGE } from "./shared";

const badgeTones = [
  "neutral",
  "info",
  "success",
  "warning",
  "danger",
  "sale",
  "rating",
] as const;

const imageRatios = ["product", "square", "portrait", "wide", "video", "free"] as const;

const imageRadiuses = ["none", "sm", "md", "lg"] as const;

const sampleOrders = [
  { id: "ORD-1042", customer: "Sample Customer A", status: "Processing", total: "$128.00" },
  { id: "ORD-1043", customer: "Sample Customer B", status: "Shipped", total: "$64.00" },
  { id: "ORD-1044", customer: "Sample Customer C", status: "Delivered", total: "$212.00" },
];

function OrderTable({
  variant,
}: {
  variant: "standard" | "striped" | "minimal" | "cards";
}) {
  return (
    <Table variant={variant} label={`Fictional orders, ${variant} table`}>
      <TableCaption>Fictional sample orders</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Order</TableHead>
          <TableHead>Sample customer</TableHead>
          <TableHead>Status</TableHead>
          <TableHead numeric>Total</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sampleOrders.map((order) => (
          <TableRow key={order.id}>
            <TableCell cellLabel="Order">{order.id}</TableCell>
            <TableCell cellLabel="Customer">{order.customer}</TableCell>
            <TableCell cellLabel="Status">
              <Badge
                tone={
                  order.status === "Delivered"
                    ? "success"
                    : order.status === "Shipped"
                      ? "info"
                      : "warning"
                }
              >
                {order.status}
              </Badge>
            </TableCell>
            <TableCell numeric cellLabel="Total">
              {order.total}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function SampleCard({ variant }: { variant: "bordered" | "soft" | "raised" | "plain" }) {
  return (
    <Card variant={variant} padding="md">
      <CardHeader>
        <CardTitle>Sample card</CardTitle>
        <CardDescription>A fictional summary used only in this gallery.</CardDescription>
      </CardHeader>
      <CardContent className="mt-3">
        <p className="m-0">Card content can hold any composed primitive.</p>
      </CardContent>
      <CardFooter>
        <span className="text-xs text-[var(--ui-muted-foreground)]">Updated for sample data</span>
      </CardFooter>
    </Card>
  );
}

export function ContentSection() {
  return (
    <GallerySection
      id="content"
      title="Content"
      description="Display primitives for labels, identities, media, structure and metrics. All copy below is fictional."
    >
      <GalleryGroup id="content-badge" title="Badge">
        <GalleryGrid>
          <Example title="Soft tones">
            <Row>
              {badgeTones.map((tone) => (
                <Badge key={tone} tone={tone}>
                  {tone}
                </Badge>
              ))}
            </Row>
          </Example>

          <Example title="Solid tones">
            <Row>
              {badgeTones.map((tone) => (
                <Badge key={tone} tone={tone} variant="solid">
                  {tone}
                </Badge>
              ))}
            </Row>
          </Example>

          <Example title="Outline and count">
            <Row>
              {badgeTones.map((tone) => (
                <Badge key={tone} tone={tone} variant="outline">
                  {tone}
                </Badge>
              ))}
              {[1, 4, 12].map((count) => (
                <Badge key={count} variant="count" shape="circle" aria-label={`${count} sample items`}>
                  {count}
                </Badge>
              ))}
            </Row>
          </Example>

          <Example title="Shapes, sizes and decorations">
            <div className="grid gap-3">
              <Row>
                <Badge shape="pill">Pill</Badge>
                <Badge shape="square">Square</Badge>
                <Badge variant="solid" shape="circle" aria-label="Circle badge">
                  5
                </Badge>
              </Row>
              <Row>
                <Badge size="xs">xs</Badge>
                <Badge size="sm">sm</Badge>
                <Badge size="md">md</Badge>
              </Row>
              <Row>
                <Badge tone="success" dot>
                  In stock
                </Badge>
                <Badge tone="info" icon={<Truck />}>
                  Sample delivery
                </Badge>
                <Badge tone="sale" variant="solid">
                  Sample sale
                </Badge>
              </Row>
            </div>
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="content-avatar" title="Avatar">
        <GalleryGrid>
          <Example title="Sizes">
            <Row>
              {(["xs", "sm", "md", "lg", "xl"] as const).map((size) => (
                <Avatar key={size} size={size}>
                  <AvatarFallback>{getInitials("Sample Person")}</AvatarFallback>
                </Avatar>
              ))}
            </Row>
          </Example>

          <Example title="Image, square and status">
            <Row>
              <Avatar size="lg">
                <AvatarImage src={SAMPLE_IMAGE} alt="Fictional customer portrait" />
                <AvatarFallback>AN</AvatarFallback>
              </Avatar>
              <Avatar size="lg" variant="square">
                <AvatarFallback>SH</AvatarFallback>
              </Avatar>
              <Avatar status="online">
                <AvatarFallback>ON</AvatarFallback>
              </Avatar>
              <Avatar status="away">
                <AvatarFallback>AW</AvatarFallback>
              </Avatar>
              <Avatar status="busy">
                <AvatarFallback>BU</AvatarFallback>
              </Avatar>
              <Avatar status="offline">
                <AvatarFallback>OF</AvatarFallback>
              </Avatar>
            </Row>
          </Example>

          <Example title="Group">
            <AvatarGroup size="md" label="Fictional sample team" more="+3" moreLabel="and 3 more people">
              <Avatar>
                <AvatarFallback>AN</AvatarFallback>
              </Avatar>
              <Avatar>
                <AvatarFallback>SH</AvatarFallback>
              </Avatar>
              <Avatar>
                <AvatarFallback>MK</AvatarFallback>
              </Avatar>
            </AvatarGroup>
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="content-icon-image" title="Icon and Image">
        <GalleryGrid>
          <Example title="Icon sizes">
            <Row>
              {(["xs", "sm", "md", "lg", "xl"] as const).map((size) => (
                <Icon key={size} size={size} emphasis="muted">
                  <Package />
                </Icon>
              ))}
            </Row>
          </Example>

          <Example title="Icon emphasis and tone">
            <Row>
              <Icon emphasis="inherit">
                <Star />
              </Icon>
              <Icon emphasis="muted">
                <Star />
              </Icon>
              <Icon emphasis="emphasis">
                <Star />
              </Icon>
              <Icon tone="success">
                <Check />
              </Icon>
              <Icon tone="warning">
                <Package />
              </Icon>
              <Icon tone="danger">
                <Truck />
              </Icon>
              <Icon emphasis="emphasis" label="Sample favourite">
                <Star />
              </Icon>
            </Row>
          </Example>

          <Example title="Image ratios" wide>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {imageRatios.map((ratio) => (
                <Image
                  key={ratio}
                  src={SAMPLE_IMAGE}
                  alt={`Fictional product placeholder with a ${ratio} ratio`}
                  ratio={ratio}
                  caption={ratio}
                  fallback={
                    <div className="size-full bg-[linear-gradient(135deg,var(--ui-muted),var(--ui-subtle))]" />
                  }
                />
              ))}
            </div>
          </Example>

          <Example title="Image radius" wide>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {imageRadiuses.map((radius) => (
                <Image
                  key={radius}
                  src={SAMPLE_IMAGE}
                  alt={`Fictional square placeholder with ${radius} radius`}
                  ratio="square"
                  radius={radius}
                  caption={radius}
                />
              ))}
            </div>
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="content-card" title="Card">
        <GalleryGrid>
          <Example title="Bordered">
            <SampleCard variant="bordered" />
          </Example>
          <Example title="Soft">
            <SampleCard variant="soft" />
          </Example>
          <Example title="Raised">
            <SampleCard variant="raised" />
          </Example>
          <Example title="Plain">
            <SampleCard variant="plain" />
          </Example>

          <Example title="Media and actions">
            <Card padding="none">
              <div className="p-3">
                <CardMedia ratio="wide" aria-hidden="true">
                  <div className="size-full bg-[linear-gradient(135deg,var(--ui-accent),var(--ui-muted))]" />
                </CardMedia>
              </div>
              <div className="px-4 pb-4">
                <CardHeader>
                  <CardTitle as="h4">Sample media card</CardTitle>
                  <CardDescription>Fictional media panel built from a CSS gradient.</CardDescription>
                </CardHeader>
                <CardActions className="mt-3">
                  <Badge tone="info">Sample</Badge>
                  <Badge tone="neutral">Fictional</Badge>
                </CardActions>
              </div>
            </Card>
          </Example>

          <Example title="Interactive and selected">
            <div className="grid gap-4">
              <Card interactive>
                <CardTitle as="h4">Interactive card</CardTitle>
                <CardDescription className="mt-1">
                  Hover or focus inside to reveal the raised border.
                </CardDescription>
              </Card>
              <Card state="selected">
                <CardTitle as="h4">Selected card</CardTitle>
                <CardDescription className="mt-1">
                  A fictional selected state with a ring.
                </CardDescription>
              </Card>
            </div>
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="content-accordion" title="Accordion">
        <GalleryGrid>
          <Example title="Divided">
            <Accordion variant="divided" defaultOpen="shipping">
              <AccordionItem value="shipping">
                <AccordionTrigger>Sample delivery</AccordionTrigger>
                <AccordionContent>
                  Fictional orders ship in 4–6 business days from a sample warehouse.
                </AccordionContent>
              </AccordionItem>
              <AccordionItem value="returns">
                <AccordionTrigger>Sample returns</AccordionTrigger>
                <AccordionContent>
                  Return fictional items within 30 days of a sample delivery.
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </Example>

          <Example title="Boxed with chevron">
            <Accordion variant="boxed" sign="chevron">
              <AccordionItem value="care">
                <AccordionTrigger>Sample care</AccordionTrigger>
                <AccordionContent>Wash the fictional linen in cold water.</AccordionContent>
              </AccordionItem>
              <AccordionItem value="fit">
                <AccordionTrigger>Sample fit</AccordionTrigger>
                <AccordionContent>The fictional cut runs true to size.</AccordionContent>
              </AccordionItem>
            </Accordion>
          </Example>

          <Example title="Soft with plus, one open at a time">
            <Accordion variant="soft" sign="plus" allowMultiple={false}>
              <AccordionItem value="one">
                <AccordionTrigger>First sample section</AccordionTrigger>
                <AccordionContent>Only one fictional panel stays open.</AccordionContent>
              </AccordionItem>
              <AccordionItem value="two">
                <AccordionTrigger>Second sample section</AccordionTrigger>
                <AccordionContent>Opening this one closes the first.</AccordionContent>
              </AccordionItem>
            </Accordion>
          </Example>

          <Example title="Plain">
            <Accordion variant="plain">
              <AccordionItem value="plain">
                <AccordionTrigger>Plain sample section</AccordionTrigger>
                <AccordionContent>No surrounding border or fill.</AccordionContent>
              </AccordionItem>
            </Accordion>
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="content-divider" title="Divider">
        <GalleryGrid>
          <Example title="Styles and label" wide>
            <div>
              <Divider variant="solid" spacing="sm" />
              <Divider variant="dashed" spacing="sm" />
              <Divider variant="dotted" spacing="sm" />
              <Divider label="Sample section split" />
            </div>
          </Example>

          <Example title="Vertical">
            <div className="flex h-24 items-stretch gap-4 text-sm">
              <span className="self-center">Fictional</span>
              <Divider orientation="vertical" />
              <span className="self-center">Sample</span>
              <Divider orientation="vertical" variant="dashed" />
              <span className="self-center">Content</span>
            </div>
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="content-table" title="Table">
        <GalleryGrid>
          <Example title="Standard" wide>
            <OrderTable variant="standard" />
          </Example>
          <Example title="Striped">
            <OrderTable variant="striped" />
          </Example>
          <Example title="Minimal" wide>
            <OrderTable variant="minimal" />
          </Example>
          <Example title="Cards">
            <OrderTable variant="cards" />
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="content-stat" title="Stat">
        <GalleryGrid>
          <Example title="Trends">
            <div className="grid gap-4">
              <Stat label="Sample orders" value="1,248" change="8.2% vs last week" comparison="Fictional weekly total" trend="up" />
              <Stat label="Sample returns" value="32" change="3.1% vs last week" comparison="Fictional weekly total" trend="down" />
              <Stat label="Open tickets" value="14" change="No change" comparison="Fictional support queue" trend="flat" />
            </div>
          </Example>

          <Example title="Variants and tone">
            <div className="grid gap-4">
              <Stat variant="soft" label="Sample revenue" value="$18,400" tone="success" trend="up" change="12%" />
              <Stat variant="compact" label="Sample units" value="326" icon={<Package />} />
              <Stat variant="inline" label="Sample conversion" value="3.4%" trend="up" change="0.6%" />
            </div>
          </Example>

          <Example title="States">
            <div className="grid gap-4">
              <Stat state="loading" label="Loading sample metric" value="—" />
              <Stat state="stale" label="Stale sample metric" value="842" comparison="Last updated for a sample import" />
              <Stat state="unavailable" label="Unavailable sample metric" value="Not collected" />
            </div>
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="content-list" title="List">
        <GalleryGrid>
          <Example title="Divided definition list">
            <List variant="divided">
              <ListItem>
                <ListTerm>Sample material</ListTerm>
                <ListDescription>Fictional linen blend</ListDescription>
              </ListItem>
              <ListItem>
                <ListTerm>Sample fit</ListTerm>
                <ListDescription>Relaxed</ListDescription>
              </ListItem>
            </List>
          </Example>

          <Example title="Striped">
            <List variant="striped">
              <ListItem>
                <ListTerm>Sample order</ListTerm>
                <ListDescription>ORD-1042</ListDescription>
              </ListItem>
              <ListItem>
                <ListTerm>Sample stage</ListTerm>
                <ListDescription>Processing</ListDescription>
              </ListItem>
            </List>
          </Example>

          <Example title="Compact and inline">
            <div className="grid gap-4">
              <List variant="compact">
                <ListItem>
                  <ListTerm>Sample origin</ListTerm>
                  <ListDescription>Fictional studio</ListDescription>
                </ListItem>
                <ListItem>
                  <ListTerm>Sample packing</ListTerm>
                  <ListDescription>Recycled card</ListDescription>
                </ListItem>
              </List>
              <List variant="inline">
                <ListItem>
                  <ListTerm>Sample size</ListTerm>
                  <ListDescription>Medium</ListDescription>
                </ListItem>
                <ListItem>
                  <ListTerm>Sample colour</ListTerm>
                  <ListDescription>Stone</ListDescription>
                </ListItem>
              </List>
            </div>
          </Example>

          <Example title="Specs">
            <List variant="specs">
              <ListItem>
                <ListTerm>Sample dimensions</ListTerm>
                <ListDescription>40 × 30 × 12 cm</ListDescription>
              </ListItem>
              <ListItem>
                <ListTerm>Sample weight</ListTerm>
                <ListDescription>1.2 kg</ListDescription>
              </ListItem>
              <ListItem>
                <ListTerm>Sample warranty</ListTerm>
                <ListDescription>Two fictional years</ListDescription>
              </ListItem>
            </List>
          </Example>

          <Example title="Benefit list">
            <List benefitList>
              <ListItem>Fictional free delivery over a sample threshold</ListItem>
              <ListItem>Thirty-day sample returns</ListItem>
              <ListItem>Sample packaging from recycled card</ListItem>
            </List>
          </Example>
        </GalleryGrid>
      </GalleryGroup>
    </GallerySection>
  );
}
