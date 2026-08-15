import { describe, it, expect, beforeEach } from "vitest";
import {
  ORDER_STATUS,
  canTransition,
  getStatusIndex,
} from "@/constants/orderStatus";
import useOrderStore from "@/store/orderStore";
import useDriverStore from "@/store/driverStore";
import useCartStore from "@/store/cartStore";
import useAuthStore from "@/store/authStore";
import { MOCK_DRIVERS } from "@/constants/mockData";
import { MOCK_USERS } from "@/constants/roles";
import { MARKETPLACE_PRODUCTS, RESTAURANTS } from "@/constants/marketplaceData";

const resetStores = () => {
  useOrderStore.setState({
    orders: [],
    assignmentStatusByOrder: {},
    cancellationAttemptsByOrder: {},
    cancellationHistory: [],
  });
  useDriverStore.setState({
    drivers: MOCK_DRIVERS.map((d) => ({
      ...d,
      status: d.status ?? "online",
      availability: "free",
      activeOrdersCount: 0,
      blocked: false,
      currentLocation: { lat: d.lat, lng: d.lng },
    })),
  });
  useCartStore.setState({ items: [], restaurantId: null });
  useAuthStore.setState({ users: MOCK_USERS, user: null, isAuthenticated: false });
};

beforeEach(resetStores);

describe("order status transitions", () => {
  it("allows only the next step in the lifecycle", () => {
    expect(canTransition(ORDER_STATUS.PENDING, ORDER_STATUS.CONFIRMED)).toBe(true);
    expect(canTransition(ORDER_STATUS.CONFIRMED, ORDER_STATUS.PREPARING)).toBe(true);
    expect(canTransition(ORDER_STATUS.PENDING, ORDER_STATUS.DELIVERED)).toBe(false);
    expect(canTransition(ORDER_STATUS.READY, ORDER_STATUS.ON_THE_WAY)).toBe(false);
  });

  it("treats delivered and cancelled as terminal", () => {
    expect(canTransition(ORDER_STATUS.DELIVERED, ORDER_STATUS.PENDING)).toBe(false);
    expect(canTransition(ORDER_STATUS.CANCELLED, ORDER_STATUS.CONFIRMED)).toBe(false);
  });

  it("cannot cancel an order that is already on its way", () => {
    expect(canTransition(ORDER_STATUS.ON_THE_WAY, ORDER_STATUS.CANCELLED)).toBe(false);
  });

  it("orders the lifecycle for the stepper", () => {
    expect(getStatusIndex(ORDER_STATUS.PENDING)).toBeLessThan(
      getStatusIndex(ORDER_STATUS.DELIVERED),
    );
  });
});

describe("cancellation policy and refunds", () => {
  const seedOrder = (status, total = 100) => {
    const order = useOrderStore.getState().createOrder({
      customerId: "u1",
      restaurantId: "r1",
      items: [{ id: "r1-p1", name: "Burger", price: total, quantity: 1 }],
      total,
    });
    useOrderStore.setState((s) => ({
      orders: s.orders.map((o) => (o.id === order.id ? { ...o, status } : o)),
    }));
    return order.id;
  };

  it("refunds in full while the order is still pending", () => {
    const id = seedOrder(ORDER_STATUS.PENDING);
    const result = useOrderStore.getState().requestOrderCancellation(id, {
      actorRole: "customer",
      reason: "Changed my mind",
    });
    expect(result.success).toBe(true);
    expect(result.partialRefundAmount).toBe(100);
  });

  it("requires acknowledgement once the kitchen is preparing", () => {
    const id = seedOrder(ORDER_STATUS.PREPARING);
    const blocked = useOrderStore.getState().requestOrderCancellation(id, {
      actorRole: "customer",
    });
    expect(blocked.success).toBe(false);
    expect(blocked.requiresWarning).toBe(true);

    const confirmed = useOrderStore.getState().requestOrderCancellation(id, {
      actorRole: "customer",
      acknowledgePreparing: true,
    });
    expect(confirmed.success).toBe(true);
    expect(confirmed.partialRefundAmount).toBe(50);
  });

  it("refuses a customer cancellation once the order is out for delivery", () => {
    const id = seedOrder(ORDER_STATUS.ON_THE_WAY);
    const result = useOrderStore.getState().requestOrderCancellation(id, {
      actorRole: "customer",
    });
    expect(result.success).toBe(false);
  });

  it("lets an admin override at any stage", () => {
    const id = seedOrder(ORDER_STATUS.ON_THE_WAY);
    const result = useOrderStore.getState().requestOrderCancellation(id, {
      actorRole: "admin",
      isAdminOverride: true,
      reason: "Operational decision",
    });
    expect(result.success).toBe(true);
  });
});

describe("driver claiming an unassigned order", () => {
  // An order only becomes claimable once the restaurant has accepted it.
  const makeUnassignedOrder = (status = ORDER_STATUS.CONFIRMED) => {
    const order = useOrderStore.getState().createOrder({
      customerId: "u1",
      restaurantId: "r1",
      items: [{ id: "r1-p1", name: "Burger", price: 20, quantity: 1 }],
      total: 20,
    });
    useOrderStore.setState((s) => ({
      orders: s.orders.map((o) =>
        o.id === order.id
          ? {
              ...o,
              status,
              driverId: null,
              driver: null,
              awaitingDriverResponse: false,
            }
          : o,
      ),
    }));
    return order.id;
  };

  it("refuses a pending order the restaurant has not accepted", () => {
    const id = makeUnassignedOrder(ORDER_STATUS.PENDING);
    const result = useOrderStore.getState().driverClaimOrder(id, "d1");

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/hasn't accepted/i);
    expect(useOrderStore.getState().getOrderById(id).driverId).toBeNull();
  });

  it("does not advance the order status when claimed", () => {
    const id = makeUnassignedOrder(ORDER_STATUS.PREPARING);
    useOrderStore.getState().driverClaimOrder(id, "d1");

    // Claiming decides who delivers; the kitchen still owns the status.
    expect(useOrderStore.getState().getOrderById(id).status).toBe(
      ORDER_STATUS.PREPARING,
    );
  });

  it("assigns the order to the claiming driver", () => {
    const id = makeUnassignedOrder();
    const result = useOrderStore.getState().driverClaimOrder(id, "d1");

    expect(result.success).toBe(true);
    const order = useOrderStore.getState().getOrderById(id);
    expect(order.driverId).toBe("d1");
    // Claimed voluntarily, so there is no accept/reject round trip.
    expect(order.awaitingDriverResponse).toBe(false);
  });

  it("refuses a second driver claiming the same order", () => {
    const id = makeUnassignedOrder();
    expect(useOrderStore.getState().driverClaimOrder(id, "d1").success).toBe(true);

    const second = useOrderStore.getState().driverClaimOrder(id, "d2");
    expect(second.success).toBe(false);
    expect(useOrderStore.getState().getOrderById(id).driverId).toBe("d1");
  });

  it("refuses an offline driver", () => {
    const id = makeUnassignedOrder();
    useDriverStore.getState().setStatus("d1", "offline");

    const result = useOrderStore.getState().driverClaimOrder(id, "d1");
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/online/i);
  });

  it("refuses a blocked driver", () => {
    const id = makeUnassignedOrder();
    useDriverStore.getState().toggleBlock("d1");

    expect(useOrderStore.getState().driverClaimOrder(id, "d1").success).toBe(false);
  });

  it("increments the driver's active order count", () => {
    const id = makeUnassignedOrder();
    useOrderStore.getState().driverClaimOrder(id, "d1");
    expect(useDriverStore.getState().getDriverById("d1").activeOrdersCount).toBe(1);
  });
});

describe("driver profile resolution", () => {
  it("resolves a driver from their own user account", () => {
    const driverUser = MOCK_USERS.find((u) => u.id === "u2");
    const driver = useDriverStore.getState().getDriverByUser(driverUser);
    expect(driver?.id).toBe("d1");
  });

  it("returns null rather than someone else's profile when unlinked", () => {
    const stranger = { id: "u999", role: "driver", name: "Nobody" };
    expect(useDriverStore.getState().getDriverByUser(stranger)).toBeNull();
  });

  it("returns null for a missing user", () => {
    expect(useDriverStore.getState().getDriverByUser(null)).toBeNull();
  });
});

describe("cart restaurant conflict", () => {
  const burger = MARKETPLACE_PRODUCTS.find((p) => p.restaurantId === "r1");
  const pizza = MARKETPLACE_PRODUCTS.find((p) => p.restaurantId === "r3");

  it("accepts items from the same restaurant", () => {
    expect(useCartStore.getState().addItem(burger).success).toBe(true);
    const second = MARKETPLACE_PRODUCTS.filter(
      (p) => p.restaurantId === "r1",
    )[1];
    expect(useCartStore.getState().addItem(second).success).toBe(true);
    expect(useCartStore.getState().items).toHaveLength(2);
  });

  it("reports a conflict for a different restaurant and adds nothing", () => {
    useCartStore.getState().addItem(burger);
    const result = useCartStore.getState().addItem(pizza);

    expect(result.success).toBe(false);
    expect(result.conflict).toBe(true);
    expect(useCartStore.getState().items).toHaveLength(1);
    expect(useCartStore.getState().restaurantId).toBe("r1");
  });

  it("clears the restaurant binding when the cart empties", () => {
    useCartStore.getState().addItem(burger);
    useCartStore.getState().removeItem(burger.id);
    expect(useCartStore.getState().restaurantId).toBeNull();
  });
});

describe("every catalogue product belongs to a restaurant", () => {
  it("has no orphaned products", () => {
    const restaurantIds = new Set(RESTAURANTS.map((r) => r.id));
    const orphans = MARKETPLACE_PRODUCTS.filter(
      (p) => !p.restaurantId || !restaurantIds.has(p.restaurantId),
    );
    expect(orphans).toEqual([]);
  });

  it("gives every restaurant real pickup coordinates", () => {
    const missing = RESTAURANTS.filter(
      (r) =>
        !Number.isFinite(r.coordinates?.lat) ||
        !Number.isFinite(r.coordinates?.lng),
    );
    expect(missing).toEqual([]);
  });

  it("does not place every restaurant at the same point", () => {
    const unique = new Set(
      RESTAURANTS.map((r) => `${r.coordinates.lat},${r.coordinates.lng}`),
    );
    expect(unique.size).toBe(RESTAURANTS.length);
  });
});

describe("account persistence", () => {
  it("keeps a registered account available for a later sign-in", async () => {
    const auth = useAuthStore.getState();
    const registration = await auth.register({
      name: "New Person",
      email: "new.person@example.com",
      password: "secret123",
    });
    expect(registration.success).toBe(true);

    useAuthStore.getState().logout();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);

    const signIn = await useAuthStore
      .getState()
      .login("new.person@example.com", "secret123");
    expect(signIn.success).toBe(true);
    expect(signIn.user.email).toBe("new.person@example.com");
  });

  it("rejects a duplicate email", async () => {
    const result = await useAuthStore.getState().register({
      name: "Impostor",
      email: "customer@demo.com",
      password: "secret123",
    });
    expect(result.success).toBe(false);
  });

  it("only ever creates customer accounts from public signup", async () => {
    const result = await useAuthStore.getState().register({
      name: "Would-be Admin",
      email: "sneaky@example.com",
      password: "secret123",
      role: "admin",
    });
    expect(result.success).toBe(true);
    expect(result.user.role).toBe("customer");
  });

  it("never exposes the password on the session user", async () => {
    const result = await useAuthStore
      .getState()
      .login("customer@demo.com", "demo123");
    expect(result.user).not.toHaveProperty("password");
  });

  it("persists profile edits back to the user table", async () => {
    await useAuthStore.getState().login("customer@demo.com", "demo123");
    useAuthStore.getState().updateProfile({ phone: "+1 555-9999" });

    const stored = useAuthStore.getState().getUserById("u1");
    expect(stored.phone).toBe("+1 555-9999");
    expect(useAuthStore.getState().user.phone).toBe("+1 555-9999");
  });
});
