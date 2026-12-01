import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuthStore } from "@/store";
import { getSafeRedirect } from "./routeTable";

/**
 * Layout route for sign-in and registration. A signed-in user is sent on to
 * the page they originally asked for when it is valid for their role, and to
 * their dashboard otherwise.
 *
 * Reads auth from the store on every render; the previous inline check
 * captured `isAuthenticated` from the router component's closure.
 */
const GuestRoute = () => {
  const { isAuthenticated, user } = useAuthStore();
  const location = useLocation();

  if (isAuthenticated) {
    return (
      <Navigate
        to={getSafeRedirect(location.state?.from, user?.role)}
        replace
      />
    );
  }

  return <Outlet />;
};

export default GuestRoute;
