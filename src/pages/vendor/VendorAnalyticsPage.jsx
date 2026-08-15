import { useEffect, useMemo, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faDollarSign,
  faClipboardList,
  faClock,
  faTimesCircle,
  faCalendarAlt,
  faHistory,
  faGlobe,
} from "@/utils/icons";
import { useOrderStore } from "@/store";
import { useVendorRestaurant } from "@/hooks";
import { Card, CustomSelect } from "@/components";
import { ORDER_STATUS } from "@/constants";
import VendorShell from "./VendorShell";

const RANGE_OPTIONS = [
  { value: "7", label: "Last 7 days", icon: faCalendarAlt },
  { value: "30", label: "Last 30 days", icon: faHistory },
  { value: "all", label: "All time", icon: faGlobe },
];

const money = (n) => `$${Number(n || 0).toFixed(2)}`;

const Metric = ({ label, value, hint, icon }) => (
  <Card>
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#9e7272]">
          {label}
        </p>
        <p className="text-2xl font-black text-[#1a0a0a] dark:text-[#f8f8f8] mt-1 tabular-nums">
          {value}
        </p>
        {hint && <p className="text-xs text-[#6b4040] dark:text-[#c9a97a] mt-0.5">{hint}</p>}
      </div>
      <span className="text-xl text-primary/50">
        <FontAwesomeIcon icon={icon} />
      </span>
    </div>
  </Card>
);

const VendorAnalyticsPage = () => {
  const { restaurant, restaurantOrders } = useVendorRestaurant();
  const { seedOrders } = useOrderStore();
  const [range, setRange] = useState("7");

  useEffect(() => {
    seedOrders();
  }, [seedOrders]);

  const scoped = useMemo(() => {
    if (range === "all") return restaurantOrders;
    const cutoff = Date.now() - Number(range) * 24 * 60 * 60 * 1000;
    return restaurantOrders.filter(
      (o) => new Date(o.createdAt).getTime() >= cutoff,
    );
  }, [restaurantOrders, range]);

  // Every figure is derived from real order records — nothing is simulated.
  const stats = useMemo(() => {
    const delivered = scoped.filter((o) => o.status === ORDER_STATUS.DELIVERED);
    const cancelled = scoped.filter((o) => o.status === ORDER_STATUS.CANCELLED);
    const revenue = delivered.reduce((sum, o) => sum + (o.total || 0), 0);

    const prepSamples = scoped
      .filter((o) => o.confirmedAt && o.readyAt)
      .map(
        (o) =>
          (new Date(o.readyAt).getTime() - new Date(o.confirmedAt).getTime()) /
          60000,
      );

    return {
      orders: scoped.length,
      delivered: delivered.length,
      cancelled: cancelled.length,
      revenue,
      aov: delivered.length ? revenue / delivered.length : 0,
      avgPrep: prepSamples.length
        ? Math.round(prepSamples.reduce((a, b) => a + b, 0) / prepSamples.length)
        : null,
      cancelRate: scoped.length
        ? Math.round((cancelled.length / scoped.length) * 100)
        : 0,
    };
  }, [scoped]);

  const topItems = useMemo(() => {
    const counts = {};
    scoped
      .filter((o) => o.status === ORDER_STATUS.DELIVERED)
      .forEach((o) =>
        o.items.forEach((i) => {
          if (!counts[i.name]) counts[i.name] = { qty: 0, revenue: 0 };
          counts[i.name].qty += i.quantity;
          counts[i.name].revenue += i.price * i.quantity;
        }),
      );
    return Object.entries(counts)
      .sort((a, b) => b[1].qty - a[1].qty)
      .slice(0, 6);
  }, [scoped]);

  // Orders per day for the trend bars.
  const byDay = useMemo(() => {
    const days = range === "all" ? 14 : Number(range);
    return Array.from({ length: days }, (_, i) => {
      const date = new Date();
      date.setDate(date.getDate() - (days - 1 - i));
      const label = date.toLocaleDateString("en-US", { weekday: "short" });
      const count = scoped.filter(
        (o) => new Date(o.createdAt).toDateString() === date.toDateString(),
      ).length;
      return { label, count, key: date.toDateString() };
    });
  }, [scoped, range]);

  const maxDay = Math.max(...byDay.map((d) => d.count), 1);

  return (
    <VendorShell restaurant={restaurant}>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#1a0a0a] dark:text-[#f8f8f8]">
            Analytics
          </h1>
          <p className="text-sm text-[#6b4040] dark:text-[#c9a97a] mt-0.5">
            Performance for {restaurant?.name}
          </p>
        </div>
        <CustomSelect
          value={range}
          onChange={setRange}
          className="w-48"
          options={RANGE_OPTIONS}
        />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-6">
        <Metric label="Revenue" value={money(stats.revenue)} icon={faDollarSign} />
        <Metric
          label="Orders"
          value={stats.orders}
          hint={`${stats.delivered} delivered`}
          icon={faClipboardList}
        />
        <Metric label="Avg order" value={money(stats.aov)} icon={faDollarSign} />
        <Metric
          label="Avg prep"
          value={stats.avgPrep === null ? "—" : `${stats.avgPrep} min`}
          icon={faClock}
        />
        <Metric
          label="Cancelled"
          value={stats.cancelled}
          hint={`${stats.cancelRate}% of orders`}
          icon={faTimesCircle}
        />
        <Metric
          label="Delivered"
          value={stats.delivered}
          icon={faClipboardList}
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2">
          <h2 className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8] mb-5">
            Orders per day
          </h2>
          {stats.orders === 0 ? (
            <p className="py-10 text-center text-sm text-[#6b4040] dark:text-[#c9a97a]">
              No orders in this period.
            </p>
          ) : (
            <div className="flex items-end gap-2 h-48">
              {byDay.map((day) => (
                <div
                  key={day.key}
                  className="flex-1 flex flex-col justify-end items-center gap-2 group"
                >
                  <span className="text-[10px] font-bold text-[#6b4040] dark:text-[#c9a97a] opacity-0 group-hover:opacity-100 transition-opacity tabular-nums">
                    {day.count}
                  </span>
                  <div
                    className="w-full rounded-t-lg bg-gradient-to-t from-primary to-primary-light"
                    style={{
                      height: `${(day.count / maxDay) * 100}%`,
                      minHeight: day.count > 0 ? "4px" : "2px",
                      opacity: day.count > 0 ? 1 : 0.2,
                    }}
                  />
                  <span className="text-[10px] text-[#9e7272] truncate w-full text-center">
                    {day.label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <h2 className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8] mb-4">
            Top selling items
          </h2>
          {topItems.length === 0 ? (
            <p className="text-sm text-[#6b4040] dark:text-[#c9a97a]">
              No completed orders in this period.
            </p>
          ) : (
            <ol className="space-y-3">
              {topItems.map(([name, data], i) => (
                <li key={name} className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-lg bg-primary/10 text-primary text-xs font-black flex items-center justify-center flex-shrink-0 tabular-nums">
                    {i + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-[#1a0a0a] dark:text-[#f8f8f8] truncate">
                      {name}
                    </p>
                    <p className="text-xs text-[#9e7272] tabular-nums">
                      {data.qty} sold · {money(data.revenue)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </VendorShell>
  );
};

export default VendorAnalyticsPage;
