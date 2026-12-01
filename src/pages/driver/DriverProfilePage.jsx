import { Link } from "react-router-dom";
import { useAuthStore, useDriverStore, useOrderStore } from "@/store";
import { DashboardLayout } from "@/layouts";
import { Card, EmptyState } from "@/components";
import { ORDER_STATUS, DELIVERY_ZONES } from "@/constants";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faUser,
  faEnvelope,
  faPhone,
  faCar,
  faStar,
  faMotorcycle,
  faMapMarkerAlt,
  faCalendarAlt,
  faClipboardList,
  faDollarSign,
  faInfoCircle,
} from "@/utils/icons";

const Field = ({ icon, label, children }) => (
  <div className="flex items-start gap-3 py-3 border-b last:border-b-0 border-[#E5D0AC]/60 dark:border-[#3d1a1a]">
    <span className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center flex-shrink-0" aria-hidden="true">
      <FontAwesomeIcon icon={icon} className="text-sm" />
    </span>
    <div className="min-w-0">
      <dt className="text-[11px] font-bold uppercase tracking-wider text-[#9e7272]">
        {label}
      </dt>
      <dd className="text-sm font-semibold text-[#1a0a0a] dark:text-[#f8f8f8] break-words">
        {children || <span className="text-[#9e7272] font-normal">Not on file</span>}
      </dd>
    </div>
  </div>
);

/**
 * Read-only driver profile.
 *
 * Built only from data the app already holds: the signed-in account
 * (authStore) and the linked driver record (driverStore, via userId). Driver
 * records are maintained from the admin Drivers screen and this build has no
 * driver-side update action, so nothing here is editable — offering a form
 * that could not persist would be misleading.
 */
const DriverProfilePage = () => {
  const { user } = useAuthStore();
  const { getDriverByUser } = useDriverStore();
  const { orders } = useOrderStore();

  const driver = getDriverByUser(user);
  const driverId = driver?.id;

  const deliveredHere = driverId
    ? orders.filter(
        (o) =>
          o.status === ORDER_STATUS.DELIVERED &&
          (o.driverId === driverId || o.driver?.id === driverId),
      ).length
    : 0;

  if (!driver) {
    return (
      <DashboardLayout role="driver">
        <EmptyState
          icon={faMotorcycle}
          title="No driver profile linked"
          description="This account isn't connected to a driver record yet. Ask an admin to link it."
        />
      </DashboardLayout>
    );
  }

  const zone = DELIVERY_ZONES.find((z) => z.id === driver.zoneId);
  const isOnline = driver.status === "online";
  const joined = driver.joinedAt
    ? new Date(driver.joinedAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
      })
    : null;

  return (
    <DashboardLayout role="driver">
      <div className="max-w-3xl mx-auto pb-10">
        <header className="mb-6">
          <h1 className="font-display text-3xl font-black text-[#1a0a0a] dark:text-[#f8f8f8]">
            Profile
          </h1>
          <p className="text-sm text-[#6b4040] dark:text-[#c9a97a] mt-1">
            Your account and vehicle details.
          </p>
        </header>

        <Card className="mb-6">
          <div className="flex flex-wrap items-center gap-4">
            <div
              className="w-16 h-16 bg-gradient-brand rounded-2xl flex items-center justify-center text-white text-2xl font-black"
              aria-hidden="true"
            >
              {driver.name?.[0] || "?"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-xl font-bold text-[#1a0a0a] dark:text-[#f8f8f8] truncate">
                {driver.name}
              </p>
              <p className="text-sm text-[#6b4040] dark:text-[#c9a97a] flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`w-2 h-2 rounded-full ${isOnline ? "bg-emerald-500" : "bg-gray-400"}`}
                    aria-hidden="true"
                  />
                  {isOnline ? "Online" : "Offline"}
                </span>
                {driver.blocked && (
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300">
                    Blocked by admin
                  </span>
                )}
              </p>
            </div>
            <dl className="flex gap-6 text-center">
              <div>
                <dt className="text-[11px] font-bold uppercase tracking-wider text-[#9e7272]">
                  Rating
                </dt>
                <dd className="text-lg font-black text-[#1a0a0a] dark:text-[#f8f8f8] tabular-nums">
                  {driver.rating ?? "—"}{" "}
                  <FontAwesomeIcon icon={faStar} className="text-amber-400 text-sm" aria-hidden="true" />
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-bold uppercase tracking-wider text-[#9e7272]">
                  Lifetime deliveries
                </dt>
                <dd className="text-lg font-black text-[#1a0a0a] dark:text-[#f8f8f8] tabular-nums">
                  {Number(driver.deliveries || 0).toLocaleString()}
                </dd>
              </div>
            </dl>
          </div>
        </Card>

        <div className="grid md:grid-cols-2 gap-6">
          <Card>
            <h2 className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8] mb-1">
              Account
            </h2>
            <dl>
              <Field icon={faUser} label="Name">{user?.name}</Field>
              <Field icon={faEnvelope} label="Email">{user?.email}</Field>
              <Field icon={faPhone} label="Phone">{driver.phone || user?.phone}</Field>
              <Field icon={faCalendarAlt} label="Driving since">{joined}</Field>
            </dl>
          </Card>

          <Card>
            <h2 className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8] mb-1">
              Vehicle &amp; area
            </h2>
            <dl>
              <Field icon={faCar} label="Vehicle">{driver.vehicleType}</Field>
              <Field icon={faClipboardList} label="License plate">
                {driver.licensePlate && (
                  <span className="font-mono">{driver.licensePlate}</span>
                )}
              </Field>
              <Field icon={faMapMarkerAlt} label="Delivery zone">{zone?.name}</Field>
              <Field icon={faMotorcycle} label="Delivered in this demo">
                {String(deliveredHere)}
              </Field>
            </dl>
          </Card>
        </div>

        <p className="mt-6 flex items-start gap-2 text-xs text-[#6b4040] dark:text-[#c9a97a]">
          <FontAwesomeIcon icon={faInfoCircle} className="mt-0.5" aria-hidden="true" />
          <span>
            Profile and vehicle details are managed by your fleet admin. To
            change them, contact an administrator. You can go online or offline
            from your{" "}
            <Link to="/driver" className="font-semibold text-primary underline underline-offset-2">
              dashboard
            </Link>
            , and see payouts under{" "}
            <Link to="/driver/earnings" className="font-semibold text-primary underline underline-offset-2">
              <FontAwesomeIcon icon={faDollarSign} className="mr-0.5 text-[10px]" aria-hidden="true" />
              Earnings
            </Link>
            .
          </span>
        </p>
      </div>
    </DashboardLayout>
  );
};

export default DriverProfilePage;
