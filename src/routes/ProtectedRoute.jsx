import { Navigate } from "react-router-dom";
import { useAuthStore } from "@/store";
import { getRoleHome, ROLE_HOME } from "@/constants";

// Guard that redirects to /login if not authenticated
const ProtectedRoute = ({ children, allowedRoles = [] }) => {
  const { isAuthenticated, user } = useAuthStore();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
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

  return children;
};

export default ProtectedRoute;
