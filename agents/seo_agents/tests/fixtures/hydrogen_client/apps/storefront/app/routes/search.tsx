import { Breadcrumbs, Field, Search, TextInput } from "@agency/components";
import {
  AnalyticsEvent,
  createPredictiveSearchFormRegister,
  getSortByValue,
} from "@shopify/hydrogen";
import { CollectionProvider } from "@shopify/hydrogen/react";
import { useEffect } from "react";
import {
  useLocation,
  useNavigate,
  useNavigation,
  useRouteLoaderData,
  useSearchParams,
} from "react-router";

import {
  ActiveFilterChips,
  FacetForm,
  FilterDrawer,
  LoadMore,
  SEARCH_SORT_OPTIONS,
  Toolbar,
  useLoadMore,
} from "~/components/CollectionBrowse";
import { ProductCard } from "~/components/ProductCard";
import { TextLink } from "~/components/ui";
import type { loader as rootLoader } from "~/root";
import { EmptyScene, RangeLinks } from "~/signature/EmptyScene";
import { loadSearchPage, type SearchPageData } from "~/lib/search";
import { storefrontClientContext } from "~/lib/storefront";
import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";

import type { Route } from "./+types/search";

export function meta({ matches }: Route.MetaArgs) {
  const shopName = getShopNameFromRootMatch(matches[0]);
  return [
    { title: formatPageTitle("Search", shopName) },
    {
      name: "description",
      content: `Search products at ${shopName}.`,
    },
  ];
}

export async function loader({ context, request }: Route.LoaderArgs) {
  const storefrontClient = context.get(storefrontClientContext);
  return loadSearchPage({ storefrontClient, request });
}

type PerformedSearchData = Extract<SearchPageData, { performed: true }>;
type ProductNode = PerformedSearchData["products"][number];

function SearchViewedTracker({
  searchTerm,
  totalCount,
}: {
  searchTerm: string;
  totalCount: number;
}) {
  useEffect(() => {
    if (!searchTerm) return;

    window.Shopify?.analytics?.publish(AnalyticsEvent.SEARCH_VIEWED, {
      searchTerm,
      searchResults: { totalCount },
    });
  }, [searchTerm, totalCount]);

  return null;
}

function BreadcrumbJsonLd({ origin }: { origin: string }) {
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
        name: "Search",
        item: `${origin}/search`,
      },
    ],
  };

  return <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>;
}

const registerSearchForm = createPredictiveSearchFormRegister();

function SearchHeader({ term }: { term: string }) {
  const rootData = useRouteLoaderData<typeof rootLoader>("root");
  return (
    <header className="ca-search-band">
      <div className="ca-wrap">
        <Breadcrumbs
          className="ca-collection-crumbs"
          separator="slash"
          items={[{ label: "Home", href: "/" }, { label: "Search", current: true }]}
        />
        <h1 className="ca-display ca-display--section">Search</h1>
        <form action="/search" method="get" role="search" aria-label="Search" className="ca-search-form">
          <Field label="Search chairs by name, range or HF code" htmlFor="search-q">
            <TextInput
              key={term}
              {...registerSearchForm("query")}
              id="search-q"
              defaultValue={term}
              placeholder="Try “mesh” or “HF-001”"
              startIcon={<Search />}
              endAction={
                term ? (
                  <TextLink
                    to="/search"
                    variant="navigation"
                    aria-label="Clear search"
                    className="text-on-surface-secondary hover:text-on-surface inline-flex size-11 items-center justify-center"
                  >
                    <span aria-hidden="true">×</span>
                  </TextLink>
                ) : undefined
              }
            />
          </Field>
        </form>
        <RangeLinks items={rootData?.navigation ?? []} label="Browse ranges" />
      </div>
    </header>
  );
}

function searchTermHiddenInput(term: string) {
  return <input type="hidden" name="q" value={term} />;
}

function ProductGrid({ products }: { products: readonly ProductNode[] }) {
  return (
    <ul id="product-grid" data-testid="product-grid" role="list" className="ca-collection-grid" data-columns="3">
      {products.map((product, index) => (
        <li key={`${product.handle}-${index}`}>
          <ProductCard product={product} priority={index < 3} sizes="(min-width: 1024px) 26vw, 50vw" />
        </li>
      ))}
    </ul>
  );
}

function NoResults({ term }: { term: string }) {
  const rootData = useRouteLoaderData<typeof rootLoader>("root");
  return (
    <div aria-live="polite">
      <EmptyScene
        title={`No results for “${term}”`}
        description="Check the spelling, try an HF code, or start from a range:"
        links={rootData?.navigation ?? []}
      />
    </div>
  );
}

function SearchResults({ loaderData }: { loaderData: PerformedSearchData }) {
  const location = useLocation();
  const navigation = useNavigation();
  const isUpdating =
    navigation.state === "loading" &&
    navigation.location?.pathname === location.pathname &&
    navigation.location.search !== location.search;
  const { nodes, pageInfo, isLoading, loadMore } = useLoadMore(
    loaderData.products,
    loaderData.pageInfo,
    loaderData.dataSearch,
  );
  const defaultSortValue = getSortByValue("RELEVANCE", false);
  // Only the loaded page is in `nodes`; the total comes from the Storefront API.
  const countText = `Showing ${nodes.length} of ${loaderData.totalCount} results for “${loaderData.searchTerm}”`;
  const searchPath = `/search?q=${encodeURIComponent(loaderData.searchTerm)}`;
  const hiddenQuery = searchTermHiddenInput(loaderData.searchTerm);

  if (nodes.length === 0) return <NoResults term={loaderData.searchTerm} />;

  return (
    <div className="ca-browse">
      <div className="lg:grid lg:grid-cols-[15rem_1fr] lg:gap-10">
        <aside className="hidden lg:block" aria-label="Filters">
          <div className="sticky top-8">
            <h2 className="type-heading-sm text-on-surface mb-2">Filters</h2>
            <FacetForm
              availableFilters={loaderData.availableFilters}
              currencyCode={loaderData.currencyCode}
              extraHiddenInputs={searchTermHiddenInput(loaderData.searchTerm)}
            />
          </div>
        </aside>
        <div>
          <Toolbar
            countText={countText}
            sortOptions={SEARCH_SORT_OPTIONS}
            defaultSortValue={defaultSortValue}
            extraHiddenInputs={hiddenQuery}
          />
          <ActiveFilterChips
            basePath={searchPath}
            clearAllTo={searchPath}
            currencyCode={loaderData.currencyCode}
          />
          <h2 className="sr-only">Search results</h2>
          <div
            aria-busy={isUpdating}
            className={`motion-safe:transition-opacity motion-safe:duration-150 ${isUpdating ? "opacity-60" : "opacity-100"}`}
          >
            <ProductGrid products={nodes} />
          </div>
          <LoadMore
            pageInfo={pageInfo}
            loadedCount={nodes.length}
            countLabel={`Showing ${nodes.length} of ${loaderData.totalCount} results`}
            isLoading={isLoading}
            onLoad={loadMore}
          />
        </div>
      </div>
      <FilterDrawer
        availableFilters={loaderData.availableFilters}
        currencyCode={loaderData.currencyCode}
        extraHiddenInputs={searchTermHiddenInput(loaderData.searchTerm)}
      />
    </div>
  );
}

export default function SearchRoute({ loaderData }: Route.ComponentProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  return (
    <CollectionProvider
      data={{ handle: `search:${loaderData.searchTerm}`, dataSearch: loaderData.dataSearch }}
      urlSearch={searchParams.toString()}
      onChange={(search) => {
        const nextParams = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
        if (loaderData.searchTerm && !nextParams.has("q"))
          nextParams.set("q", loaderData.searchTerm);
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
      {loaderData.performed ? (
        <SearchViewedTracker
          searchTerm={loaderData.searchTerm}
          totalCount={loaderData.totalCount}
        />
      ) : null}
      <main className="flex-1" id="main-content" tabIndex={-1}>
        <BreadcrumbJsonLd origin={loaderData.origin} />
        <SearchHeader term={loaderData.searchTerm} />
        {loaderData.performed ? (
          <div className="ca-wrap ca-collection-body">
            <SearchResults loaderData={loaderData} />
          </div>
        ) : null}
      </main>
    </CollectionProvider>
  );
}
