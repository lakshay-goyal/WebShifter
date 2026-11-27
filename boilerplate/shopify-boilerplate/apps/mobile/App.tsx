import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  FlatList,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import {
  ShopifyCheckoutProvider,
  useShopifyCheckout,
} from "@shopify/checkout-kit-react-native";
import {
  CART_CREATE_MUTATION,
  PRODUCTS_QUERY,
  STORE_SETTINGS_QUERY,
  storefrontClient,
} from "@agency/commerce";
import { findFont, parseStoreSettings, type StoreSettings } from "@agency/commerce-core";
import { tokens } from "@agency/design-tokens";

const domain = process.env.EXPO_PUBLIC_SHOPIFY_STORE_DOMAIN ?? "";
const publicToken = process.env.EXPO_PUBLIC_SHOPIFY_STOREFRONT_TOKEN ?? "";
const apiVersion = process.env.EXPO_PUBLIC_SHOPIFY_API_VERSION ?? "2026-10";

type Product = {
  id: string;
  title: string;
  selectedOrFirstAvailableVariant: {
    id: string;
    availableForSale: boolean;
  } | null;
};

type ProductsResponse = { products: { nodes: Product[] } };
type CartResponse = {
  cartCreate: {
    cart: { id: string; checkoutUrl: string; totalQuantity: number } | null;
    userErrors: Array<{ message: string }>;
  };
};

function Storefront() {
  const checkout = useShopifyCheckout();
  const [settings, setSettings] = useState<StoreSettings>(
    parseStoreSettings({}),
  );
  const [refresh, setRefresh] = useState(0);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        if (!domain || !publicToken) {
          throw new Error(
            "Set EXPO_PUBLIC_SHOPIFY_STORE_DOMAIN and EXPO_PUBLIC_SHOPIFY_STOREFRONT_TOKEN in .env",
          );
        }
        const query = storefrontClient({ domain, publicToken, apiVersion });
        const config = await query<{
          metaobject: { fields: { key: string; value: string }[] } | null;
        }>(STORE_SETTINGS_QUERY);
        if (!config.metaobject)
          throw new Error(
            "Publish storefront settings before opening this catalog.",
          );
        const published = parseStoreSettings(
          Object.fromEntries(
            config.metaobject.fields.map((field) => [field.key, field.value]),
          ),
        );
        const data = await query<ProductsResponse>(PRODUCTS_QUERY, {
          first: 20,
          country: published.country,
          language: published.language,
        });
        if (!cancelled) setSettings(published);
        if (!cancelled) setProducts(data.products.nodes);
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : String(cause));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  async function buy(product: Product) {
    const variant = product.selectedOrFirstAvailableVariant;
    if (!variant?.availableForSale) return;
    setBusy(true);
    setError(null);
    try {
      const query = storefrontClient({ domain, publicToken, apiVersion });
      const result = await query<CartResponse>(CART_CREATE_MUTATION, {
        input: {
          buyerIdentity: { countryCode: settings.country },
          lines: [{ merchandiseId: variant.id, quantity: 1 }],
        },
      });
      const cart = result.cartCreate.cart;
      if (result.cartCreate.userErrors.length || !cart) {
        throw new Error(
          result.cartCreate.userErrors.map((e) => e.message).join(", ") ||
            "Cart creation failed",
        );
      }
      if (cart.totalQuantity !== 1) throw new Error("Unexpected cart quantity");
      checkout.present(cart.checkoutUrl, {
        onComplete: () => setBusy(false),
        onFail: (event) => {
          setBusy(false);
          setError(event.error.message);
        },
        onDismiss: () => setBusy(false),
      });
    } catch (cause) {
      setBusy(false);
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
        <Text style={styles.muted}>Loading catalog…</Text>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: settings.canvas,
          paddingHorizontal: settings.density === "compact" ? 12 : 24,
        },
      ]}
    >
      {settings.announcement ? <Text>{settings.announcement}</Text> : null}
      {settings.logo_url ? (
        <Image
          source={{ uri: settings.logo_url }}
          accessibilityLabel={settings.logo_alt}
          style={{ width: 120, height: 48, resizeMode: "contain" }}
        />
      ) : null}
      <Text
        style={[
          styles.title,
          {
            fontFamily:
              // Native builds use platform faces for the registry category; the
              // self-hosted web woff2 files are not bundled into the app.
              findFont(settings.font_display)?.category === "serif"
                ? Platform.OS === "ios"
                  ? "Georgia"
                  : "serif"
                : findFont(settings.font_display)?.category === "mono"
                  ? Platform.OS === "ios"
                    ? "Courier"
                    : "monospace"
                  : undefined,
          },
        ]}
      >
        {settings.hero_title}
      </Text>
      {settings.hero_image ? (
        <Image
          source={{ uri: settings.hero_image }}
          accessibilityLabel={settings.hero_image_alt}
          style={{ width: "100%", height: 160, resizeMode: "cover" }}
        />
      ) : null}
      <Text>{settings.hero_description}</Text>
      <Text>{settings.products_heading}</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <FlatList
        data={products}
        refreshing={loading}
        onRefresh={() => setRefresh((value) => value + 1)}
        extraData={settings}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const available = Boolean(
            item.selectedOrFirstAvailableVariant?.availableForSale,
          );
          return (
            <View style={styles.card}>
              <Text style={styles.title}>{item.title}</Text>
              <Pressable
                disabled={!available || busy}
                onPress={() => buy(item)}
                style={[
                  styles.button,
                  { backgroundColor: settings.accent },
                  (!available || busy) && styles.buttonDisabled,
                ]}
              >
                <Text
                  style={[styles.buttonText, { color: settings.on_accent }]}
                >
                  {available ? "Buy now" : "Sold out"}
                </Text>
              </Pressable>
            </View>
          );
        }}
        ListEmptyComponent={
          <Text style={styles.muted}>
            No products published to this channel.
          </Text>
        }
      />
    </View>
  );
}

export default function App() {
  return (
    <ShopifyCheckoutProvider configuration={{ title: "Checkout" }}>
      <SafeAreaView style={styles.safe}>
        <StatusBar style="auto" />
        <Storefront />
      </SafeAreaView>
    </ShopifyCheckoutProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.colors.surface },
  container: { flex: 1, paddingHorizontal: 16 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  list: { paddingVertical: 16, gap: 12 },
  card: {
    borderWidth: 1,
    borderColor: tokens.colors.border,
    borderRadius: tokens.radius.control,
    padding: 16,
    gap: 12,
  },
  title: { fontSize: 17, fontWeight: "600", color: tokens.colors.text },
  button: {
    backgroundColor: tokens.colors.action,
    paddingVertical: 10,
    borderRadius: tokens.radius.control,
    alignItems: "center",
  },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { color: tokens.colors.onAction, fontWeight: "600" },
  muted: { color: tokens.colors.textMuted },
  error: { color: tokens.colors.danger, paddingTop: 12 },
});
