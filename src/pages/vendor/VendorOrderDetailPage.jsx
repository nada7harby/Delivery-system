import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import clsx from "clsx";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowLeft,
  faCheck,
  faUtensils,
  faBox,
  faClock,
  faUser,
  faPhone,
  faMapMarkerAlt,
  faStickyNote,
  faMotorcycle,
  faTimesCircle,
} from "@/utils/icons";
import { useOrderStore, useAppStore, useAuthStore } from "@/store";
import { useVendorRestaurant } from "@/hooks";
import { Card, Badge, Button, Modal, Stepper } from "@/components";
import { ORDER_STATUS, STATUS_LABELS } from "@/constants";
import { ForbiddenPage } from "@/pages/NotFoundPage";
import VendorShell from "./VendorShell";

const PREP_OPTIONS = [10, 15, 20, 30, 45];

const REJECT_REASONS = [
  "Restaurant too busy",
  "Item unavailable",
  "Closing soon",
  "Unable to fulfil order",
  "Other",
];

const minutesSince = (iso) =>
  iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000)) : 0;

const Row = ({ icon, label, value }) =>
  value ? (
    <div className="flex items-start gap-2.5 text-sm">
      <FontAwesomeIcon
        icon={icon}
        className="text-primary text-xs mt-1 flex-shrink-0"
      />
      <div className="min-w-0">
        <p className="text-[11px] uppercase tracking-wider text-[#9e7272] font-semibold">
          {label}
        </p>
        <p className="text-[#1a0a0a] dark:text-[#f8f8f8] break-words">{value}</p>
      </div>
    </div>
  ) : null;

const VendorOrderDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { restaurant, restaurantId, ownsOrder } = useVendorRestaurant();
  const {
    getOrderById,
    seedOrders,
    vendorConfirmOrder,
    vendorStartPreparing,
    vendorMarkReady,
    vendorRejectOrder,
  } = useOrderStore();
  const { addToast } = useAppStore();

  const [showAccept, setShowAccept] = useState(false);
  const [prepMinutes, setPrepMinutes] = useState(20);
  const [showReject, setShowReject] = useState(false);
  const [rejectReason, setRejectReason] = useState(REJECT_REASONS[0]);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    seedOrders();
  }, [seedOrders]);

  const order = getOrderById(id);

  if (!restaurant) return <VendorShell restaurant={null} />;

  // Cross-restaurant access is refused, not quietly redirected — a vendor
  // typing another restaurant's order id gets a clear 403.
  if (order && !ownsOrder(order)) return <ForbiddenPage />;

  if (!order) {
    return (
      <VendorShell restaurant={restaurant}>
        <div className="text-center py-16">
          <p className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8] mb-3">
            We can't find that order
          </p>
          <Button variant="primary" onClick={() => navigate("/vendor/orders")}>
            Back to orders
          </Button>
        </div>
      </VendorShell>
    );
  }

  const act = async (fn, args, successTitle) => {
    setIsBusy(true);
    await new Promise((r) => setTimeout(r, 300));
    const result = fn(order.id, { restaurantId, ...args });
    setIsBusy(false);

    addToast(
      result.success
        ? { type: "success", title: successTitle }
        : { type: "warning", title: "Couldn't update", message: result.error },
    );
    return result;
  };

  const handleAccept = async () => {
    const result = await act(vendorConfirmOrder, { prepMinutes }, "Order accepted");
    if (result.success) setShowAccept(false);
  };

  const handleReject = async () => {
    const result = await act(
      vendorRejectOrder,
      { reason: rejectReason, actorId: user?.id },
      "Order rejected",
    );
    if (result.success) {
      setShowReject(false);
      navigate("/vendor/orders");
    }
  };

  const elapsed = minutesSince(order.createdAt);
  const inKitchen =
    order.confirmedAt && !order.readyAt ? minutesSince(order.confirmedAt) : null;

  return (
    <VendorShell restaurant={restaurant}>
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="flex items-center gap-3 mb-6 flex-wrap">
          <button
            type="button"
            onClick={() => navigate("/vendor/orders")}
            aria-label="Back to orders"
            className="w-9 h-9 flex items-center justify-center rounded-lg text-[#6b4040] dark:text-[#c9a97a] hover:bg-[#E5D0AC]/50 dark:hover:bg-[#3d1a1a]/50"
          >
            <FontAwesomeIcon icon={faArrowLeft} />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="font-display text-xl font-bold text-[#1a0a0a] dark:text-[#f8f8f8]">
              Order #{order.id.slice(-6).toUpperCase()}
            </h1>
            <p className="text-sm text-[#6b4040] dark:text-[#c9a97a] tabular-nums">
              Placed {elapsed} min ago ·{" "}
              {new Date(order.createdAt).toLocaleTimeString()}
            </p>
          </div>
          <Badge status={order.status} />
        </div>

        <div className="grid lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
            {/* Progress */}
            <Card>
              <h2 className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8] mb-5">
                Progress
              </h2>
              {order.status === ORDER_STATUS.CANCELLED ? (
                <p className="text-center py-4 font-bold text-red-500">
                  <FontAwesomeIcon icon={faTimesCircle} className="mr-2" />
                  Cancelled — {order.cancelReason}
                </p>
              ) : (
                <Stepper currentStatus={order.status} />
              )}
            </Card>

            {/* Items */}
            <Card>
              <h2 className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8] mb-4">
                Items to prepare
              </h2>
              <ul className="divide-y divide-[#E5D0AC]/50 dark:divide-[#3d1a1a]/50">
                {order.items.map((item, i) => (
                  <li key={i} className="flex items-center gap-3 py-3">
                    <span className="w-8 h-8 rounded-lg bg-primary/10 text-primary font-black flex items-center justify-center text-sm flex-shrink-0 tabular-nums">
                      {item.quantity}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-[#1a0a0a] dark:text-[#f8f8f8]">
                        {item.name}
                      </p>
                      {(item.size || item.addons?.length > 0) && (
                        <p className="text-xs text-[#6b4040] dark:text-[#c9a97a]">
                          {[item.size, ...(item.addons || []).map((a) => a.name)]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      )}
                    </div>
                    <span className="font-bold text-primary tabular-nums">
                      ${(item.price * item.quantity).toFixed(2)}
                    </span>
                  </li>
                ))}
              </ul>

              <dl className="mt-4 pt-4 border-t border-[#E5D0AC] dark:border-[#3d1a1a] space-y-1.5 text-sm">
                <div className="flex justify-between text-[#6b4040] dark:text-[#c9a97a]">
                  <dt>Subtotal</dt>
                  <dd className="tabular-nums">${order.subtotal?.toFixed(2)}</dd>
                </div>
                {order.discount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <dt>Discount</dt>
                    <dd className="tabular-nums">−${order.discount.toFixed(2)}</dd>
                  </div>
                )}
                <div className="flex justify-between text-[#6b4040] dark:text-[#c9a97a]">
                  <dt>Tax</dt>
                  <dd className="tabular-nums">${order.tax?.toFixed(2)}</dd>
                </div>
                <div className="flex justify-between text-[#6b4040] dark:text-[#c9a97a]">
                  <dt>Delivery</dt>
                  <dd className="tabular-nums">
                    {order.deliveryFee === 0
                      ? "Free"
                      : `$${order.deliveryFee?.toFixed(2)}`}
                  </dd>
                </div>
                <div className="flex justify-between font-black text-[#1a0a0a] dark:text-[#f8f8f8] text-base pt-1">
                  <dt>Order total</dt>
                  <dd className="text-primary tabular-nums">
                    ${order.total?.toFixed(2)}
                  </dd>
                </div>
              </dl>
            </Card>

            {/* Timeline */}
            <Card>
              <h2 className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8] mb-4">
                Timeline
              </h2>
              <ol className="space-y-3">
                {[...order.timeline].reverse().map((entry, i) => (
                  <li key={i} className="flex items-start gap-3 text-sm">
                    <span
                      className={clsx(
                        "w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-[10px]",
                        i === 0
                          ? "bg-primary text-white"
                          : "bg-primary/10 text-primary",
                      )}
                    >
                      <FontAwesomeIcon icon={faCheck} />
                    </span>
                    <div>
                      <p className="font-semibold text-[#1a0a0a] dark:text-[#f8f8f8]">
                        {STATUS_LABELS[entry.status]}
                        {entry.actorRole && (
                          <span className="ml-2 text-[10px] uppercase tracking-wider text-[#9e7272] font-bold">
                            {entry.actorRole}
                          </span>
                        )}
                      </p>
                      {entry.note && (
                        <p className="text-xs text-[#6b4040] dark:text-[#c9a97a]">
                          {entry.note}
                        </p>
                      )}
                      <p className="text-xs text-[#9e7272] tabular-nums">
                        {new Date(entry.timestamp).toLocaleTimeString()}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </Card>
          </div>

          {/* Side column */}
          <div className="space-y-5">
            {/* Actions */}
            <Card>
              <h2 className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8] mb-4">
                What's next
              </h2>

              {order.status === ORDER_STATUS.PENDING && (
                <div className="space-y-2">
                  <Button
                    variant="success"
                    size="lg"
                    className="w-full"
                    loading={isBusy}
                    onClick={() => setShowAccept(true)}
                    icon={<FontAwesomeIcon icon={faCheck} />}
                  >
                    Accept order
                  </Button>
                  <Button
                    variant="ghost"
                    className="w-full text-red-600"
                    onClick={() => setShowReject(true)}
                  >
                    Reject order
                  </Button>
                </div>
              )}

              {order.status === ORDER_STATUS.CONFIRMED && (
                <Button
                  variant="primary"
                  size="lg"
                  className="w-full"
                  loading={isBusy}
                  onClick={() =>
                    act(vendorStartPreparing, {}, "Preparing started")
                  }
                  icon={<FontAwesomeIcon icon={faUtensils} />}
                >
                  Start preparing
                </Button>
              )}

              {order.status === ORDER_STATUS.PREPARING && (
                <Button
                  variant="primary"
                  size="lg"
                  className="w-full"
                  loading={isBusy}
                  onClick={() => act(vendorMarkReady, {}, "Marked ready")}
                  icon={<FontAwesomeIcon icon={faBox} />}
                >
                  Mark ready for pickup
                </Button>
              )}

              {order.status === ORDER_STATUS.READY && (
                <p className="rounded-xl bg-emerald-50 dark:bg-emerald-900/20 p-3 text-sm text-emerald-700 dark:text-emerald-300">
                  On the pass. The driver takes it from here.
                </p>
              )}

              {[
                ORDER_STATUS.PICKED_UP,
                ORDER_STATUS.ON_THE_WAY,
                ORDER_STATUS.DELIVERED,
              ].includes(order.status) && (
                <p className="rounded-xl bg-[#f8f8f8] dark:bg-[#120606] p-3 text-sm text-[#6b4040] dark:text-[#c9a97a]">
                  This order has left the restaurant.
                </p>
              )}

              {inKitchen !== null && (
                <p className="mt-3 text-xs text-[#9e7272] tabular-nums">
                  <FontAwesomeIcon icon={faClock} className="mr-1" />
                  {inKitchen} min since you accepted
                  {order.prepMinutes && ` · quoted ${order.prepMinutes} min`}
                </p>
              )}
            </Card>

            {/* Customer */}
            <Card>
              <h2 className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8] mb-3">
                Customer
              </h2>
              <div className="space-y-3">
                <Row icon={faUser} label="Name" value={order.customerName} />
                <Row icon={faPhone} label="Phone" value={order.customerPhone} />
                <Row
                  icon={faMapMarkerAlt}
                  label="Delivering to"
                  value={order.customerAddress}
                />
                <Row
                  icon={faStickyNote}
                  label="Notes"
                  value={order.notes || null}
                />
              </div>
            </Card>

            {/* Delivery */}
            <Card>
              <h2 className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8] mb-3">
                Delivery
              </h2>
              {order.driver ? (
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 bg-gradient-brand rounded-full flex items-center justify-center text-white font-bold">
                    {order.driver.name?.[0]}
                  </span>
                  <div className="min-w-0">
                    <p className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8] truncate">
                      {order.driver.name}
                    </p>
                    <p className="text-xs text-[#6b4040] dark:text-[#c9a97a]">
                      {order.driver.vehicleType} · ★ {order.driver.rating}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-[#6b4040] dark:text-[#c9a97a]">
                  <FontAwesomeIcon icon={faMotorcycle} className="mr-2" />
                  {order.status === ORDER_STATUS.PENDING
                    ? "A driver is assigned once you accept."
                    : "Looking for a driver…"}
                </p>
              )}
            </Card>
          </div>
        </div>
      </div>

      {/* Accept with prep estimate */}
      <Modal
        isOpen={showAccept}
        onClose={() => setShowAccept(false)}
        title="Accept this order"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowAccept(false)}>
              Cancel
            </Button>
            <Button variant="success" loading={isBusy} onClick={handleAccept}>
              Accept order
            </Button>
          </>
        }
      >
        <p className="text-sm text-[#6b4040] dark:text-[#c9a97a] mb-4">
          How long will this take to prepare? We'll use it for the customer's
          estimate and to time the driver's arrival.
        </p>
        <div className="flex flex-wrap gap-2">
          {PREP_OPTIONS.map((minutes) => (
            <button
              key={minutes}
              type="button"
              onClick={() => setPrepMinutes(minutes)}
              aria-pressed={prepMinutes === minutes}
              className={clsx(
                "px-4 py-2 rounded-xl text-sm font-bold border-2 transition-colors",
                prepMinutes === minutes
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-[#E5D0AC] dark:border-[#3d1a1a] text-[#6b4040] dark:text-[#c9a97a] hover:border-primary/50",
              )}
            >
              {minutes} min
            </button>
          ))}
        </div>
      </Modal>

      {/* Reject with reason */}
      <Modal
        isOpen={showReject}
        onClose={() => setShowReject(false)}
        title="Reject this order"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowReject(false)}>
              Keep order
            </Button>
            <Button variant="danger" loading={isBusy} onClick={handleReject}>
              Reject and refund
            </Button>
          </>
        }
      >
        <p className="text-sm text-[#6b4040] dark:text-[#c9a97a] mb-4">
          The customer is told straight away and refunded in full. Any driver
          heading over is stood down.
        </p>
        <div className="space-y-2">
          {REJECT_REASONS.map((reason) => (
            <button
              key={reason}
              type="button"
              onClick={() => setRejectReason(reason)}
              aria-pressed={rejectReason === reason}
              className={clsx(
                "w-full p-3 rounded-xl text-left text-sm font-semibold border-2 transition-colors",
                rejectReason === reason
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-[#E5D0AC] dark:border-[#3d1a1a] text-[#6b4040] dark:text-[#c9a97a] hover:border-primary/50",
              )}
            >
              {reason}
            </button>
          ))}
        </div>
      </Modal>
    </VendorShell>
  );
};

export default VendorOrderDetailPage;
