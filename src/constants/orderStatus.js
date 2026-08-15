import {
  faClock,
  faCheck,
  faUtensils,
  faBox,
  faMotorcycle,
  faCheckCircle,
  faTimesCircle,
} from "@/utils/icons";
import { ROLES } from "@/constants/roles";

// Order status constants and transitions
export const ORDER_STATUS = {
  PENDING: "pending",
  CONFIRMED: "confirmed",
  PREPARING: "preparing",
  READY: "ready",
  PICKED_UP: "picked_up",
  ON_THE_WAY: "on_the_way",
  DELIVERED: "delivered",
  CANCELLED: "cancelled",
};

// Operational wording, used by admin/vendor/driver surfaces.
export const STATUS_LABELS = {
  [ORDER_STATUS.PENDING]: "Pending",
  [ORDER_STATUS.CONFIRMED]: "Confirmed",
  [ORDER_STATUS.PREPARING]: "Preparing",
  [ORDER_STATUS.READY]: "Ready for Pickup",
  [ORDER_STATUS.PICKED_UP]: "Picked Up",
  [ORDER_STATUS.ON_THE_WAY]: "On the Way",
  [ORDER_STATUS.DELIVERED]: "Delivered",
  [ORDER_STATUS.CANCELLED]: "Cancelled",
};

// Customer-facing wording. Same states, told from the customer's point of view
// rather than in operations vocabulary.
export const CUSTOMER_STATUS_LABELS = {
  [ORDER_STATUS.PENDING]: "Sent to the restaurant",
  [ORDER_STATUS.CONFIRMED]: "Restaurant confirmed your order",
  [ORDER_STATUS.PREPARING]: "Your food is being prepared",
  [ORDER_STATUS.READY]: "Ready — waiting for your driver",
  [ORDER_STATUS.PICKED_UP]: "Your driver has your order",
  [ORDER_STATUS.ON_THE_WAY]: "On the way to you",
  [ORDER_STATUS.DELIVERED]: "Delivered",
  [ORDER_STATUS.CANCELLED]: "Cancelled",
};

export const CUSTOMER_STATUS_HINTS = {
  [ORDER_STATUS.PENDING]: "We're waiting for the restaurant to accept.",
  [ORDER_STATUS.CONFIRMED]: "They've accepted and will start cooking shortly.",
  [ORDER_STATUS.PREPARING]: "Your food is on the stove.",
  [ORDER_STATUS.READY]: "Packed up and waiting for pickup.",
  [ORDER_STATUS.PICKED_UP]: "Your driver has collected it.",
  [ORDER_STATUS.ON_THE_WAY]: "Track your driver on the map above.",
  [ORDER_STATUS.DELIVERED]: "Enjoy your meal.",
  [ORDER_STATUS.CANCELLED]: "This order was cancelled.",
};

export const STATUS_COLORS = {
  [ORDER_STATUS.PENDING]: "status-pending",
  [ORDER_STATUS.CONFIRMED]: "status-confirmed",
  [ORDER_STATUS.PREPARING]: "status-preparing",
  [ORDER_STATUS.READY]: "status-ready",
  [ORDER_STATUS.PICKED_UP]: "status-pickedup",
  [ORDER_STATUS.ON_THE_WAY]: "status-ontheway",
  [ORDER_STATUS.DELIVERED]: "status-delivered",
  [ORDER_STATUS.CANCELLED]: "status-cancelled",
};

export const STATUS_ICONS = {
  [ORDER_STATUS.PENDING]: faClock,
  [ORDER_STATUS.CONFIRMED]: faCheck,
  [ORDER_STATUS.PREPARING]: faUtensils,
  [ORDER_STATUS.READY]: faBox,
  [ORDER_STATUS.PICKED_UP]: faMotorcycle,
  [ORDER_STATUS.ON_THE_WAY]: faMotorcycle,
  [ORDER_STATUS.DELIVERED]: faCheckCircle,
  [ORDER_STATUS.CANCELLED]: faTimesCircle,
};

// Valid status transitions: key -> allowed next statuses.
// This says what the *order* may do; ROLE_TRANSITIONS below says who may do it.
export const STATUS_TRANSITIONS = {
  [ORDER_STATUS.PENDING]: [ORDER_STATUS.CONFIRMED, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.CONFIRMED]: [ORDER_STATUS.PREPARING, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.PREPARING]: [ORDER_STATUS.READY, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.READY]: [ORDER_STATUS.PICKED_UP, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.PICKED_UP]: [ORDER_STATUS.ON_THE_WAY, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.ON_THE_WAY]: [ORDER_STATUS.DELIVERED],
  [ORDER_STATUS.DELIVERED]: [],
  [ORDER_STATUS.CANCELLED]: [],
};

/**
 * Who owns each step of the lifecycle.
 *
 * The restaurant cooks, so the restaurant — not the driver — moves an order
 * through confirmed → preparing → ready. The driver's responsibility starts at
 * pickup. Admin is deliberately absent here and handled as an override.
 */
export const ROLE_TRANSITIONS = {
  [ROLES.VENDOR]: [
    [ORDER_STATUS.PENDING, ORDER_STATUS.CONFIRMED],
    [ORDER_STATUS.CONFIRMED, ORDER_STATUS.PREPARING],
    [ORDER_STATUS.PREPARING, ORDER_STATUS.READY],
    // Rejecting an order the kitchen cannot fulfil.
    [ORDER_STATUS.PENDING, ORDER_STATUS.CANCELLED],
    [ORDER_STATUS.CONFIRMED, ORDER_STATUS.CANCELLED],
    [ORDER_STATUS.PREPARING, ORDER_STATUS.CANCELLED],
  ],
  [ROLES.DRIVER]: [
    [ORDER_STATUS.READY, ORDER_STATUS.PICKED_UP],
    [ORDER_STATUS.PICKED_UP, ORDER_STATUS.ON_THE_WAY],
    [ORDER_STATUS.ON_THE_WAY, ORDER_STATUS.DELIVERED],
  ],
  // Customers never drive the lifecycle forward; cancellation is handled by
  // the dedicated policy in orderStore (canCancelOrder).
  [ROLES.CUSTOMER]: [],
  // Admin is checked via isOverrideRole, not this table.
  [ROLES.ADMIN]: [],
};

/** Which single role is responsible for advancing an order in this state. */
export const STATUS_OWNER = {
  [ORDER_STATUS.PENDING]: ROLES.VENDOR,
  [ORDER_STATUS.CONFIRMED]: ROLES.VENDOR,
  [ORDER_STATUS.PREPARING]: ROLES.VENDOR,
  [ORDER_STATUS.READY]: ROLES.DRIVER,
  [ORDER_STATUS.PICKED_UP]: ROLES.DRIVER,
  [ORDER_STATUS.ON_THE_WAY]: ROLES.DRIVER,
  [ORDER_STATUS.DELIVERED]: null,
  [ORDER_STATUS.CANCELLED]: null,
};

export const isOverrideRole = (role) => role === ROLES.ADMIN;

// Order lifecycle steps for stepper
export const ORDER_LIFECYCLE = [
  ORDER_STATUS.PENDING,
  ORDER_STATUS.CONFIRMED,
  ORDER_STATUS.PREPARING,
  ORDER_STATUS.READY,
  ORDER_STATUS.PICKED_UP,
  ORDER_STATUS.ON_THE_WAY,
  ORDER_STATUS.DELIVERED,
];

export const canTransition = (from, to) =>
  STATUS_TRANSITIONS[from]?.includes(to) ?? false;

/**
 * Authorises a transition for a specific actor.
 *
 * Hiding a button is not access control — every store action that changes an
 * order status routes through this, so a driver cannot mark food "preparing"
 * even by calling the action directly.
 */
export const canRoleTransition = ({ role, from, to }) => {
  if (!canTransition(from, to)) {
    return {
      allowed: false,
      reason: `An order can't go from ${STATUS_LABELS[from] || from} to ${
        STATUS_LABELS[to] || to
      }.`,
    };
  }

  // Admin override: any structurally valid transition.
  if (isOverrideRole(role)) return { allowed: true, override: true };

  const permitted = ROLE_TRANSITIONS[role] || [];
  const allowed = permitted.some(([f, t]) => f === from && t === to);

  if (allowed) return { allowed: true };

  const owner = STATUS_OWNER[from];
  return {
    allowed: false,
    reason: owner
      ? `Only the ${owner} can move this order on from ${
          STATUS_LABELS[from] || from
        }.`
      : "This order can no longer be changed.",
  };
};

export const getStatusIndex = (status) => ORDER_LIFECYCLE.indexOf(status);

export const isStatusCompleted = (status, targetStatus) => {
  const statusIdx = ORDER_LIFECYCLE.indexOf(status);
  const targetIdx = ORDER_LIFECYCLE.indexOf(targetStatus);
  return statusIdx > targetIdx;
};
