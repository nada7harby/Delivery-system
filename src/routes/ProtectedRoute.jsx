import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuthStore } from "@/store";
import { getRoleHome, ROLE_HOME } from "@/constants";

/**
 * Guard for role-restricted routes. Used as a layout route, so it renders the
 * matched child through <Outlet />; `children` still works for one-off use.
 *
 * - Signed out → /login, remembering where they were headed so login can
 *   return them there (validated by getSafeRedirect before use).
 * - Signed in with another role → that role's home (existing behaviour).
 */
const ProtectedRoute = ({ children, allowedRoles = [] }) => {
  const { isAuthenticated, user } = useAuthStore();
  const location = useLocation();

  if (!isAuthenticated) {
    const from = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to="/login" replace state={{ from }} />;
  }

  // A persisted session carrying a role this build no longer knows about
  // (e.g. after a data-model change) is sent back to sign in rather than
  // being dropped into an arbitrary dashboard.
  if (user?.role && !ROLE_HOME[user.role]) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user?.role)) {
    return <Navigate to={getRoleHome(user?.role)} replace />;
  }

  return children ?? <Outlet />;
};

export default ProtectedRoute;
