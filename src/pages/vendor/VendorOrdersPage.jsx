import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import clsx from "clsx";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faSearch, faClipboardList, faClock } from "@/utils/icons";
import { useOrderStore, useAppStore } from "@/store";
import { useVendorRestaurant } from "@/hooks";
import { Card, Badge, Button, EmptyState } from "@/components";
import { ORDER_STATUS } from "@/constants";
import VendorShell from "./VendorShell";

// Vendor-facing groupings, mapped onto the shared lifecycle statuses.
const TABS = [
  { id: "new", label: "New", statuses: [ORDER_STATUS.PENDING] },
  {
    id: "preparing",
    label: "Preparing",
    statuses: [ORDER_STATUS.CONFIRMED, ORDER_STATUS.PREPARING],
  },
  { id: "ready", label: "Ready", statuses: [ORDER_STATUS.READY] },
  {
    id: "completed",
    label: "Completed",
    statuses: [
      ORDER_STATUS.PICKED_UP,
      ORDER_STATUS.ON_THE_WAY,
      ORDER_STATUS.DELIVERED,
    ],
  },
  { id: "cancelled", label: "Cancelled", statuses: [ORDER_STATUS.CANCELLED] },
  { id: "all", label: "All", statuses: null },
];

const minutesSince = (iso) =>
  iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000)) : 0;

const VendorOrdersPage = () => {
  const { restaurant, restaurantId, restaurantOrders } = useVendorRestaurant();
  const { seedOrders, vendorConfirmOrder, vendorStartPreparing, vendorMarkReady } =
    useOrderStore();
  const { addToast } = useAppStore();

  const [activeTab, setActiveTab] = useState("new");
  const [search, setSearch] = useState("");

  useEffect(() => {
    seedOrders();
  }, [seedOrders]);

  const counts = useMemo(() => {
    const out = {};
    TABS.forEach((tab) => {
      out[tab.id] = tab.statuses
        ? restaurantOrders.filter((o) => tab.statuses.includes(o.status)).length
        : restaurantOrders.length;
    });
    return out;
  }, [restaurantOrders]);

  const visible = useMemo(() => {
    const tab = TABS.find((t) => t.id === activeTab);
    const q = search.trim().toLowerCase();

    return restaurantOrders.filter((order) => {
      if (tab?.statuses && !tab.statuses.includes(order.status)) return false;
      if (!q) return true;
      return (
        order.id.toLowerCase().includes(q) ||
        order.customerName?.toLowerCase().includes(q) ||
        order.customerAddress?.toLowerCase().includes(q)
      );
    });
  }, [restaurantOrders, activeTab, search]);

  const run = (fn, orderId, successTitle) => {
    const result = fn(orderId, { restaurantId });
    addToast(
      result.success
        ? { type: "success", title: successTitle }
        : { type: "warning", title: "Couldn't update", message: result.error },
    );
  };

  const actionFor = (order) => {
    switch (order.status) {
      case ORDER_STATUS.PENDING:
        return (
          <Button
            variant="success"
            size="sm"
            onClick={() => run(vendorConfirmOrder, order.id, "Order accepted")}
          >
            Accept
          </Button>
        );
      case ORDER_STATUS.CONFIRMED:
        return (
          <Button
            variant="primary"
            size="sm"
            onClick={() =>
              run(vendorStartPreparing, order.id, "Preparing started")
            }
          >
            Start preparing
          </Button>
        );
      case ORDER_STATUS.PREPARING:
        return (
          <Button
            variant="primary"
            size="sm"
            onClick={() => run(vendorMarkReady, order.id, "Marked ready")}
          >
            Mark ready
          </Button>
        );
      default:
        return null;
    }
  };

  return (
    <VendorShell restaurant={restaurant}>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-bold text-[#1a0a0a] dark:text-[#f8f8f8]">
          Orders
        </h1>
        <p className="text-sm text-[#6b4040] dark:text-[#c9a97a] mt-0.5">
          {restaurantOrders.length} order
          {restaurantOrders.length === 1 ? "" : "s"} for {restaurant.name}
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-4 overflow-x-auto scrollbar-hide pb-1">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            aria-pressed={activeTab === tab.id}
            className={clsx(
              "flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap",
              activeTab === tab.id
                ? "bg-primary text-white"
                : "bg-white dark:bg-[#120606] text-[#6b4040] dark:text-[#c9a97a] hover:text-primary border border-[#E5D0AC] dark:border-[#3d1a1a]",
            )}
          >
            {tab.label}
            <span
              className={clsx(
                "text-xs px-1.5 py-0.5 rounded-full tabular-nums",
                activeTab === tab.id ? "bg-white/25" : "bg-primary/10 text-primary",
              )}
            >
              {counts[tab.id]}
            </span>
          </button>
        ))}
      </div>

      {/* Search */}
      <Card className="mb-4">
        <div className="relative">
          <FontAwesomeIcon
            icon={faSearch}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9e7272] text-sm pointer-events-none"
          />
          <label htmlFor="vendor-order-search" className="sr-only">
            Search orders
          </label>
          <input
            id="vendor-order-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by order number, customer or address…"
            className="input pl-9"
          />
        </div>
      </Card>

      {visible.length === 0 ? (
        <EmptyState
          icon={faClipboardList}
          title={search ? `No orders match "${search}"` : "Nothing here"}
          description={
            search
              ? "Try a different order number or customer name."
              : "Orders in this stage will appear here."
          }
          action={
            search ? (
              <Button variant="outline" onClick={() => setSearch("")}>
                Clear search
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="space-y-3">
          {visible.map((order) => {
            const prepAge =
              order.confirmedAt && !order.readyAt
                ? minutesSince(order.confirmedAt)
                : null;

            return (
              <Card key={order.id} hover>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <Link
                        to={`/vendor/order/${order.id}`}
                        className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8] hover:text-primary"
                      >
                        #{order.id.slice(-6).toUpperCase()}
                      </Link>
                      <Badge status={order.status} />
                      {prepAge !== null && (
                        <span
                          className={clsx(
                            "text-[11px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1",
                            prepAge > (order.prepMinutes || 20)
                              ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300"
                              : "bg-[#f8f8f8] text-[#6b4040] dark:bg-[#120606] dark:text-[#c9a97a]",
                          )}
                        >
                          <FontAwesomeIcon icon={faClock} className="text-[9px]" />
                          {prepAge} min in kitchen
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-[#6b4040] dark:text-[#c9a97a] truncate">
                      {order.customerName} ·{" "}
                      {order.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                    </p>
                    <p className="text-xs text-[#9e7272] mt-0.5 tabular-nums">
                      {new Date(order.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                      {order.driver && ` · Driver: ${order.driver.name}`}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 flex-shrink-0">
                    <span className="font-black text-primary tabular-nums">
                      ${order.total?.toFixed(2)}
                    </span>
                    {actionFor(order)}
                    <Link to={`/vendor/order/${order.id}`}>
                      <Button variant="outline" size="sm">
                        View
                      </Button>
                    </Link>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </VendorShell>
  );
};

export default VendorOrdersPage;
