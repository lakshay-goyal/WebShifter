# Checkout Kit protocol shim

`@shopify/checkout-kit-react-native@4.0.0` declares `@shopify/checkout-kit-protocol`
as a dependency, but the package is not published to npm and is not included in
the React Native tarball.

The bundle does not import the protocol package at runtime. This workspace
package exists only so Bun can resolve the dependency and install Checkout Kit.
Remove it and install the real package once Shopify publishes it.
