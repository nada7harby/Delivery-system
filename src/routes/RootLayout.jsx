import { useEffect } from "react";
import { Outlet, useLocation, useMatches } from "react-router-dom";
import { useRoutePending } from "@/hooks";
import { rememberInAppLocation } from "./routeTable";

/**
 * Root of the route tree.
 *
 * - Shows a thin progress bar while the next page is loading. Layouts read the
 *   same pending state to dim their content area; nothing is delayed
 *   artificially, and the bar disappears when the navigation commits or fails.
 * - Records the last valid (non-404) location for the 404 page's "Go back".
 */
const RootLayout = () => {
  const location = useLocation();
  const matches = useMatches();
  const isPending = useRoutePending();
  const isNotFound = matches.some((match) => match.handle?.notFound);
  const path = `${location.pathname}${location.search}${location.hash}`;

  useEffect(() => {
    if (!isNotFound) rememberInAppLocation(path);
  }, [path, isNotFound]);

  return (
    <>
      {/* Always mounted so screen readers pick up the status change. */}
      <div role="status" aria-live="polite" className="sr-only">
        {isPending ? "Loading page…" : ""}
      </div>
      {isPending && (
        <div
          aria-hidden="true"
          className="route-progress pointer-events-none fixed inset-x-0 top-0 z-[60] h-1 overflow-hidden bg-primary/15"
        >
          <div className="route-progress-bar h-full w-2/5 rounded-full bg-primary" />
        </div>
      )}
      <Outlet />
    </>
  );
};

export default RootLayout;
