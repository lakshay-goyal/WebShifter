import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("products/:handle", "routes/product.tsx"),
  route("collections", "routes/collections.tsx"),
  route("collections/:handle", "routes/collection.tsx"),
  route("search", "routes/search.tsx"),
  route("Shop_All", "routes/collections.tsx", { id: "shop-all" }),
  route("*", "routes/catchall.tsx"),
] satisfies RouteConfig;
