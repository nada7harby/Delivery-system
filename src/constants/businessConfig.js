// Central business rules. These were previously hardcoded across cartStore,
// orderStore, trackingStore and the driver pages, which made them impossible to
// change consistently (and impossible to expose in admin settings).
export const BUSINESS_CONFIG = {
  currency: "USD",

  // Cart / checkout
  taxRate: 0.08,
  baseDeliveryFee: 3.99,
  freeDeliveryThreshold: 30,

  // Driver payout
  driverCommissionRate: 0.15,
  driverBaseFeePerDelivery: 2.5,
  // Paid per unit of the simulated coordinate distance used by the mock maps.
  driverDistanceFeeRate: 12,

  // Operations
  defaultExpectedDeliveryMinutes: 30,
  delayThresholdMinutes: 30,
  locationStaleSeconds: 20,
  stuckStatusMinutes: 20,
  maxAssignmentAttempts: 6,
  assignmentRetryIntervalMs: 5000,
  driverResponseTimeoutMs: 15000,

  // Cancellation refund policy, keyed by the status the order was in when the
  // cancellation was requested.
  refundRates: {
    pending: 1,
    confirmed: 0.8,
    preparing: 0.5,
  },
};

export default BUSINESS_CONFIG;
