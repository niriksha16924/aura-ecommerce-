import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../lib/api';
import { useAuth } from './AuthContext';

const StorefrontContext = createContext(null);

const CART_STORAGE_KEY = 'aura_cart_items_v1';
const GUEST_TOKEN_KEY = 'aura_guest_token_v1';

function getOrCreateGuestToken() {
  try {
    const existing = window.localStorage.getItem(GUEST_TOKEN_KEY);
    if (existing && existing.length >= 8) return existing;
    const token =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `guest-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(GUEST_TOKEN_KEY, token);
    return token;
  } catch {
    return `guest-${Date.now()}`;
  }
}

function readLocalCart() {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalCart(items) {
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota failures
  }
}

export function StorefrontProvider({ children }) {
  const { session, user } = useAuth();
  const [guestToken] = useState(() => getOrCreateGuestToken());
  const [config, setConfig] = useState({ store: null, shipping: null });
  const [categories, setCategories] = useState([]);
  const [cartItems, setCartItems] = useState(() => readLocalCart());
  const [wishlistItems, setWishlistItems] = useState([]);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [cartBusy, setCartBusy] = useState(false);

  const loadConfigAndCategories = useCallback(async () => {
    try {
      const [cfgRes, catRes] = await Promise.all([
        apiRequest('/storefront/config').catch(() => ({ store: null, shipping: null })),
        apiRequest('/storefront/categories').catch(() => ({ categories: [] })),
      ]);
      if (cfgRes) setConfig(cfgRes);
      if (catRes?.categories) setCategories(catRes.categories);
    } catch {
      // Safe fallback when backend/DB is uninitialized
    }
  }, []);

  useEffect(() => {
    loadConfigAndCategories();
  }, [loadConfigAndCategories]);

  const syncCartFromServer = useCallback(async () => {
    try {
      const res = await apiRequest('/cart', {
        headers: { 'x-aura-guest-token': guestToken },
      });
      if (Array.isArray(res?.items)) {
        setCartItems(res.items);
        writeLocalCart(res.items);
      }
    } catch {
      // Keep local cart snapshot if server is unreachable
    }
  }, [guestToken]);

  const loadWishlist = useCallback(async () => {
    if (!session?.access_token) {
      setWishlistItems([]);
      return;
    }
    try {
      const res = await apiRequest('/customer/wishlist');
      setWishlistItems(res?.items || []);
    } catch {
      setWishlistItems([]);
    }
  }, [session?.access_token]);

  useEffect(() => {
    if (session?.access_token && user) {
      const localItems = readLocalCart()
        .filter((i) => i.product_id && i.quantity > 0)
        .map((i) => ({
          product_id: i.product_id,
          variant_id: i.variant_id || null,
          quantity: i.quantity,
        }));

      apiRequest('/cart/merge', {
        method: 'POST',
        body: { guest_token: guestToken, items: localItems },
      })
        .then((res) => {
          if (Array.isArray(res?.items)) {
            setCartItems(res.items);
            writeLocalCart(res.items);
          }
        })
        .catch(() => syncCartFromServer());

      loadWishlist();
    } else {
      syncCartFromServer();
      setWishlistItems([]);
    }
  }, [session?.access_token, user, guestToken, syncCartFromServer, loadWishlist]);

  const addToCart = useCallback(
    async ({ product, variant = null, quantity = 1, openDrawer = true }) => {
      if (!product?.id) return;
      setCartBusy(true);

      const variantId = variant?.id || null;
      const qty = Math.min(Math.max(Number(quantity) || 1, 1), 50);

      // Optimistic local state update
      const primaryImg =
        (variantId &&
          (product.images || []).find((img) => img.variant_id === variantId)?.storage_path) ||
        product.primary_image?.storage_path ||
        product.images?.[0]?.storage_path ||
        null;

      setCartItems((prev) => {
        const next = [...prev];
        const idx = next.findIndex(
          (item) =>
            item.product_id === product.id &&
            (item.variant_id || null) === variantId
        );
        const newQty = idx >= 0 ? Math.min(next[idx].quantity + qty, 50) : qty;
        const entry = {
          product_id: product.id,
          variant_id: variantId,
          quantity: newQty,
          product_name: product.name,
          product_slug: product.slug,
          sku: variant?.sku || product.sku,
          variant_title: variant?.title || null,
          mrp_paise: variant?.mrp_paise ?? product.mrp_paise,
          selling_price_paise: variant?.selling_price_paise ?? product.selling_price_paise,
          available_qty: variant?.available_qty ?? product.available_qty ?? 0,
          image_path: primaryImg,
        };
        if (idx >= 0) next[idx] = entry;
        else next.push(entry);
        writeLocalCart(next);
        return next;
      });

      if (openDrawer) setCartDrawerOpen(true);

      try {
        const currentExisting = cartItems.find(
          (i) => i.product_id === product.id && (i.variant_id || null) === variantId
        );
        const targetQty = Math.min((currentExisting?.quantity || 0) + qty, 50);
        const res = await apiRequest('/cart/items', {
          method: 'POST',
          headers: { 'x-aura-guest-token': guestToken },
          body: { product_id: product.id, variant_id: variantId, quantity: targetQty },
        });
        if (Array.isArray(res?.items)) {
          setCartItems(res.items);
          writeLocalCart(res.items);
        }
      } catch {
        // Local cart remains consistent even if DB sync is pending setup
      } finally {
        setCartBusy(false);
      }
    },
    [cartItems, guestToken]
  );

  const updateCartQuantity = useCallback(
    async (productId, variantId = null, quantity = 1) => {
      const qty = Math.min(Math.max(Number(quantity) || 1, 1), 50);
      setCartItems((prev) => {
        const next = prev.map((item) =>
          item.product_id === productId && (item.variant_id || null) === (variantId || null)
            ? { ...item, quantity: qty }
            : item
        );
        writeLocalCart(next);
        return next;
      });

      try {
        const res = await apiRequest(`/cart/items/${productId}`, {
          method: 'PATCH',
          headers: { 'x-aura-guest-token': guestToken },
          body: { variant_id: variantId || null, quantity: qty },
        });
        if (Array.isArray(res?.items)) {
          setCartItems(res.items);
          writeLocalCart(res.items);
        }
      } catch {
        // ignore if offline
      }
    },
    [guestToken]
  );

  const removeFromCart = useCallback(
    async (productId, variantId = null) => {
      setCartItems((prev) => {
        const next = prev.filter(
          (item) =>
            !(item.product_id === productId && (item.variant_id || null) === (variantId || null))
        );
        writeLocalCart(next);
        return next;
      });

      try {
        const qs = variantId ? `?variant_id=${encodeURIComponent(variantId)}` : '';
        const res = await apiRequest(`/cart/items/${productId}${qs}`, {
          method: 'DELETE',
          headers: { 'x-aura-guest-token': guestToken },
        });
        if (Array.isArray(res?.items)) {
          setCartItems(res.items);
          writeLocalCart(res.items);
        }
      } catch {
        // ignore if offline
      }
    },
    [guestToken]
  );

  const clearCart = useCallback(async () => {
    setCartItems([]);
    writeLocalCart([]);
    try {
      await apiRequest('/cart/clear', {
        method: 'POST',
        headers: { 'x-aura-guest-token': guestToken },
      });
    } catch {
      // ignore if offline
    }
  }, [guestToken]);

  const isWishlisted = useCallback(
    (productId) => wishlistItems.some((item) => item.product_id === productId),
    [wishlistItems]
  );

  const toggleWishlist = useCallback(
    async (product, variantId = null) => {
      if (!session?.access_token) {
        return { requiresAuth: true };
      }
      const already = wishlistItems.some((i) => i.product_id === product.id);
      if (already) {
        setWishlistItems((prev) => prev.filter((i) => i.product_id !== product.id));
        await apiRequest(`/customer/wishlist/items/${product.id}`, { method: 'DELETE' });
        return { wishlisted: false };
      }
      await apiRequest('/customer/wishlist/items', {
        method: 'POST',
        body: { product_id: product.id, variant_id: variantId || null },
      });
      await loadWishlist();
      return { wishlisted: true };
    },
    [session?.access_token, wishlistItems, loadWishlist]
  );

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
    [cartItems]
  );

  const cartSubtotalPaise = useMemo(
    () =>
      cartItems.reduce(
        (sum, item) => sum + Number(item.selling_price_paise || 0) * Number(item.quantity || 0),
        0
      ),
    [cartItems]
  );

  const value = useMemo(
    () => ({
      guestToken,
      config,
      store: config.store,
      shipping: config.shipping,
      categories,
      cartItems,
      cartCount,
      cartSubtotalPaise,
      cartBusy,
      cartDrawerOpen,
      setCartDrawerOpen,
      addToCart,
      updateCartQuantity,
      removeFromCart,
      clearCart,
      wishlistItems,
      wishlistCount: wishlistItems.length,
      isWishlisted,
      toggleWishlist,
      refreshWishlist: loadWishlist,
      refreshConfig: loadConfigAndCategories,
    }),
    [
      guestToken,
      config,
      categories,
      cartItems,
      cartCount,
      cartSubtotalPaise,
      cartBusy,
      cartDrawerOpen,
      addToCart,
      updateCartQuantity,
      removeFromCart,
      clearCart,
      wishlistItems,
      isWishlisted,
      toggleWishlist,
      loadWishlist,
      loadConfigAndCategories,
    ]
  );

  return <StorefrontContext.Provider value={value}>{children}</StorefrontContext.Provider>;
}

export function useStorefront() {
  const ctx = useContext(StorefrontContext);
  if (!ctx) throw new Error('useStorefront must be used inside StorefrontProvider');
  return ctx;
}
