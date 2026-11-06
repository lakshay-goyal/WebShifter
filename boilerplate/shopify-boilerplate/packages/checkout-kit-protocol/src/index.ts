// Checkout Kit 4.0.0's published package metadata declares this package as a
// dependency but the npm tarball does not include it. The React Native library
// does not import it at runtime, so this shim only satisfies dependency
// resolution. Replace with the real package when Shopify publishes it.
export {};
