import { describe, it, expect, beforeEach } from "vitest";
import { ORDER_STATUS } from "@/constants/orderStatus";
import useOrderStore from "@/store/orderStore";
import useDriverStore from "@/store/driverStore";
import { MOCK_DRIVERS } from "@/constants/mockData";
import { buildSeedOrders } from "@/constants/seedOrders";
import { getAssignmentDisplay } from "@/utils/assignmentDisplay";

const resetStores = (orders = []) => {
  useOrderStore.setState({
    orders,
    assignmentStatusByOrder: {},
    cancellationAttemptsByOrder: {},
    cancellationHistory: [],
  });
  useDriverStore.setState({
    drivers: MOCK_DRIVERS.map((d) => ({
      ...d,
      status: "online",
      availability: "free",
      activeOrdersCount: 0,
      blocked: false,
      currentLocation: { lat: d.lat, lng: d.lng },
    })),
  });
};

const store = () => useOrderStore.getState();

beforeEach(() => resetStores());

describe("assignment display", () => {
  it("shows ORD-DEMO-A10 (cancelled, never assigned) as a dash, not Searching", () => {
    const a10 = buildSeedOrders().find((o) => o.id === "ORD-DEMO-A10");
    expect(a10.status).toBe(ORDER_STATUS.CANCELLED);
    expect(a10.driverId).toBeNull();

    const display = getAssignmentDisplay(a10, null);
    expect(display.kind).toBe("none");
    expect(display.label).toBe("—");
    expect(display.terminal).toBe(true);
  });

  it("stays terminal even if a stale 'searching' status was recorded", () => {
    const order = { status: ORDER_STATUS.CANCELLED, driverId: null };
    expect(getAssignmentDisplay(order, { state: "searching" }).kind).toBe("none");
  });

  it("shows 'Assignment stopped' and keeps the driver when cancelled after assignment", () => {
    const order = {
      status: ORDER_STATUS.CANCELLED,
      driverId: "d1",
      driver: { id: "d1", name: "Bob Smith" },
      autoAssigned: true,
    };
    const display = getAssignmentDisplay(order);
    expect(display.kind).toBe("stopped");
    expect(display.label).toBe("Assignment stopped");
  });

  it("does not claim a search is running before the restaurant confirms", () => {
    expect(
      getAssignmentDisplay({ status: ORDER_STATUS.PENDING, driverId: null }).kind,
    ).toBe("awaiting_restaurant");
  });

  it("shows Searching only while dispatch is retrying", () => {
    const order = { status: ORDER_STATUS.CONFIRMED, driverId: null };
    expect(getAssignmentDisplay(order, { state: "searching" }).label).toBe("Searching");
    expect(getAssignmentDisplay(order, null).label).toBe("Awaiting driver");
  });
});

describe("cancellation ends assignment at the source", () => {
  const placeConfirmedOrderWithDriver = () => {
    const order = store().createOrder({
      customerId: "u1",
      restaurantId: "r1",
      items: [{ id: "r1-p1", name: "Burger", price: 20, quantity: 1 }],
      total: 20,
    });
    store().vendorConfirmOrder(order.id, { restaurantId: "r1" });
    return store().getOrderById(order.id);
  };

  it("cancelling clears the pending driver response", () => {
    const assigned = placeConfirmedOrderWithDriver();
    expect(assigned.driverId).toBeTruthy();
    expect(assigned.awaitingDriverResponse).toBe(true);

    const result = store().requestOrderCancellation(assigned.id, {
      actorRole: "admin",
      isAdminOverride: true,
    });
    expect(result.success).toBe(true);

    const cancelled = store().getOrderById(assigned.id);
    expect(cancelled.awaitingDriverResponse).toBe(false);
    expect(store().getAssignmentStatus(assigned.id).state).toBe("cancelled");
    // Historical driver details are preserved.
    expect(cancelled.driverId).toBe(assigned.driverId);
    expect(getAssignmentDisplay(cancelled).kind).toBe("stopped");
  });

  it("a late driver reject on a cancelled order changes nothing", () => {
    const assigned = placeConfirmedOrderWithDriver();
    store().requestOrderCancellation(assigned.id, {
      actorRole: "admin",
      isAdminOverride: true,
    });

    const reject = store().driverRejectOrder(assigned.id, assigned.driverId);
    expect(reject.success).toBe(false);

    const after = store().getOrderById(assigned.id);
    expect(after.driverId).toBe(assigned.driverId);
    expect(store().getAssignmentStatus(assigned.id).state).toBe("cancelled");
  });

  it("refuses admin (re)assignment and driver accept on a cancelled order", () => {
    const assigned = placeConfirmedOrderWithDriver();
    store().requestOrderCancellation(assigned.id, {
      actorRole: "admin",
      isAdminOverride: true,
    });

    expect(store().assignDriverByAdmin(assigned.id, "d2").success).toBe(false);
    expect(store().driverAcceptOrder(assigned.id, assigned.driverId).success).toBe(false);
    expect(store().runSmartAssignment(assigned.id).success).toBe(false);
    expect(store().getOrderById(assigned.id).driverId).toBe(assigned.driverId);
  });
});
