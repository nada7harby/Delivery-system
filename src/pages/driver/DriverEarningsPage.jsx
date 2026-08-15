import { useMemo, useState } from "react";
import { useOrderStore, useAuthStore, useDriverStore } from "@/store";
import { DashboardLayout } from "@/layouts";
import { Card, CustomSelect, EmptyState } from "@/components";
import { ORDER_STATUS } from "@/constants";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCoins,
  faStar,
  faCalendarAlt,
  faHistory,
  faGlobe,
  faInbox,
  faMotorcycle,
} from "@/utils/icons";
import { summarizeEarnings, groupEarningsByWeekday } from "@/utils/earnings";

const PERIOD_OPTIONS = [
  { value: "this-week", label: "This week", icon: faCalendarAlt },
  { value: "last-week", label: "Last week", icon: faHistory },
  { value: "all", label: "All time", icon: faGlobe },
];

const PERIOD_LABEL = {
  "this-week": "This week",
  "last-week": "Last week",
  all: "All time",
};

const startOfWeek = (date) => {
  const d = new Date(date);
  d.setDate(d.getDate() - d.getDay());
  d.setHours(0, 0, 0, 0);
  return d;
};

const DriverEarningsPage = () => {
  const { user } = useAuthStore();
  const { orders } = useOrderStore();
  const { getDriverByUser } = useDriverStore();
  const [period, setPeriod] = useState("this-week");

  const loggedDriver = getDriverByUser(user);
  const driverId = loggedDriver?.id;

  // Deliveries completed by *this* driver. The old filter compared the driver
  // record id against the user account id, so it never matched anything.
  const deliveredOrders = useMemo(() => {
    if (!driverId) return [];
    return orders.filter(
      (o) =>
        o.status === ORDER_STATUS.DELIVERED &&
        (o.driverId === driverId || o.driver?.id === driverId),
    );
  }, [orders, driverId]);

  const periodOrders = useMemo(() => {
    if (period === "all") return deliveredOrders;

    const currentWeekStart = startOfWeek(new Date());
    const lastWeekStart = new Date(currentWeekStart);
    lastWeekStart.setDate(lastWeekStart.getDate() - 7);

    return deliveredOrders.filter((o) => {
      const when = new Date(o.actualDeliveryTime || o.updatedAt || o.createdAt);
      if (period === "this-week") return when >= currentWeekStart;
      return when >= lastWeekStart && when < currentWeekStart;
    });
  }, [deliveredOrders, period]);

  const summary = useMemo(() => summarizeEarnings(periodOrders), [periodOrders]);
  const weekly = useMemo(
    () => groupEarningsByWeekday(summary.entries),
    [summary.entries],
  );
  const maxAmount = Math.max(...weekly.map((d) => d.amount), 10);

  if (!loggedDriver) {
    return (
      <DashboardLayout role="driver">
        <EmptyState
          icon={faMotorcycle}
          title="No driver profile linked"
          description="This account isn't connected to a driver record yet, so there are no earnings to show. Ask an admin to link it."
        />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role="driver">
      <div className="max-w-4xl mx-auto pb-10">
        <header className="mb-8">
          <h1 className="font-display text-3xl font-black text-[#1a0a0a] dark:text-[#f8f8f8]">
            Earnings{" "}
            <FontAwesomeIcon icon={faCoins} className="ml-2 text-amber-500" />
          </h1>
          <p className="text-sm text-[#6b4040] dark:text-[#c9a97a] mt-1">
            Every figure below is calculated from your completed deliveries.
          </p>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card className="bg-emerald-600 text-white border-none shadow-xl shadow-emerald-500/20">
            <p className="text-[10px] font-black uppercase tracking-widest opacity-80 mb-1">
              {PERIOD_LABEL[period]}
            </p>
            <p className="text-4xl font-black tabular-nums">
              ${summary.total.toFixed(2)}
            </p>
            <div className="mt-4 pt-4 border-t border-white/20 text-xs">
              Includes ${summary.tips.toFixed(2)} in tips
            </div>
          </Card>

          <Card className="border-none shadow-lg">
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
              Deliveries
            </p>
            <p className="text-3xl font-black text-[#1a0a0a] dark:text-[#f8f8f8] tabular-nums">
              {summary.deliveries}
            </p>
            <p className="text-xs font-bold mt-1 text-[#6b4040] dark:text-[#c9a97a]">
              {summary.deliveries > 0
                ? `Avg $${summary.average.toFixed(2)} per delivery`
                : "No deliveries in this period"}
            </p>
          </Card>

          <Card className="border-none shadow-lg">
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
              Rating
            </p>
            <p className="text-3xl font-black text-[#1a0a0a] dark:text-[#f8f8f8] tabular-nums">
              {Number(loggedDriver.rating || 0).toFixed(1)}
            </p>
            <p className="text-xs text-amber-500 font-bold mt-1">
              <FontAwesomeIcon icon={faStar} className="mr-1" />
              {loggedDriver.deliveries || 0} lifetime deliveries
            </p>
          </Card>
        </div>

        {/* Weekly activity */}
        <Card className="mb-8 p-6 border-none shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-10">
            <div>
              <h2 className="font-black text-xl text-[#1a0a0a] dark:text-[#f8f8f8]">
                Weekly activity
              </h2>
              <p className="text-xs text-gray-400 font-bold uppercase tracking-wider mt-1">
                {PERIOD_LABEL[period]}
              </p>
            </div>
            <CustomSelect
              value={period}
              onChange={setPeriod}
              className="w-40"
              options={PERIOD_OPTIONS}
            />
          </div>

          {summary.deliveries === 0 ? (
            <p className="py-12 text-center text-sm text-[#6b4040] dark:text-[#c9a97a]">
              Nothing delivered in this period yet.
            </p>
          ) : (
            <div className="flex items-end justify-between h-64 gap-2 sm:gap-4 px-2">
              {weekly.map((d) => (
                <div
                  key={d.day}
                  className="flex-1 flex flex-col justify-end h-full group"
                >
                  <div className="relative flex-1 flex flex-col justify-end items-center mb-4">
                    <div className="absolute -top-9 opacity-0 group-hover:opacity-100 transition-opacity bg-gray-900 text-white text-[10px] font-black px-2 py-1.5 rounded-lg shadow-xl z-20 pointer-events-none whitespace-nowrap tabular-nums">
                      ${d.amount.toFixed(2)}
                    </div>
                    <div
                      className={`w-full max-w-[42px] rounded-t-xl shadow-lg relative z-10 ${
                        d.hasData
                          ? "bg-gradient-to-t from-emerald-600 to-emerald-400"
                          : "bg-gray-200/60 dark:bg-gray-800"
                      }`}
                      style={{
                        height: `${(d.amount / maxAmount) * 100}%`,
                        minHeight: d.amount > 0 ? "4px" : "2px",
                      }}
                    />
                  </div>
                  <div className="text-center h-4">
                    <span
                      className={`text-[10px] font-black uppercase ${
                        d.hasData ? "text-emerald-600" : "text-gray-400"
                      }`}
                    >
                      {d.day}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Delivery history */}
        <Card className="border-none shadow-xl overflow-hidden" padding="p-0">
          <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800">
            <h2 className="font-black text-[#1a0a0a] dark:text-[#f8f8f8]">
              Delivery history
            </h2>
          </div>
          {summary.entries.length === 0 ? (
            <div className="p-16 text-center">
              <div className="text-5xl mb-4 text-primary/20">
                <FontAwesomeIcon icon={faInbox} />
              </div>
              <p className="text-sm text-gray-400 font-black uppercase tracking-widest">
                No deliveries for this period
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-800/50">
              {summary.entries.slice(0, 8).map((entry) => (
                <div
                  key={entry.orderId}
                  className="flex items-center justify-between gap-4 p-5 hover:bg-gray-50 dark:hover:bg-gray-900/40 transition-colors"
                >
                  <div>
                    <p className="text-sm font-black text-[#1a0a0a] dark:text-[#f8f8f8]">
                      Order #{entry.orderId.slice(-6).toUpperCase()}
                    </p>
                    <p className="text-[11px] text-gray-400 font-bold mt-0.5 tabular-nums">
                      {new Date(entry.date).toLocaleDateString()} · base $
                      {entry.base.toFixed(2)} · distance $
                      {entry.distanceFee.toFixed(2)} · commission $
                      {entry.commission.toFixed(2)}
                      {entry.tip > 0 && ` · tip $${entry.tip.toFixed(2)}`}
                    </p>
                  </div>
                  <p className="text-base font-black text-emerald-600 tabular-nums whitespace-nowrap">
                    +${entry.total.toFixed(2)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default DriverEarningsPage;
