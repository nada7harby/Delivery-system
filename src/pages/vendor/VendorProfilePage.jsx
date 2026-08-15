import { useEffect, useState } from "react";
import clsx from "clsx";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faStore,
  faPhone,
  faMapMarkerAlt,
  faClock,
  faCircle,
} from "@/utils/icons";
import { useMarketplaceStore, useAppStore } from "@/store";
import { useVendorRestaurant } from "@/hooks";
import { Card, Button, Input } from "@/components";
import VendorShell from "./VendorShell";

/**
 * Operating states a restaurant can set for itself.
 * Commission, coverage and ownership stay admin-only.
 */
const SERVICE_STATES = [
  {
    id: "open",
    label: "Open",
    description: "Taking orders as normal.",
    tone: "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-900/25 dark:text-emerald-300",
  },
  {
    id: "busy",
    label: "Busy",
    description: "Still open, but quoting longer preparation times.",
    tone: "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-900/25 dark:text-amber-300",
  },
  {
    id: "closed",
    label: "Closed",
    description: "Not accepting new orders. Your menu stays saved.",
    tone: "bg-gray-100 text-gray-700 border-gray-300 dark:bg-gray-800 dark:text-gray-300",
  },
];

const stateOf = (restaurant) => {
  if ((restaurant.isActive ?? restaurant.isOpen) === false) return "closed";
  return restaurant.isBusy ? "busy" : "open";
};

const VendorProfilePage = () => {
  const { restaurant } = useVendorRestaurant();
  const { updateRestaurant } = useMarketplaceStore();
  const { addToast } = useAppStore();

  const [form, setForm] = useState({
    description: "",
    phone: "",
    openFrom: "",
    openTo: "",
  });
  const [errors, setErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!restaurant) return;
    setForm({
      description: restaurant.description || "",
      phone: restaurant.phone || "",
      openFrom: restaurant.openingHours?.open || "",
      openTo: restaurant.openingHours?.close || "",
    });
  }, [restaurant]);

  if (!restaurant) return <VendorShell restaurant={null} />;

  const currentState = stateOf(restaurant);

  const setServiceState = (next) => {
    updateRestaurant(restaurant.id, {
      isActive: next !== "closed",
      isOpen: next !== "closed",
      isBusy: next === "busy",
    });
    addToast({
      type: next === "closed" ? "info" : "success",
      title:
        next === "closed"
          ? "Orders paused"
          : next === "busy"
          ? "Marked as busy"
          : "You're open",
      message: SERVICE_STATES.find((s) => s.id === next).description,
    });
  };

  const handleSave = async () => {
    const nextErrors = {};
    if (!form.description.trim())
      nextErrors.description = "Tell customers what you serve.";
    if (form.phone && form.phone.replace(/\D/g, "").length < 7)
      nextErrors.phone = "Enter a valid phone number.";

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setIsSaving(true);
    await new Promise((r) => setTimeout(r, 400));

    updateRestaurant(restaurant.id, {
      description: form.description.trim(),
      phone: form.phone.trim(),
      openingHours: { open: form.openFrom, close: form.openTo },
    });

    setIsSaving(false);
    addToast({ type: "success", title: "Restaurant details saved" });
  };

  return (
    <VendorShell restaurant={restaurant}>
      <div className="max-w-4xl mx-auto">
        <h1 className="font-display text-2xl font-bold text-[#1a0a0a] dark:text-[#f8f8f8] mb-6">
          Restaurant
        </h1>

        {/* Service state — the control a vendor reaches for most */}
        <Card className="mb-5">
          <h2 className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8] mb-1">
            Service status
          </h2>
          <p className="text-sm text-[#6b4040] dark:text-[#c9a97a] mb-4">
            This is what customers see right now.
          </p>
          <div className="grid sm:grid-cols-3 gap-3">
            {SERVICE_STATES.map((state) => {
              const active = currentState === state.id;
              return (
                <button
                  key={state.id}
                  type="button"
                  onClick={() => setServiceState(state.id)}
                  aria-pressed={active}
                  className={clsx(
                    "text-left rounded-2xl border-2 p-4 transition-colors",
                    active
                      ? state.tone
                      : "border-[#E5D0AC] dark:border-[#3d1a1a] text-[#6b4040] dark:text-[#c9a97a] hover:border-primary/40",
                  )}
                >
                  <span className="flex items-center gap-2 font-bold">
                    <FontAwesomeIcon icon={faCircle} className="text-[7px]" />
                    {state.label}
                  </span>
                  <span className="block text-xs mt-1 opacity-80">
                    {state.description}
                  </span>
                </button>
              );
            })}
          </div>
        </Card>

        <div className="grid lg:grid-cols-[1fr_300px] gap-5 items-start">
          {/* Editable details */}
          <Card>
            <h2 className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8] mb-4">
              Details
            </h2>

            <div className="space-y-4">
              <div>
                <label className="input-label" htmlFor="vendor-description">
                  Description
                </label>
                <textarea
                  id="vendor-description"
                  rows={3}
                  className="input resize-none"
                  value={form.description}
                  onChange={(e) => {
                    setForm({ ...form, description: e.target.value });
                    setErrors({ ...errors, description: "" });
                  }}
                  aria-invalid={Boolean(errors.description)}
                />
                {errors.description && (
                  <p className="text-xs text-red-500 mt-1">
                    {errors.description}
                  </p>
                )}
              </div>

              <Input
                label="Phone"
                type="tel"
                value={form.phone}
                error={errors.phone}
                onChange={(e) => {
                  setForm({ ...form, phone: e.target.value });
                  setErrors({ ...errors, phone: "" });
                }}
                icon={<FontAwesomeIcon icon={faPhone} className="text-xs" />}
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="input-label" htmlFor="vendor-open-from">
                    Opens
                  </label>
                  <input
                    id="vendor-open-from"
                    type="time"
                    className="input"
                    value={form.openFrom}
                    onChange={(e) =>
                      setForm({ ...form, openFrom: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="input-label" htmlFor="vendor-open-to">
                    Closes
                  </label>
                  <input
                    id="vendor-open-to"
                    type="time"
                    className="input"
                    value={form.openTo}
                    onChange={(e) => setForm({ ...form, openTo: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div className="mt-5 flex gap-3">
              <Button
                variant="primary"
                loading={isSaving}
                onClick={handleSave}
                className="flex-1"
              >
                Save changes
              </Button>
            </div>
          </Card>

          {/* Read-only, admin-managed */}
          <div className="space-y-4">
            <Card padding="p-0" className="overflow-hidden">
              <div className="h-28 bg-gray-100 dark:bg-gray-900">
                {restaurant.image && (
                  <img
                    src={restaurant.image}
                    alt={restaurant.name}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
              <div className="p-4">
                <h3 className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8]">
                  {restaurant.name}
                </h3>
                <p className="text-xs text-[#9e7272] mt-0.5">
                  {restaurant.category}
                </p>
              </div>
            </Card>

            <Card>
              <h3 className="font-bold text-sm text-[#1a0a0a] dark:text-[#f8f8f8] mb-3">
                Managed by QuickBite
              </h3>
              <dl className="space-y-2.5 text-sm text-[#6b4040] dark:text-[#c9a97a]">
                <div className="flex items-start gap-2">
                  <FontAwesomeIcon
                    icon={faMapMarkerAlt}
                    className="text-primary text-xs mt-1"
                  />
                  <div>
                    <dt className="text-[11px] uppercase tracking-wider text-[#9e7272] font-semibold">
                      Address
                    </dt>
                    <dd>{restaurant.address}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <FontAwesomeIcon
                    icon={faClock}
                    className="text-primary text-xs mt-1"
                  />
                  <div>
                    <dt className="text-[11px] uppercase tracking-wider text-[#9e7272] font-semibold">
                      Delivery estimate
                    </dt>
                    <dd className="tabular-nums">
                      {restaurant.deliveryTime} min · ${restaurant.deliveryFee}{" "}
                      fee
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <FontAwesomeIcon
                    icon={faStore}
                    className="text-primary text-xs mt-1"
                  />
                  <div>
                    <dt className="text-[11px] uppercase tracking-wider text-[#9e7272] font-semibold">
                      Minimum order
                    </dt>
                    <dd className="tabular-nums">${restaurant.minOrder}</dd>
                  </div>
                </div>
              </dl>
              <p className="mt-4 text-xs text-[#9e7272]">
                Contact QuickBite support to change your address, fees or
                coverage.
              </p>
            </Card>
          </div>
        </div>
      </div>
    </VendorShell>
  );
};

export default VendorProfilePage;
