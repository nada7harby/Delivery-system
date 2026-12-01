import { useNavigation } from "react-router-dom";

/**
 * True while the router is loading the next route (for example fetching a
 * lazily-loaded page chunk). Driven by the router's own navigation state, so
 * it clears as soon as the navigation commits — or fails into errorElement.
 */
const useRoutePending = () => useNavigation().state === "loading";

export default useRoutePending;
