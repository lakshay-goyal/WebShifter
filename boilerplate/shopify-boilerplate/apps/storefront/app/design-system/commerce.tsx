import {
  Badge,
  Button,
  CartItem,
  DeliveryPromise,
  Price,
  ProductCard,
  QuantitySelector,
  Rating,
  Truck,
  VariantPicker,
} from "@agency/components";
import { useState } from "react";

import { Example, GalleryGrid, GalleryGroup, GallerySection, Row, SAMPLE_IMAGE, SampleDataNote } from "./shared";

const cartItemLayoutClass =
  "max-sm:grid-cols-[auto_minmax(0,1fr)] max-sm:[&>[data-slot=cart-item-actions]]:col-span-2 max-sm:[&>[data-slot=cart-item-actions]]:flex-row max-sm:[&>[data-slot=cart-item-actions]]:flex-wrap max-sm:[&>[data-slot=cart-item-actions]]:items-center max-sm:[&>[data-slot=cart-item-actions]]:justify-end";

function PriceGallery() {
  return (
    <GalleryGrid>
      <Example title="Standard, compare-at and savings">
        <Price
          locale="en-US"
          amount={48}
          compareAt={64}
          discountLabel="25% off"
          savings="You save $16.00 on this fictional sample."
          emi="or 4 sample payments of $12.00"
          note="Fictional sample price"
        />
      </Example>

      <Example title="Compact and inline">
        <div className="grid gap-4">
          <Price locale="en-US" variant="compact" amount={48} currency="USD" />
          <Price locale="en-US" variant="inline" amount={48} compareAt={64} />
        </div>
      </Example>

      <Example title="Hero">
        <Price locale="en-US" variant="hero" amount={148} note="Fictional sample price" />
      </Example>

      <Example title="Deal">
        <Price locale="en-US" variant="deal" amount={32} compareAt={48} discountLabel="Sample deal" />
      </Example>

      <Example title="Free and from">
        <div className="grid gap-4">
          <Price locale="en-US" amount={0} free note="Fictional sample threshold reached." />
          <Price locale="en-US" amount={24} fromLabel="From" note="Fictional sample starting price" />
        </div>
      </Example>

      <Example title="Unavailable">
        <Price locale="en-US" amount={48} state="unavailable" note="Fictional sample is unavailable." />
      </Example>
    </GalleryGrid>
  );
}

function RatingInputDemo() {
  const [value, setValue] = useState(4);

  return (
    <div className="grid gap-3">
      <Rating
        locale="en-US"
        variant="input"
        label="Rate this fictional sample"
        value={value}
        onChange={setValue}
        size="lg"
      />
      <p className="text-xs text-[var(--ui-muted-foreground)]" role="status">
        Selected fictional rating: {value} of 5
      </p>
    </div>
  );
}

function WishlistCard() {
  const [pressed, setPressed] = useState(false);

  return (
    <ProductCard
      href="/collections"
      image={{ src: SAMPLE_IMAGE, alt: "" }}
      title="Sample linen camp shirt"
      vendor="Fictional Atelier"
      price={<Price locale="en-US" amount={68} compareAt={84} />}
      badges={<Badge tone="success">In stock</Badge>}
      onWishlistToggle={setPressed}
      wishlistPressed={pressed}
      wishlistLabel="Save the sample linen camp shirt to a fictional wishlist"
    />
  );
}

function CartRowDemo() {
  const [quantity, setQuantity] = useState(2);
  const [removed, setRemoved] = useState(false);
  const [saved, setSaved] = useState(false);

  return (
    <div className="grid gap-3">
      <ul role="list" className="m-0 list-none p-0">
        <CartItem
          className={cartItemLayoutClass}
          variant="row"
          state={removed ? "removed" : "default"}
          title="Sample canvas weekender"
          href="/cart"
          image={{ src: SAMPLE_IMAGE, alt: "" }}
          options={[
            { label: "Colour", value: "Stone" },
            { label: "Size", value: "One size" },
          ]}
          price={<Price locale="en-US" variant="compact" amount={148} />}
          lineTotal={<Price locale="en-US" variant="compact" amount={148 * quantity} />}
          quantity={quantity}
          min={1}
          max={8}
          savedForLater={saved}
          onQuantityChange={setQuantity}
          onRemove={() => setRemoved(true)}
          removeLabel="Remove"
          onSaveForLater={() => setSaved((value) => !value)}
          delivery="Fictional delivery in 4–6 days"
        />
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs text-[var(--ui-muted-foreground)]">
          Fictional line quantity: {quantity}
          {saved ? " · saved for later" : ""}
        </span>
        {removed ? (
          <Button size="sm" variant="outline" onClick={() => setRemoved(false)}>
            Restore sample line
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function SavedCartItem() {
  const [saved, setSaved] = useState(true);

  return (
    <ul role="list" className="m-0 list-none p-0">
      <CartItem
        className={cartItemLayoutClass}
        variant="compact"
        savedForLater={saved}
        title="Sample wool throw"
        image={{ src: SAMPLE_IMAGE, alt: "" }}
        quantity={1}
        quantitySlot={<span className="text-xs text-[var(--ui-muted-foreground)]">Qty 1</span>}
        price={<Price locale="en-US" variant="compact" amount={96} />}
        onSaveForLater={() => setSaved((value) => !value)}
      />
    </ul>
  );
}

function PincodeDemo() {
  const [result, setResult] = useState<string | null>(null);

  return (
    <DeliveryPromise
      variant="pincode"
      title="Check fictional delivery"
      defaultPincode=""
      pincodeLabel="Fictional PIN code"
      pincodePlaceholder="e.g. 100001"
      submitLabel="Check sample PIN"
      result={result ?? "No fictional PIN code checked yet."}
      onPincodeSubmit={(value) =>
        setResult(
          value.trim()
            ? `Fictional delivery is available for PIN ${value.trim()}.`
            : "Enter a fictional PIN code to continue.",
        )
      }
      note="This form never calls a delivery service."
    />
  );
}

export function CommerceSection() {
  return (
    <GallerySection
      id="commerce"
      title="Commerce"
      description="Product, price, cart and delivery surfaces. These components render only the sample data they are given; nothing is fetched, mutated or purchased."
    >
      <SampleDataNote />

      <GalleryGroup id="commerce-price" title="Price">
        <PriceGallery />
      </GalleryGroup>

      <GalleryGroup id="commerce-rating" title="Rating">
        <GalleryGrid>
          <Example title="Stars and sizes">
            <div className="grid gap-4">
              <Rating locale="en-US" value={4.5} count={128} label="Sample rating" />
              <Rating locale="en-US" value={4.5} count={12} size="xs" />
              <Rating locale="en-US" value={3.8} count={42} size="sm" />
              <Rating locale="en-US" value={4.2} count={87} size="lg" />
            </div>
          </Example>

          <Example title="Compact and chip">
            <div className="grid gap-4">
              <Rating locale="en-US" variant="compact" value={4.6} count={204} />
              <Row>
                <Rating locale="en-US" variant="chip" value={4.8} tone="success" />
                <Rating locale="en-US" variant="chip" value={4.1} tone="rating" />
              </Row>
            </div>
          </Example>

          <Example title="Panel">
            <Rating
              locale="en-US"
              variant="panel"
              value={4.4}
              count={318}
              label="Fictional customer rating"
              size="lg"
            />
          </Example>

          <Example title="Empty and read-only">
            <div className="grid gap-4">
              <Rating locale="en-US" state="empty" />
              <Rating locale="en-US" value={4} readOnly label="Read-only sample rating" />
            </div>
          </Example>

          <Example title="Input" wide>
            <RatingInputDemo />
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="commerce-quantity" title="QuantitySelector">
        <GalleryGrid>
          <Example title="Outline, soft and separated">
            <div className="grid gap-5">
              <QuantitySelector defaultValue={1} label="Outline quantity" />
              <QuantitySelector variant="soft" defaultValue={2} label="Soft quantity" />
              <QuantitySelector variant="separated" defaultValue={3} label="Separated quantity" />
            </div>
          </Example>

          <Example title="Inline, pill and select">
            <div className="grid gap-5">
              <QuantitySelector variant="inline" defaultValue={1} label="Inline quantity" />
              <QuantitySelector variant="pill" defaultValue={2} label="Pill quantity" />
              <QuantitySelector variant="select" defaultValue={2} label="Select quantity" />
            </div>
          </Example>

          <Example title="Sizes">
            <div className="grid gap-5">
              <QuantitySelector size="sm" defaultValue={1} label="Small quantity" />
              <QuantitySelector size="md" defaultValue={2} label="Medium quantity" />
              <QuantitySelector size="lg" defaultValue={3} label="Large quantity" />
            </div>
          </Example>

          <Example title="States">
            <div className="grid gap-5">
              <QuantitySelector
                state="invalid"
                defaultValue={1}
                label="Invalid quantity"
                help="Choose between 1 and 10 fictional units."
                error="This sample quantity needs attention."
              />
              <QuantitySelector defaultValue={1} min={1} max={1} label="At minimum quantity" />
              <QuantitySelector defaultValue={10} min={1} max={10} label="At maximum quantity" />
              <QuantitySelector defaultValue={2} disabled label="Disabled quantity" />
            </div>
          </Example>

          <Example title="With helper and error">
            <QuantitySelector
              defaultValue={4}
              label="Sample pack quantity"
              help="Fictional packs ship together."
              error="This is a sample validation message."
            />
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="commerce-variant-picker" title="VariantPicker">
        <GalleryGrid>
          <Example title="Chips">
            <VariantPicker
              label="Sample size"
              options={[
                { value: "xs", label: "XS" },
                { value: "s", label: "S" },
                { value: "m", label: "M" },
                { value: "l", label: "L", available: false },
              ]}
              defaultSelected="m"
              note="Fictional L is sold out."
            />
          </Example>

          <Example title="Swatches">
            <VariantPicker
              label="Sample colour"
              variant="swatches"
              options={[
                { value: "stone", label: "Stone", color: "#d6d3d1" },
                { value: "clay", label: "Clay", color: "#b45309" },
                { value: "ink", label: "Ink", color: "#1e293b" },
                { value: "moss", label: "Moss", color: "#4d7c0f", available: false },
              ]}
              defaultSelected="stone"
            />
          </Example>

          <Example title="Image swatches">
            <VariantPicker
              label="Sample finish"
              variant="image-swatches"
              options={[
                { value: "natural", label: "Natural", image: SAMPLE_IMAGE },
                { value: "smoked", label: "Smoked", image: SAMPLE_IMAGE, color: "#57534e" },
              ]}
              defaultSelected="natural"
            />
          </Example>

          <Example title="Tiles">
            <VariantPicker
              label="Sample plan"
              variant="tiles"
              options={[
                {
                  value: "starter",
                  label: "Starter sample",
                  description: "One fictional dispatch.",
                  price: "$12.00",
                },
                {
                  value: "studio",
                  label: "Studio sample",
                  description: "Three fictional dispatches.",
                  price: "$30.00",
                },
                {
                  value: "archive",
                  label: "Archive sample",
                  description: "Fictional waitlist only.",
                  available: false,
                  price: "Sold out",
                },
              ]}
              defaultSelected="studio"
            />
          </Example>

          <Example title="Dropdown and multiple">
            <div className="grid gap-5">
              <VariantPicker
                label="Sample delivery window"
                variant="dropdown"
                placeholder="Choose a fictional window"
                options={[
                  { value: "am", label: "Morning" },
                  { value: "pm", label: "Afternoon" },
                  { value: "eve", label: "Evening", available: false },
                ]}
              />
              <VariantPicker
                label="Sample extras"
                multiple
                options={[
                  { value: "gift", label: "Gift wrap" },
                  { value: "card", label: "Sample card" },
                  { value: "tag", label: "Gift tag" },
                ]}
                defaultSelected={["gift"]}
              />
            </div>
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="commerce-product-card" title="ProductCard">
        <GalleryGrid>
          <Example title="Marketplace">
            <ProductCard
              href="/collections"
              image={{ src: SAMPLE_IMAGE, alt: "" }}
              title="Sample linen camp shirt"
              vendor="Fictional Atelier"
              price={<Price locale="en-US" amount={68} compareAt={84} />}
              rating={<Rating locale="en-US" variant="compact" value={4.6} count={128} size="sm" />}
              badges={<Badge tone="success">In stock</Badge>}
              quickAdd={
                <Button size="xs" variant="soft">
                  Quick add sample
                </Button>
              }
            />
          </Example>

          <Example title="Deal">
            <ProductCard
              variant="deal"
              href="/collections"
              image={{ src: SAMPLE_IMAGE, alt: "" }}
              title="Sample canvas weekender"
              vendor="Fictional Supply Co."
              price={<Price locale="en-US" variant="deal" amount={148} compareAt={196} discountLabel="24% off" />}
              badges={<Badge tone="sale" variant="solid">Sample deal</Badge>}
            />
          </Example>

          <Example title="Compact">
            <ProductCard
              variant="compact"
              href="/collections"
              image={{ src: SAMPLE_IMAGE, alt: "" }}
              title="Sample ceramic pour-over"
              price={<Price locale="en-US" variant="compact" amount={38} />}
            />
          </Example>

          <Example title="Editorial">
            <ProductCard
              variant="editorial"
              href="/collections"
              image={{ src: SAMPLE_IMAGE, alt: "" }}
              title="Sample merino crew"
              vendor="Fictional Knit Studio"
              description="A fictional long-form product note for editorial layouts."
              price={<Price locale="en-US" amount={112} />}
              rating={<Rating locale="en-US" variant="compact" value={4.9} count={36} size="sm" />}
            />
          </Example>

          <Example title="Overlay">
            <ProductCard
              variant="overlay"
              href="/collections"
              image={{ src: SAMPLE_IMAGE, alt: "" }}
              title="Sample wool throw"
              vendor="Fictional Loom"
              price={<Price locale="en-US" amount={96} />}
              badges={<Badge tone="sale" variant="solid">Sample sale</Badge>}
            />
          </Example>

          <Example title="Horizontal">
            <ProductCard
              variant="horizontal"
              href="/collections"
              image={{ src: SAMPLE_IMAGE, alt: "" }}
              title="Sample merino crew sock"
              vendor="Fictional Knit Studio"
              price={<Price locale="en-US" variant="compact" amount={18} />}
            />
          </Example>

          <Example title="Mini">
            <ProductCard
              variant="mini"
              href="/collections"
              image={{ src: SAMPLE_IMAGE, alt: "" }}
              title="Sample gift card"
              price={<Price locale="en-US" variant="compact" amount={50} />}
            />
          </Example>

          <Example title="Out of stock">
            <ProductCard
              state="out-of-stock"
              href="/collections"
              image={{ src: SAMPLE_IMAGE, alt: "" }}
              title="Sample sold-out shirt"
              price={<Price locale="en-US" amount={72} state="unavailable" />}
              badges={<Badge tone="danger">Sold out</Badge>}
            />
          </Example>

          <Example title="Wishlist toggle">
            <WishlistCard />
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="commerce-cart-item" title="CartItem">
        <GalleryGrid>
          <Example title="Row, live quantity and remove" wide>
            <CartRowDemo />
          </Example>

          <Example title="Compact, updating">
            <ul role="list" className="m-0 list-none p-0">
              <CartItem
                className={cartItemLayoutClass}
                variant="compact"
                state="updating"
                title="Sample ceramic pour-over"
                image={{ src: SAMPLE_IMAGE, alt: "" }}
                quantity={1}
                quantitySlot={
                  <span className="text-xs text-[var(--ui-muted-foreground)]">Qty 1</span>
                }
                price={<Price locale="en-US" variant="compact" amount={38} />}
                lineTotal={<Price locale="en-US" variant="compact" amount={38} />}
              />
            </ul>
          </Example>

          <Example title="Panel, failed">
            <ul role="list" className="m-0 list-none p-0">
              <CartItem
                className={cartItemLayoutClass}
                variant="panel"
                state="failed"
                title="Sample merino crew"
                image={{ src: SAMPLE_IMAGE, alt: "" }}
                options={[{ label: "Size", value: "M" }]}
                quantity={1}
                quantitySlot={
                  <span className="text-xs text-[var(--ui-muted-foreground)]">Qty 1</span>
                }
                price={<Price locale="en-US" variant="compact" amount={112} />}
                lineTotal={<Price locale="en-US" variant="compact" amount={112} />}
                errorMessage="Fictional line update failed. Nothing was charged."
              />
            </ul>
          </Example>

          <Example title="Unavailable">
            <ul role="list" className="m-0 list-none p-0">
              <CartItem
                className={cartItemLayoutClass}
                variant="panel"
                state="unavailable"
                title="Sample archive jacket"
                quantity={1}
                quantitySlot={
                  <span className="text-xs text-[var(--ui-muted-foreground)]">Qty 1</span>
                }
                price={<Price locale="en-US" variant="compact" amount={0} state="unavailable" />}
                note="Fictional item is no longer available."
              />
            </ul>
          </Example>

          <Example title="Mini">
            <ul role="list" className="m-0 list-none p-0">
              <CartItem
                className={cartItemLayoutClass}
                variant="mini"
                title="Sample gift card"
                quantity={1}
                quantitySlot={
                  <span className="text-xs text-[var(--ui-muted-foreground)]">Qty 1</span>
                }
                price={<Price locale="en-US" variant="compact" amount={50} />}
                lineTotal={<Price locale="en-US" variant="compact" amount={50} />}
              />
            </ul>
          </Example>

          <Example title="Saved for later">
            <SavedCartItem />
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="commerce-delivery" title="DeliveryPromise">
        <GalleryGrid>
          <Example title="Panel with rows">
            <DeliveryPromise
              title="Sample delivery"
              copy="Fictional delivery options for this sample item."
              rows={[
                { label: "Standard", value: "4–6 fictional business days" },
                { label: "Express", value: "1–2 fictional business days" },
                { label: "Collect", value: "Fictional pickup available" },
              ]}
              note="Fictional dates only."
            />
          </Example>

          <Example title="Pending and default">
            <div className="grid gap-5">
              <DeliveryPromise
                pending
                title="Checking sample delivery"
                copy="Looking up fictional delivery options."
              />
              <DeliveryPromise
                title="Sample delivery"
                copy="Free fictional delivery over a sample threshold."
                detail="Fictional detail line."
                action={
                  <Button size="xs" variant="link">
                    Sample details
                  </Button>
                }
              />
            </div>
          </Example>

          <Example title="Inline and compact">
            <div className="grid gap-5">
              <DeliveryPromise
                variant="inline"
                state="free-shipping"
                copy="Free fictional standard delivery"
              />
              <DeliveryPromise
                variant="compact"
                state="made-to-order"
                copy="Made to order in 2 fictional weeks"
              />
            </div>
          </Example>

          <Example title="Unknown">
            <DeliveryPromise
              variant="soft"
              state="unknown"
              title="Delivery depends on location"
              copy="Enter a fictional PIN code to see options."
            />
          </Example>

          <Example title="Unavailable">
            <DeliveryPromise
              state="unavailable"
              title="Sample delivery unavailable"
              copy="This fictional destination is not served."
            />
          </Example>

          <Example title="Pincode with a local result" wide>
            <PincodeDemo />
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <p className="flex items-start gap-2 text-xs text-[var(--ui-muted-foreground)]">
        <Truck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        Delivery copy, ratings, stock indicators and prices above are fictional sample data for
        layout review only.
      </p>
    </GallerySection>
  );
}
