import {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {StatusBar} from 'expo-status-bar';
import {
  ShopifyCheckoutProvider,
  useShopifyCheckout,
} from '@shopify/checkout-kit-react-native';
import {
  CART_CREATE_MUTATION,
  PRODUCTS_QUERY,
  storefrontClient,
} from '@agency/commerce';
import {tokens} from '@agency/design-tokens';

const domain = process.env.EXPO_PUBLIC_SHOPIFY_STORE_DOMAIN ?? '';
const publicToken = process.env.EXPO_PUBLIC_SHOPIFY_STOREFRONT_TOKEN ?? '';
const apiVersion = process.env.EXPO_PUBLIC_SHOPIFY_API_VERSION ?? '2026-10';

type Product = {
  id: string;
  title: string;
  variants: {nodes: Array<{id: string; availableForSale: boolean}>};
};

type ProductsResponse = {products: {nodes: Product[]}};
type CartResponse = {
  cartCreate: {
    cart: {id: string; checkoutUrl: string; totalQuantity: number} | null;
    userErrors: Array<{message: string}>;
  };
};

function Storefront() {
  const checkout = useShopifyCheckout();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!domain || !publicToken) {
          throw new Error(
            'Set EXPO_PUBLIC_SHOPIFY_STORE_DOMAIN and EXPO_PUBLIC_SHOPIFY_STOREFRONT_TOKEN in .env',
          );
        }
        const query = storefrontClient({domain, publicToken, apiVersion});
        const data = await query<ProductsResponse>(PRODUCTS_QUERY, {first: 20});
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
  }, []);

  async function buy(product: Product) {
    const variant = product.variants.nodes.find((v) => v.availableForSale);
    if (!variant) return;
    setBusy(true);
    setError(null);
    try {
      const query = storefrontClient({domain, publicToken, apiVersion});
      const result = await query<CartResponse>(CART_CREATE_MUTATION, {
        input: {lines: [{merchandiseId: variant.id, quantity: 1}]},
      });
      const cart = result.cartCreate.cart;
      if (result.cartCreate.userErrors.length || !cart) {
        throw new Error(
          result.cartCreate.userErrors.map((e) => e.message).join(', ') ||
            'Cart creation failed',
        );
      }
      if (cart.totalQuantity !== 1) throw new Error('Unexpected cart quantity');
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
    <View style={styles.container}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <FlatList
        data={products}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({item}) => {
          const available = item.variants.nodes.some((v) => v.availableForSale);
          return (
            <View style={styles.card}>
              <Text style={styles.title}>{item.title}</Text>
              <Pressable
                disabled={!available || busy}
                onPress={() => buy(item)}
                style={[styles.button, (!available || busy) && styles.buttonDisabled]}
              >
                <Text style={styles.buttonText}>
                  {available ? 'Buy now' : 'Sold out'}
                </Text>
              </Pressable>
            </View>
          );
        }}
        ListEmptyComponent={
          <Text style={styles.muted}>No products published to this channel.</Text>
        }
      />
    </View>
  );
}

export default function App() {
  return (
    <ShopifyCheckoutProvider configuration={{title: 'Checkout'}}>
      <SafeAreaView style={styles.safe}>
        <StatusBar style="auto" />
        <Storefront />
      </SafeAreaView>
    </ShopifyCheckoutProvider>
  );
}

const styles = StyleSheet.create({
  safe: {flex: 1, backgroundColor: tokens.colors.surface},
  container: {flex: 1, paddingHorizontal: 16},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12},
  list: {paddingVertical: 16, gap: 12},
  card: {
    borderWidth: 1,
    borderColor: tokens.colors.border,
    borderRadius: tokens.radius.control,
    padding: 16,
    gap: 12,
  },
  title: {fontSize: 17, fontWeight: '600', color: tokens.colors.text},
  button: {
    backgroundColor: tokens.colors.action,
    paddingVertical: 10,
    borderRadius: tokens.radius.control,
    alignItems: 'center',
  },
  buttonDisabled: {opacity: 0.45},
  buttonText: {color: tokens.colors.onAction, fontWeight: '600'},
  muted: {color: tokens.colors.textMuted},
  error: {color: tokens.colors.danger, paddingTop: 12},
});
