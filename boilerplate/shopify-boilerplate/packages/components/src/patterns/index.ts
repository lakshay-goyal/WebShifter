/**
 * Presentational pattern compositions. They accept data and slots from the
 * caller and render the real primitives; none of them fetch or mutate commerce
 * state.
 */

export { Hero, heroVariants } from "./hero";
export type {
  HeroAlign,
  HeroHeadingTag,
  HeroMedia,
  HeroMediaImage,
  HeroMediaPosition,
  HeroProps,
  HeroTone,
  HeroVariant,
} from "./hero";

export { FeatureGrid, featureGridVariants } from "./feature-grid";
export type {
  FeatureGridColumns,
  FeatureGridItem,
  FeatureGridProps,
  FeatureGridVariant,
} from "./feature-grid";

export { PricingComparison, pricingComparisonVariants } from "./pricing-comparison";
export type {
  PricingBilling,
  PricingBillingLabels,
  PricingComparisonProps,
  PricingComparisonVariant,
  PricingPlan,
  PricingPlanFeature,
} from "./pricing-comparison";

export { TestimonialSection, testimonialVariants } from "./testimonial";
export type {
  TestimonialAvatar,
  TestimonialColumns,
  TestimonialItem,
  TestimonialSectionProps,
  TestimonialSource,
  TestimonialVariant,
} from "./testimonial";

export { SiteFooter, siteFooterVariants } from "./site-footer";
export type {
  SiteFooterBrand,
  SiteFooterContact,
  SiteFooterGroup,
  SiteFooterLink,
  SiteFooterLogo,
  SiteFooterProps,
  SiteFooterSocial,
  SiteFooterVariant,
} from "./site-footer";

export { PurchasePanel } from "./purchase-panel";
export type {
  PurchaseAvailability,
  PurchaseAvailabilityInfo,
  PurchasePanelProps,
  PurchasePanelRating,
  PurchasePanelVariant,
  PurchasePanelVariantGroup,
} from "./purchase-panel";

export { CollectionFilters } from "./collection-filters";
export type {
  CollectionFilterFacetType,
  CollectionFilterGroup,
  CollectionFilterOption,
  CollectionFiltersProps,
  CollectionFiltersVariant,
  CollectionFilterSortOption,
} from "./collection-filters";

export { CartSummary } from "./cart-summary";
export type {
  CartSummaryLine,
  CartSummaryLines,
  CartSummaryProps,
  CartSummaryVariant,
} from "./cart-summary";

export { MediaGallery } from "./media-gallery";
export type {
  MediaGalleryCaptionTrack,
  MediaGalleryImage,
  MediaGalleryMedia,
  MediaGalleryProps,
  MediaGalleryRatio,
  MediaGalleryVariant,
  MediaGalleryVideo,
} from "./media-gallery";

export { OrderStatus } from "./order-status";
export type {
  OrderEventState,
  OrderStatusEvent,
  OrderStatusProps,
  OrderStatusState,
  OrderStatusVariant,
} from "./order-status";

export { FormErrorSummary, FormStatus, FormValidation } from "./form-validation";
export type {
  FormErrorSummaryProps,
  FormStatusProps,
  FormStatusTone,
  FormValidationError,
  FormValidationProps,
} from "./form-validation";

export { AuthForm } from "./auth-form";
export type { AuthFormField, AuthFormFieldType, AuthFormProps, AuthFormVariant } from "./auth-form";

export { DashboardToolbar } from "./dashboard-toolbar";
export type {
  DashboardToolbarProps,
  DashboardToolbarVariant,
} from "./dashboard-toolbar";

export { ConsentBanner } from "./consent-banner";
export type { ConsentBannerProps, ConsentBannerVariant } from "./consent-banner";

export { ProductGrid, productGridVariants } from "./product-grid";
export type {
  ProductGridColumns,
  ProductGridProps,
  ProductGridVariant,
} from "./product-grid";

export { Faq, faqVariants } from "./faq";
export type { FaqItem, FaqProps, FaqVariant } from "./faq";

export { TrustSignals, trustSignalsVariants } from "./trust-signals";
export type {
  TrustSignal,
  TrustSignalsProps,
  TrustSignalsVariant,
} from "./trust-signals";

export * from "./collection-grid";
export * from "./editorial-story";
export * from "./logo-cloud";
export * from "./marquee";
export * from "./newsletter";
export * from "./product-comparison";
export * from "./product-detail";
export * from "./product-spotlight";
export * from "./promo-showcase";
export * from "./purchase-options";
export * from "./reviews-section";
