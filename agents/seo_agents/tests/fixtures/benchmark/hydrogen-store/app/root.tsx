import { Links, Meta, Outlet, Scripts } from "react-router";
import type { Route } from "./+types/root";

export const links: Route.LinksFunction = () => [
  { rel: "preconnect", href: "https://cdn.shopify.com" },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        <header>
          <a href="/"><img src="/logo.svg" alt="" width="120" height="32" loading="eager" /><span className="sr-only">Northwind Outfitters</span></a>
          <a href="/collections">Collections</a>
          <a href="/search">Search</a>
          <a href="/cart"><svg aria-hidden="true" width="20" height="20"><use href="#icon-cart" /></svg></a>
        </header>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}
