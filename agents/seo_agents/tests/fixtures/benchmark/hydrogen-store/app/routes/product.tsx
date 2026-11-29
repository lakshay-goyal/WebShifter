import type { Route } from "./+types/product";
import { ProductCard } from "~/components/ProductCard";
import { ProductForm } from "~/components/ProductForm";

export async function loader({ params, context, request }: Route.LoaderArgs) {
  const data = await context.storefront.query(PRODUCT_QUERY, { variables: { handle: params.handle } });
  if (!data.product) throw new Response(null, { status: 404 });
  return {
    product: data.product,
  };
}

export function meta({ data }: Route.MetaArgs) {
  return [
    { title: data?.product?.seo?.title ?? data?.product?.title },
    { name: "description", content: data?.product?.seo?.description ?? data?.product?.description },
  ];
}

export default function Product({ loaderData }: Route.ComponentProps) {
  const { product } = loaderData;
  return (
    <main>
      <h1>{product.title}</h1>
      <div dangerouslySetInnerHTML={{ __html: product.descriptionHtml }} />
      <ProductForm product={product} />
      <a href="/collections/jackets" rel="nofollow">More jackets</a>
      {product.related.nodes.map((item) => (
        <ProductCard key={item.id} product={item} />
      ))}
    </main>
  );
}

const PRODUCT_QUERY = `#graphql
  query Product($handle: String!) {
    product(handle: $handle) {
      id title description descriptionHtml
      seo { title description }
      featuredImage { url altText width height }
      related: collections(first: 1) { nodes { id title handle } }
    }
  }
`;
