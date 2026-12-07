import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { StorefrontProvider } from './context/StorefrontContext';
import { AdminLayout } from './components/layout/AdminLayout';
import { StorefrontLayout } from './components/layout/StorefrontLayout';
import { LoadingState } from './components/ui/StateViews';
import { LoginPage } from './pages/LoginPage';
import { AccessGatePage } from './pages/AccessGatePage';
import { DashboardPage } from './pages/DashboardPage';
import { ProductsPage } from './pages/ProductsPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { InventoryPage } from './pages/InventoryPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { OrdersPage } from './pages/OrdersPage';
import { CustomersPage } from './pages/CustomersPage';
import { CouponsPage } from './pages/CouponsPage';
import { TaxPage } from './pages/TaxPage';
import { BannersPage } from './pages/BannersPage';
import { RolesPage } from './pages/RolesPage';
import { SettingsPage } from './pages/SettingsPage';
import { LogsPage } from './pages/LogsPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { ReturnsPage } from './pages/ReturnsPage';
import { ReportsPage } from './pages/ReportsPage';
import { HomePage } from './pages/storefront/HomePage';
import { ShopPage } from './pages/storefront/ShopPage';
import { ProductDetailPage } from './pages/storefront/ProductDetailPage';
import { CartPage } from './pages/storefront/CartPage';
import { WishlistPage } from './pages/storefront/WishlistPage';
import { CheckoutPage, OrderConfirmationPage } from './pages/storefront/CheckoutPage';
import { OrderTrackingPage } from './pages/storefront/OrderTrackingPage';
import { CustomerAuthPage } from './pages/storefront/CustomerAuthPage';
import { AccountPage } from './pages/storefront/AccountPage';
import { ContactPage, PolicyPage } from './pages/storefront/PolicyAndContactPage';

function RequirePermission({ permission, children }) {
  const { hasPermission } = useAuth();
  if (!hasPermission(permission)) {
    return (
      <div className="rounded-xl border border-aura-border bg-aura-warm-white p-8 text-center">
        <h2 className="font-serif text-xl font-semibold text-aura-charcoal">Module Restricted</h2>
        <p className="mt-2 text-sm text-aura-muted">
          Your assigned admin role does not include <code>{permission}</code>.
        </p>
      </div>
    );
  }
  return children;
}

function AdminLoginRoute() {
  const { session, isAuthorizedAdmin, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-aura-cream p-6">
        <LoadingState message="Verifying AURA session..." />
      </div>
    );
  }
  if (session && isAuthorizedAdmin) {
    return <Navigate to="/admin" replace />;
  }
  if (session && !isAuthorizedAdmin) {
    return <AccessGatePage />;
  }
  return <LoginPage />;
}

function AdminProtectedShell() {
  const { session, isAuthorizedAdmin, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-aura-cream p-6">
        <LoadingState message="Verifying AURA session & permissions..." />
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/admin/login" replace />;
  }

  if (!isAuthorizedAdmin) {
    return <AccessGatePage />;
  }

  return <AdminLayout />;
}

function AppRoutes() {
  return (
    <Routes>
      {/* Customer Storefront */}
      <Route element={<StorefrontLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/shop" element={<ShopPage mode="shop" />} />
        <Route path="/category/:slug" element={<ShopPage mode="category" />} />
        <Route path="/collections" element={<ShopPage mode="collections" />} />
        <Route path="/inspiration" element={<ShopPage mode="inspiration" />} />
        <Route path="/product/:slug" element={<ProductDetailPage />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/wishlist" element={<WishlistPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/order-confirmation/:orderNumber" element={<OrderConfirmationPage />} />
        <Route path="/track-order" element={<OrderTrackingPage />} />
        <Route path="/login" element={<CustomerAuthPage initialMode="login" />} />
        <Route path="/register" element={<CustomerAuthPage initialMode="register" />} />
        <Route path="/account" element={<AccountPage initialTab="profile" />} />
        <Route path="/account/addresses" element={<AccountPage initialTab="addresses" />} />
        <Route path="/account/orders" element={<AccountPage initialTab="orders" />} />
        <Route path="/account/orders/:orderNumber" element={<AccountPage initialTab="orders" />} />
        <Route path="/policies/:type" element={<PolicyPage />} />
        <Route path="/contact" element={<ContactPage />} />
      </Route>

      {/* Admin Operations Studio */}
      <Route path="/admin/login" element={<AdminLoginRoute />} />
      <Route path="/admin" element={<AdminProtectedShell />}>
        <Route
          index
          element={
            <RequirePermission permission="dashboard.read">
              <DashboardPage />
            </RequirePermission>
          }
        />
        <Route
          path="products"
          element={
            <RequirePermission permission="products.read">
              <ProductsPage />
            </RequirePermission>
          }
        />
        <Route
          path="categories"
          element={
            <RequirePermission permission="categories.read">
              <CategoriesPage />
            </RequirePermission>
          }
        />
        <Route
          path="inventory"
          element={
            <RequirePermission permission="inventory.read">
              <InventoryPage />
            </RequirePermission>
          }
        />
        <Route
          path="suppliers"
          element={
            <RequirePermission permission="suppliers.read">
              <SuppliersPage />
            </RequirePermission>
          }
        />
        <Route
          path="orders"
          element={
            <RequirePermission permission="orders.read">
              <OrdersPage />
            </RequirePermission>
          }
        />
        <Route
          path="payments"
          element={
            <RequirePermission permission="payments.read">
              <PaymentsPage />
            </RequirePermission>
          }
        />
        <Route
          path="returns"
          element={
            <RequirePermission permission="returns.read">
              <ReturnsPage />
            </RequirePermission>
          }
        />
        <Route
          path="reports"
          element={
            <RequirePermission permission="reports.read">
              <ReportsPage />
            </RequirePermission>
          }
        />
        <Route
          path="customers"
          element={
            <RequirePermission permission="customers.read">
              <CustomersPage />
            </RequirePermission>
          }
        />
        <Route
          path="coupons"
          element={
            <RequirePermission permission="coupons.read">
              <CouponsPage />
            </RequirePermission>
          }
        />
        <Route
          path="tax"
          element={
            <RequirePermission permission="tax.read">
              <TaxPage />
            </RequirePermission>
          }
        />
        <Route
          path="banners"
          element={
            <RequirePermission permission="banners.read">
              <BannersPage />
            </RequirePermission>
          }
        />
        <Route
          path="roles"
          element={
            <RequirePermission permission="roles.read">
              <RolesPage />
            </RequirePermission>
          }
        />
        <Route
          path="settings"
          element={
            <RequirePermission permission="settings.read">
              <SettingsPage />
            </RequirePermission>
          }
        />
        <Route
          path="logs"
          element={
            <RequirePermission permission="logs.read">
              <LogsPage />
            </RequirePermission>
          }
        />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <StorefrontProvider>
          <AppRoutes />
        </StorefrontProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
