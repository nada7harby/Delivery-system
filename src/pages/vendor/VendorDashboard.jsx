import { useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faClipboardList,
  faUtensils,
  faBox,
  faDollarSign,
  faClock,
  faFire,
  faChevronRight,
  faCircle,
} from "@/utils/icons";
import { useOrderStore, useAppStore } from "@/store";
import { useVendorRestaurant } from "@/hooks";
import { Card, Badge, Button, EmptyState } from "@/components";
import { ORDER_STATUS } from "@/constants";
import { socket } from "@/services";
import VendorShell from "./VendorShell";

const minutesSince = (iso) =>
  iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000)) : 0;

const isToday = (iso) =>
  new Date(iso).toDateString() === new Date().toDateString();

const StatTile = ({ label, value, icon, tone = "neutral", hint }) => {
  const tones = {
    neutral: "bg-white dark:bg-[#120606] text-[#1a0a0a] dark:text-[#f8f8f8]",
    urgent:
      "bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-900/40",
    active:
      "bg-blue-50 dark:bg-blue-900/20 text-blue-800 dark:text-blue-200 border-blue-200 dark:border-blue-900/40",
    done: "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-900/40",
  };

  return (
    <div
      className={`rounded-2xl border border-[#E5D0AC] dark:border-[#3d1a1a] p-4 ${tones[tone]}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider opacity-70">
            {label}
          </p>
          <p className="text-2xl font-black mt-1 tabular-nums">{value}</p>
          {hint && <p className="text-[11px] opacity-70 mt-0.5">{hint}</p>}
        </div>
        <span className="text-xl opacity-70">
          <FontAwesomeIcon icon={icon} />
        </span>
      </div>
    </div>
  );
};

const OrderRow = ({ order, action }) => (
  <div className="flex items-center gap-3 px-4 py-3 border-b border-[#E5D0AC]/50 dark:border-[#3d1a1a]/50 last:border-0">
    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-2">
        <Link
          to={`/vendor/order/${order.id}`}
          className="font-bold text-sm text-[#1a0a0a] dark:text-[#f8f8f8] hover:text-primary truncate"
        >
          #{order.id.slice(-6).toUpperCase()}
        </Link>
        <Badge status={order.status} />
      </div>
      <p className="text-xs text-[#6b4040] dark:text-[#c9a97a] truncate mt-0.5">
        {order.customerName} · {order.items.length} item
        {order.items.length === 1 ? "" : "s"} · {minutesSince(order.createdAt)} min
        ago
      </p>
    </div>
    <span className="font-bold text-primary text-sm tabular-nums whitespace-nowrap">
      ${order.total?.toFixed(2)}
    </span>
    {action}
  </div>
);

const VendorDashboard = () => {
  const { restaurant, restaurantId, restaurantOrders, menu } =
    useVendorRestaurant();
  const { seedOrders, vendorConfirmOrder, vendorStartPreparing, vendorMarkReady } =
    useOrderStore();
  const { addToast } = useAppStore();

  useEffect(() => {
    seedOrders();
  }, [seedOrders]);

  // A new order landing for this restaurant should be impossible to miss.
  useEffect(() => {
    const onNewOrder = (payload) => {
      if (!restaurantId || payload?.restaurantId !== restaurantId) return;
      addToast({
        type: "info",
        title: "New order received",
        message: `Order ${payload.orderId} is waiting for you to accept.`,
        duration: 6000,
      });
    };
    socket.on("vendor-order-received", onNewOrder);
    return () => socket.off("vendor-order-received", onNewOrder);
  }, [addToast, restaurantId]);

  const groups = useMemo(() => {
    const by = (status) => restaurantOrders.filter((o) => o.status === status);
    const delivered = restaurantOrders.filter(
      (o) => o.status === ORDER_STATUS.DELIVERED,
    );
    const today = restaurantOrders.filter((o) => isToday(o.createdAt));
    const deliveredToday = delivered.filter((o) => isToday(o.createdAt));

    // Preparation time measured from confirmation to ready — real data only.
    const prepSamples = restaurantOrders
      .filter((o) => o.confirmedAt && o.readyAt)
      .map(
        (o) =>
          (new Date(o.readyAt).getTime() - new Date(o.confirmedAt).getTime()) /
          60000,
      );
    const avgPrep = prepSamples.length
      ? Math.round(prepSamples.reduce((a, b) => a + b, 0) / prepSamples.length)
      : null;

    return {
      incoming: by(ORDER_STATUS.PENDING),
      confirmed: by(ORDER_STATUS.CONFIRMED),
      preparing: by(ORDER_STATUS.PREPARING),
      ready: by(ORDER_STATUS.READY),
      todayCount: today.length,
      revenueToday: deliveredToday.reduce((sum, o) => sum + (o.total || 0), 0),
      avgPrep,
    };
  }, [restaurantOrders]);

  const topItems = useMemo(() => {
    const counts = {};
    restaurantOrders
      .filter((o) => o.status === ORDER_STATUS.DELIVERED)
      .forEach((o) =>
        o.items.forEach((i) => {
          counts[i.name] = (counts[i.name] || 0) + i.quantity;
        }),
      );
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [restaurantOrders]);

  const run = (fn, orderId, successTitle) => {
    const result = fn(orderId, { restaurantId });
    addToast(
      result.success
        ? { type: "success", title: successTitle }
        : { type: "warning", title: "Couldn't update", message: result.error },
    );
  };

  return (
    <VendorShell restaurant={restaurant}>
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#1a0a0a] dark:text-[#f8f8f8]">
            {restaurant.name}
          </h1>
          <p className="text-sm text-[#6b4040] dark:text-[#c9a97a] mt-0.5">
            {restaurant.address}
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold ${
            restaurant.isActive === false
              ? "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"
              : restaurant.isBusy
              ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300"
              : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
          }`}
        >
          <FontAwesomeIcon icon={faCircle} className="text-[7px]" />
          {restaurant.isActive === false
            ? "Closed"
            : restaurant.isBusy
            ? "Busy"
            : "Open"}
        </span>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 mb-6">
        <StatTile
          label="New orders"
          value={groups.incoming.length}
          icon={faFire}
          tone={groups.incoming.length > 0 ? "urgent" : "neutral"}
          hint={groups.incoming.length > 0 ? "Needs your response" : "All caught up"}
        />
        <StatTile
          label="Preparing"
          value={groups.preparing.length}
          icon={faUtensils}
          tone="active"
        />
        <StatTile
          label="Ready"
          value={groups.ready.length}
          icon={faBox}
          tone={groups.ready.length > 0 ? "done" : "neutral"}
          hint={groups.ready.length > 0 ? "Awaiting pickup" : undefined}
        />
        <StatTile
          label="Orders today"
          value={groups.todayCount}
          icon={faClipboardList}
        />
        <StatTile
          label="Revenue today"
          value={`$${groups.revenueToday.toFixed(0)}`}
          icon={faDollarSign}
        />
        <StatTile
          label="Avg prep"
          value={groups.avgPrep === null ? "—" : `${groups.avgPrep} min`}
          icon={faClock}
          hint={groups.avgPrep === null ? "No data yet" : "Confirm → ready"}
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">
          {/* Incoming — the thing that needs action right now */}
          <Card padding="p-0">
            <div className="px-4 py-3 border-b border-[#E5D0AC] dark:border-[#3d1a1a] flex items-center justify-between">
              <h2 className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8]">
                Incoming orders
              </h2>
              <Link
                to="/vendor/orders"
                className="text-sm text-primary hover:underline font-medium"
              >
                All orders →
              </Link>
            </div>
            {groups.incoming.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-[#6b4040] dark:text-[#c9a97a]">
                No new orders waiting. You're all caught up.
              </p>
            ) : (
              groups.incoming.map((order) => (
                <OrderRow
                  key={order.id}
                  order={order}
                  action={
                    <Button
                      variant="success"
                      size="sm"
                      onClick={() =>
                        run(vendorConfirmOrder, order.id, "Order accepted")
                      }
                    >
                      Accept
                    </Button>
                  }
                />
              ))
            )}
          </Card>

          {/* In the kitchen */}
          <Card padding="p-0">
            <div className="px-4 py-3 border-b border-[#E5D0AC] dark:border-[#3d1a1a]">
              <h2 className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8]">
                In the kitchen
              </h2>
            </div>
            {groups.confirmed.length === 0 && groups.preparing.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-[#6b4040] dark:text-[#c9a97a]">
                Nothing being cooked right now.
              </p>
            ) : (
              <>
                {groups.confirmed.map((order) => (
                  <OrderRow
                    key={order.id}
                    order={order}
                    action={
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() =>
                          run(vendorStartPreparing, order.id, "Preparing started")
                        }
                      >
                        Start
                      </Button>
                    }
                  />
                ))}
                {groups.preparing.map((order) => (
                  <OrderRow
                    key={order.id}
                    order={order}
                    action={
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() =>
                          run(vendorMarkReady, order.id, "Marked ready for pickup")
                        }
                      >
                        Ready
                      </Button>
                    }
                  />
                ))}
              </>
            )}
          </Card>

          {/* Ready for pickup */}
          <Card padding="p-0">
            <div className="px-4 py-3 border-b border-[#E5D0AC] dark:border-[#3d1a1a]">
              <h2 className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8]">
                Waiting for pickup
              </h2>
            </div>
            {groups.ready.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-[#6b4040] dark:text-[#c9a97a]">
                Nothing on the pass.
              </p>
            ) : (
              groups.ready.map((order) => (
                <OrderRow
                  key={order.id}
                  order={order}
                  action={
                    <span className="text-xs font-semibold text-[#6b4040] dark:text-[#c9a97a] whitespace-nowrap">
                      {order.driver ? order.driver.name : "No driver yet"}
                    </span>
                  }
                />
              ))
            )}
          </Card>
        </div>

        {/* Side column */}
        <div className="space-y-5">
          <Card>
            <h2 className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8] mb-3">
              Top sellers
            </h2>
            {topItems.length === 0 ? (
              <p className="text-sm text-[#6b4040] dark:text-[#c9a97a]">
                No completed orders yet.
              </p>
            ) : (
              <ol className="space-y-2">
                {topItems.map(([name, count]) => (
                  <li
                    key={name}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <span className="text-[#6b4040] dark:text-[#c9a97a] truncate">
                      {name}
                    </span>
                    <span className="font-bold text-primary tabular-nums">
                      ×{count}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          <Card>
            <h2 className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8] mb-3">
              Menu
            </h2>
            <p className="text-sm text-[#6b4040] dark:text-[#c9a97a]">
              {menu.length} item{menu.length === 1 ? "" : "s"} ·{" "}
              {menu.filter((m) => m.isAvailable === false).length} sold out
            </p>
            <Link to="/vendor/menu" className="block mt-3">
              <Button variant="outline" size="sm" className="w-full">
                Manage menu{" "}
                <FontAwesomeIcon icon={faChevronRight} className="ml-1 text-[10px]" />
              </Button>
            </Link>
          </Card>

          <Card>
            <h2 className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8] mb-3">
              Recent activity
            </h2>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {restaurantOrders.slice(0, 6).map((order) => (
                <Link
                  key={order.id}
                  to={`/vendor/order/${order.id}`}
                  className="block text-xs rounded-lg px-2.5 py-2 bg-[#f8f8f8] dark:bg-[#120606] hover:bg-primary/5"
                >
                  <span className="font-mono font-bold text-primary">
                    #{order.id.slice(-6).toUpperCase()}
                  </span>{" "}
                  <span className="text-[#6b4040] dark:text-[#c9a97a]">
                    {order.timeline[order.timeline.length - 1]?.note}
                  </span>
                </Link>
              ))}
              {restaurantOrders.length === 0 && (
                <EmptyState
                  icon={faClipboardList}
                  title="No orders yet"
                  description=""
                />
              )}
            </div>
          </Card>
        </div>
      </div>
    </VendorShell>
  );
};

export default VendorDashboard;
