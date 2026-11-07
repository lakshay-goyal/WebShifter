import {
  Alert,
  Button,
  CheckCircle,
  EmptyState,
  Filter,
  Info,
  Package,
  Progress,
  ShoppingBag,
  Skeleton,
  ToastProvider,
  ToastViewport,
  Truck,
  useToast,
  XCircle,
} from "@agency/components";
import { useState } from "react";

import { Example, GalleryGrid, GalleryGroup, GallerySection, Row, SAMPLE_IMAGE } from "./shared";

const alertTones = ["neutral", "info", "success", "warning", "danger", "sale"] as const;

function DismissibleAlert() {
  const [visible, setVisible] = useState(true);

  if (!visible) {
    return (
      <Button size="sm" variant="outline" onClick={() => setVisible(true)}>
        Restore dismissed sample alert
      </Button>
    );
  }

  return (
    <Alert
      tone="info"
      title="Sample announcement"
      description="This fictional alert can be dismissed and restored without reloading."
      dismissible
      dismissLabel="Dismiss sample announcement"
      onDismiss={() => setVisible(false)}
      action={
        <Button size="sm" variant="soft">
          Sample action
        </Button>
      }
    />
  );
}

function ToastDemo() {
  const { toast, dismissAll } = useToast();

  return (
    <div className="grid gap-3">
      <Row>
        <Button
          variant="outline"
          onClick={() =>
            toast({
              variant: "surface",
              title: "Sample item saved",
              description: "A fictional cart update was recorded.",
            })
          }
        >
          Surface toast
        </Button>
        <Button
          variant="soft"
          onClick={() =>
            toast({
              variant: "success",
              tone: "success",
              icon: <CheckCircle />,
              title: "Sample order confirmed",
              description: "Fictional confirmation, no payment was taken.",
              duration: 8000,
            })
          }
        >
          Success toast
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            toast({
              variant: "cart",
              title: "Added to sample cart",
              description: "Canvas weekender · Stone",
              media: <img src={SAMPLE_IMAGE} alt="" />,
              price: "$148.00",
              action: (
                <Button size="xs" variant="soft">
                  View sample cart
                </Button>
              ),
            })
          }
        >
          Cart toast
        </Button>
        <Button
          variant="sale"
          onClick={() =>
            toast({
              variant: "promo",
              tone: "sale",
              title: "Fictional sample promotion",
              description: "This is demo copy, not a live offer.",
            })
          }
        >
          Promo toast
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            toast({
              variant: "outline",
              tone: "danger",
              icon: <XCircle />,
              title: "Sample update failed",
              description: "A fictional error that stays until dismissed.",
              duration: 0,
            })
          }
        >
          Error toast
        </Button>
        <Button variant="ghost" onClick={dismissAll}>
          Clear all
        </Button>
      </Row>
      <p className="text-xs text-[var(--ui-muted-foreground)]">
        Toasts stack in the bottom corner, pause on hover and focus, and can be dismissed by
        keyboard.
      </p>
      <ToastViewport />
    </div>
  );
}

export function FeedbackSection() {
  return (
    <GallerySection
      id="feedback"
      title="Feedback"
      description="Status messaging, transient notifications, progress, loading placeholders and empty states."
    >
      <GalleryGroup id="feedback-alert" title="Alert">
        <GalleryGrid>
          <Example title="Soft tones">
            <div className="grid gap-3">
              {alertTones.map((tone) => (
                <Alert key={tone} tone={tone} title={`${tone} sample`} description="Fictional inline status copy." />
              ))}
            </div>
          </Example>

          <Example title="Outline tones">
            <div className="grid gap-3">
              {alertTones.map((tone) => (
                <Alert
                  key={tone}
                  variant="outline"
                  tone={tone}
                  title={`${tone} outline`}
                  description="Fictional outlined status copy."
                />
              ))}
            </div>
          </Example>

          <Example title="Rail and banner">
            <div className="grid gap-3">
              <Alert
                variant="rail"
                tone="warning"
                icon={<Truck />}
                title="Sample delivery delay"
                description="A fictional carrier delay of one day."
              />
              <Alert
                variant="banner"
                tone="sale"
                title="Fictional sample promotion"
                description="Demo copy only."
              />
            </div>
          </Example>

          <Example title="Dismissible with action" wide>
            <DismissibleAlert />
          </Example>

          <Example title="Danger uses alert semantics">
            <Alert
              tone="danger"
              icon={<XCircle />}
              title="Sample payment issue"
              description="A fictional assertive alert for a failed sample step."
            />
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="feedback-toast" title="Toast">
        <ToastProvider duration={5000} max={3}>
          <ToastDemo />
        </ToastProvider>
      </GalleryGroup>

      <GalleryGroup id="feedback-progress" title="Progress">
        <GalleryGrid>
          <Example title="Variants and tones">
            <div className="grid gap-5">
              <Progress label="Sample standard" value={45} showValue />
              <Progress variant="slim" label="Sample slim" value={25} tone="success" />
              <Progress variant="strong" label="Sample strong" value={72} tone="sale" />
              <Progress label="Sample danger" value={18} tone="danger" />
            </div>
          </Example>

          <Example title="States">
            <div className="grid gap-5">
              <Progress state="complete" label="Sample complete" showValue message="Fictional upload finished." />
              <Progress state="indeterminate" label="Sample loading" message="Checking fictional inventory…" />
              <Progress label="Sample determined" value={5} max={10} showValue message="5 of 10 fictional steps." />
            </div>
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="feedback-skeleton" title="Skeleton">
        <GalleryGrid>
          <Example title="Text and heading">
            <div className="grid gap-4">
              <Skeleton width="full" size="heading" />
              <Skeleton width="long" />
              <Skeleton width="medium" />
              <Skeleton width="short" />
            </div>
          </Example>
          <Example title="Product">
            <Skeleton variant="product" width="long" />
          </Example>
          <Example title="Row">
            <Skeleton variant="row" width="medium" />
          </Example>
          <Example title="Detail">
            <Skeleton variant="detail" width="long" />
          </Example>
          <Example title="Media">
            <Skeleton variant="media" />
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="feedback-empty-state" title="EmptyState">
        <GalleryGrid>
          <Example title="Plain">
            <EmptyState
              icon={<ShoppingBag />}
              title="Your sample cart is empty"
              description="Add a fictional product to see how this state behaves."
              actions={
                <Button size="sm" variant="outline">
                  Browse sample products
                </Button>
              }
            />
          </Example>

          <Example title="Panel">
            <EmptyState
              variant="panel"
              icon={<Package />}
              title="No sample orders yet"
              description="Fictional orders you place will appear here."
            />
          </Example>

          <Example title="Inline">
            <EmptyState
              variant="inline"
              icon={<Filter />}
              title="No sample filters applied"
              description="Use the fictional filter controls to narrow results."
            />
          </Example>

          <Example title="Search" wide>
            <EmptyState
              variant="search"
              title="No sample results"
              description="Try a different fictional search term or remove a filter."
              actions={
                <Button size="sm" variant="soft">
                  Clear sample search
                </Button>
              }
            />
          </Example>

          <Example title="With a custom icon and h4">
            <EmptyState
              icon={<Info />}
              titleAs="h3"
              title="Nothing to review"
              description="This fictional queue has no items left."
            />
          </Example>
        </GalleryGrid>
      </GalleryGroup>
    </GallerySection>
  );
}
