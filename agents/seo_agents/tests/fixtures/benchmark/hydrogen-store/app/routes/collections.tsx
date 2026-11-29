import type { Route } from "./+types/collections";

export async function loader({ context }: Route.LoaderArgs) {
  const { collection } = await context.storefront.query(COLLECTIONS_PAGE_QUERY);
  return { collection };
}

export function meta({ data }: Route.MetaArgs) {
  return [
    { title: data?.collection?.seo?.title ?? data?.collection?.title },
    { name: "description", content: data?.collection?.seo?.description ?? data?.collection?.description },
  ];
}

export default function Collections({ loaderData }: Route.ComponentProps) {
  const { collection } = loaderData;
  return (
    <main>
      <h1>{collection.title}</h1>
      <p>{collection.description}</p>
    </main>
  );
}

const COLLECTIONS_PAGE_QUERY = `#graphql
  query CollectionsPage {
    collection(handle: "all") { title description seo { title description } }
  }
`;
