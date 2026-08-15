import { ORDER_STATUS } from "@/constants/orderStatus";
import { ROLES } from "@/constants/roles";
import { RESTAURANTS, MARKETPLACE_PRODUCTS } from "@/constants/marketplaceData";

/**
 * Deterministic demo order history.
 *
 * Orders are positioned relative to "now" so the dashboards always look alive,
 * but quantities, prices, drivers and statuses are fixed — no Math.random, so
 * analytics and charts stay stable between renders.
 */

const MINUTE = 60 * 1000;
const minsAgo = (n) => new Date(Date.now() - n * MINUTE).toISOString();

const productById = (id) => MARKETPLACE_PRODUCTS.find((p) => p.id === id);
const restaurantById = (id) => RESTAURANTS.find((r) => r.id === id);

const buildLine = (productId, quantity) => {
  const p = productById(productId);
  return {
    id: p.id,
    name: p.name,
    price: p.price,
    quantity,
    image: p.image,
  };
};

const money = (n) => Math.round(n * 100) / 100;

/** Drop-off points, offset deterministically from each restaurant. */
const dropOffFor = (restaurant, index) => ({
  lat: restaurant.coordinates.lat + 0.008 + index * 0.0022,
  lng: restaurant.coordinates.lng - 0.007 - index * 0.0018,
});

const CUSTOMERS = [
  { id: "u1", name: "Alice Johnson", phone: "+1 555-0101", address: "123 Main St, Downtown" },
  { id: "c2", name: "Daniel Reyes", phone: "+1 555-0210", address: "88 Cedar Ave, Midtown" },
  { id: "c3", name: "Fatima Khan", phone: "+1 555-0211", address: "12 Birch Row, Old Town" },
  { id: "c4", name: "Tom Becker", phone: "+1 555-0212", address: "410 Palm Blvd, North Park" },
  { id: "c5", name: "Lena Park", phone: "+1 555-0213", address: "7 Harbour View, Marina" },
];

/**
 * Each spec becomes a fully-formed order. `ageMinutes` is when it was placed;
 * the stage timestamps are derived backwards from it so elapsed-time counters
 * on the vendor board read sensibly.
 */
const SPECS = [
  // ── r1 Flame House Grill — the vendor demo account's restaurant ──────────
  { key: "A1", r: "r1", c: 0, age: 4, status: ORDER_STATUS.PENDING, lines: [["r1-p1", 2], ["r1-p5", 1]] },
  { key: "A2", r: "r1", c: 1, age: 9, status: ORDER_STATUS.PENDING, lines: [["r1-p3", 1], ["r1-p4", 1]] },
  { key: "A3", r: "r1", c: 2, age: 16, status: ORDER_STATUS.CONFIRMED, prep: 20, lines: [["r1-p2", 1]] },
  { key: "A4", r: "r1", c: 3, age: 24, status: ORDER_STATUS.PREPARING, prep: 20, driver: "d1", lines: [["r1-p1", 1], ["r1-p4", 2]] },
  { key: "A5", r: "r1", c: 4, age: 31, status: ORDER_STATUS.READY, prep: 15, driver: "d2", lines: [["r1-p3", 2]] },
  { key: "A6", r: "r1", c: 1, age: 52, status: ORDER_STATUS.ON_THE_WAY, prep: 18, driver: "d1", lines: [["r1-p2", 2], ["r1-p5", 2]] },
  { key: "A7", r: "r1", c: 0, age: 190, status: ORDER_STATUS.DELIVERED, prep: 17, driver: "d1", rating: 5, tip: 3, lines: [["r1-p1", 1], ["r1-p3", 1]] },
  { key: "A8", r: "r1", c: 2, age: 320, status: ORDER_STATUS.DELIVERED, prep: 22, driver: "d2", rating: 4, tip: 2, lines: [["r1-p4", 3]] },
  { key: "A9", r: "r1", c: 3, age: 460, status: ORDER_STATUS.DELIVERED, prep: 19, driver: "d3", rating: 5, tip: 4, lines: [["r1-p2", 2]] },
  { key: "A10", r: "r1", c: 4, age: 610, status: ORDER_STATUS.CANCELLED, cancelledBy: ROLES.VENDOR, reason: "Item unavailable", lines: [["r1-p1", 1]] },

  // ── r3 Urban Slice — second vendor demo account ──────────────────────────
  { key: "B1", r: "r3", c: 2, age: 6, status: ORDER_STATUS.PENDING, lines: [["r3-p1", 1], ["r3-p5", 2]] },
  { key: "B2", r: "r3", c: 4, age: 19, status: ORDER_STATUS.CONFIRMED, prep: 25, lines: [["r3-p2", 2]] },
  { key: "B3", r: "r3", c: 0, age: 28, status: ORDER_STATUS.PREPARING, prep: 25, driver: "d3", lines: [["r3-p3", 1], ["r3-p4", 2]] },
  { key: "B4", r: "r3", c: 1, age: 44, status: ORDER_STATUS.PICKED_UP, prep: 21, driver: "d6", lines: [["r3-p1", 2]] },
  { key: "B5", r: "r3", c: 3, age: 240, status: ORDER_STATUS.DELIVERED, prep: 23, driver: "d3", rating: 5, tip: 5, lines: [["r3-p2", 1], ["r3-p4", 1]] },
  { key: "B6", r: "r3", c: 2, age: 400, status: ORDER_STATUS.DELIVERED, prep: 20, driver: "d6", rating: 4, tip: 0, lines: [["r3-p3", 2]] },
  { key: "B7", r: "r3", c: 0, age: 520, status: ORDER_STATUS.CANCELLED, cancelledBy: ROLES.CUSTOMER, reason: "Changed my mind", lines: [["r3-p5", 1]] },

  // ── Other restaurants, so admin views are not single-restaurant ──────────
  { key: "C1", r: "r4", c: 1, age: 12, status: ORDER_STATUS.PREPARING, prep: 12, driver: "d2", lines: [["r4-p1", 2], ["r4-p2", 1]] },
  { key: "C2", r: "r4", c: 3, age: 150, status: ORDER_STATUS.DELIVERED, prep: 14, driver: "d2", rating: 4, tip: 1.5, lines: [["r4-p3", 1]] },
  { key: "C3", r: "r6", c: 4, age: 21, status: ORDER_STATUS.READY, prep: 26, driver: "d4", lines: [["r6-p1", 2], ["r6-p3", 1]] },
  { key: "C4", r: "r6", c: 2, age: 275, status: ORDER_STATUS.DELIVERED, prep: 28, driver: "d4", rating: 5, tip: 3.5, lines: [["r6-p2", 1], ["r6-p4", 2]] },
  { key: "C5", r: "r7", c: 0, age: 35, status: ORDER_STATUS.ON_THE_WAY, prep: 15, driver: "d6", lines: [["r7-p1", 3]] },
  { key: "C6", r: "r7", c: 1, age: 330, status: ORDER_STATUS.DELIVERED, prep: 16, driver: "d6", rating: 3, tip: 0, lines: [["r7-p2", 1], ["r7-p3", 1]] },
  { key: "C7", r: "r2", c: 3, age: 60, status: ORDER_STATUS.DELIVERED, prep: 24, driver: "d1", rating: 5, tip: 6, lines: [["r2-p1", 1], ["r2-p3", 1]] },
  { key: "C8", r: "r8", c: 4, age: 90, status: ORDER_STATUS.DELIVERED, prep: 10, driver: "d4", rating: 5, tip: 2, lines: [["r8-p1", 2]] },
];

const DRIVER_SNAPSHOT = {
  d1: { id: "d1", name: "Bob Smith", phone: "+1 555-0102", vehicleType: "Motorcycle", rating: 4.9 },
  d2: { id: "d2", name: "Maria Garcia", phone: "+1 555-0104", vehicleType: "Bicycle", rating: 4.6 },
  d3: { id: "d3", name: "James Lee", phone: "+1 555-0105", vehicleType: "Car", rating: 4.9 },
  d4: { id: "d4", name: "Sofia Rossi", phone: "+1 555-0106", vehicleType: "Scooter", rating: 4.7 },
  d6: { id: "d6", name: "Priya Nair", phone: "+1 555-0108", vehicleType: "Bicycle", rating: 4.8 },
};

const STAGE_ORDER = [
  ORDER_STATUS.PENDING,
  ORDER_STATUS.CONFIRMED,
  ORDER_STATUS.PREPARING,
  ORDER_STATUS.READY,
  ORDER_STATUS.PICKED_UP,
  ORDER_STATUS.ON_THE_WAY,
  ORDER_STATUS.DELIVERED,
];

const STAGE_NOTE = {
  [ORDER_STATUS.PENDING]: "Order placed",
  [ORDER_STATUS.CONFIRMED]: "Restaurant confirmed the order",
  [ORDER_STATUS.PREPARING]: "Restaurant started preparing",
  [ORDER_STATUS.READY]: "Order ready for pickup",
  [ORDER_STATUS.PICKED_UP]: "Driver picked up the order",
  [ORDER_STATUS.ON_THE_WAY]: "Driver is on the way",
  [ORDER_STATUS.DELIVERED]: "Order delivered",
};

const STAGE_ACTOR = {
  [ORDER_STATUS.PENDING]: ROLES.CUSTOMER,
  [ORDER_STATUS.CONFIRMED]: ROLES.VENDOR,
  [ORDER_STATUS.PREPARING]: ROLES.VENDOR,
  [ORDER_STATUS.READY]: ROLES.VENDOR,
  [ORDER_STATUS.PICKED_UP]: ROLES.DRIVER,
  [ORDER_STATUS.ON_THE_WAY]: ROLES.DRIVER,
  [ORDER_STATUS.DELIVERED]: ROLES.DRIVER,
};

const buildOrder = (spec, index) => {
  const restaurant = restaurantById(spec.r);
  const customer = CUSTOMERS[spec.c];
  const items = spec.lines.map(([id, qty]) => buildLine(id, qty));

  const subtotal = money(
    items.reduce((sum, i) => sum + i.price * i.quantity, 0),
  );
  const deliveryFee = subtotal > 30 ? 0 : restaurant.deliveryFee;
  const tax = money(subtotal * 0.08);
  const tip = spec.tip || 0;
  const total = money(subtotal + deliveryFee + tax + tip);

  const createdAt = minsAgo(spec.age);
  const targetIndex = STAGE_ORDER.indexOf(spec.status);
  const isCancelled = spec.status === ORDER_STATUS.CANCELLED;

  // Walk the stages the order actually passed through, spacing them across the
  // time since it was placed.
  const reached = isCancelled
    ? [ORDER_STATUS.PENDING]
    : STAGE_ORDER.slice(0, targetIndex + 1);

  const spanPerStage = Math.max(
    2,
    Math.floor(spec.age / Math.max(reached.length, 1)),
  );

  const timeline = reached.map((status, i) => ({
    status,
    timestamp: minsAgo(Math.max(0, spec.age - i * spanPerStage)),
    note: STAGE_NOTE[status],
    actorRole: STAGE_ACTOR[status],
  }));

  const stamp = (status) =>
    timeline.find((t) => t.status === status)?.timestamp || null;

  if (isCancelled) {
    timeline.push({
      status: ORDER_STATUS.CANCELLED,
      timestamp: minsAgo(Math.max(0, spec.age - 5)),
      note: spec.reason,
      actorRole: spec.cancelledBy,
    });
  }

  const driver = spec.driver ? DRIVER_SNAPSHOT[spec.driver] : null;
  const dropOff = dropOffFor(restaurant, index % 5);
  const lastStamp = timeline[timeline.length - 1].timestamp;

  return {
    id: `ORD-DEMO-${spec.key}`,
    customerId: customer.id,
    customerName: customer.name,
    customerPhone: customer.phone,
    customerAddress: customer.address,

    restaurantId: restaurant.id,
    restaurantName: restaurant.name,
    zoneId: restaurant.zoneId,

    items,
    subtotal,
    deliveryFee,
    tax,
    discount: 0,
    tip,
    total,
    paymentMethod: index % 3 === 0 ? "cash" : "card",
    paymentStatus:
      spec.status === ORDER_STATUS.DELIVERED
        ? "paid"
        : isCancelled
        ? "refunded"
        : index % 3 === 0
        ? "pending"
        : "paid",
    transactionId: index % 3 === 0 ? null : `txn_seed_${spec.key}`,

    status: spec.status,
    notes: spec.c === 0 ? "Please ring the bell." : "",
    createdAt,
    updatedAt: lastStamp,

    pickupLocation: {
      lat: restaurant.coordinates.lat,
      lng: restaurant.coordinates.lng,
      name: restaurant.name,
      address: restaurant.address,
    },
    deliveryLocation: { ...dropOff, address: customer.address },

    confirmedAt: stamp(ORDER_STATUS.CONFIRMED),
    preparingAt: stamp(ORDER_STATUS.PREPARING),
    readyAt: stamp(ORDER_STATUS.READY),
    pickedUpAt: stamp(ORDER_STATUS.PICKED_UP),
    onTheWayAt: stamp(ORDER_STATUS.ON_THE_WAY),
    actualDeliveryTime: stamp(ORDER_STATUS.DELIVERED),
    prepMinutes: spec.prep || null,

    driverId: driver?.id || null,
    driver,
    assignedAt: driver ? stamp(ORDER_STATUS.CONFIRMED) || createdAt : null,
    autoAssigned: Boolean(driver),
    assignmentScore: driver ? -0.6 - index * 0.01 : null,
    awaitingDriverResponse: false,
    rejectedDriverIds: [],

    expectedDeliveryTime: new Date(
      new Date(createdAt).getTime() +
        (restaurant.deliveryTime + (spec.prep || 15)) * MINUTE,
    ).toISOString(),
    estimatedTime: restaurant.deliveryTime,
    isDelayed: false,
    delayMinutes: 0,
    delayReason: null,
    riskFlags: [],
    lastLocationUpdateAt: driver ? lastStamp : null,

    cancelledAt: isCancelled ? minsAgo(Math.max(0, spec.age - 5)) : null,
    cancelledBy: isCancelled ? spec.cancelledBy : null,
    cancelReason: isCancelled ? spec.reason : null,
    rejectedByVendor: isCancelled && spec.cancelledBy === ROLES.VENDOR,
    partialRefundAmount: isCancelled ? total : 0,
    cancellationAttemptCount: isCancelled ? 1 : 0,

    rating: spec.rating || null,
    ratingComment: spec.rating === 5 ? "Great food, quick delivery." : "",

    timeline,
  };
};

export const buildSeedOrders = () => SPECS.map(buildOrder);

export default buildSeedOrders;
