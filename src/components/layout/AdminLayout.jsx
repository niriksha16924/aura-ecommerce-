import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Boxes,
  CreditCard,
  FileSpreadsheet,
  FolderTree,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ReceiptIndianRupee,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import { formatDateTime } from '../../lib/formatters';

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, permission: 'dashboard.read', end: true },
    ],
  },
  {
    label: 'Catalogue & Stock',
    items: [
      { to: '/admin/products', label: 'Products & Variants', icon: Package, permission: 'products.read' },
      { to: '/admin/categories', label: 'Categories', icon: FolderTree, permission: 'categories.read' },
      { to: '/admin/inventory', label: 'Inventory & Ledger', icon: Boxes, permission: 'inventory.read' },
      { to: '/admin/suppliers', label: 'Suppliers', icon: Truck, permission: 'suppliers.read' },
    ],
  },
  {
    label: 'Commerce & Tax',
    items: [
      { to: '/admin/orders', label: 'Orders', icon: ShoppingBag, permission: 'orders.read' },
      { to: '/admin/payments', label: 'Payments & Refunds', icon: CreditCard, permission: 'payments.read' },
      { to: '/admin/returns', label: 'Returns & Cancellations', icon: RotateCcw, permission: 'returns.read' },
      { to: '/admin/reports', label: 'Reports & Analytics', icon: BarChart3, permission: 'reports.read' },
      { to: '/admin/customers', label: 'Customers', icon: Users, permission: 'customers.read' },
      { to: '/admin/coupons', label: 'Coupons', icon: Tag, permission: 'coupons.read' },
      { to: '/admin/tax', label: 'GST & Tax Config', icon: ReceiptIndianRupee, permission: 'tax.read' },
    ],
  },
  {
    label: 'Store & Governance',
    items: [
      { to: '/admin/banners', label: 'Homepage Banners', icon: ImageIcon, permission: 'banners.read' },
      { to: '/admin/roles', label: 'Staff & Permissions', icon: ShieldCheck, permission: 'roles.read' },
      { to: '/admin/settings', label: 'Store & Shipping', icon: Settings, permission: 'settings.read' },
      { to: '/admin/logs', label: 'Activity Logs', icon: FileSpreadsheet, permission: 'logs.read' },
    ],
  },
];

const ROUTE_TITLES = {
  '/admin': 'Dashboard',
  '/admin/products': 'Products & Variants',
  '/admin/categories': 'Categories',
  '/admin/inventory': 'Inventory & Stock Ledger',
  '/admin/suppliers': 'Suppliers Directory',
  '/admin/orders': 'Orders',
  '/admin/payments': 'Payments & Refunds',
  '/admin/returns': 'Returns & Cancellations',
  '/admin/reports': 'Reports & Analytics',
  '/admin/customers': 'Customers',
  '/admin/coupons': 'Coupons & Promotions',
  '/admin/tax': 'GST & Tax Configuration',
  '/admin/banners': 'Homepage Banners',
  '/admin/roles': 'Staff & Role Permissions',
  '/admin/settings': 'Store & Shipping Settings',
  '/admin/logs': 'Audit Activity Logs',
};

function SidebarContent({ storeMeta, hasPermission, profile, roles, signOut, onCloseDrawer }) {
  return (
    <div className="flex h-full flex-col bg-aura-burgundy-deep text-white">
      <div className="border-b border-white/10 px-5 py-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <img
              src="/aura-logo.png"
              alt="AURA"
              className="h-10 w-10 rounded-lg bg-aura-warm-white object-contain p-1"
            />
            <div>
              <p className="font-serif text-lg font-semibold tracking-wide text-white">
                {storeMeta.store_name}
              </p>
              <p className="text-[11px] text-aura-blush/90">{storeMeta.tagline}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseDrawer}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-aura-blush hover:bg-white/10 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <nav aria-label="Admin navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => hasPermission(item.permission));
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.label}>
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-aura-sand/80">
                {group.label}
              </p>
              <ul className="space-y-1">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.end}
                        className={({ isActive }) =>
                          `flex min-h-[42px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                            isActive
                              ? 'bg-aura-burgundy text-white shadow-sm ring-1 ring-aura-gold/40'
                              : 'text-aura-blush hover:bg-white/10 hover:text-white'
                          }`
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{item.label}</span>
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="mb-3 rounded-lg bg-white/5 px-3 py-2.5">
          <p className="truncate text-xs font-semibold text-white">
            {profile?.full_name || profile?.email}
          </p>
          <p className="truncate text-[11px] text-aura-blush/80">
            {roles.map((r) => r.name).join(', ') || 'Administrator'}
          </p>
        </div>
        <button
          type="button"
          onClick={signOut}
          className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-aura-blush hover:bg-white/10 hover:text-white"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Sign out</span>
        </button>
        <NavLink
          to="/"
          className="mt-2 flex min-h-[36px] w-full items-center justify-center rounded-lg bg-white/5 px-3 py-1.5 text-xs font-medium text-aura-sand hover:bg-white/10 hover:text-white"
        >
          View Customer Storefront
        </NavLink>
      </div>
    </div>
  );
}

export function AdminLayout() {
  const { profile, roles, hasPermission, signOut } = useAuth();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [storeMeta, setStoreMeta] = useState({ store_name: 'AURA', tagline: 'Own the room quietly.' });

  useEffect(() => {
    setDrawerOpen(false);
    setNotifOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!supabase) return;
    supabase
      .from('store_settings')
      .select('store_name, tagline')
      .eq('singleton_key', 'default')
      .maybeSingle()
      .then(({ data }) => {
        if (data) setStoreMeta(data);
      });

    supabase
      .from('admin_notifications')
      .select('id, event_type, title, message, is_read, created_at')
      .order('created_at', { ascending: false })
      .limit(10)
      .then(({ data }) => {
        if (data) setNotifications(data);
      });
  }, []);

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const pageTitle = ROUTE_TITLES[location.pathname] || 'AURA Admin';

  const markNotificationRead = async (id) => {
    if (!supabase) return;
    const { error } = await supabase
      .from('admin_notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('id', id);
    if (!error) {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    }
  };

  return (
    <div className="flex min-h-screen bg-aura-cream text-aura-charcoal">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-aura-burgundy focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent
            storeMeta={storeMeta}
            hasPermission={hasPermission}
            profile={profile}
            roles={roles}
            signOut={signOut}
            onCloseDrawer={() => setDrawerOpen(false)}
          />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-aura-burgundy-deep/60"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[85vw]">
            <SidebarContent
              storeMeta={storeMeta}
              hasPermission={hasPermission}
              profile={profile}
              roles={roles}
              signOut={signOut}
              onCloseDrawer={() => setDrawerOpen(false)}
            />
          </div>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-aura-border bg-aura-warm-white/95 backdrop-blur-sm">
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open navigation menu"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-aura-border bg-aura-warm-white text-aura-charcoal hover:bg-aura-cream lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-aura-muted">
                  AURA Operations Studio
                </p>
                <h1 className="font-serif text-xl font-semibold text-aura-charcoal">{pageTitle}</h1>
              </div>
            </div>

            <div className="relative flex items-center gap-3">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label={`Admin notifications (${unreadCount} unread)`}
                className="relative flex h-10 w-10 items-center justify-center rounded-full border border-aura-border bg-aura-warm-white text-aura-charcoal hover:bg-aura-cream"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 ? (
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-aura-burgundy px-1 text-[10px] font-bold text-white tabular-nums">
                    {unreadCount}
                  </span>
                ) : null}
              </button>

              {notifOpen ? (
                <div className="absolute right-0 top-12 z-40 w-80 rounded-xl border border-aura-border bg-aura-warm-white p-3 shadow-drawer">
                  <div className="mb-2 flex items-center justify-between border-b border-aura-border pb-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-aura-muted">
                      Admin Notifications
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-aura-burgundy hover:underline"
                    >
                      Close
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="py-6 text-center text-xs text-aura-muted">
                      No admin notifications recorded yet.
                    </p>
                  ) : (
                    <ul className="max-h-72 space-y-2 overflow-y-auto">
                      {notifications.map((n) => (
                        <li
                          key={n.id}
                          className={`rounded-lg border p-2.5 text-xs ${
                            n.is_read
                              ? 'border-aura-border/60 bg-aura-cream/40 text-aura-muted'
                              : 'border-aura-sand bg-aura-warm-white text-aura-charcoal'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold">{n.title}</p>
                            {!n.is_read ? (
                              <button
                                type="button"
                                onClick={() => markNotificationRead(n.id)}
                                className="shrink-0 text-[11px] font-semibold text-aura-burgundy hover:underline"
                              >
                                Mark read
                              </button>
                            ) : null}
                          </div>
                          <p className="mt-1">{n.message}</p>
                          <p className="mt-1 text-[10px] text-aura-taupe">
                            {formatDateTime(n.created_at)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main id="main-content" className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
