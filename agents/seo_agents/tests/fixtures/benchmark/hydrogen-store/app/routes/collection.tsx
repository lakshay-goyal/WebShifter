import type { Route } from "./+types/collection";
import { ProductCard } from "~/components/ProductCard";

export async function loader({ params, context }: Route.LoaderArgs) {
  const { collection } = await context.storefront.query(COLLECTION_QUERY, { variables: { handle: params.handle } });
  if (!collection) throw new Response(null, { status: 404 });
  return { collection };
}

export function meta({ data }: Route.MetaArgs) {
  return [
    { title: data?.collection?.seo?.title ?? data?.collection?.title },
    { name: "description", content: data?.collection?.seo?.description ?? data?.collection?.description },
  ];
}

export default function Collection({ loaderData }: Route.ComponentProps) {
  const { collection } = loaderData;
  return (
    <main>
      <h1>{collection.title}</h1>
      <img src={collection.image.url} alt={collection.image.altText} />
      <div className="grid">
        {collection.products.nodes.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </main>
  );
}

const COLLECTION_QUERY = `#graphql
  query Collection($handle: String!) {
    collection(handle: $handle) {
      title description seo { title description }
      image { url altText width height }
      products(first: 24) { nodes { id title handle featuredImage { url altText width height } } }
    }
  }
`;
