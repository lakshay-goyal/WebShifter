import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("products/:handle", "routes/product.tsx"),
  route("collections", "routes/collections.tsx"),
  route("collections/:handle", "routes/collection.tsx"),
  route("cart", "routes/cart.tsx"),
  route("email-automation/checkout", "routes/email-checkout.tsx"),
  route("search", "routes/search.tsx"),
  route("account", "routes/account.tsx"),
  route("account/whatsapp-link", "routes/whatsapp-link.tsx"),
  route("design-system", "routes/design-system.tsx"),
  route("sections", "routes/sections.tsx"),
  route("design-preview", "routes/design-preview.tsx"),
  route("*", "routes/catchall.tsx"),
] satisfies RouteConfig;
