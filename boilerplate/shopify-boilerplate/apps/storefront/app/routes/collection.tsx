import {
  collectionGridPriorityCount,
  parseCollectionLayout,
  type CollectionModule,
} from "@agency/commerce-core";
import {
  Breadcrumbs,
  DisplayHeading,
  EmptyState,
  Grid,
  Image,
  Section,
} from "@agency/components";
import { AnalyticsEvent, getSortByValue } from "@shopify/hydrogen";
import { CollectionProvider } from "@shopify/hydrogen/react";
import { useEffect } from "react";
import {
  useLocation,
  useNavigate,
  useNavigation,
  useSearchParams,
} from "react-router";

import {
  ActiveFilterChips,
  COLLECTION_SORT_OPTIONS,
  LoadMore,
  Toolbar,
  useLoadMore,
} from "~/components/CollectionBrowse";
import { ProductCard } from "~/components/ProductCard";
import { FilterSection } from "~/components/sections";
import { ButtonLink, PageContainer } from "~/components/ui";
import { loadCollectionPage } from "~/lib/collection";
import { settingsContext } from "~/lib/settings";
import { storefrontClientContext } from "~/lib/storefront";
import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";

import type { Route } from "./+types/collection";

export function meta({ matches }: Route.MetaArgs) {
  const shopName = getShopNameFromRootMatch(matches[0]);
  return [
    { title: formatPageTitle("Collection", shopName) },
    {
      name: "description",
      content: `Shop the ${shopName} collection page.`,
    },
  ];
}

export async function loader({ context, params, request }: Route.LoaderArgs) {
  const handle = params.handle;
  if (!handle) throw new Response("Not Found", { status: 404 });

  const storefrontClient = context.get(storefrontClientContext);
  const page = await loadCollectionPage({ storefrontClient, handle, request });
  return { ...page, layout: parseCollectionLayout(context.get(settingsContext).collection_layout) };
}

type CollectionData = Route.ComponentProps["loaderData"]["collection"];
type ProductNode = Route.ComponentProps["loaderData"]["products"][number];

function CollectionViewedTracker({ collection }: { collection: CollectionData }) {
  useEffect(() => {
    window.Shopify?.analytics?.publish(AnalyticsEvent.COLLECTION_VIEWED, {
      collection: {
        id: collection.id,
        handle: collection.handle,
      },
    });
  }, [collection.id, collection.handle]);

  return null;
}

function BreadcrumbJsonLd({ collection, origin }: { collection: CollectionData; origin: string }) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: `${origin}/`,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: collection.title,
        item: `${origin}/collections/${collection.handle}`,
      },
    ],
  };

  return <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>;
}

type HeaderStyle = Extract<CollectionModule, { type: "header" }>["style"];
type ProductsModule = Extract<CollectionModule, { type: "products" }>;

function CollectionHeader({
  collection,
  style = "split",
}: {
  collection: CollectionData;
  style?: HeaderStyle;
}) {
  if (style === "display") {
    return (
      <div className="mb-10" data-collection-header="display">
        <DisplayHeading as="h1" size="2xl" className="text-on-surface">
          {collection.title}
        </DisplayHeading>
        {collection.description ? (
          <p className="text-on-surface-secondary mt-4 max-w-2xl text-lg">{collection.description}</p>
        ) : null}
      </div>
    );
  }
  if (style === "banner" && collection.image) {
    return (
      <div className="rounded-card relative isolate mb-10 overflow-hidden" data-collection-header="banner">
        <Image
          src={collection.image.url}
          alt=""
          width={collection.image.width ?? undefined}
          height={collection.image.height ?? undefined}
          ratio="wide"
          radius="none"
          fit="cover"
          sizes="100vw"
          priority
          className="absolute inset-0 -z-10 [&_[data-slot=image-frame]]:h-full"
        />
        <div className="flex min-h-[clamp(14rem,32vw,26rem)] flex-col justify-end bg-[linear-gradient(to_top,rgb(0_0_0/0.65),transparent_70%)] p-6 text-white md:p-10">
          <h1 className="type-display">{collection.title}</h1>
          {collection.description ? <p className="mt-2 max-w-2xl opacity-90">{collection.description}</p> : null}
        </div>
      </div>
    );
  }
  return (
    <div className="mb-8">
      <div className="grid gap-6 md:grid-cols-[1fr_16rem] md:items-start">
        <div>
          <h1 className="type-display text-on-surface mb-2">{collection.title}</h1>
          {collection.description ? (
            <div className="richtext text-on-surface-secondary type-body-sm max-w-2xl">
              <p>{collection.description}</p>
            </div>
          ) : null}
        </div>
        {collection.image ? (
          <Image
            src={collection.image.url}
            alt={collection.image.altText ?? collection.title}
            width={collection.image.width ?? undefined}
            height={collection.image.height ?? undefined}
            ratio="wide"
            radius="lg"
            fit="cover"
            sizes="16rem"
            loading="eager"
            fetchPriority="high"
          />
        ) : null}
      </div>
    </div>
  );
}

const GRID_COLUMNS: Record<ProductsModule["columns"], string> = {
  2: "grid-cols-2",
  3: "grid-cols-2 lg:grid-cols-3",
  4: "grid-cols-2 lg:grid-cols-4",
};
const GRID_SIZES: Record<ProductsModule["columns"], string> = {
  2: "50vw",
  3: "(min-width: 1024px) 30vw, 50vw",
  4: "(min-width: 1024px) 22vw, 50vw",
};

function ProductGrid({
  products,
  columns = 3,
  cardTones,
  priorityCount,
}: {
  products: readonly ProductNode[];
  columns?: ProductsModule["columns"];
  cardTones?: string[];
  /** Leading cards loaded eagerly at high priority (0 under a banner header). */
  priorityCount: number;
}) {
  if (products.length === 0) return null;

  return (
    <div className="px-1 contain-paint">
      <Grid
        as="ul"
        id="product-grid"
        data-testid="product-grid"
        role="list"
        columns={columns}
        gap={cardTones ? "1.5rem" : "0.25rem 2.5rem"}
        className={`m-0 list-none p-0 ${GRID_COLUMNS[columns]}`}
      >
        {products.map((product, index) => (
          <li key={`${product.handle}-${index}`}>
            <ProductCard
              product={product}
              priority={index < priorityCount}
              tone={cardTones?.[index % cardTones.length]}
              sizes={GRID_SIZES[columns]}
            />
          </li>
        ))}
      </Grid>
    </div>
  );
}

function EmptyStateBlock({ collectionPath }: { collectionPath: string }) {
  return (
    <EmptyState
      variant="panel"
      title="No products found"
      description="Try removing filters to see more products in this collection."
      actions={
        <ButtonLink to={collectionPath} preventScrollReset variant="primary">
          Clear all filters
        </ButtonLink>
      }
    />
  );
}

function CollectionResults({
  loaderData,
  module,
}: {
  loaderData: Route.ComponentProps["loaderData"];
  module: ProductsModule;
}) {
  const location = useLocation();
  const navigation = useNavigation();
  const isUpdating =
    navigation.state === "loading" &&
    navigation.location?.pathname === location.pathname &&
    navigation.location.search !== location.search;
  const collectionPath = `/collections/${loaderData.collection.handle}`;
  const { nodes, pageInfo, isLoading, loadMore } = useLoadMore(
    loaderData.products,
    loaderData.pageInfo,
    loaderData.dataSearch,
  );
  const countText = `Showing ${nodes.length}`;
  const defaultSortValue = getSortByValue("COLLECTION_DEFAULT", false);

  return (
    <>
      <Toolbar
        countText={countText}
        sortOptions={COLLECTION_SORT_OPTIONS}
        defaultSortValue={defaultSortValue}
      />
      <ActiveFilterChips
        basePath={collectionPath}
        clearAllTo={collectionPath}
        currencyCode={loaderData.currencyCode}
      />
      <h2 className="sr-only">Products</h2>
      <div
        aria-busy={isUpdating}
        className={`motion-safe:transition-opacity motion-safe:duration-150 ${isUpdating ? "opacity-60" : "opacity-100"}`}
      >
        {nodes.length > 0 ? (
          <ProductGrid
            products={nodes}
            columns={module.columns}
            cardTones={module.cardTones}
            priorityCount={collectionGridPriorityCount(loaderData.layout, Boolean(loaderData.collection.image))}
          />
        ) : (
          <EmptyStateBlock collectionPath={collectionPath} />
        )}
      </div>
      <LoadMore
        pageInfo={pageInfo}
        loadedCount={nodes.length}
        countLabel={`Showing ${nodes.length} products`}
        isLoading={isLoading}
        onLoad={loadMore}
      />
    </>
  );
}

function CollectionModuleView({
  module,
  loaderData,
}: {
  module: CollectionModule;
  loaderData: Route.ComponentProps["loaderData"];
}) {
  switch (module.type) {
    case "breadcrumbs":
      return (
        <Breadcrumbs
          className="mb-6"
          separator="slash"
          items={[
            { label: "Home", href: "/" },
            { label: loaderData.collection.title, current: true },
          ]}
        />
      );
    case "header":
      return <CollectionHeader collection={loaderData.collection} style={module.style} />;
    case "story":
      return (
        <section
          className="rounded-card bg-surface-secondary mb-10 grid gap-6 overflow-hidden md:grid-cols-2 md:items-center"
          aria-labelledby="collection-story-heading"
          data-collection-module="story"
        >
          {module.image ? (
            <Image src={module.image} alt={module.imageAlt ?? ""} ratio="portrait" radius="none" sizes="(min-width: 768px) 50vw, 100vw" />
          ) : null}
          <div className="p-6 md:p-10">
            <h2 id="collection-story-heading" className="type-heading-xl text-on-surface">
              {module.title}
            </h2>
            {module.description ? (
              <p className="text-on-surface-secondary mt-3">{module.description}</p>
            ) : null}
            {module.actionLabel && module.actionUrl ? (
              <ButtonLink to={module.actionUrl} variant="outline" className="mt-5">
                {module.actionLabel}
              </ButtonLink>
            ) : null}
          </div>
        </section>
      );
    case "lookbook":
      return (
        <Section spacing="sm" container="none" heading={module.title} data-collection-module="lookbook">
          <Grid as="ul" role="list" columns={3} className="m-0 list-none grid-cols-2 p-0 md:grid-cols-3">
            {module.images.map((image) => (
              <li key={image.image}>
                <Image src={image.image} alt={image.imageAlt} ratio="portrait" radius="md" sizes="(min-width: 768px) 30vw, 50vw" />
              </li>
            ))}
          </Grid>
        </Section>
      );
    case "products":
      return module.filters ? (
        <FilterSection
          availableFilters={loaderData.availableFilters}
          currencyCode={loaderData.currencyCode}
        >
          <CollectionResults loaderData={loaderData} module={module} />
        </FilterSection>
      ) : (
        <CollectionResults loaderData={loaderData} module={module} />
      );
  }
}

export default function CollectionRoute({ loaderData }: Route.ComponentProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  return (
    <CollectionProvider
      data={{ handle: loaderData.collection.handle, dataSearch: loaderData.dataSearch }}
      urlSearch={searchParams.toString()}
      onChange={(search) => {
        const nextParams = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
        nextParams.delete("after");
        const nextSearch = nextParams.toString();
        void navigate(
          { search: nextSearch ? `?${nextSearch}` : "" },
          {
            replace: searchParams.size > 0,
            preventScrollReset: true,
          },
        );
      }}
    >
      <CollectionViewedTracker collection={loaderData.collection} />
      <main className="flex-1" id="main-content" tabIndex={-1}>
        <PageContainer className="py-8 md:py-12">
          <BreadcrumbJsonLd collection={loaderData.collection} origin={loaderData.origin} />
          {loaderData.layout.modules.map((module, index) => (
            <CollectionModuleView key={`${module.type}-${index}`} module={module} loaderData={loaderData} />
          ))}
        </PageContainer>
      </main>
    </CollectionProvider>
  );
}
