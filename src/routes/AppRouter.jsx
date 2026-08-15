import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useEffect, lazy, Suspense } from "react";

import { useAuthStore, useAppStore, useTrackingStore } from "@/store";
import ProtectedRoute from "./ProtectedRoute";
import { ToastContainer, ErrorBoundary, PageLoader } from "@/components";
import { socket } from "@/services";
import { getRoleHome } from "@/constants";
import NotFoundPage from "@/pages/NotFoundPage";

// Every route-level page is lazy so a customer never downloads the admin and
// driver bundles up front. Shared components stay eagerly imported.

// Auth
const LoginPage = lazy(() => import("@/pages/LoginPage"));
const RegisterPage = lazy(() => import("@/pages/RegisterPage"));

// Customer
const RestaurantsPage = lazy(() => import("@/pages/customer/RestaurantsPage"));
const RestaurantDetailsPage = lazy(() =>
  import("@/pages/customer/RestaurantDetailsPage"),
);
const MenuPage = lazy(() => import("@/pages/customer/MenuPage"));
const CartPage = lazy(() => import("@/pages/customer/CartPage"));
const CheckoutPage = lazy(() => import("@/pages/customer/CheckoutPage"));
const OrderTrackingPage = lazy(() =>
  import("@/pages/customer/OrderTrackingPage"),
);
const CustomerOrdersPage = lazy(() =>
  import("@/pages/customer/CustomerOrdersPage"),
);
const WishlistPage = lazy(() => import("@/pages/customer/WishlistPage"));
const ProfilePage = lazy(() => import("@/pages/customer/ProfilePage"));

// Driver
const DriverDashboard = lazy(() => import("@/pages/driver/DriverDashboard"));
const DriverOrdersPage = lazy(() => import("@/pages/driver/DriverOrdersPage"));
const DriverOrderDetailPage = lazy(() =>
  import("@/pages/driver/DriverOrderDetailPage"),
);
const DriverEarningsPage = lazy(() =>
  import("@/pages/driver/DriverEarningsPage"),
);

// Vendor (restaurant owner)
const VendorDashboard = lazy(() => import("@/pages/vendor/VendorDashboard"));
const VendorOrdersPage = lazy(() => import("@/pages/vendor/VendorOrdersPage"));
const VendorOrderDetailPage = lazy(() =>
  import("@/pages/vendor/VendorOrderDetailPage"),
);
const VendorMenuPage = lazy(() => import("@/pages/vendor/VendorMenuPage"));
const VendorMenuFormPage = lazy(() =>
  import("@/pages/vendor/VendorMenuFormPage"),
);
const VendorProfilePage = lazy(() => import("@/pages/vendor/VendorProfilePage"));
const VendorAnalyticsPage = lazy(() =>
  import("@/pages/vendor/VendorAnalyticsPage"),
);

// Admin
const AdminDashboard = lazy(() => import("@/pages/admin/AdminDashboard"));
const AdminOrdersPage = lazy(() => import("@/pages/admin/AdminOrdersPage"));
const AdminOrderDetailPage = lazy(() =>
  import("@/pages/admin/AdminOrderDetailPage"),
);
const AdminDriversPage = lazy(() => import("@/pages/admin/AdminDriversPage"));
const AdminCustomersPage = lazy(() =>
  import("@/pages/admin/AdminCustomersPage"),
);
const AdminLiveTrackingPage = lazy(() =>
  import("@/pages/admin/AdminLiveTrackingPage"),
);
const AdminHeatmapPage = lazy(() => import("@/pages/admin/AdminHeatmapPage"));
const AdminRestaurantsPage = lazy(() =>
  import("@/pages/admin/AdminRestaurantsPage"),
);
const AdminRestaurantFormPage = lazy(() =>
  import("@/pages/admin/AdminRestaurantFormPage"),
);
const AdminRestaurantMenuPage = lazy(() =>
  import("@/pages/admin/AdminRestaurantMenuPage"),
);

const AppRouter = () => {
  const { isAuthenticated, user } = useAuthStore();
  const { isDarkMode, initDarkMode, addToast } = useAppStore();
  const {
    bindRealtimeListeners,
    unbindRealtimeListeners,
    startDelayMonitoring,
    stopDelayMonitoring,
  } = useTrackingStore();

  useEffect(() => {
    initDarkMode(isDarkMode);
  }, [initDarkMode, isDarkMode]);

  useEffect(() => {
    socket.connect();
    bindRealtimeListeners();
    startDelayMonitoring();

    return () => {
      stopDelayMonitoring();
      unbindRealtimeListeners();
      socket.disconnect();
    };
  }, [
    bindRealtimeListeners,
    startDelayMonitoring,
    stopDelayMonitoring,
    unbindRealtimeListeners,
  ]);

  useEffect(() => {
    const onOrderDelayed = (payload) => {
      if (user?.role !== "admin") return;
      addToast({
        type: "warning",
        title: `Delayed order ${payload.orderId}`,
        message: "Attention required in live tracking center.",
      });
    };

    const onOrderCancelled = (payload) => {
      if (user?.role === "admin") {
        addToast({
          type: "info",
          title: `Order cancelled ${payload.orderId}`,
          message:
            payload.cancelReason || "Cancellation detected in operations.",
        });
      }
    };

    const onHeatmapUpdated = () => {
      if (user?.role !== "admin") return;
      addToast({
        type: "info",
        title: "Heatmap refreshed",
        message: "Demand visualization has new activity.",
        duration: 2200,
      });
    };

    socket.on("order-delayed", onOrderDelayed);
    socket.on("order-cancelled", onOrderCancelled);
    socket.on("heatmap-updated", onHeatmapUpdated);
    return () => {
      socket.off("order-delayed", onOrderDelayed);
      socket.off("order-cancelled", onOrderCancelled);
      socket.off("heatmap-updated", onHeatmapUpdated);
    };
  }, [addToast, user?.role]);

  return (
    <BrowserRouter>
      <ToastContainer />
      <ErrorBoundary>
        <Suspense fallback={<PageLoader />}>
      <Routes>
        {/* Auth routes */}
        <Route
          path="/login"
          element={
            isAuthenticated ? (
              <Navigate to={getRoleHome(user?.role)} replace />
            ) : (
              <LoginPage />
            )
          }
        />
        <Route
          path="/register"
          element={
            isAuthenticated ? (
              <Navigate to={getRoleHome(user?.role)} replace />
            ) : (
              <RegisterPage />
            )
          }
        />

        {/* Customer routes */}
        <Route
          path="/"
          element={
            <ProtectedRoute allowedRoles={["customer"]}>
              <RestaurantsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/restaurant/:id"
          element={
            <ProtectedRoute allowedRoles={["customer"]}>
              <RestaurantDetailsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/menu"
          element={
            <ProtectedRoute allowedRoles={["customer"]}>
              <MenuPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/cart"
          element={
            <ProtectedRoute allowedRoles={["customer"]}>
              <CartPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/checkout"
          element={
            <ProtectedRoute allowedRoles={["customer"]}>
              <CheckoutPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/order/:id"
          element={
            <ProtectedRoute allowedRoles={["customer"]}>
              <OrderTrackingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/orders"
          element={
            <ProtectedRoute allowedRoles={["customer"]}>
              <CustomerOrdersPage />
            </ProtectedRoute>
          }
        />

        {/* Driver routes */}
        <Route
          path="/driver"
          element={
            <ProtectedRoute allowedRoles={["driver"]}>
              <DriverDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/driver/orders"
          element={
            <ProtectedRoute allowedRoles={["driver"]}>
              <DriverOrdersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/driver/order/:id"
          element={
            <ProtectedRoute allowedRoles={["driver"]}>
              <DriverOrderDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/driver/earnings"
          element={
            <ProtectedRoute allowedRoles={["driver"]}>
              <DriverEarningsPage />
            </ProtectedRoute>
          }
        />

        {/* Vendor (restaurant) routes */}
        <Route
          path="/vendor"
          element={
            <ProtectedRoute allowedRoles={["vendor"]}>
              <VendorDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/vendor/orders"
          element={
            <ProtectedRoute allowedRoles={["vendor"]}>
              <VendorOrdersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/vendor/order/:id"
          element={
            <ProtectedRoute allowedRoles={["vendor"]}>
              <VendorOrderDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/vendor/menu"
          element={
            <ProtectedRoute allowedRoles={["vendor"]}>
              <VendorMenuPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/vendor/menu/create"
          element={
            <ProtectedRoute allowedRoles={["vendor"]}>
              <VendorMenuFormPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/vendor/menu/:id/edit"
          element={
            <ProtectedRoute allowedRoles={["vendor"]}>
              <VendorMenuFormPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/vendor/analytics"
          element={
            <ProtectedRoute allowedRoles={["vendor"]}>
              <VendorAnalyticsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/vendor/profile"
          element={
            <ProtectedRoute allowedRoles={["vendor"]}>
              <VendorProfilePage />
            </ProtectedRoute>
          }
        />

        {/* Admin routes */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/orders"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminOrdersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/order/:id"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminOrderDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/drivers"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminDriversPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/customers"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminCustomersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/restaurants"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminRestaurantsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/restaurants/create"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminRestaurantFormPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/restaurants/:id/edit"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminRestaurantFormPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/restaurants/:id/menu"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminRestaurantMenuPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/live-tracking"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminLiveTrackingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/heatmap"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminHeatmapPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/wishlist"
          element={
            <ProtectedRoute allowedRoles={["customer"]}>
              <WishlistPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute allowedRoles={["customer"]}>
              <ProfilePage />
            </ProtectedRoute>
          }
        />

        {/* Catch all */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
        </Suspense>
      </ErrorBoundary>
    </BrowserRouter>
  );
};

export default AppRouter;
