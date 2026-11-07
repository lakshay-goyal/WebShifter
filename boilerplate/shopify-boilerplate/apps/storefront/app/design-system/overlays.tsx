import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
  Field,
  Info,
  TextInput,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@agency/components";

import { Example, GalleryGrid, GalleryGroup, GallerySection } from "./shared";

const primaryCloseClass =
  "min-h-11 bg-[var(--ui-primary)] px-4 text-[var(--ui-primary-foreground)] hover:bg-[var(--ui-primary-hover)]";

export function OverlaysSection() {
  return (
    <GallerySection
      id="overlays"
      title="Overlays"
      description="Native dialog and disclosure surfaces with real triggers. Open, close, Escape and backdrop dismissal all work in this page."
    >
      <GalleryGroup
        id="overlays-dialog"
        title="Dialog"
        description="Focus is contained by the native top layer; closing returns focus to the trigger."
      >
        <GalleryGrid>
          <Example title="Standard">
            <Dialog>
              <DialogTrigger>Open sample dialog</DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Sample dialog</DialogTitle>
                </DialogHeader>
                <DialogDescription>
                  Fictional content in a standard dialog. Escape or the close control dismisses it.
                </DialogDescription>
                <div className="mt-4">
                  <Field label="Sample reference" description="Nothing is saved or sent.">
                    <TextInput placeholder="REF-1042" />
                  </Field>
                </div>
                <DialogFooter>
                  <DialogClose className="min-h-11 px-4 text-[var(--ui-muted-foreground)] hover:text-[var(--ui-foreground)]">
                    Cancel
                  </DialogClose>
                  <DialogClose className={primaryCloseClass}>Confirm sample</DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </Example>

          <Example title="Compact">
            <Dialog variant="compact">
              <DialogTrigger>Open compact dialog</DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Compact sample</DialogTitle>
                </DialogHeader>
                <DialogDescription>
                  A tighter fictional surface for short confirmations.
                </DialogDescription>
                <DialogFooter>
                  <DialogClose className={primaryCloseClass}>Close sample</DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </Example>

          <Example title="Confirm">
            <Dialog variant="confirm">
              <DialogTrigger>Open confirm dialog</DialogTrigger>
              <DialogContent showClose={false}>
                <DialogHeader>
                  <DialogTitle>Remove this sample item?</DialogTitle>
                </DialogHeader>
                <DialogDescription>
                  This fictional action only changes demo state in the gallery.
                </DialogDescription>
                <DialogFooter>
                  <DialogClose className="min-h-11 px-4 text-[var(--ui-muted-foreground)] hover:text-[var(--ui-foreground)]">
                    Keep sample
                  </DialogClose>
                  <DialogClose className="min-h-11 bg-[var(--ui-danger)] px-4 text-[var(--ui-danger-foreground)] hover:opacity-90">
                    Remove sample
                  </DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </Example>

          <Example title="Wide with a size override">
            <Dialog variant="wide" size="lg">
              <DialogTrigger>Open wide dialog</DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Wide sample dialog</DialogTitle>
                </DialogHeader>
                <DialogDescription>
                  A fictional wide surface for richer content.
                </DialogDescription>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-[var(--ui-radius-md)] bg-[var(--ui-muted)] p-4 text-sm">
                    Left fictional column
                  </div>
                  <div className="rounded-[var(--ui-radius-md)] bg-[var(--ui-muted)] p-4 text-sm">
                    Right fictional column
                  </div>
                </div>
                <DialogFooter>
                  <DialogClose className={primaryCloseClass}>Done</DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </Example>

          <Example title="Media" wide>
            <Dialog variant="media">
              <DialogTrigger>Open media dialog</DialogTrigger>
              <DialogContent>
                <div
                  aria-hidden="true"
                  className="aspect-video w-full bg-[linear-gradient(135deg,var(--ui-accent),var(--ui-muted))]"
                />
                <div className="p-6">
                  <DialogHeader>
                    <DialogTitle>Sample media dialog</DialogTitle>
                  </DialogHeader>
                  <DialogDescription>
                    The media variant removes panel padding so an image or gradient can run edge to edge.
                  </DialogDescription>
                  <DialogFooter>
                    <DialogClose className={primaryCloseClass}>Close sample</DialogClose>
                  </DialogFooter>
                </div>
              </DialogContent>
            </Dialog>
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="overlays-drawer" title="Drawer">
        <GalleryGrid>
          <Example title="End">
            <Drawer variant="end">
              <DrawerTrigger>Open end drawer</DrawerTrigger>
              <DrawerContent>
                <DrawerHeader>
                  <DrawerTitle>Sample end drawer</DrawerTitle>
                </DrawerHeader>
                <DrawerDescription>
                  Slides in from the inline end of this gallery stage.
                </DrawerDescription>
                <DrawerFooter>
                  <DrawerClose className={primaryCloseClass}>Close sample drawer</DrawerClose>
                </DrawerFooter>
              </DrawerContent>
            </Drawer>
          </Example>

          <Example title="Start">
            <Drawer variant="start">
              <DrawerTrigger>Open start drawer</DrawerTrigger>
              <DrawerContent>
                <DrawerHeader>
                  <DrawerTitle>Sample start drawer</DrawerTitle>
                </DrawerHeader>
                <DrawerDescription>
                  A fictional navigation-style surface from the inline start.
                </DrawerDescription>
                <DrawerFooter>
                  <DrawerClose className={primaryCloseClass}>Close sample drawer</DrawerClose>
                </DrawerFooter>
              </DrawerContent>
            </Drawer>
          </Example>

          <Example title="Bottom">
            <Drawer variant="bottom">
              <DrawerTrigger>Open bottom drawer</DrawerTrigger>
              <DrawerContent size="sm">
                <DrawerHeader>
                  <DrawerTitle>Sample bottom drawer</DrawerTitle>
                </DrawerHeader>
                <DrawerDescription>
                  A fictional sheet anchored to the bottom edge.
                </DrawerDescription>
                <DrawerFooter>
                  <DrawerClose className={primaryCloseClass}>Close sample drawer</DrawerClose>
                </DrawerFooter>
              </DrawerContent>
            </Drawer>
          </Example>

          <Example title="Filter sheet">
            <Drawer variant="filter">
              <DrawerTrigger>Open filter sheet</DrawerTrigger>
              <DrawerContent>
                <DrawerHeader>
                  <DrawerTitle>Sample filters</DrawerTitle>
                </DrawerHeader>
                <DrawerDescription>Fictional filter controls would sit here.</DrawerDescription>
                <DrawerFooter>
                  <DrawerClose className={primaryCloseClass}>Apply sample filters</DrawerClose>
                </DrawerFooter>
              </DrawerContent>
            </Drawer>
          </Example>

          <Example title="Cart">
            <Drawer variant="cart">
              <DrawerTrigger>Open cart drawer</DrawerTrigger>
              <DrawerContent>
                <DrawerHeader>
                  <DrawerTitle>Sample cart</DrawerTitle>
                </DrawerHeader>
                <DrawerDescription>
                  A fictional cart surface. No cart data is fetched or mutated.
                </DrawerDescription>
                <DrawerFooter>
                  <DrawerClose className={primaryCloseClass}>Continue sample browsing</DrawerClose>
                </DrawerFooter>
              </DrawerContent>
            </Drawer>
          </Example>

          <Example title="Full screen">
            <Drawer variant="full">
              <DrawerTrigger>Open full drawer</DrawerTrigger>
              <DrawerContent>
                <DrawerHeader>
                  <DrawerTitle>Full sample surface</DrawerTitle>
                </DrawerHeader>
                <DrawerDescription>
                  An edge-to-edge fictional surface for immersive content.
                </DrawerDescription>
                <DrawerFooter>
                  <DrawerClose className={primaryCloseClass}>Close sample surface</DrawerClose>
                </DrawerFooter>
              </DrawerContent>
            </Drawer>
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup
        id="overlays-tooltip"
        title="Tooltip"
        description="Hover or focus a trigger. Escape dismisses the bubble without closing a parent dialog."
      >
        <GalleryGrid>
          <Example title="Variants">
            <div className="flex min-w-0 flex-wrap items-center gap-4 pb-16">
              <Tooltip variant="surface">
                <TooltipTrigger className="border border-[var(--ui-border)] px-3 text-sm">
                  Surface
                </TooltipTrigger>
                <TooltipContent variant="surface">Fictional surface tooltip.</TooltipContent>
              </Tooltip>
              <Tooltip variant="contrast">
                <TooltipTrigger className="border border-[var(--ui-border)] px-3 text-sm">
                  Contrast
                </TooltipTrigger>
                <TooltipContent variant="contrast">Fictional contrast tooltip.</TooltipContent>
              </Tooltip>
              <Tooltip variant="compact">
                <TooltipTrigger className="border border-[var(--ui-border)] px-3 text-sm">
                  Compact
                </TooltipTrigger>
                <TooltipContent variant="compact">Fictional compact tooltip.</TooltipContent>
              </Tooltip>
            </div>
          </Example>

          <Example title="Top and bottom placements">
            <div className="flex min-w-0 flex-col items-center gap-16 py-6">
              <Tooltip placement="top" delay={0}>
                <TooltipTrigger className="border border-[var(--ui-border)] px-3 text-sm">
                  Above
                </TooltipTrigger>
                <TooltipContent placement="top">Fictional top tooltip.</TooltipContent>
              </Tooltip>
              <Tooltip placement="bottom" delay={0}>
                <TooltipTrigger className="border border-[var(--ui-border)] px-3 text-sm">
                  Below
                </TooltipTrigger>
                <TooltipContent placement="bottom">Fictional bottom tooltip.</TooltipContent>
              </Tooltip>
            </div>
          </Example>

          <Example title="Start and end placements" wide>
            <div className="grid min-w-0 gap-10 py-4">
              <div className="flex justify-end">
                <Tooltip placement="start">
                  <TooltipTrigger className="border border-[var(--ui-border)] px-3 text-sm">
                    Start
                  </TooltipTrigger>
                  <TooltipContent placement="start">Fictional start-side tooltip.</TooltipContent>
                </Tooltip>
              </div>
              <div className="flex justify-start">
                <Tooltip placement="end">
                  <TooltipTrigger className="border border-[var(--ui-border)] px-3 text-sm">
                    End
                  </TooltipTrigger>
                  <TooltipContent placement="end">Fictional end-side tooltip.</TooltipContent>
                </Tooltip>
              </div>
              <p className="flex items-start gap-2 text-xs text-[var(--ui-muted-foreground)]">
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                Tooltips supplement an already named control; they never replace its accessible
                name. These are fictional examples.
              </p>
            </div>
          </Example>
        </GalleryGrid>
      </GalleryGroup>
    </GallerySection>
  );
}
