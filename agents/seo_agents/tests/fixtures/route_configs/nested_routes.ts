import { type RouteConfig, index, layout, prefix, route } from "@react-router/dev/routes";
import { flatRoutes } from "@react-router/fs-routes";
export default [
  index("routes/home.tsx"),
  layout("layouts/shop.tsx", [
    route("products/:handle", "routes/product.tsx"),
    ...prefix("collections", [index("routes/collections.tsx"), route(":handle", "routes/collection.tsx")]),
  ]),
  route(":lang?/journal", "routes/journal.tsx"),
  route("*", "routes/catchall.tsx"),
  ...(await flatRoutes({ rootDirectory: "legacy" })),
] satisfies RouteConfig;
