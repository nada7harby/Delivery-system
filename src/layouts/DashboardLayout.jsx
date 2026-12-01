import { Link, useNavigate, useLocation } from "react-router-dom";
import { logoUrl } from "@/assets/brand";
import { useAuthStore, useAppStore } from "@/store";
import { useRoutePending } from "@/hooks";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChartBar,
  faClipboardList,
  faDollarSign,
  faBuilding,
  faSatellite,
  faFire,
  faMotorcycle,
  faUsers,
  faChevronLeft,
  faChevronRight,
  faSun,
  faMoon,
  faUser,
  faUtensils,
  faChartLine,
  faStore,
} from "@/utils/icons";
import clsx from "clsx";

/**
 * Sidebar contents per dashboard role. Adding a role means adding an entry
 * here — no ternaries scattered through the layout.
 */
const ROLE_NAV = {
  driver: [
    { to: "/driver", label: "Dashboard", icon: faChartBar, exact: true },
    { to: "/driver/orders", label: "My Orders", icon: faClipboardList },
    { to: "/driver/earnings", label: "Earnings", icon: faDollarSign },
    { to: "/driver/profile", label: "Profile", icon: faUser },
  ],
  vendor: [
    { to: "/vendor", label: "Overview", icon: faChartBar, exact: true },
    { to: "/vendor/orders", label: "Orders", icon: faClipboardList },
    { to: "/vendor/menu", label: "Menu", icon: faUtensils },
    { to: "/vendor/analytics", label: "Analytics", icon: faChartLine },
    { to: "/vendor/profile", label: "Restaurant", icon: faStore },
  ],
  admin: [
    { to: "/admin", label: "Dashboard", icon: faChartBar, exact: true },
    { to: "/admin/restaurants", label: "Restaurants", icon: faBuilding },
    { to: "/admin/live-tracking", label: "Live Tracking", icon: faSatellite },
    { to: "/admin/heatmap", label: "Heatmap", icon: faFire },
    { to: "/admin/orders", label: "All Orders", icon: faClipboardList },
    { to: "/admin/drivers", label: "Drivers", icon: faMotorcycle },
    { to: "/admin/customers", label: "Customers", icon: faUsers },
  ],
};

const ROLE_TITLE = {
  driver: "Driver Dashboard",
  vendor: "Restaurant Dashboard",
  admin: "Admin Panel",
};

const DashboardLayout = ({ children, role = "driver" }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuthStore();
  const {
    isDarkMode,
    toggleDarkMode,
    sidebarOpen,
    toggleSidebar,
  } = useAppStore();
  const isRoutePending = useRoutePending();

  const nav = ROLE_NAV[role] || ROLE_NAV.driver;

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const isActive = (link) => {
    if (link.exact) return location.pathname === link.to;
    return location.pathname.startsWith(link.to);
  };

  return (
    <div className="min-h-screen flex bg-[#f8f8f8] dark:bg-[#0f0505]">
      {/* Sidebar */}
      <aside
        className={clsx(
          "fixed inset-y-0 left-0 z-30 flex flex-col transition-all duration-300 bg-white dark:bg-[#120606] border-r border-[#E5D0AC] dark:border-[#3d1a1a] shadow-lg",
          sidebarOpen ? "w-60" : "w-16",
        )}
      >
        {/* Logo */}
        <div className="h-16 flex items-center px-4 border-b border-[#E5D0AC] dark:border-[#3d1a1a]">
          <div className="w-9 h-9 bg-gray-50 dark:bg-gray-800 rounded-xl flex items-center justify-center flex-shrink-0 overflow-hidden shadow-sm">
            <img
              src={logoUrl}
              alt="Logo"
              className="w-6 h-6 object-contain"
            />
          </div>
          {sidebarOpen && (
            <span className="ml-2.5 font-display font-bold text-lg text-gradient truncate">
              QuickBite
            </span>
          )}
        </div>

        {/* Nav */}
        <nav
          aria-label={`${ROLE_TITLE[role] || ROLE_TITLE.driver} navigation`}
          className="flex-1 px-3 py-4 space-y-1 overflow-hidden"
        >
          {nav.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className={clsx(
                "sidebar-link",
                isActive(link) && "active",
                !sidebarOpen && "justify-center px-2",
              )}
              // The label text is hidden when the sidebar is collapsed, so the
              // link carries its name explicitly; the tooltip covers sighted
              // mouse users in the same state.
              aria-label={link.label}
              aria-current={isActive(link) ? "page" : undefined}
              title={!sidebarOpen ? link.label : undefined}
            >
              <span className="text-lg flex-shrink-0" aria-hidden="true"><FontAwesomeIcon icon={link.icon} /></span>
              {sidebarOpen && <span className="truncate">{link.label}</span>}
            </Link>
          ))}
        </nav>

        {/* User */}
        <div className="px-3 py-4 border-t border-[#E5D0AC] dark:border-[#3d1a1a]">
          <div
            className={clsx(
              "flex items-center gap-3",
              !sidebarOpen && "justify-center",
            )}
          >
            <div className="w-9 h-9 bg-gradient-brand rounded-full flex items-center justify-center text-white font-bold flex-shrink-0">
              {user?.name?.[0] || "?"}
            </div>
            {sidebarOpen && (
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#1a0a0a] dark:text-[#f8f8f8] truncate">
                  {user?.name}
                </p>
                <p className="text-xs text-[#6b4040] dark:text-[#c9a97a] capitalize">
                  {user?.role}
                </p>
              </div>
            )}
          </div>
          {sidebarOpen && (
            <button
              onClick={handleLogout}
              className="mt-3 w-full btn btn-ghost text-sm text-[#6b4040] dark:text-[#c9a97a]"
            >
              Logout
            </button>
          )}
        </div>
      </aside>

      {/* Main */}
      <div
        className={clsx(
          "flex-1 flex flex-col transition-all duration-300",
          sidebarOpen ? "ml-60" : "ml-16",
        )}
      >
        {/* Top bar */}
        <header className="sticky top-0 z-20 h-16 bg-white/90 dark:bg-[#430000]/90 backdrop-blur-md border-b border-[#E5D0AC] dark:border-[#3d1a1a] flex items-center justify-between px-6">
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            aria-expanded={sidebarOpen}
            title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#6b4040] dark:text-[#c9a97a] hover:bg-[#E5D0AC]/50 dark:hover:bg-[#3d1a1a]/50 transition-colors"
          >
            <FontAwesomeIcon icon={sidebarOpen ? faChevronLeft : faChevronRight} />
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
              title={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
              className="w-9 h-9 flex items-center justify-center rounded-lg text-[#6b4040] dark:text-[#c9a97a] hover:bg-[#E5D0AC]/50 dark:hover:bg-[#3d1a1a]/50 transition-colors"
            >
              <FontAwesomeIcon icon={isDarkMode ? faSun : faMoon} />
            </button>
            <span className="text-sm text-[#6b4040] dark:text-[#c9a97a] hidden sm:block capitalize">
              {ROLE_TITLE[role] || ROLE_TITLE.driver}
            </span>
          </div>
        </header>

        {/* Content */}
        {/* While the next page loads, the current one stays put but is dimmed
            and marked busy; the sidebar and top bar are untouched. */}
        <main
          aria-busy={isRoutePending || undefined}
          className={clsx(
            "flex-1 p-6 overflow-auto transition-opacity duration-150",
            // The delay applies only on the way in, so instant navigations
            // don't flash; restoring opacity is immediate.
            isRoutePending && "opacity-50 delay-150 pointer-events-none",
          )}
        >
          {children}
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
