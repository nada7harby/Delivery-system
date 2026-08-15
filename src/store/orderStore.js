import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  ORDER_STATUS,
  canTransition,
  canRoleTransition,
  STATUS_LABELS,
} from "@/constants/orderStatus";
import { ROLES } from "@/constants/roles";
import useDriverStore from "@/store/driverStore";
import { socket } from "@/services";
import { selectBestDriver } from "@/utils/assignment";

// v3 adds vendor lifecycle fields (confirmedAt, preparingAt, readyAt,
// prepMinutes, rejection metadata) and decouples driver assignment from the
// status change, so older persisted orders are re-seeded.
const ORDERS_PERSIST_VERSION = 3;

const ASSIGNMENT_RETRY_INTERVAL_MS = 5000;
// Bounded retries. The previous implementation rescheduled itself forever when
// no driver was free, leaving a timer per unassigned order running for the
// lifetime of the tab.
const MAX_ASSIGNMENT_ATTEMPTS = 6;
const DRIVER_RESPONSE_TIMEOUT_MS = 15000;
const DEFAULT_EXPECTED_DELIVERY_MINUTES = 30;
const CONDITIONAL_CANCELLATION_STATUSES = new Set([ORDER_STATUS.PREPARING]);
const ALLOWED_CANCELLATION_STATUSES = new Set([
  ORDER_STATUS.PENDING,
  ORDER_STATUS.CONFIRMED,
]);
// A driver may take an order once the restaurant has accepted it, and until
// somebody has collected it.
const CLAIMABLE_STATUSES = new Set([
  ORDER_STATUS.CONFIRMED,
  ORDER_STATUS.PREPARING,
  ORDER_STATUS.READY,
]);
const DEFAULT_PICKUP_LOCATION = {
  lat: 40.7128,
  lng: -74.006,
  name: "Restaurant HQ",
};

// Human-readable default timeline copy, so a completed order reads as a story
// rather than a list of enum values.
const DEFAULT_TIMELINE_NOTES = {
  [ORDER_STATUS.PENDING]: "Order placed",
  [ORDER_STATUS.CONFIRMED]: "Restaurant confirmed the order",
  [ORDER_STATUS.PREPARING]: "Restaurant started preparing",
  [ORDER_STATUS.READY]: "Order ready for pickup",
  [ORDER_STATUS.PICKED_UP]: "Driver picked up the order",
  [ORDER_STATUS.ON_THE_WAY]: "Driver is on the way",
  [ORDER_STATUS.DELIVERED]: "Order delivered",
  [ORDER_STATUS.CANCELLED]: "Order cancelled",
};

const addMinutesToIso = (isoDate, minutes) =>
  new Date(new Date(isoDate).getTime() + minutes * 60 * 1000).toISOString();

const resolveRefundRate = (status) => {
  if (status === ORDER_STATUS.PENDING) return 1;
  if (status === ORDER_STATUS.CONFIRMED) return 0.8;
  if (status === ORDER_STATUS.PREPARING) return 0.5;
  return 0;
};

const retryTimers = new Map();
const driverResponseTimers = new Map();

const clearRetryTimer = (orderId) => {
  const timerId = retryTimers.get(orderId);
  if (timerId) {
    clearTimeout(timerId);
    retryTimers.delete(orderId);
  }
};

const clearDriverResponseTimer = (orderId) => {
  const timerId = driverResponseTimers.get(orderId);
  if (timerId) {
    clearTimeout(timerId);
    driverResponseTimers.delete(orderId);
  }
};

const useOrderStore = create(
  persist(
    (set, get) => ({
      orders: [],
      assignmentStatusByOrder: {},
      cancellationAttemptsByOrder: {},
      cancellationHistory: [],
      isLoading: false,
      error: null,

      setAssignmentStatus: (orderId, patch) => {
        set((state) => ({
          assignmentStatusByOrder: {
            ...state.assignmentStatusByOrder,
            [orderId]: {
              ...(state.assignmentStatusByOrder[orderId] || {}),
              ...patch,
              updatedAt: new Date().toISOString(),
            },
          },
        }));
      },

      getAssignmentStatus: (orderId) =>
        get().assignmentStatusByOrder[orderId] || null,

      // Create a new order
      createOrder: (orderData) => {
        const now = new Date().toISOString();
        const expectedMinutes =
          orderData.expectedDeliveryMinutes ||
          orderData.estimatedTime ||
          DEFAULT_EXPECTED_DELIVERY_MINUTES;

        const order = {
          id: `ORD-${Date.now()}`,
          ...orderData,
          totalPrice: orderData.totalPrice ?? orderData.total ?? 0,
          pickupLocation: orderData.pickupLocation || DEFAULT_PICKUP_LOCATION,
          deliveryLocation: orderData.deliveryLocation || {
            lat: 40.7228 + (Math.random() - 0.5) * 0.02,
            lng: -74.016 + (Math.random() - 0.5) * 0.02,
            address: orderData.customerAddress || "Customer address",
          },
          status: ORDER_STATUS.PENDING,
          createdAt: now,
          updatedAt: now,
          // Vendor lifecycle stamps
          confirmedAt: null,
          preparingAt: null,
          readyAt: null,
          pickedUpAt: null,
          prepMinutes: null,
          rejectedByVendor: false,
          assignedAt: null,
          expectedDeliveryTime: addMinutesToIso(now, expectedMinutes),
          actualDeliveryTime: null,
          onTheWayAt: null,
          isDelayed: false,
          delayMinutes: 0,
          delayReason: null,
          riskFlags: [],
          lastLocationUpdateAt: null,
          cancelledAt: null,
          cancelledBy: null,
          cancelReason: null,
          partialRefundAmount: 0,
          cancellationAttemptCount: 0,
          timeline: [
            {
              status: ORDER_STATUS.PENDING,
              timestamp: now,
              note: DEFAULT_TIMELINE_NOTES[ORDER_STATUS.PENDING],
              actorRole: ROLES.CUSTOMER,
            },
          ],
          driverId: null,
          driver: null,
          autoAssigned: false,
          assignmentScore: null,
          awaitingDriverResponse: false,
          rejectedDriverIds: [],
          rating: null,
          estimatedTime:
            orderData.estimatedTime || Math.floor(Math.random() * 20) + 25, // 25-45 min
        };

        set({ orders: [...get().orders, order] });

        // Driver hunting does NOT start here. The restaurant has to accept the
        // order first — dispatching a driver to a kitchen that may reject the
        // order produces wasted trips and a nonsense ETA for the customer.
        get().setAssignmentStatus(order.id, {
          state: "awaiting_vendor",
          message: "Waiting for the restaurant to accept",
          retryCount: 0,
          score: null,
          isAutoAssigned: true,
          lastEvent: "order-created",
        });

        socket.emit("order-created", {
          orderId: order.id,
          customerId: order.customerId,
        });
        socket.emit("heatmap-updated", {
          reason: "order-created",
          orderId: order.id,
          timestamp: now,
        });

        socket.emit("vendor-order-received", {
          orderId: order.id,
          restaurantId: order.restaurantId,
        });

        return order;
      },

      /**
       * Advances an order.
       *
       * `options.actorRole` decides whether the caller is allowed to make this
       * move. Authorisation lives here rather than in the UI, so hiding a
       * button is not the only thing stopping a driver from marking food
       * "preparing". Omitting actorRole falls back to admin-level trust and is
       * reserved for internal/system calls.
       */
      updateOrderStatus: (orderId, newStatus, note = "", options = {}) => {
        const { orders } = get();
        const order = orders.find((o) => o.id === orderId);

        if (!order) return { success: false, error: "Order not found" };

        const actorRole = options.actorRole || ROLES.ADMIN;
        const decision = canRoleTransition({
          role: actorRole,
          from: order.status,
          to: newStatus,
        });

        if (!decision.allowed) {
          return { success: false, error: decision.reason };
        }

        const timeline = [
          ...order.timeline,
          {
            status: newStatus,
            timestamp: new Date().toISOString(),
            note: note || DEFAULT_TIMELINE_NOTES[newStatus] || "",
            actorRole,
          },
        ];

        // Reduce ETA as order progresses
        let estimatedTime = order.estimatedTime;
        if (newStatus === ORDER_STATUS.ON_THE_WAY) estimatedTime = 10;
        if (newStatus === ORDER_STATUS.DELIVERED) estimatedTime = 0;

        const now = new Date().toISOString();
        const onTheWayAt =
          newStatus === ORDER_STATUS.ON_THE_WAY
            ? order.onTheWayAt || now
            : order.onTheWayAt;
        const actualDeliveryTime =
          newStatus === ORDER_STATUS.DELIVERED ? now : order.actualDeliveryTime;
        const isCancellation = newStatus === ORDER_STATUS.CANCELLED;
        const refundRate = resolveRefundRate(order.status);
        const partialRefundAmount = isCancellation
          ? Number((order.total || 0) * refundRate)
          : order.partialRefundAmount;

        // Stage timestamps, used for preparation-time analytics and elapsed
        // counters on the vendor and admin screens.
        const stampFor = (status, existing) =>
          newStatus === status ? existing || now : existing;

        set({
          orders: orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  status: newStatus,
                  updatedAt: now,
                  timeline,
                  estimatedTime,
                  onTheWayAt,
                  actualDeliveryTime,
                  confirmedAt: stampFor(ORDER_STATUS.CONFIRMED, o.confirmedAt),
                  preparingAt: stampFor(ORDER_STATUS.PREPARING, o.preparingAt),
                  readyAt: stampFor(ORDER_STATUS.READY, o.readyAt),
                  pickedUpAt: stampFor(ORDER_STATUS.PICKED_UP, o.pickedUpAt),
                  isDelayed:
                    newStatus === ORDER_STATUS.DELIVERED ||
                    newStatus === ORDER_STATUS.CANCELLED
                      ? false
                      : o.isDelayed,
                  cancelledAt: isCancellation ? now : o.cancelledAt,
                  cancelledBy: isCancellation
                    ? o.cancelledBy || "system"
                    : o.cancelledBy,
                  cancelReason: isCancellation
                    ? o.cancelReason || note || "Order cancelled"
                    : o.cancelReason,
                  partialRefundAmount,
                }
              : o,
          ),
        });

        socket.emit("order-status-update", {
          orderId,
          status: newStatus,
          updatedAt: now,
        });

        if (isCancellation) {
          socket.emit("order-cancelled", {
            orderId,
            statusBeforeCancellation: order.status,
            cancelledAt: now,
            cancelledBy: order.cancelledBy || "system",
            cancelReason: order.cancelReason || note || "Order cancelled",
            driverId: order.driverId,
            customerId: order.customerId,
            partialRefundAmount,
          });
          socket.emit("heatmap-updated", {
            reason: "order-cancelled",
            orderId,
            timestamp: now,
          });
        }

        if (
          newStatus === ORDER_STATUS.DELIVERED ||
          newStatus === ORDER_STATUS.CANCELLED
        ) {
          clearRetryTimer(orderId);
          clearDriverResponseTimer(orderId);

          if (order.driverId) {
            useDriverStore.getState().releaseOrderFromDriver(order.driverId);
          }

          get().setAssignmentStatus(orderId, {
            state:
              newStatus === ORDER_STATUS.DELIVERED ? "completed" : "cancelled",
            message:
              newStatus === ORDER_STATUS.DELIVERED
                ? "Order delivered successfully"
                : "Order cancelled",
          });
        }

        useDriverStore.getState().syncActiveOrderCounts(get().orders);

        return { success: true };
      },

      runSmartAssignment: (orderId, options = {}) => {
        const order = get().getOrderById(orderId);
        if (!order) return { success: false, error: "Order not found" };

        if (
          order.status === ORDER_STATUS.DELIVERED ||
          order.status === ORDER_STATUS.CANCELLED
        ) {
          return { success: false, error: "Order is not assignable" };
        }

        clearRetryTimer(orderId);
        clearDriverResponseTimer(orderId);

        const rejectedDriverIds = new Set(order.rejectedDriverIds || []);
        const candidates = useDriverStore
          .getState()
          .getAssignableDrivers()
          .filter((driver) => !rejectedDriverIds.has(driver.id));

        if (!candidates.length) {
          const retryCount =
            Number(get().assignmentStatusByOrder[orderId]?.retryCount || 0) + 1;
          const exhausted = retryCount >= MAX_ASSIGNMENT_ATTEMPTS;

          get().setAssignmentStatus(orderId, {
            state: exhausted ? "awaiting_driver" : "searching",
            message: exhausted
              ? "No driver available. Waiting for one to come online."
              : "Looking for a nearby driver…",
            retryCount,
            score: null,
            driverId: null,
            lastEvent: options.trigger || "retry",
          });

          // Stop rescheduling once attempts are exhausted. The order parks in
          // `awaiting_driver`, stays visible to admins, and any driver can
          // still claim it from their Available list.
          if (!exhausted) {
            const timerId = setTimeout(() => {
              get().runSmartAssignment(orderId, { trigger: "retry" });
            }, ASSIGNMENT_RETRY_INTERVAL_MS);
            retryTimers.set(orderId, timerId);
          }

          return { success: false, error: "No drivers available" };
        }

        const bestDriver = selectBestDriver(candidates, order.pickupLocation);
        if (!bestDriver) {
          return { success: false, error: "Could not rank drivers" };
        }

        const previousDriverId = order.driverId;
        if (previousDriverId && previousDriverId !== bestDriver.id) {
          useDriverStore.getState().releaseOrderFromDriver(previousDriverId);
        }
        useDriverStore.getState().assignOrderToDriver(bestDriver.id);

        const now = new Date().toISOString();
        const expectedMinutes =
          order.estimatedTime || DEFAULT_EXPECTED_DELIVERY_MINUTES;

        set((state) => ({
          orders: state.orders.map((o) => {
            if (o.id !== orderId) return o;

            // Assignment records who will deliver; it no longer advances the
            // order. The restaurant owns confirmed/preparing/ready, so an
            // assignment must not silently push the order forward.
            const timeline = [
              ...o.timeline,
              {
                status: o.status,
                timestamp: now,
                note: `Driver assigned: ${
                  bestDriver.name
                } (score ${bestDriver.assignmentScore.toFixed(3)})`,
                actorRole: "system",
              },
            ];

            return {
              ...o,
              updatedAt: now,
              timeline,
              driverId: bestDriver.id,
              driver: {
                id: bestDriver.id,
                name: bestDriver.name,
                phone: bestDriver.phone,
                vehicleType: bestDriver.vehicleType,
                rating: bestDriver.rating,
              },
              assignedAt: o.assignedAt || now,
              expectedDeliveryTime:
                o.expectedDeliveryTime || addMinutesToIso(now, expectedMinutes),
              autoAssigned: options.manual ? false : true,
              assignmentScore: bestDriver.assignmentScore,
              awaitingDriverResponse: true,
            };
          }),
        }));

        get().setAssignmentStatus(orderId, {
          state: "assigned",
          message: `Driver assigned: ${bestDriver.name}`,
          retryCount: Number(
            get().assignmentStatusByOrder[orderId]?.retryCount || 0,
          ),
          score: bestDriver.assignmentScore,
          driverId: bestDriver.id,
          nearestDistance: bestDriver.assignmentMeta.distance,
          isAutoAssigned: !options.manual,
          lastEvent: "driver-assigned",
        });

        socket.emit("driver-assigned", {
          orderId,
          driverId: bestDriver.id,
          driverName: bestDriver.name,
          score: bestDriver.assignmentScore,
          autoAssigned: !options.manual,
        });

        const timeoutId = setTimeout(() => {
          get().handleDriverTimeout(orderId, bestDriver.id);
        }, DRIVER_RESPONSE_TIMEOUT_MS);
        driverResponseTimers.set(orderId, timeoutId);

        useDriverStore.getState().syncActiveOrderCounts(get().orders);

        return {
          success: true,
          driver: bestDriver,
          score: bestDriver.assignmentScore,
        };
      },

      // Manual admin assignment
      assignDriverByAdmin: (orderId, driverId) => {
        const order = get().getOrderById(orderId);
        if (!order) return { success: false, error: "Order not found" };

        const driver = useDriverStore.getState().getDriverById(driverId);
        if (!driver) return { success: false, error: "Driver not found" };

        clearRetryTimer(orderId);
        clearDriverResponseTimer(orderId);

        if (order.driverId && order.driverId !== driverId) {
          useDriverStore.getState().releaseOrderFromDriver(order.driverId);
        }
        useDriverStore.getState().assignOrderToDriver(driverId);

        const now = new Date().toISOString();
        const expectedMinutes =
          order.estimatedTime || DEFAULT_EXPECTED_DELIVERY_MINUTES;
        set((state) => ({
          orders: state.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  driverId: driver.id,
                  driver: {
                    id: driver.id,
                    name: driver.name,
                    phone: driver.phone,
                    vehicleType: driver.vehicleType,
                    rating: driver.rating,
                  },
                  assignedAt: o.assignedAt || now,
                  expectedDeliveryTime:
                    o.expectedDeliveryTime ||
                    addMinutesToIso(now, expectedMinutes),
                  // Assigning a driver never advances the order — the
                  // restaurant still owns the kitchen-side states.
                  updatedAt: now,
                  awaitingDriverResponse: false,
                  autoAssigned: false,
                  timeline: [
                    ...o.timeline,
                    {
                      status: o.status,
                      timestamp: now,
                      note: `Admin assigned ${driver.name}`,
                      actorRole: ROLES.ADMIN,
                    },
                  ],
                }
              : o,
          ),
        }));

        get().setAssignmentStatus(orderId, {
          state: "assigned",
          message: `Admin assigned: ${driver.name}`,
          score: null,
          driverId: driver.id,
          isAutoAssigned: false,
          lastEvent: "driver-assigned",
        });

        socket.emit("driver-assigned", {
          orderId,
          driverId: driver.id,
          driverName: driver.name,
          autoAssigned: false,
        });

        useDriverStore.getState().syncActiveOrderCounts(get().orders);
        return { success: true };
      },

      // Backward-compatible assignment API
      assignDriver: (orderId, driverId) =>
        get().assignDriverByAdmin(orderId, driverId),

      /* ── Vendor (restaurant) lifecycle ──────────────────────────────────
       * The restaurant owns pending → confirmed → preparing → ready.
       * Each action verifies the caller owns the order's restaurant, so a
       * vendor cannot touch another kitchen's orders even by calling the
       * store directly.
       * ------------------------------------------------------------------ */

      // Shared ownership guard for every vendor action.
      assertVendorOwnsOrder: (orderId, restaurantId) => {
        const order = get().getOrderById(orderId);
        if (!order) return { ok: false, error: "Order not found" };
        if (!restaurantId) {
          return { ok: false, error: "This account has no restaurant linked." };
        }
        if (order.restaurantId !== restaurantId) {
          return { ok: false, error: "This order belongs to another restaurant." };
        }
        return { ok: true, order };
      },

      /**
       * Accept an incoming order. This is also the point where driver hunting
       * begins — a driver is only dispatched once the kitchen has committed.
       */
      vendorConfirmOrder: (orderId, options = {}) => {
        const guard = get().assertVendorOwnsOrder(orderId, options.restaurantId);
        if (!guard.ok) return { success: false, error: guard.error };

        const prepMinutes = Number(options.prepMinutes) || null;
        const note = prepMinutes
          ? `Restaurant confirmed — about ${prepMinutes} min to prepare`
          : DEFAULT_TIMELINE_NOTES[ORDER_STATUS.CONFIRMED];

        const result = get().updateOrderStatus(
          orderId,
          ORDER_STATUS.CONFIRMED,
          note,
          { actorRole: ROLES.VENDOR },
        );
        if (!result.success) return result;

        if (prepMinutes) {
          get().updateTrackingMeta(orderId, { prepMinutes });
        }

        get().setAssignmentStatus(orderId, {
          state: "searching",
          message: "Looking for a nearby driver…",
          retryCount: 0,
          lastEvent: "vendor-confirmed",
        });

        socket.emit("vendor-order-confirmed", { orderId, prepMinutes });

        // Dispatch now that the kitchen has accepted.
        get().runSmartAssignment(orderId, { trigger: "vendor-confirmed" });

        return { success: true };
      },

      vendorStartPreparing: (orderId, options = {}) => {
        const guard = get().assertVendorOwnsOrder(orderId, options.restaurantId);
        if (!guard.ok) return { success: false, error: guard.error };

        const result = get().updateOrderStatus(
          orderId,
          ORDER_STATUS.PREPARING,
          DEFAULT_TIMELINE_NOTES[ORDER_STATUS.PREPARING],
          { actorRole: ROLES.VENDOR },
        );
        if (result.success) socket.emit("vendor-order-preparing", { orderId });
        return result;
      },

      vendorMarkReady: (orderId, options = {}) => {
        const guard = get().assertVendorOwnsOrder(orderId, options.restaurantId);
        if (!guard.ok) return { success: false, error: guard.error };

        const result = get().updateOrderStatus(
          orderId,
          ORDER_STATUS.READY,
          DEFAULT_TIMELINE_NOTES[ORDER_STATUS.READY],
          { actorRole: ROLES.VENDOR },
        );

        if (result.success) {
          socket.emit("vendor-order-ready", {
            orderId,
            driverId: guard.order.driverId,
          });
          // No driver yet? Try again now that the food is waiting.
          if (!guard.order.driverId) {
            get().runSmartAssignment(orderId, { trigger: "order-ready" });
          }
        }
        return result;
      },

      /**
       * Kitchen cannot fulfil the order. Routed through the existing
       * cancellation machinery rather than a parallel state machine, so
       * refunds, history and analytics all behave the same way.
       */
      vendorRejectOrder: (orderId, options = {}) => {
        const guard = get().assertVendorOwnsOrder(orderId, options.restaurantId);
        if (!guard.ok) return { success: false, error: guard.error };

        const reason = options.reason || "Restaurant could not fulfil the order";
        const result = get().requestOrderCancellation(orderId, {
          actorRole: ROLES.VENDOR,
          actorId: options.actorId || null,
          reason,
          isVendorRejection: true,
        });

        if (result.success) {
          get().updateTrackingMeta(orderId, { rejectedByVendor: true });
          socket.emit("vendor-order-rejected", { orderId, reason });
        }
        return result;
      },

      /** Orders belonging to one restaurant, newest first. */
      getOrdersByRestaurant: (restaurantId) =>
        restaurantId
          ? get()
              .orders.filter((o) => o.restaurantId === restaurantId)
              .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
          : [],

      // A driver picking up an unclaimed order from their Available list.
      // Distinct from assignDriverByAdmin: the driver is acting for themselves,
      // so there is no accept/reject round-trip afterwards.
      driverClaimOrder: (orderId, driverId) => {
        const order = get().getOrderById(orderId);
        if (!order) return { success: false, error: "Order not found" };

        // Re-read state at commit time so two drivers racing for the same order
        // cannot both win — the second one sees a non-null driverId.
        if (order.driverId) {
          return {
            success: false,
            error: "Another driver already took this order.",
          };
        }
        // Claimable once the restaurant has accepted and until it is picked up.
        // A pending order has not been confirmed by the kitchen yet, so there
        // is nothing to collect.
        if (!CLAIMABLE_STATUSES.has(order.status)) {
          return {
            success: false,
            error:
              order.status === ORDER_STATUS.PENDING
                ? "The restaurant hasn't accepted this order yet."
                : "This order is no longer available.",
          };
        }

        const driver = useDriverStore.getState().getDriverById(driverId);
        if (!driver) return { success: false, error: "Driver profile not found" };
        if (driver.blocked) {
          return { success: false, error: "Your account is blocked." };
        }
        if (driver.status !== "online") {
          return { success: false, error: "Go online before taking orders." };
        }
        if ((order.rejectedDriverIds || []).includes(driverId)) {
          return { success: false, error: "You already declined this order." };
        }

        clearRetryTimer(orderId);
        clearDriverResponseTimer(orderId);
        useDriverStore.getState().assignOrderToDriver(driverId);

        const now = new Date().toISOString();
        const expectedMinutes =
          order.estimatedTime || DEFAULT_EXPECTED_DELIVERY_MINUTES;

        set((state) => ({
          orders: state.orders.map((o) =>
            o.id !== orderId
              ? o
              : {
                  ...o,
                  status: ORDER_STATUS.CONFIRMED,
                  updatedAt: now,
                  driverId: driver.id,
                  driver: {
                    id: driver.id,
                    name: driver.name,
                    phone: driver.phone,
                    vehicleType: driver.vehicleType,
                    rating: driver.rating,
                  },
                  assignedAt: now,
                  expectedDeliveryTime:
                    o.expectedDeliveryTime ||
                    addMinutesToIso(now, expectedMinutes),
                  autoAssigned: false,
                  assignmentScore: null,
                  awaitingDriverResponse: false,
                  timeline: [
                    ...o.timeline,
                    {
                      status: ORDER_STATUS.CONFIRMED,
                      timestamp: now,
                      note: `${driver.name} claimed this delivery`,
                    },
                  ],
                },
          ),
        }));

        get().setAssignmentStatus(orderId, {
          state: "accepted",
          message: `Claimed by ${driver.name}`,
          driverId: driver.id,
          score: null,
          isAutoAssigned: false,
          lastEvent: "driver-claimed",
        });

        socket.emit("driver-assigned", {
          orderId,
          driverId: driver.id,
          driverName: driver.name,
          autoAssigned: false,
          claimed: true,
        });

        useDriverStore.getState().syncActiveOrderCounts(get().orders);
        return { success: true, driver };
      },

      driverAcceptOrder: (orderId, driverId) => {
        const order = get().getOrderById(orderId);
        if (!order) return { success: false, error: "Order not found" };
        if (order.driverId !== driverId) {
          return {
            success: false,
            error: "Order is not assigned to this driver",
          };
        }

        clearDriverResponseTimer(orderId);
        set((state) => ({
          orders: state.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  awaitingDriverResponse: false,
                  updatedAt: new Date().toISOString(),
                  timeline: [
                    ...o.timeline,
                    {
                      status: o.status,
                      timestamp: new Date().toISOString(),
                      note: "Driver accepted the assignment",
                    },
                  ],
                }
              : o,
          ),
        }));

        get().setAssignmentStatus(orderId, {
          state: "accepted",
          message: "Driver accepted the order",
          lastEvent: "driver-accepted",
        });

        return { success: true };
      },

      driverRejectOrder: (
        orderId,
        driverId,
        reason = "Driver rejected the assignment",
      ) => {
        const order = get().getOrderById(orderId);
        if (!order) return { success: false, error: "Order not found" };
        if (order.driverId !== driverId) {
          return {
            success: false,
            error: "Order is not assigned to this driver",
          };
        }

        clearDriverResponseTimer(orderId);
        useDriverStore.getState().releaseOrderFromDriver(driverId);

        const now = new Date().toISOString();
        set((state) => ({
          orders: state.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  status: ORDER_STATUS.PENDING,
                  updatedAt: now,
                  driverId: null,
                  driver: null,
                  assignmentScore: null,
                  awaitingDriverResponse: false,
                  assignedAt: null,
                  expectedDeliveryTime: addMinutesToIso(
                    now,
                    o.estimatedTime || DEFAULT_EXPECTED_DELIVERY_MINUTES,
                  ),
                  isDelayed: false,
                  delayMinutes: 0,
                  delayReason: null,
                  riskFlags: [],
                  rejectedDriverIds: [
                    ...new Set([...(o.rejectedDriverIds || []), driverId]),
                  ],
                  timeline: [
                    ...o.timeline,
                    {
                      status: ORDER_STATUS.PENDING,
                      timestamp: now,
                      note: reason,
                    },
                  ],
                }
              : o,
          ),
        }));

        socket.emit("driver-rejected", {
          orderId,
          driverId,
          reason,
        });

        get().setAssignmentStatus(orderId, {
          state: "searching",
          message: "Driver rejected. Reassigning to next best driver...",
          driverId: null,
          score: null,
          lastEvent: "driver-rejected",
        });

        get().runSmartAssignment(orderId, { trigger: "driver-rejected" });
        return { success: true };
      },

      handleDriverTimeout: (orderId, driverId) => {
        const order = get().getOrderById(orderId);
        if (!order) return;
        if (!order.awaitingDriverResponse || order.driverId !== driverId)
          return;

        get().driverRejectOrder(
          orderId,
          driverId,
          "Driver did not respond in time. Reassigning order.",
        );
      },

      handleDriverOffline: (driverId) => {
        const affectedOrders = get().orders.filter(
          (o) =>
            o.driverId === driverId &&
            o.status !== ORDER_STATUS.DELIVERED &&
            o.status !== ORDER_STATUS.CANCELLED,
        );

        affectedOrders.forEach((order) => {
          get().driverRejectOrder(
            order.id,
            driverId,
            "Driver went offline. Reassigning order.",
          );
        });
      },

      // Rate an order
      rateOrder: (orderId, rating, comment = "") => {
        const { orders } = get();
        set({
          orders: orders.map((o) =>
            o.id === orderId ? { ...o, rating, ratingComment: comment } : o,
          ),
        });
      },

      // Cancel order
      cancelOrder: (orderId, options = {}) => {
        return get().requestOrderCancellation(orderId, {
          actorRole: options.actorRole || "system",
          actorId: options.actorId || null,
          reason: options.reason || "Order cancelled",
          acknowledgePreparing: Boolean(options.acknowledgePreparing),
          isAdminOverride: Boolean(options.isAdminOverride),
        });
      },

      canCancelOrder: (order, options = {}) => {
        if (!order) {
          return {
            allowed: false,
            requiresWarning: false,
            message: "Order not found",
          };
        }

        if (order.status === ORDER_STATUS.CANCELLED) {
          return {
            allowed: false,
            requiresWarning: false,
            message: "Order is already cancelled",
          };
        }

        const isAdminOverride = Boolean(options.isAdminOverride);
        const actorRole = options.actorRole || ROLES.CUSTOMER;

        if (isAdminOverride || actorRole === ROLES.ADMIN) {
          return {
            allowed: true,
            requiresWarning: false,
            message: "Admin override cancellation",
          };
        }

        // A restaurant may decline an order it cannot cook, up to the point
        // the food is handed over.
        if (actorRole === ROLES.VENDOR) {
          const rejectable = canTransition(order.status, ORDER_STATUS.CANCELLED);
          return {
            allowed: rejectable,
            requiresWarning: false,
            message: rejectable
              ? "Restaurant rejection"
              : "This order has already left the restaurant.",
          };
        }

        if (ALLOWED_CANCELLATION_STATUSES.has(order.status)) {
          return {
            allowed: true,
            requiresWarning: false,
            message: "Cancellation allowed",
          };
        }

        if (CONDITIONAL_CANCELLATION_STATUSES.has(order.status)) {
          return {
            allowed: true,
            requiresWarning: true,
            message: "Your order is being prepared",
          };
        }

        return {
          allowed: false,
          requiresWarning: false,
          message: "Order cannot be cancelled at this stage",
        };
      },

      requestOrderCancellation: (orderId, options = {}) => {
        const order = get().getOrderById(orderId);
        if (!order) return { success: false, error: "Order not found" };

        const actorRole = options.actorRole || ROLES.CUSTOMER;
        const actorId = options.actorId || null;
        const reason = options.reason || "Cancelled by user";
        const isAdminOverride = Boolean(options.isAdminOverride);
        const decision = get().canCancelOrder(order, {
          actorRole,
          isAdminOverride,
        });

        const attemptTimestamp = new Date().toISOString();
        set((state) => ({
          cancellationAttemptsByOrder: {
            ...state.cancellationAttemptsByOrder,
            [orderId]:
              Number(state.cancellationAttemptsByOrder[orderId] || 0) + 1,
          },
          cancellationHistory: [
            {
              id: `cancel-attempt-${Date.now()}`,
              orderId,
              statusAtAttempt: order.status,
              actorRole,
              actorId,
              reason,
              allowed: decision.allowed,
              attemptedAt: attemptTimestamp,
            },
            ...state.cancellationHistory,
          ].slice(0, 150),
        }));

        if (!decision.allowed) {
          return { success: false, error: decision.message };
        }

        if (
          decision.requiresWarning &&
          !options.acknowledgePreparing &&
          !isAdminOverride
        ) {
          return {
            success: false,
            requiresWarning: true,
            error: decision.message,
          };
        }

        const now = new Date().toISOString();
        const refundRate = resolveRefundRate(order.status);
        const partialRefundAmount = Number((order.total || 0) * refundRate);

        set((state) => ({
          orders: state.orders.map((candidate) =>
            candidate.id !== orderId
              ? candidate
              : {
                  ...candidate,
                  status: ORDER_STATUS.CANCELLED,
                  updatedAt: now,
                  isDelayed: false,
                  cancelledAt: now,
                  cancelledBy: actorRole,
                  cancelReason: reason,
                  partialRefundAmount,
                  cancellationAttemptCount: Number(
                    state.cancellationAttemptsByOrder[orderId] || 0,
                  ),
                  timeline: [
                    ...candidate.timeline,
                    {
                      status: ORDER_STATUS.CANCELLED,
                      timestamp: now,
                      note: `${reason}${
                        actorRole === "admin" ? " (admin override)" : ""
                      }`,
                    },
                  ],
                },
          ),
        }));

        clearRetryTimer(orderId);
        clearDriverResponseTimer(orderId);
        if (order.driverId) {
          useDriverStore.getState().releaseOrderFromDriver(order.driverId);
        }

        get().setAssignmentStatus(orderId, {
          state: "cancelled",
          message: `Cancelled: ${reason}`,
        });

        socket.emit("order-status-update", {
          orderId,
          status: ORDER_STATUS.CANCELLED,
          updatedAt: now,
        });
        socket.emit("order-cancelled", {
          orderId,
          statusBeforeCancellation: order.status,
          cancelledAt: now,
          cancelledBy: actorRole,
          cancelReason: reason,
          driverId: order.driverId,
          customerId: order.customerId,
          partialRefundAmount,
        });
        socket.emit("heatmap-updated", {
          reason: "order-cancelled",
          orderId,
          timestamp: now,
        });

        useDriverStore.getState().syncActiveOrderCounts(get().orders);

        return {
          success: true,
          partialRefundAmount,
          message:
            partialRefundAmount > 0
              ? `Cancellation completed. Refund: $${partialRefundAmount.toFixed(
                  2,
                )}`
              : "Cancellation completed",
        };
      },

      // Get order by id
      getOrderById: (id) => get().orders.find((o) => o.id === id),

      // Get orders by customer
      getOrdersByCustomer: (customerId) =>
        get().orders.filter((o) => o.customerId === customerId),

      // Get orders by driver
      getOrdersByDriver: (driverId) =>
        get().orders.filter(
          (o) => o.driverId === driverId || o.driver?.id === driverId,
        ),

      // Get active orders (not delivered/cancelled)
      getActiveOrders: () =>
        get().orders.filter(
          (o) =>
            o.status !== ORDER_STATUS.DELIVERED &&
            o.status !== ORDER_STATUS.CANCELLED,
        ),

      updateTrackingMeta: (orderId, patch) => {
        set((state) => ({
          orders: state.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  ...patch,
                  updatedAt: patch.updatedAt || o.updatedAt,
                }
              : o,
          ),
        }));
      },

      getDelayedOrders: () => get().orders.filter((o) => o.isDelayed),

      getDelayAnalytics: () => {
        const delayedOrders = get().orders.filter((o) => o.isDelayed);
        const totalDelay = delayedOrders.reduce(
          (sum, order) => sum + Number(order.delayMinutes || 0),
          0,
        );

        return {
          delayedCount: delayedOrders.length,
          averageDelayMinutes:
            delayedOrders.length > 0
              ? Math.round(totalDelay / delayedOrders.length)
              : 0,
        };
      },

      getCancellationAnalytics: () => {
        const { orders, cancellationHistory } = get();
        const cancelledOrders = orders.filter(
          (order) => order.status === ORDER_STATUS.CANCELLED,
        );

        const reasonCounts = cancelledOrders.reduce((acc, order) => {
          const reason = order.cancelReason || "Unspecified";
          acc[reason] = (acc[reason] || 0) + 1;
          return acc;
        }, {});

        const cancelledByCounts = cancelledOrders.reduce((acc, order) => {
          const key = order.cancelledBy || "unknown";
          acc[key] = (acc[key] || 0) + 1;
          return acc;
        }, {});

        const frequentCustomers = cancelledOrders.reduce((acc, order) => {
          const customerKey =
            order.customerId || order.customerName || "unknown";
          acc[customerKey] = (acc[customerKey] || 0) + 1;
          return acc;
        }, {});

        return {
          cancelledCount: cancelledOrders.length,
          totalAttempts: cancellationHistory.length,
          reasonCounts,
          cancelledByCounts,
          riskyCustomers: Object.entries(frequentCustomers)
            .filter(([, count]) => count >= 2)
            .map(([customerId, count]) => ({ customerId, count }))
            .sort((a, b) => b.count - a.count),
        };
      },

      // Filter orders by status
      getOrdersByStatus: (status) =>
        get().orders.filter((o) => o.status === status),

      // Analytics
      getAnalytics: () => {
        const { orders } = get();
        return {
          total: orders.length,
          delivered: orders.filter((o) => o.status === ORDER_STATUS.DELIVERED)
            .length,
          active: orders.filter(
            (o) =>
              o.status !== ORDER_STATUS.DELIVERED &&
              o.status !== ORDER_STATUS.CANCELLED,
          ).length,
          cancelled: orders.filter((o) => o.status === ORDER_STATUS.CANCELLED)
            .length,
          revenue: orders
            .filter((o) => o.status === ORDER_STATUS.DELIVERED)
            .reduce((sum, o) => sum + (o.total || 0), 0),
          pending: orders.filter((o) => o.status === ORDER_STATUS.PENDING)
            .length,
        };
      },

      // Seed sample orders for demo
      seedOrders: (userId) => {
        const { orders } = get();
        if (orders.length > 0) return;

        const sampleOrders = [
          {
            id: "ORD-DEMO001",
            customerId: userId,
            customerName: "Alice Johnson",
            customerAddress: "123 Main St, Springfield",
            restaurantId: "r1",
            restaurantName: "Flame House Grill",
            items: [
              {
                id: "r1-p1",
                name: "Smoked Double Burger",
                price: 14.99,
                quantity: 2,
              },
              {
                id: "r1-p5",
                name: "Iced Peach Tea",
                price: 3.99,
                quantity: 1,
              },
            ],
            subtotal: 33.97,
            deliveryFee: 0,
            tax: 2.72,
            discount: 0,
            tip: 3,
            total: 39.69,
            paymentMethod: "card",
            paymentStatus: "paid",
            transactionId: "txn_demo_001",
            status: ORDER_STATUS.DELIVERED,
            notes: "No onions please",
            createdAt: new Date(Date.now() - 3600000 * 24).toISOString(),
            updatedAt: new Date(Date.now() - 3600000 * 22).toISOString(),
            pickupLocation: {
              lat: 40.7131,
              lng: -74.0072,
              name: "Flame House Grill",
            },
            deliveryLocation: {
              lat: 40.7206,
              lng: -74.0012,
              address: "123 Main St, Springfield",
            },
            driverId: "d1",
            assignedAt: new Date(Date.now() - 3600000 * 23.8).toISOString(),
            expectedDeliveryTime: new Date(
              Date.now() - 3600000 * 22.4,
            ).toISOString(),
            actualDeliveryTime: new Date(
              Date.now() - 3600000 * 22,
            ).toISOString(),
            onTheWayAt: new Date(Date.now() - 3600000 * 22.3).toISOString(),
            isDelayed: false,
            delayMinutes: 0,
            delayReason: null,
            riskFlags: [],
            lastLocationUpdateAt: new Date(
              Date.now() - 3600000 * 22.1,
            ).toISOString(),
            driver: {
              id: "d1",
              name: "Ahmed Driver",
              rating: 4.9,
              vehicleType: "Motorcycle",
              phone: "+20 123-456-7890",
              currentLocation: { lat: 40.7306, lng: -73.9352 }
            },
            autoAssigned: true,
            assignmentScore: -0.72,
            awaitingDriverResponse: false,
            rejectedDriverIds: [],
            rating: 5,
            estimatedTime: 0,
            timeline: [
              {
                status: ORDER_STATUS.PENDING,
                timestamp: new Date(Date.now() - 3600000 * 24).toISOString(),
                note: "Order placed",
              },
              {
                status: ORDER_STATUS.CONFIRMED,
                timestamp: new Date(Date.now() - 3600000 * 23.8).toISOString(),
                note: "Driver assigned",
              },
              {
                status: ORDER_STATUS.PREPARING,
                timestamp: new Date(Date.now() - 3600000 * 23.5).toISOString(),
                note: "Kitchen confirmed",
              },
              {
                status: ORDER_STATUS.DELIVERED,
                timestamp: new Date(Date.now() - 3600000 * 22).toISOString(),
                note: "Delivered",
              },
            ],
          },
          {
            id: "ORD-DEMO002",
            customerId: userId,
            customerName: "Alice Johnson",
            customerAddress: "456 Oak Ave, Springfield",
            restaurantId: "r3",
            restaurantName: "Urban Slice",
            items: [
              {
                id: "r3-p1",
                name: "Truffle Mushroom Pizza",
                price: 16.99,
                quantity: 1,
              },
              {
                id: "r3-p4",
                name: "Tiramisu Cup",
                price: 6.75,
                quantity: 2,
              },
            ],
            subtotal: 30.49,
            deliveryFee: 0,
            tax: 2.44,
            discount: 0,
            tip: 0,
            total: 32.93,
            paymentMethod: "cash",
            paymentStatus: "pending",
            transactionId: null,
            status: ORDER_STATUS.ON_THE_WAY,
            notes: "",
            createdAt: new Date(Date.now() - 1800000).toISOString(),
            updatedAt: new Date(Date.now() - 600000).toISOString(),
            pickupLocation: {
              lat: 40.7156,
              lng: -74.0018,
              name: "Urban Slice",
            },
            deliveryLocation: {
              lat: 40.7228,
              lng: -74.016,
              address: "456 Oak Ave, Springfield",
            },
            driverId: "d2",
            assignedAt: new Date(Date.now() - 1500000).toISOString(),
            expectedDeliveryTime: new Date(Date.now() - 300000).toISOString(),
            actualDeliveryTime: null,
            onTheWayAt: new Date(Date.now() - 600000).toISOString(),
            isDelayed: true,
            delayMinutes: 5,
            delayReason: "ETA passed",
            riskFlags: [],
            lastLocationUpdateAt: new Date(Date.now() - 10000).toISOString(),
            driver: {
              id: "d2",
              name: "Maria Garcia",
              rating: 4.6,
              vehicleType: "Bicycle",
              phone: "+1 555-0104",
              currentLocation: { lat: 40.7188, lng: -74.01 }
            },
            autoAssigned: true,
            assignmentScore: -0.64,
            awaitingDriverResponse: false,
            rejectedDriverIds: [],
            rating: null,
            estimatedTime: 10,
            timeline: [
              {
                status: ORDER_STATUS.PENDING,
                timestamp: new Date(Date.now() - 1800000).toISOString(),
                note: "Order placed",
              },
              {
                status: ORDER_STATUS.CONFIRMED,
                timestamp: new Date(Date.now() - 1500000).toISOString(),
                note: "Driver assigned",
              },
              {
                status: ORDER_STATUS.PREPARING,
                timestamp: new Date(Date.now() - 1200000).toISOString(),
                note: "Preparing",
              },
              {
                status: ORDER_STATUS.ON_THE_WAY,
                timestamp: new Date(Date.now() - 600000).toISOString(),
                note: "On the way",
              },
            ],
          },
        ];

        set({ orders: sampleOrders });
        useDriverStore.getState().syncActiveOrderCounts(sampleOrders);
      },

      clearError: () => set({ error: null }),
      setLoading: (v) => set({ isLoading: v }),
    }),
    {
      name: "delivery-orders",
      version: ORDERS_PERSIST_VERSION,
      migrate: (persisted, version) => {
        // v1 orders reference product ids and a single hardcoded pickup point
        // that no longer exist. Reordering or tracking them would fail, so the
        // demo history is cleared and re-seeded instead.
        if (!persisted || version < ORDERS_PERSIST_VERSION) {
          return {
            orders: [],
            assignmentStatusByOrder: {},
            cancellationAttemptsByOrder: {},
            cancellationHistory: [],
          };
        }
        return persisted;
      },
      partialize: (state) => ({
        orders: state.orders,
        assignmentStatusByOrder: state.assignmentStatusByOrder,
        cancellationAttemptsByOrder: state.cancellationAttemptsByOrder,
        cancellationHistory: state.cancellationHistory,
      }),
    },
  ),
);

export default useOrderStore;
