import { ORDER_STATUS } from "@/constants/orderStatus";

/**
 * One interpretation of "where is driver assignment for this order", shared by
 * the admin order list, admin order detail and customer tracking.
 *
 * It is derived from the persisted order plus the store's assignment status.
 * Terminal orders are checked first: once an order is cancelled, assignment is
 * over (orderStore clears its retry/response timers and releases the driver),
 * so nothing may read "Searching" no matter what was last recorded.
 *
 * kinds:
 *   assigned            driver attached (auto or manual), order active/delivered
 *   stopped             cancelled after a driver had been assigned — the driver
 *                       is kept on the order as history
 *   none                terminal with no driver ever assigned → "—"
 *   awaiting_restaurant pending; dispatch starts once the restaurant confirms
 *   searching           dispatch is actively retrying
 *   awaiting_driver     dispatch has no candidate; any driver may claim it
 */
export const getAssignmentDisplay = (order, assignmentStatus = null) => {
  if (!order) return null;

  const hasDriver = Boolean(order.driverId || order.driver);
  const originLabel = order.autoAssigned ? "Auto Assigned" : "Manual Override";

  if (order.status === ORDER_STATUS.CANCELLED) {
    return hasDriver
      ? {
          kind: "stopped",
          label: "Assignment stopped",
          detail: `Order cancelled — was ${originLabel.toLowerCase()}`,
          terminal: true,
        }
      : {
          kind: "none",
          label: "—",
          srLabel: "No driver was assigned",
          detail: "Cancelled before a driver was assigned",
          terminal: true,
        };
  }

  if (hasDriver) {
    return {
      kind: "assigned",
      label: originLabel,
      auto: Boolean(order.autoAssigned),
      terminal: order.status === ORDER_STATUS.DELIVERED,
    };
  }

  if (order.status === ORDER_STATUS.DELIVERED) {
    return {
      kind: "none",
      label: "—",
      srLabel: "No driver recorded",
      detail: "No driver recorded",
      terminal: true,
    };
  }

  if (order.status === ORDER_STATUS.PENDING) {
    return {
      kind: "awaiting_restaurant",
      label: "Awaiting restaurant",
      detail: "Dispatch starts once the restaurant confirms",
      terminal: false,
    };
  }

  if (assignmentStatus?.state === "searching") {
    return {
      kind: "searching",
      label: "Searching",
      detail: assignmentStatus.message || "Looking for a nearby driver…",
      terminal: false,
    };
  }

  return {
    kind: "awaiting_driver",
    label: "Awaiting driver",
    detail:
      assignmentStatus?.message ||
      "No driver assigned yet — any available driver can claim it",
    terminal: false,
  };
};

export default getAssignmentDisplay;
