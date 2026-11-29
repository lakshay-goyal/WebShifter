import { Image } from "@shopify/hydrogen";

type CardProduct = {
  id: string;
  title: string;
  handle: string;
  featuredImage?: { url: string; altText?: string; width?: number; height?: number } | null;
};

export function ProductCard({ product }: { product: CardProduct }) {
  return (
    <a href={`/products/${product.handle}`} className="product-card">
      {product.featuredImage ? (
        <Image data={product.featuredImage} sizes="(min-width: 45em) 25vw, 50vw" />
      ) : (
        <img src="/card-placeholder.jpg" alt="" width="400" height="400" loading="lazy" />
      )}
      <h3>{product.title}</h3>
    </a>
  );
}
