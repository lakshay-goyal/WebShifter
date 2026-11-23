/**
 * Shared, provider-agnostic types.
 *
 * These mirror the parts of Shopify Storefront objects that commerce UI and
 * logic need, but they intentionally do not import generated API types. That
 * keeps the package usable in Hydrogen, Expo, the admin app, web components and
 * plain server functions.
 */

export type CurrencyCode = string;

/** Money exactly as Shopify returns it: a decimal string plus an ISO currency. */
export interface Money {
  amount: string | number;
  currencyCode: CurrencyCode;
}

export interface MoneyRange {
  minVariantPrice: Money;
  maxVariantPrice?: Money | null;
}

export interface ImageAsset {
  url: string;
  altText?: string | null;
  width?: number | null;
  height?: number | null;
}

export interface SelectedOption {
  name: string;
  value: string;
}

export interface OptionValueLike {
  name: string;
  /** Whether the option value exists on the current product. */
  exists?: boolean;
  /** Whether at least one matching variant can be purchased. */
  available?: boolean;
  selected?: boolean;
}

export interface OptionLike {
  name: string;
  values: readonly OptionValueLike[];
}

export interface VariantLike {
  id: string;
  title?: string | null;
  sku?: string | null;
  availableForSale: boolean;
  quantityAvailable?: number | null;
  selectedOptions: readonly SelectedOption[];
  price?: Money | null;
  compareAtPrice?: Money | null;
  image?: ImageAsset | null;
}

export interface ProductLike {
  id?: string;
  handle: string;
  title?: string;
  vendor?: string | null;
  productType?: string | null;
  tags?: readonly string[];
  availableForSale?: boolean;
  options?: readonly OptionLike[];
  variants?: readonly VariantLike[];
  priceRange?: MoneyRange | null;
  compareAtPriceRange?: { minVariantPrice?: Money | null } | null;
  featuredImage?: ImageAsset | null;
  publishedAt?: string | null;
}

export interface CartAttribute {
  key: string;
  value?: string | null;
}

export interface CartLineMerchandise {
  id: string;
  title?: string | null;
  availableForSale?: boolean;
  quantityAvailable?: number | null;
  price?: Money | null;
  image?: ImageAsset | null;
  product?: {
    handle?: string | null;
    title?: string | null;
  } | null;
  selectedOptions?: readonly SelectedOption[] | null;
}

export interface CartLineLike {
  id: string;
  quantity: number;
  merchandise: CartLineMerchandise;
  cost?: {
    amountPerQuantity?: Money | null;
    totalAmount?: Money | null;
  } | null;
  attributes?: readonly CartAttribute[] | null;
}

export interface CartLike {
  id?: string;
  checkoutUrl?: string | null;
  totalQuantity?: number;
  lines: { nodes: readonly CartLineLike[] } | readonly CartLineLike[];
  cost?: {
    subtotalAmount?: Money | null;
    totalAmount?: Money | null;
  } | null;
  discountCodes?: readonly {
    code: string;
    applicable?: boolean;
  }[];
}
