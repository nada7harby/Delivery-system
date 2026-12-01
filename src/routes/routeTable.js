import { matchRoutes } from "react-router-dom";
import { ROLES, getRoleHome } from "@/constants/roles";

/**
 * Single source of truth for every page route: its path, who may open it, and
 * how to load it.
 *
 * AppRouter builds the router from this table, and the redirect helpers below
 * validate "send me back to X" requests against it — so a path can never be
 * allowed in one place and unknown in another.
 *
 * `guest: true` marks routes that only make sense while signed out.
 */
export const ROUTE_TABLE = [
  // Auth
  { path: "/login", guest: true, load: () => import("@/pages/LoginPage") },
  { path: "/register", guest: true, load: () => import("@/pages/RegisterPage") },

  // Customer
  { path: "/", roles: [ROLES.CUSTOMER], load: () => import("@/pages/customer/RestaurantsPage") },
  { path: "/restaurant/:id", roles: [ROLES.CUSTOMER], load: () => import("@/pages/customer/RestaurantDetailsPage") },
  { path: "/menu", roles: [ROLES.CUSTOMER], load: () => import("@/pages/customer/MenuPage") },
  { path: "/cart", roles: [ROLES.CUSTOMER], load: () => import("@/pages/customer/CartPage") },
  { path: "/checkout", roles: [ROLES.CUSTOMER], load: () => import("@/pages/customer/CheckoutPage") },
  { path: "/order/:id", roles: [ROLES.CUSTOMER], load: () => import("@/pages/customer/OrderTrackingPage") },
  { path: "/orders", roles: [ROLES.CUSTOMER], load: () => import("@/pages/customer/CustomerOrdersPage") },
  { path: "/wishlist", roles: [ROLES.CUSTOMER], load: () => import("@/pages/customer/WishlistPage") },
  { path: "/profile", roles: [ROLES.CUSTOMER], load: () => import("@/pages/customer/ProfilePage") },

  // Driver
  { path: "/driver", roles: [ROLES.DRIVER], load: () => import("@/pages/driver/DriverDashboard") },
  { path: "/driver/orders", roles: [ROLES.DRIVER], load: () => import("@/pages/driver/DriverOrdersPage") },
  { path: "/driver/order/:id", roles: [ROLES.DRIVER], load: () => import("@/pages/driver/DriverOrderDetailPage") },
  { path: "/driver/earnings", roles: [ROLES.DRIVER], load: () => import("@/pages/driver/DriverEarningsPage") },
  { path: "/driver/profile", roles: [ROLES.DRIVER], load: () => import("@/pages/driver/DriverProfilePage") },

  // Vendor (restaurant owner)
  { path: "/vendor", roles: [ROLES.VENDOR], load: () => import("@/pages/vendor/VendorDashboard") },
  { path: "/vendor/orders", roles: [ROLES.VENDOR], load: () => import("@/pages/vendor/VendorOrdersPage") },
  { path: "/vendor/order/:id", roles: [ROLES.VENDOR], load: () => import("@/pages/vendor/VendorOrderDetailPage") },
  { path: "/vendor/menu", roles: [ROLES.VENDOR], load: () => import("@/pages/vendor/VendorMenuPage") },
  { path: "/vendor/menu/create", roles: [ROLES.VENDOR], load: () => import("@/pages/vendor/VendorMenuFormPage") },
  { path: "/vendor/menu/:id/edit", roles: [ROLES.VENDOR], load: () => import("@/pages/vendor/VendorMenuFormPage") },
  { path: "/vendor/analytics", roles: [ROLES.VENDOR], load: () => import("@/pages/vendor/VendorAnalyticsPage") },
  { path: "/vendor/profile", roles: [ROLES.VENDOR], load: () => import("@/pages/vendor/VendorProfilePage") },

  // Admin
  { path: "/admin", roles: [ROLES.ADMIN], load: () => import("@/pages/admin/AdminDashboard") },
  { path: "/admin/orders", roles: [ROLES.ADMIN], load: () => import("@/pages/admin/AdminOrdersPage") },
  { path: "/admin/order/:id", roles: [ROLES.ADMIN], load: () => import("@/pages/admin/AdminOrderDetailPage") },
  { path: "/admin/drivers", roles: [ROLES.ADMIN], load: () => import("@/pages/admin/AdminDriversPage") },
  { path: "/admin/customers", roles: [ROLES.ADMIN], load: () => import("@/pages/admin/AdminCustomersPage") },
  { path: "/admin/restaurants", roles: [ROLES.ADMIN], load: () => import("@/pages/admin/AdminRestaurantsPage") },
  { path: "/admin/restaurants/create", roles: [ROLES.ADMIN], load: () => import("@/pages/admin/AdminRestaurantFormPage") },
  { path: "/admin/restaurants/:id/edit", roles: [ROLES.ADMIN], load: () => import("@/pages/admin/AdminRestaurantFormPage") },
  { path: "/admin/restaurants/:id/menu", roles: [ROLES.ADMIN], load: () => import("@/pages/admin/AdminRestaurantMenuPage") },
  { path: "/admin/live-tracking", roles: [ROLES.ADMIN], load: () => import("@/pages/admin/AdminLiveTrackingPage") },
  { path: "/admin/heatmap", roles: [ROLES.ADMIN], load: () => import("@/pages/admin/AdminHeatmapPage") },
];

// Only the matching metadata — never the loaders — is used for validation.
const ACCESS_ROUTES = ROUTE_TABLE.map(({ path, roles, guest }) => ({
  path,
  roles: roles || [],
  guest: Boolean(guest),
}));

// Used only to parse relative paths; never navigated to.
const PARSE_BASE = "http://in-app.invalid";

/**
 * Normalises an in-app path. Returns null for anything that could leave the
 * app: absolute URLs, protocol-relative "//host" and "/\host" tricks,
 * javascript: URLs, or non-strings.
 */
export const toInternalPath = (target) => {
  if (typeof target !== "string") return null;
  if (!target.startsWith("/")) return null;
  if (target.startsWith("//") || target.startsWith("/\\")) return null;

  try {
    const url = new URL(target, PARSE_BASE);
    if (url.origin !== PARSE_BASE) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
};

/**
 * Whether `path` is a known route that `role` may open. Pass a falsy role for
 * a signed-out visitor, who may only open guest routes.
 */
export const isPathAllowedForRole = (path, role) => {
  const internal = toInternalPath(path);
  if (!internal) return false;

  const { pathname } = new URL(internal, PARSE_BASE);
  const matches = matchRoutes(ACCESS_ROUTES, pathname);
  if (!matches?.length) return false;

  const route = matches[matches.length - 1].route;
  if (route.guest) return !role;
  return Boolean(role) && route.roles.includes(role);
};

/** Where a signed-in role, or a signed-out visitor, belongs by default. */
export const getFallbackPath = (role) => (role ? getRoleHome(role) : "/login");

/**
 * Resolves a requested post-login destination. Honoured only when it is an
 * internal route the role may open; anything else falls back to the role's
 * home, so a crafted `from` can neither leave the app nor cross roles.
 */
export const getSafeRedirect = (target, role) =>
  isPathAllowedForRole(target, role)
    ? toInternalPath(target)
    : getFallbackPath(role);

// ── Recent in-app locations ────────────────────────────────────────────────
// Recorded by the root layout on every render of a known route (the catch-all
// 404 is skipped) and read by the 404/403 page's "Go back". Two entries are
// kept because a 403 can render inline on a route that does match, which makes
// it the current entry. Deliberately in memory: after a hard refresh there is
// no trustworthy previous page, so the role-aware fallback applies.
let currentLocation = null;
let previousLocation = null;

export const rememberInAppLocation = (path) => {
  const internal = toInternalPath(path);
  if (!internal || internal === currentLocation) return;
  previousLocation = currentLocation;
  currentLocation = internal;
};

/** Test helper: forget recorded locations. */
export const resetInAppLocations = () => {
  currentLocation = null;
  previousLocation = null;
};

/**
 * Most recent valid page, other than the one being viewed, that `role` may
 * open — or the role's dashboard (or /login when signed out).
 */
export const getBackTarget = (role, currentPath) => {
  const here = toInternalPath(currentPath);
  const candidate =
    currentLocation && currentLocation !== here
      ? currentLocation
      : previousLocation;

  return candidate && candidate !== here && isPathAllowedForRole(candidate, role)
    ? candidate
    : getFallbackPath(role);
};
