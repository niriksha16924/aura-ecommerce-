import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Heart,
  Menu,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStorefront } from '../../context/StorefrontContext';
import { formatPaiseToINR } from '../../lib/formatters';
import { StorageImage } from '../ui/StorageImage';
import { Button } from '../ui/Button';

export function StorefrontLayout() {
  const { user, isAuthorizedAdmin } = useAuth();
  const {
    store,
    shipping,
    categories,
    cartItems,
    cartCount,
    cartSubtotalPaise,
    cartDrawerOpen,
    setCartDrawerOpen,
    updateCartQuantity,
    removeFromCart,
    wishlistCount,
  } = useStorefront();

  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    setMobileMenuOpen(false);
    setSearchOpen(false);
  }, [location.pathname, location.search]);

  const storeName = store?.store_name || 'AURA';
  const tagline = store?.tagline || 'Own the room quietly.';
  const topCategories = categories.filter((c) => !c.parent_id).slice(0, 6);

  const announcementItems = [
    store?.business_city ? `Handcrafted décor from ${store.business_city}, India` : 'Curated Home Décor',
    shipping?.is_active && shipping?.free_shipping_threshold_paise
      ? `Free shipping above ${formatPaiseToINR(shipping.free_shipping_threshold_paise)}`
      : null,
    store?.return_policy_note ? 'Transparent return terms' : null,
    tagline,
  ].filter(Boolean);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/shop?q=${encodeURIComponent(q)}` : '/shop');
  };

  return (
    <div className="flex min-h-screen flex-col bg-aura-cream text-aura-charcoal">
      <a
        href="#storefront-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-aura-burgundy focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      {/* Announcement Strip */}
      <div className="bg-aura-burgundy px-4 py-1.5 text-center text-[11px] font-medium tracking-wide text-aura-warm-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-1">
          {announcementItems.slice(0, 3).map((msg, idx) => (
            <span key={msg} className="inline-flex items-center gap-4">
              {idx > 0 ? <span className="hidden text-aura-sand/50 sm:inline">|</span> : null}
              <span>{msg}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Main Header */}
      <header className="sticky top-0 z-30 border-b border-aura-border bg-aura-warm-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-aura-border text-aura-charcoal hover:bg-aura-cream lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <Link to="/" className="flex items-center gap-2.5">
              <img
                src="/aura-logo.png"
                alt={storeName}
                className="h-10 w-10 rounded-lg object-contain"
              />
              <div>
                <span className="font-serif text-xl font-semibold tracking-wider text-aura-charcoal">
                  {storeName}
                </span>
              </div>
            </Link>
          </div>

          <nav aria-label="Main storefront navigation" className="hidden items-center gap-7 lg:flex">
            {[
              { to: '/', label: 'Home', end: true },
              { to: '/shop', label: 'Shop' },
              { to: '/collections', label: 'Collections' },
              { to: '/inspiration', label: 'Inspiration' },
              { to: '/track-order', label: 'Track Order' },
              { to: '/contact', label: 'Contact' },
            ].map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `text-sm font-medium transition-colors ${
                    isActive
                      ? 'border-b-2 border-aura-burgundy pb-0.5 text-aura-burgundy'
                      : 'text-aura-charcoal hover:text-aura-burgundy'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen((o) => !o)}
              aria-label="Search products"
              aria-expanded={searchOpen}
              className="flex h-11 w-11 items-center justify-center rounded-full text-aura-charcoal hover:bg-aura-cream hover:text-aura-burgundy"
            >
              <Search className="h-5 w-5" aria-hidden="true" />
            </button>

            <Link
              to={user ? '/account' : '/login'}
              aria-label={user ? 'My account' : 'Sign in'}
              className="flex h-11 w-11 items-center justify-center rounded-full text-aura-charcoal hover:bg-aura-cream hover:text-aura-burgundy"
            >
              <User className="h-5 w-5" aria-hidden="true" />
            </Link>

            <Link
              to="/wishlist"
              aria-label={`Wishlist (${wishlistCount} saved items)`}
              className="relative flex h-11 w-11 items-center justify-center rounded-full text-aura-charcoal hover:bg-aura-cream hover:text-aura-burgundy"
            >
              <Heart className="h-5 w-5" aria-hidden="true" />
              {wishlistCount > 0 ? (
                <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-aura-burgundy px-1 text-[10px] font-bold text-white tabular-nums">
                  {wishlistCount}
                </span>
              ) : null}
            </Link>

            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              aria-label={`Shopping bag (${cartCount} items)`}
              className="relative flex h-11 items-center gap-2 rounded-full border border-aura-border bg-aura-cream px-3.5 text-sm font-semibold text-aura-charcoal hover:border-aura-burgundy hover:text-aura-burgundy"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span className="tabular-nums">{cartCount}</span>
            </button>
          </div>
        </div>

        {/* Expandable Search Bar */}
        {searchOpen ? (
          <div className="border-t border-aura-border bg-aura-warm-white px-4 py-3 sm:px-6 lg:px-10">
            <form onSubmit={handleSearchSubmit} className="mx-auto flex max-w-2xl gap-2">
              <label htmlFor="header-search-input" className="sr-only">
                Search home décor catalogue
              </label>
              <input
                id="header-search-input"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ceramic vases, planters, lighting..."
                autoFocus
                className="flex-1 rounded-full border border-aura-border bg-aura-cream px-4 py-2 text-sm text-aura-charcoal placeholder:text-aura-taupe focus:border-aura-burgundy focus:outline-none"
              />
              <Button type="submit" size="sm">
                Search
              </Button>
            </form>
          </div>
        ) : null}
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-aura-burgundy-deep/60"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex w-80 max-w-[85vw] flex-col bg-aura-warm-white p-6 shadow-drawer">
            <div className="flex items-center justify-between border-b border-aura-border pb-4">
              <span className="font-serif text-lg font-semibold text-aura-charcoal">{storeName}</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-aura-charcoal hover:bg-aura-cream"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <nav aria-label="Mobile navigation" className="mt-5 flex-1 space-y-1 overflow-y-auto">
              {[
                { to: '/', label: 'Home' },
                { to: '/shop', label: 'Shop All' },
                { to: '/collections', label: 'Collections' },
                { to: '/inspiration', label: 'Lifestyle Inspiration' },
                { to: '/wishlist', label: 'Wishlist' },
                { to: '/cart', label: 'Shopping Bag' },
                { to: '/track-order', label: 'Track Order' },
                { to: user ? '/account' : '/login', label: user ? 'My Account' : 'Sign In / Register' },
                { to: '/contact', label: 'Contact Support' },
              ].map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className="block rounded-lg px-3 py-2.5 text-sm font-medium text-aura-charcoal hover:bg-aura-cream hover:text-aura-burgundy"
                >
                  {link.label}
                </Link>
              ))}

              {topCategories.length > 0 ? (
                <div className="pt-4">
                  <p className="px-3 text-xs font-semibold uppercase tracking-wider text-aura-muted">
                    Categories
                  </p>
                  <div className="mt-2 space-y-1">
                    {topCategories.map((cat) => (
                      <Link
                        key={cat.id}
                        to={`/category/${cat.slug}`}
                        className="block rounded-lg px-3 py-2 text-sm text-aura-muted hover:bg-aura-cream hover:text-aura-burgundy"
                      >
                        {cat.name}
                      </Link>
                    ))}
                  </div>
                </div>
              ) : null}
            </nav>
          </div>
        </div>
      ) : null}

      {/* Slide-over Cart Drawer */}
      {cartDrawerOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-aura-burgundy-deep/55"
            onClick={() => setCartDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside
            aria-label="Shopping bag"
            className="relative z-10 flex h-full w-full max-w-md flex-col bg-aura-warm-white shadow-drawer"
          >
            <div className="flex items-center justify-between border-b border-aura-border px-6 py-4">
              <h2 className="font-serif text-xl font-semibold text-aura-charcoal">
                Your Bag ({cartCount})
              </h2>
              <button
                type="button"
                onClick={() => setCartDrawerOpen(false)}
                aria-label="Close shopping bag"
                className="flex h-10 w-10 items-center justify-center rounded-full text-aura-charcoal hover:bg-aura-cream"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4">
              {cartItems.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <ShoppingBag className="h-10 w-10 text-aura-taupe" aria-hidden="true" />
                  <p className="mt-3 font-serif text-lg font-semibold text-aura-charcoal">
                    Your bag is empty
                  </p>
                  <p className="mt-1 text-sm text-aura-muted">
                    Explore handcrafted vases and home accents to begin styling your space.
                  </p>
                  <Button
                    className="mt-5"
                    onClick={() => {
                      setCartDrawerOpen(false);
                      navigate('/shop');
                    }}
                  >
                    Browse Collection
                  </Button>
                </div>
              ) : (
                <ul className="divide-y divide-aura-border">
                  {cartItems.map((item) => (
                    <li
                      key={`${item.product_id}-${item.variant_id || 'base'}`}
                      className="flex gap-4 py-4"
                    >
                      <StorageImage
                        path={item.image_path}
                        alt={item.product_name}
                        className="h-20 w-16 shrink-0 rounded-lg object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/product/${item.product_slug}`}
                          onClick={() => setCartDrawerOpen(false)}
                          className="line-clamp-1 text-sm font-medium text-aura-charcoal hover:text-aura-burgundy"
                        >
                          {item.product_name}
                        </Link>
                        {item.variant_title ? (
                          <p className="mt-0.5 text-xs text-aura-muted">{item.variant_title}</p>
                        ) : null}
                        <p className="mt-1 text-sm font-semibold text-aura-charcoal tabular-nums">
                          {formatPaiseToINR(item.selling_price_paise)}
                        </p>
                        <div className="mt-2 flex items-center justify-between">
                          <div className="inline-flex items-center rounded-full border border-aura-border bg-aura-cream">
                            <button
                              type="button"
                              aria-label={`Decrease quantity of ${item.product_name}`}
                              disabled={item.quantity <= 1}
                              onClick={() =>
                                updateCartQuantity(
                                  item.product_id,
                                  item.variant_id,
                                  item.quantity - 1
                                )
                              }
                              className="flex h-8 w-8 items-center justify-center text-aura-charcoal disabled:opacity-40"
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <span className="px-2 text-xs font-semibold tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase quantity of ${item.product_name}`}
                              onClick={() =>
                                updateCartQuantity(
                                  item.product_id,
                                  item.variant_id,
                                  item.quantity + 1
                                )
                              }
                              className="flex h-8 w-8 items-center justify-center text-aura-charcoal"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          <button
                            type="button"
                            aria-label={`Remove ${item.product_name}`}
                            onClick={() => removeFromCart(item.product_id, item.variant_id)}
                            className="flex h-8 w-8 items-center justify-center rounded-full text-aura-muted hover:bg-aura-cream hover:text-aura-error"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {cartItems.length > 0 ? (
              <div className="border-t border-aura-border bg-aura-cream/60 p-6">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-aura-muted">Subtotal</span>
                  <span className="text-base font-semibold text-aura-charcoal tabular-nums">
                    {formatPaiseToINR(cartSubtotalPaise)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-aura-muted">
                  Taxes, coupons, and shipping are calculated at checkout.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setCartDrawerOpen(false);
                      navigate('/cart');
                    }}
                  >
                    View Bag
                  </Button>
                  <Button
                    onClick={() => {
                      setCartDrawerOpen(false);
                      navigate('/checkout');
                    }}
                  >
                    Checkout
                  </Button>
                </div>
              </div>
            ) : null}
          </aside>
        </div>
      ) : null}

      {/* Main Content */}
      <main id="storefront-main" className="flex-1">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="bg-aura-burgundy-deep text-aura-warm-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-10">
          <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="flex items-center gap-3">
                <img
                  src="/aura-logo.png"
                  alt={storeName}
                  className="h-11 w-11 rounded-lg bg-aura-warm-white object-contain p-1"
                />
                <div>
                  <p className="font-serif text-xl font-semibold tracking-wider">{storeName}</p>
                  <p className="text-xs text-aura-blush">{tagline}</p>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-aura-blush/90">
                {store?.business_description ||
                  'Curated home décor and ceramic decorative accents designed for calm, lived-in spaces.'}
              </p>
              <p className="mt-3 text-xs text-aura-sand">
                {store?.business_city || 'Udupi'}, {store?.business_state || 'Karnataka'},{' '}
                {store?.business_country || 'India'}
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-aura-sand">
                Shop
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-aura-blush">
                <li>
                  <Link to="/shop" className="hover:text-white hover:underline">
                    All Products
                  </Link>
                </li>
                <li>
                  <Link to="/collections" className="hover:text-white hover:underline">
                    Collections
                  </Link>
                </li>
                <li>
                  <Link to="/inspiration" className="hover:text-white hover:underline">
                    Lifestyle Inspiration
                  </Link>
                </li>
                <li>
                  <Link to="/wishlist" className="hover:text-white hover:underline">
                    Saved Wishlist
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-aura-sand">
                Customer Care
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-aura-blush">
                <li>
                  <Link to="/track-order" className="hover:text-white hover:underline">
                    Track Order
                  </Link>
                </li>
                <li>
                  <Link to="/policies/shipping" className="hover:text-white hover:underline">
                    Shipping Policy
                  </Link>
                </li>
                <li>
                  <Link to="/policies/returns" className="hover:text-white hover:underline">
                    Returns & Refunds
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="hover:text-white hover:underline">
                    Contact Support
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-aura-sand">
                Legal & Support
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-aura-blush">
                <li>
                  <Link to="/policies/privacy" className="hover:text-white hover:underline">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link to="/policies/terms" className="hover:text-white hover:underline">
                    Terms of Service
                  </Link>
                </li>
                {store?.support_email ? (
                  <li className="text-xs text-aura-sand">Email: {store.support_email}</li>
                ) : null}
                {store?.support_phone ? (
                  <li className="text-xs text-aura-sand">Phone: {store.support_phone}</li>
                ) : null}
                {store?.support_hours ? (
                  <li className="text-xs text-aura-sand">Hours: {store.support_hours}</li>
                ) : null}
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-6 text-xs text-aura-blush/80 sm:flex-row sm:items-center">
            <p>
              © {new Date().getFullYear()} {storeName}. All rights reserved.
            </p>
            <div className="flex items-center gap-4">
              {isAuthorizedAdmin ? (
                <Link to="/admin" className="text-aura-sand hover:text-white hover:underline">
                  Admin Studio
                </Link>
              ) : (
                <Link to="/admin/login" className="text-aura-blush/70 hover:text-white hover:underline">
                  Admin Sign In
                </Link>
              )}
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
