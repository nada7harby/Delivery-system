import { Link, useLocation, useNavigate } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faMotorcycle, faHome, faArrowLeft } from "@/utils/icons";
import { useAuthStore } from "@/store";
import { ROLES } from "@/constants";
import { getBackTarget, getFallbackPath } from "@/routes/routeTable";

/**
 * Shared "we couldn't find that" screen.
 *
 * Both actions stay inside the app and respect the viewer's role:
 * - the primary link goes to the role's home (or /login when signed out);
 * - "Go back" returns to the last valid in-app page this role may open, and
 *   falls back to that same home when there is none (e.g. after a refresh or
 *   arriving from another site). window.history.back() could leave the app or
 *   land on another role's page, such as the customer storefront.
 */
const NotFoundPage = ({
  code = 404,
  title = "We can't find that page",
  message = "The link may be broken, or the page may have moved.",
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, user } = useAuthStore();
  const role = isAuthenticated ? user?.role : null;
  const home = getFallbackPath(role);
  const homeLabel = !role
    ? "Sign in"
    : role === ROLES.CUSTOMER
    ? "Back to restaurants"
    : "Back to my dashboard";

  const handleBack = () =>
    navigate(
      getBackTarget(
        role,
        `${location.pathname}${location.search}${location.hash}`,
      ),
      { replace: true },
    );

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-6 px-6 text-center bg-[#f8f8f8] dark:bg-[#0f0505]">
      <span className="text-7xl text-primary/25" aria-hidden="true">
        <FontAwesomeIcon icon={faMotorcycle} />
      </span>

      <div>
        <p className="font-display text-5xl font-black text-gradient tabular-nums">
          {code}
        </p>
        <h1 className="mt-2 font-display text-2xl font-bold text-[#1a0a0a] dark:text-[#f8f8f8]">
          {title}
        </h1>
        <p className="mt-2 max-w-md text-sm text-[#6b4040] dark:text-[#c9a97a]">
          {message}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link to={home} className="btn-primary text-sm px-5 py-2.5">
          <FontAwesomeIcon icon={faHome} className="mr-2" />
          {homeLabel}
        </Link>
        <button
          type="button"
          onClick={handleBack}
          className="btn-outline text-sm px-5 py-2.5"
        >
          <FontAwesomeIcon icon={faArrowLeft} className="mr-2" />
          Go back
        </button>
      </div>
    </main>
  );
};

export const ForbiddenPage = () => (
  <NotFoundPage
    code={403}
    title="You don't have access to that"
    message="This area belongs to a different account type. Sign in with the right account, or head back to your own dashboard."
  />
);

export default NotFoundPage;
