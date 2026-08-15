import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faMotorcycle, faHome, faArrowLeft } from "@/utils/icons";
import { useAuthStore } from "@/store";
import { getRoleHome } from "@/constants";

/**
 * Shared "we couldn't find that" screen.
 *
 * Sends people back to the home that matches their role rather than always to
 * "/", which for a signed-in driver or admin is a route they cannot open.
 */
const NotFoundPage = ({
  code = 404,
  title = "We can't find that page",
  message = "The link may be broken, or the page may have moved.",
}) => {
  const { isAuthenticated, user } = useAuthStore();
  const home = isAuthenticated ? getRoleHome(user?.role) : "/login";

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
          {isAuthenticated ? "Back to my dashboard" : "Sign in"}
        </Link>
        <button
          type="button"
          onClick={() => window.history.back()}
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
