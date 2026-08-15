import { BUSINESS_CONFIG } from "@/constants/businessConfig";
import { calculateDistance } from "@/utils/assignment";

/**
 * Deterministic payout breakdown for one delivered order.
 *
 * Every figure is derived from data already on the order, so the same order
 * always produces the same number. The driver earnings screen previously
 * filled empty days with Math.random(), which made the chart change on each
 * render and never matched the delivery history below it.
 */
export const calculateOrderEarning = (order) => {
  if (!order) return null;

  const {
    driverCommissionRate,
    driverBaseFeePerDelivery,
    driverDistanceFeeRate,
  } = BUSINESS_CONFIG;

  const orderTotal = Number(order.total || 0);
  const distance = calculateDistance(
    order.pickupLocation,
    order.deliveryLocation,
  );

  const base = driverBaseFeePerDelivery;
  const distanceFee = distance * driverDistanceFeeRate;
  const commission = orderTotal * driverCommissionRate;
  const tip = Number(order.tip || 0);
  // Small on-time bonus, driven by real order data rather than chance.
  const bonus = order.isDelayed ? 0 : 0.5;

  const gross = base + distanceFee + commission + tip + bonus;

  return {
    orderId: order.id,
    date: order.actualDeliveryTime || order.updatedAt || order.createdAt,
    base: round(base),
    distanceFee: round(distanceFee),
    commission: round(commission),
    tip: round(tip),
    bonus: round(bonus),
    total: round(gross),
  };
};

const round = (value) => Math.round(Number(value || 0) * 100) / 100;

export const summarizeEarnings = (orders = []) => {
  const entries = orders
    .map(calculateOrderEarning)
    .filter(Boolean)
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  const sum = (key) => round(entries.reduce((acc, e) => acc + e[key], 0));

  return {
    entries,
    deliveries: entries.length,
    total: sum("total"),
    tips: sum("tip"),
    bonuses: sum("bonus"),
    average: entries.length ? round(sum("total") / entries.length) : 0,
  };
};

/** Buckets earnings into the seven weekdays for the activity chart. */
export const groupEarningsByWeekday = (entries = []) => {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const totals = days.map(() => 0);

  entries.forEach((entry) => {
    const day = new Date(entry.date).getDay();
    if (Number.isInteger(day)) totals[day] += entry.total;
  });

  return days.map((day, index) => ({
    day,
    amount: round(totals[index]),
    hasData: totals[index] > 0,
  }));
};
