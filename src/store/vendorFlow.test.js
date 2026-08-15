import { describe, it, expect, beforeEach } from "vitest";
import {
  ORDER_STATUS,
  canRoleTransition,
  STATUS_OWNER,
} from "@/constants/orderStatus";
import { ROLES, MOCK_USERS } from "@/constants/roles";
import useOrderStore from "@/store/orderStore";
import useDriverStore from "@/store/driverStore";
import useMarketplaceStore from "@/store/marketplaceStore";
import { MOCK_DRIVERS } from "@/constants/mockData";
import { RESTAURANTS, MARKETPLACE_PRODUCTS } from "@/constants/marketplaceData";

const VENDOR_R1 = MOCK_USERS.find((u) => u.email === "vendor@demo.com");
const VENDOR_R3 = MOCK_USERS.find((u) => u.email === "vendor.pizza@demo.com");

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
      status: "online",
      availability: "free",
      activeOrdersCount: 0,
      blocked: false,
      currentLocation: { lat: d.lat, lng: d.lng },
    })),
  });
  useMarketplaceStore.setState({
    restaurants: RESTAURANTS.map((r) => ({ ...r, isActive: true })),
    products: MARKETPLACE_PRODUCTS.map((p) => ({ ...p })),
  });
};

beforeEach(resetStores);

const createOrderFor = (restaurantId, productId) =>
  useOrderStore.getState().createOrder({
    customerId: "u1",
    customerName: "Alice Johnson",
    restaurantId,
    items: [{ id: productId, name: "Test item", price: 20, quantity: 1 }],
    total: 20,
  });

/* ── Ownership ─────────────────────────────────────────────────────────── */

describe("vendor ↔ restaurant ownership", () => {
  it("resolves the restaurant a vendor owns", () => {
    const restaurant = useMarketplaceStore
      .getState()
      .getRestaurantByVendorUser(VENDOR_R1);
    expect(restaurant?.id).toBe("r1");
  });

  it("gives each vendor a different restaurant", () => {
    const a = useMarketplaceStore.getState().getRestaurantByVendorUser(VENDOR_R1);
    const b = useMarketplaceStore.getState().getRestaurantByVendorUser(VENDOR_R3);
    expect(a.id).not.toBe(b.id);
  });

  it("returns null instead of falling back to the first restaurant", () => {
    const unlinked = { id: "u999", role: ROLES.VENDOR, name: "Unlinked" };
    expect(
      useMarketplaceStore.getState().getRestaurantByVendorUser(unlinked),
    ).toBeNull();
    expect(
      useMarketplaceStore.getState().getRestaurantByVendorUser(null),
    ).toBeNull();
  });

  it("confirms ownership only for the linked restaurant", () => {
    const { isVendorOwner } = useMarketplaceStore.getState();
    expect(isVendorOwner(VENDOR_R1, "r1")).toBe(true);
    expect(isVendorOwner(VENDOR_R1, "r3")).toBe(false);
  });
});

/* ── Cross-restaurant access ───────────────────────────────────────────── */

describe("vendor cannot reach another restaurant's data", () => {
  it("refuses to confirm an order belonging to another restaurant", () => {
    const order = createOrderFor("r3", "r3-p1");

    // Vendor of r1 attempting to act on an r3 order.
    const result = useOrderStore
      .getState()
      .vendorConfirmOrder(order.id, { restaurantId: "r1" });

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/another restaurant/i);
    expect(useOrderStore.getState().getOrderById(order.id).status).toBe(
      ORDER_STATUS.PENDING,
    );
  });

  it("refuses every vendor action across restaurants", () => {
    const order = createOrderFor("r3", "r3-p1");
    const store = useOrderStore.getState();
    const foreign = { restaurantId: "r1" };

    expect(store.vendorStartPreparing(order.id, foreign).success).toBe(false);
    expect(store.vendorMarkReady(order.id, foreign).success).toBe(false);
    expect(store.vendorRejectOrder(order.id, foreign).success).toBe(false);
  });

  it("refuses actions from an account with no restaurant linked", () => {
    const order = createOrderFor("r1", "r1-p1");
    const result = useOrderStore
      .getState()
      .vendorConfirmOrder(order.id, { restaurantId: null });

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/no restaurant/i);
  });

  it("scopes the order list to the vendor's own restaurant", () => {
    createOrderFor("r1", "r1-p1");
    createOrderFor("r3", "r3-p1");

    const r1Orders = useOrderStore.getState().getOrdersByRestaurant("r1");
    expect(r1Orders).toHaveLength(1);
    expect(r1Orders.every((o) => o.restaurantId === "r1")).toBe(true);
  });

  it("scopes the menu to the vendor's own restaurant", () => {
    const menu = useMarketplaceStore.getState().getProductsByRestaurant("r1");
    expect(menu.length).toBeGreaterThan(0);
    expect(menu.every((p) => p.restaurantId === "r1")).toBe(true);
    expect(menu.some((p) => p.restaurantId === "r3")).toBe(false);
  });
});

/* ── Role-based transition permissions ─────────────────────────────────── */

describe("who may move an order between states", () => {
  const allowed = (role, from, to) =>
    canRoleTransition({ role, from, to }).allowed;

  it("lets the vendor run the kitchen-side states", () => {
    expect(allowed(ROLES.VENDOR, ORDER_STATUS.PENDING, ORDER_STATUS.CONFIRMED)).toBe(true);
    expect(allowed(ROLES.VENDOR, ORDER_STATUS.CONFIRMED, ORDER_STATUS.PREPARING)).toBe(true);
    expect(allowed(ROLES.VENDOR, ORDER_STATUS.PREPARING, ORDER_STATUS.READY)).toBe(true);
  });

  it("stops the vendor once the food leaves the kitchen", () => {
    expect(allowed(ROLES.VENDOR, ORDER_STATUS.READY, ORDER_STATUS.PICKED_UP)).toBe(false);
    expect(allowed(ROLES.VENDOR, ORDER_STATUS.ON_THE_WAY, ORDER_STATUS.DELIVERED)).toBe(false);
  });

  it("lets the driver run the delivery-side states", () => {
    expect(allowed(ROLES.DRIVER, ORDER_STATUS.READY, ORDER_STATUS.PICKED_UP)).toBe(true);
    expect(allowed(ROLES.DRIVER, ORDER_STATUS.PICKED_UP, ORDER_STATUS.ON_THE_WAY)).toBe(true);
    expect(allowed(ROLES.DRIVER, ORDER_STATUS.ON_THE_WAY, ORDER_STATUS.DELIVERED)).toBe(true);
  });

  it("stops the driver from cooking", () => {
    expect(allowed(ROLES.DRIVER, ORDER_STATUS.PENDING, ORDER_STATUS.CONFIRMED)).toBe(false);
    expect(allowed(ROLES.DRIVER, ORDER_STATUS.CONFIRMED, ORDER_STATUS.PREPARING)).toBe(false);
    expect(allowed(ROLES.DRIVER, ORDER_STATUS.PREPARING, ORDER_STATUS.READY)).toBe(false);
  });

  it("keeps the customer out of the operational lifecycle", () => {
    expect(allowed(ROLES.CUSTOMER, ORDER_STATUS.PENDING, ORDER_STATUS.CONFIRMED)).toBe(false);
    expect(allowed(ROLES.CUSTOMER, ORDER_STATUS.ON_THE_WAY, ORDER_STATUS.DELIVERED)).toBe(false);
  });

  it("lets admin override any structurally valid step", () => {
    expect(allowed(ROLES.ADMIN, ORDER_STATUS.PENDING, ORDER_STATUS.CONFIRMED)).toBe(true);
    expect(allowed(ROLES.ADMIN, ORDER_STATUS.PREPARING, ORDER_STATUS.READY)).toBe(true);
    expect(allowed(ROLES.ADMIN, ORDER_STATUS.ON_THE_WAY, ORDER_STATUS.DELIVERED)).toBe(true);
  });

  it("never allows a structurally impossible jump, even for admin", () => {
    expect(allowed(ROLES.ADMIN, ORDER_STATUS.PENDING, ORDER_STATUS.DELIVERED)).toBe(false);
  });

  it("names the responsible role for each state", () => {
    expect(STATUS_OWNER[ORDER_STATUS.PENDING]).toBe(ROLES.VENDOR);
    expect(STATUS_OWNER[ORDER_STATUS.PREPARING]).toBe(ROLES.VENDOR);
    expect(STATUS_OWNER[ORDER_STATUS.READY]).toBe(ROLES.DRIVER);
    expect(STATUS_OWNER[ORDER_STATUS.ON_THE_WAY]).toBe(ROLES.DRIVER);
  });
});

/* ── Enforcement at the store, not just the UI ─────────────────────────── */

describe("transition permissions are enforced by the store", () => {
  it("refuses a driver calling updateOrderStatus for a kitchen state", () => {
    const order = createOrderFor("r1", "r1-p1");
    useOrderStore.getState().vendorConfirmOrder(order.id, { restaurantId: "r1" });

    const result = useOrderStore
      .getState()
      .updateOrderStatus(order.id, ORDER_STATUS.PREPARING, "", {
        actorRole: ROLES.DRIVER,
      });

    expect(result.success).toBe(false);
    expect(useOrderStore.getState().getOrderById(order.id).status).toBe(
      ORDER_STATUS.CONFIRMED,
    );
  });

  it("refuses a vendor calling updateOrderStatus for a delivery state", () => {
    const order = createOrderFor("r1", "r1-p1");
    const store = useOrderStore.getState();
    store.vendorConfirmOrder(order.id, { restaurantId: "r1" });
    store.vendorStartPreparing(order.id, { restaurantId: "r1" });
    store.vendorMarkReady(order.id, { restaurantId: "r1" });

    const result = useOrderStore
      .getState()
      .updateOrderStatus(order.id, ORDER_STATUS.PICKED_UP, "", {
        actorRole: ROLES.VENDOR,
      });

    expect(result.success).toBe(false);
    expect(useOrderStore.getState().getOrderById(order.id).status).toBe(
      ORDER_STATUS.READY,
    );
  });

  it("keeps the admin override working", () => {
    const order = createOrderFor("r1", "r1-p1");
    const result = useOrderStore
      .getState()
      .updateOrderStatus(order.id, ORDER_STATUS.CONFIRMED, "Admin override", {
        actorRole: ROLES.ADMIN,
      });

    expect(result.success).toBe(true);
  });
});

/* ── Vendor accept / reject ────────────────────────────────────────────── */

describe("vendor accept and reject", () => {
  it("records the quoted preparation time on accept", () => {
    const order = createOrderFor("r1", "r1-p1");
    useOrderStore
      .getState()
      .vendorConfirmOrder(order.id, { restaurantId: "r1", prepMinutes: 25 });

    const updated = useOrderStore.getState().getOrderById(order.id);
    expect(updated.status).toBe(ORDER_STATUS.CONFIRMED);
    expect(updated.prepMinutes).toBe(25);
    expect(updated.confirmedAt).toBeTruthy();
  });

  it("does not dispatch a driver before the restaurant accepts", () => {
    const order = createOrderFor("r1", "r1-p1");
    expect(useOrderStore.getState().getOrderById(order.id).driverId).toBeNull();
  });

  it("dispatches a driver once the restaurant accepts", () => {
    const order = createOrderFor("r1", "r1-p1");
    useOrderStore.getState().vendorConfirmOrder(order.id, { restaurantId: "r1" });

    expect(useOrderStore.getState().getOrderById(order.id).driverId).toBeTruthy();
  });

  it("cancels and refunds when the restaurant rejects", () => {
    const order = createOrderFor("r1", "r1-p1");
    const result = useOrderStore.getState().vendorRejectOrder(order.id, {
      restaurantId: "r1",
      reason: "Item unavailable",
    });

    expect(result.success).toBe(true);
    const updated = useOrderStore.getState().getOrderById(order.id);
    expect(updated.status).toBe(ORDER_STATUS.CANCELLED);
    expect(updated.cancelReason).toBe("Item unavailable");
    expect(updated.cancelledBy).toBe(ROLES.VENDOR);
    // Rejected before any work started → full refund.
    expect(updated.partialRefundAmount).toBe(20);
  });

  it("cannot reject an order already out for delivery", () => {
    const order = createOrderFor("r1", "r1-p1");
    const store = useOrderStore.getState();
    store.vendorConfirmOrder(order.id, { restaurantId: "r1" });
    store.vendorStartPreparing(order.id, { restaurantId: "r1" });
    store.vendorMarkReady(order.id, { restaurantId: "r1" });

    const driverId = useOrderStore.getState().getOrderById(order.id).driverId;
    useOrderStore
      .getState()
      .updateOrderStatus(order.id, ORDER_STATUS.PICKED_UP, "", {
        actorRole: ROLES.DRIVER,
      });
    expect(driverId).toBeTruthy();

    const result = useOrderStore
      .getState()
      .vendorRejectOrder(order.id, { restaurantId: "r1", reason: "Too busy" });
    expect(result.success).toBe(false);
  });
});

/* ── Menu ownership ────────────────────────────────────────────────────── */

describe("vendor menu management", () => {
  it("adds an item to the vendor's own restaurant", () => {
    const created = useMarketplaceStore.getState().addMenuItem("r1", {
      name: "New Special",
      price: 11.5,
      category: "Specials",
    });

    expect(created.restaurantId).toBe("r1");
    expect(
      useMarketplaceStore.getState().getProductsByRestaurant("r1"),
    ).toContainEqual(expect.objectContaining({ id: created.id }));
  });

  it("makes an item unavailable to customers immediately", () => {
    const item = useMarketplaceStore.getState().getProductsByRestaurant("r1")[0];
    useMarketplaceStore.getState().updateMenuItem(item.id, {
      isAvailable: false,
    });

    const updated = useMarketplaceStore
      .getState()
      .products.find((p) => p.id === item.id);
    expect(updated.isAvailable).toBe(false);
  });

  it("keeps admin and vendor editing the same catalogue", () => {
    const item = useMarketplaceStore.getState().getProductsByRestaurant("r1")[0];
    useMarketplaceStore.getState().updateMenuItem(item.id, { price: 99.99 });

    // Same store backs both the admin menu screen and the vendor menu screen.
    expect(
      useMarketplaceStore
        .getState()
        .getProductsByRestaurant("r1")
        .find((p) => p.id === item.id).price,
    ).toBe(99.99);
  });
});

/* ── Full cross-role lifecycle ─────────────────────────────────────────── */

describe("one order across all four roles", () => {
  it("runs customer → vendor → driver → delivered with a correct timeline", () => {
    // 1. Customer places the order.
    const created = createOrderFor("r1", "r1-p1");
    const id = created.id;
    expect(useOrderStore.getState().getOrderById(id).status).toBe(
      ORDER_STATUS.PENDING,
    );
    expect(useOrderStore.getState().getOrderById(id).driverId).toBeNull();

    // 2. Vendor accepts — this is what triggers driver dispatch.
    expect(
      useOrderStore
        .getState()
        .vendorConfirmOrder(id, { restaurantId: "r1", prepMinutes: 20 }).success,
    ).toBe(true);

    const afterConfirm = useOrderStore.getState().getOrderById(id);
    expect(afterConfirm.status).toBe(ORDER_STATUS.CONFIRMED);
    const driverId = afterConfirm.driverId;
    expect(driverId).toBeTruthy();

    // 3. Vendor cooks.
    expect(
      useOrderStore.getState().vendorStartPreparing(id, { restaurantId: "r1" })
        .success,
    ).toBe(true);
    expect(useOrderStore.getState().getOrderById(id).status).toBe(
      ORDER_STATUS.PREPARING,
    );

    // A driver cannot collect food that is still cooking.
    expect(
      useOrderStore.getState().updateOrderStatus(id, ORDER_STATUS.PICKED_UP, "", {
        actorRole: ROLES.DRIVER,
      }).success,
    ).toBe(false);

    // 4. Vendor marks ready.
    expect(
      useOrderStore.getState().vendorMarkReady(id, { restaurantId: "r1" }).success,
    ).toBe(true);
    expect(useOrderStore.getState().getOrderById(id).status).toBe(
      ORDER_STATUS.READY,
    );

    // 5. Driver takes over.
    const asDriver = (to) =>
      useOrderStore.getState().updateOrderStatus(id, to, "", {
        actorRole: ROLES.DRIVER,
      });

    expect(asDriver(ORDER_STATUS.PICKED_UP).success).toBe(true);
    expect(asDriver(ORDER_STATUS.ON_THE_WAY).success).toBe(true);
    expect(asDriver(ORDER_STATUS.DELIVERED).success).toBe(true);

    const final = useOrderStore.getState().getOrderById(id);
    expect(final.status).toBe(ORDER_STATUS.DELIVERED);
    expect(final.driverId).toBe(driverId);
    expect(final.restaurantId).toBe("r1");

    // Every stage stamped.
    expect(final.confirmedAt).toBeTruthy();
    expect(final.preparingAt).toBeTruthy();
    expect(final.readyAt).toBeTruthy();
    expect(final.pickedUpAt).toBeTruthy();
    expect(final.actualDeliveryTime).toBeTruthy();

    // Timeline is complete, in order, and attributes each step to a role.
    const statuses = final.timeline.map((t) => t.status);
    [
      ORDER_STATUS.PENDING,
      ORDER_STATUS.CONFIRMED,
      ORDER_STATUS.PREPARING,
      ORDER_STATUS.READY,
      ORDER_STATUS.PICKED_UP,
      ORDER_STATUS.ON_THE_WAY,
      ORDER_STATUS.DELIVERED,
    ].forEach((status) => expect(statuses).toContain(status));

    const times = final.timeline.map((t) => new Date(t.timestamp).getTime());
    expect([...times].sort((a, b) => a - b)).toEqual(times);

    const roles = final.timeline.map((t) => t.actorRole).filter(Boolean);
    expect(roles).toContain(ROLES.VENDOR);
    expect(roles).toContain(ROLES.DRIVER);

    // 6. Customer rates the delivered order.
    useOrderStore.getState().rateOrder(id, 5, "Great service");
    expect(useOrderStore.getState().getOrderById(id).rating).toBe(5);

    // The driver is released for the next job.
    expect(
      useDriverStore.getState().getDriverById(driverId).activeOrdersCount,
    ).toBe(0);
  });
});
