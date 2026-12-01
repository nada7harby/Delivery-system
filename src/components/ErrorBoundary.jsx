import { Component } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faExclamationTriangle, faSyncAlt, faHome } from "@/utils/icons";

/**
 * Branded "something broke" screen. Shared by the class boundary below and by
 * the router's errorElement, which receives route render errors and failed
 * page-chunk loads.
 */
export const ErrorFallback = ({ error, onRetry }) => (
  <div
    role="alert"
    className="min-h-screen flex flex-col items-center justify-center gap-5 px-6 text-center bg-[#f8f8f8] dark:bg-[#0f0505]"
  >
    <span className="text-5xl text-primary/40" aria-hidden="true">
      <FontAwesomeIcon icon={faExclamationTriangle} />
    </span>

    <div>
      <h1 className="font-display text-2xl font-black text-[#1a0a0a] dark:text-[#f8f8f8]">
        Something went wrong
      </h1>
      <p className="mt-2 max-w-md text-sm text-[#6b4040] dark:text-[#c9a97a]">
        This screen failed to load. Trying again usually fixes it — if it
        keeps happening, head back home.
      </p>
    </div>

    {import.meta.env.DEV && error && (
      <pre className="max-w-xl overflow-x-auto rounded-xl bg-white dark:bg-[#1a0a0a] p-4 text-left text-xs text-red-600 dark:text-red-400 border border-[#E5D0AC] dark:border-[#3d1a1a]">
        {String(error?.message || error)}
      </pre>
    )}

    <div className="flex flex-wrap items-center justify-center gap-3">
      <button
        type="button"
        onClick={onRetry}
        className="btn-primary text-sm px-5 py-2.5"
      >
        <FontAwesomeIcon icon={faSyncAlt} className="mr-2" />
        Try again
      </button>
      <a href="/" className="btn-outline text-sm px-5 py-2.5">
        <FontAwesomeIcon icon={faHome} className="mr-2" />
        Go home
      </a>
    </div>
  </div>
);

/**
 * Catches render errors anywhere below it so a single broken component shows a
 * branded recovery screen instead of a blank white page.
 *
 * Must stay a class component — there is no hook equivalent for
 * componentDidCatch.
 */
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Detail is developer-facing only; production users get the message below.
    if (import.meta.env.DEV) {
      console.error("Unhandled render error:", error, info?.componentStack);
    }
  }

  handleRetry = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return <ErrorFallback error={error} onRetry={this.handleRetry} />;
  }
}

export default ErrorBoundary;
