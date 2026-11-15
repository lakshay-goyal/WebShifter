/**
 * Composable storefront sections.
 *
 * Each section owns layout and accessibility, while content, routes, limits,
 * labels and thresholds come from props. Use these in client stores instead of
 * copying page markup between projects.
 */

export {
  SectionIntro,
  SectionActionLink,
  useSectionHeadingId,
  type SectionAction,
  type SectionAlign,
  type SectionHeadingTag,
  type SectionIntroProps,
} from "./section-intro";

export {
  ProductGridSection,
  type ProductGridSectionProps,
} from "./product-grid-section";

export {
  CollectionGridSection,
  type CollectionGridSectionProps,
} from "./collection-grid-section";

export { HeroSection, type HeroSectionProps, type HeroImage } from "./hero-section";
export { HomeSections, type HomeSectionsProps } from "./home-sections";

export {
  FilterSection,
  type FilterSectionProps,
} from "./filter-section";

export {
  ProductDetailsSection,
  ProductAccordionSection,
  TrustBadgesSection,
  type ProductDetailsSectionProps,
  type ProductAccordionItem,
  type ProductAccordionSectionProps,
  type TrustBadgeItem,
  type TrustBadgesSectionProps,
} from "./product-details-section";

export {
  ProductGallerySection,
  type ProductGalleryImage,
  type ProductGallerySectionProps,
} from "./product-gallery-section";

export {
  BreadcrumbsSection,
  type BreadcrumbItem,
  type BreadcrumbsSectionProps,
} from "./breadcrumbs-section";

export {
  FaqSection,
  type FaqItem,
  type FaqSectionProps,
} from "./faq-section";

export {
  NewsletterSection,
  type NewsletterSectionProps,
} from "./newsletter-section";

export {
  FooterSection,
  type FooterSectionProps,
} from "./footer-section";

export {
  PromoBannerSection,
  type PromoBannerSectionProps,
  type PromoMessage,
  type PromoTone,
} from "./promo-banner-section";

export {
  RecentlyViewedSection,
  RecentlyViewedTracker,
  type RecentlyViewedSectionProps,
} from "./recently-viewed-section";

export {
  WishlistSection,
  type WishlistSectionProps,
} from "./wishlist-section";

export {
  WishlistButton,
  type WishlistButtonProps,
} from "./wishlist-button";

export {
  FreeShippingProgress,
  type FreeShippingProgressProps,
} from "./free-shipping-progress";

export {
  CartSummarySection,
  type CartSummarySectionProps,
} from "./cart-summary-section";

export {
  ValuePropsSection,
  TestimonialsSection,
  RichTextSection,
  type RichTextSectionProps,
} from "./content-sections";

export {
  ProductReviewsSection,
  type ProductReview,
  type ProductReviewsSectionProps,
} from "./product-reviews-section";

/** Lightweight inventory for agents picking a section before editing props. */
export const SECTION_CATALOG = [
  {
    type: "hero",
    component: "HeroSection",
    description: "Split, overlay, centered, compact or minimal hero with image and actions.",
  },
  {
    type: "product-grid",
    component: "ProductGridSection",
    description: "Responsive product grid with heading, action, priority cards and empty state.",
  },
  {
    type: "collection-grid",
    component: "CollectionGridSection",
    description: "Collection tile grid with configurable columns and card renderer.",
  },
  {
    type: "product-details",
    component: "ProductDetailsSection",
    description: "PDP layout with media/info slots, sticky info, details and related content.",
  },
  {
    type: "product-gallery",
    component: "ProductGallerySection",
    description: "Product media gallery with thumbnails, carousel, stacked or bottom variants.",
  },
  {
    type: "product-accordion",
    component: "ProductAccordionSection",
    description: "Description, shipping, returns, size-guide and care accordions.",
  },
  {
    type: "filters",
    component: "FilterSection",
    description: "Sidebar + drawer + toolbar + active chips around Hydrogen collection filters.",
  },
  {
    type: "breadcrumbs",
    component: "BreadcrumbsSection",
    description: "Accessible breadcrumb navigation with optional JSON-LD.",
  },
  {
    type: "faq",
    component: "FaqSection",
    description: "FAQ accordion with configurable variant, sign and open state.",
  },
  {
    type: "newsletter",
    component: "NewsletterSection",
    description: "Configurable signup form endpoint, hidden fields and status states.",
  },
  {
    type: "footer",
    component: "FooterSection",
    description: "Store-identity footer with link groups, socials, newsletter and payment marks.",
  },
  {
    type: "promo-banner",
    component: "PromoBannerSection",
    description: "Announcement/promo bar with tone, links and optional persisted dismissal.",
  },
  {
    type: "recently-viewed",
    component: "RecentlyViewedSection",
    description: "Storage-backed recently viewed products with configurable limit/key.",
  },
  {
    type: "wishlist",
    component: "WishlistSection",
    description: "Storage-backed wishlist grid plus an accessible wishlist toggle.",
  },
  {
    type: "free-shipping",
    component: "FreeShippingProgress",
    description: "Cart progress toward a caller-owned free-shipping threshold.",
  },
  {
    type: "cart-summary",
    component: "CartSummarySection",
    description: "Normalized cart lines, totals and free-shipping progress.",
  },
  {
    type: "value-props",
    component: "ValuePropsSection",
    description: "Benefits/features strip backed by the FeatureGrid pattern.",
  },
  {
    type: "testimonials",
    component: "TestimonialsSection",
    description: "Testimonial wall with quote/card/grid variants.",
  },
  {
    type: "rich-text",
    component: "RichTextSection",
    description: "CMS HTML or React content with section heading and action.",
  },
  {
    type: "product-reviews",
    component: "ProductReviewsSection",
    description: "Average rating, distribution bars and review cards from real review data.",
  },
  {
    type: "home-layout",
    component: "HomeSections",
    description: "Versioned repeatable landing sections with validated content, variants and stable IDs.",
  },
  {
    type: "campaign",
    component: "PromoShowcase",
    description: "Split, overlay or banner campaign with verified offer copy, media and actions.",
  },
  {
    type: "editorial-story",
    component: "EditorialStory",
    description: "Alternating, stacked or editorial media and story blocks.",
  },
  {
    type: "product-spotlight",
    component: "ProductSpotlight",
    description: "Split, stacked or editorial product feature with facts and caller-owned actions.",
  },
  {
    type: "product-comparison",
    component: "ProductComparison",
    description: "Accessible table/cards for two to four products with explicit unknown facts.",
  },
  {
    type: "purchase-options",
    component: "PurchaseOptions",
    description: "Caller-backed purchase choices with native radios and no implied billing behavior.",
  },
] as const;
