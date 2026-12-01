import {
  createBrowserRouter,
  RouterProvider,
  useRouteError,
} from "react-router-dom";
import { useEffect } from "react";

import { useAuthStore, useAppStore, useTrackingStore } from "@/store";
import { ToastContainer, PageLoader } from "@/components";
import { ErrorFallback } from "@/components/ErrorBoundary";
import { socket } from "@/services";
import { ROLES } from "@/constants";
import NotFoundPage from "@/pages/NotFoundPage";
import ProtectedRoute from "./ProtectedRoute";
import GuestRoute from "./GuestRoute";
import RootLayout from "./RootLayout";
import { ROUTE_TABLE } from "./routeTable";

// Each page is loaded through the route's `lazy`, so a customer never
// downloads the admin, vendor and driver bundles up front. Unlike React.lazy
// inside <Suspense>, route-level lazy loading is tracked by the router, which
// exposes it as navigation.state === "loading" (see useRoutePending).
const toRoute = ({ path, load }) => ({
  path,
  lazy: async () => {
    const { default: Component } = await load();
    return { Component };
  },
});

// One pathless guard per role: the guard renders the matched page via
// <Outlet />, so access rules live in one place instead of on every route.
const guardedGroup = (role) => ({
  element: <ProtectedRoute allowedRoles={[role]} />,
  children: ROUTE_TABLE.filter((r) => r.roles?.includes(role)).map(toRoute),
});

// Render errors and failed page-chunk loads land here. Retrying reloads the
// page, which also picks up fresh chunk names after a redeploy.
const RouteErrorPage = () => {
  const error = useRouteError();
  return (
    <ErrorFallback error={error} onRetry={() => window.location.reload()} />
  );
};

const router = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <RouteErrorPage />,
    hydrateFallbackElement: <PageLoader />,
    children: [
      {
        element: <GuestRoute />,
        children: ROUTE_TABLE.filter((r) => r.guest).map(toRoute),
      },
      guardedGroup(ROLES.CUSTOMER),
      guardedGroup(ROLES.DRIVER),
      guardedGroup(ROLES.VENDOR),
      guardedGroup(ROLES.ADMIN),
      // Unknown URLs render the app's own 404 page (the host rewrites every
      // non-asset path to index.html — see vercel.json).
      { path: "*", element: <NotFoundPage />, handle: { notFound: true } },
    ],
  },
]);

const AppRouter = () => {
  const { user } = useAuthStore();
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
    <>
      <ToastContainer />
      <RouterProvider router={router} />
    </>
  );
};

export default AppRouter;
