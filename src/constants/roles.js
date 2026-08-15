// User roles
export const ROLES = {
  CUSTOMER: "customer",
  DRIVER: "driver",
  VENDOR: "vendor",
  ADMIN: "admin",
};

// Roles a visitor may pick on the public registration form.
// Driver and vendor accounts are provisioned; admin is never self-served.
export const PUBLIC_SIGNUP_ROLES = [ROLES.CUSTOMER];

// Roles that work inside the sidebar dashboard shell rather than the customer
// storefront.
export const DASHBOARD_ROLES = [ROLES.DRIVER, ROLES.VENDOR, ROLES.ADMIN];

// Where each role lands after signing in. Single source of truth — do not
// duplicate this mapping inside components.
export const ROLE_HOME = {
  [ROLES.CUSTOMER]: "/",
  [ROLES.DRIVER]: "/driver",
  [ROLES.VENDOR]: "/vendor",
  [ROLES.ADMIN]: "/admin",
};

export const getRoleHome = (role) => ROLE_HOME[role] || "/";

// Seed accounts for the frontend demo. authStore copies these into a
// persisted collection on first run, so registered users survive a logout.
export const MOCK_USERS = [
  {
    id: "u1",
    name: "Alice Johnson",
    email: "customer@demo.com",
    password: "demo123",
    role: ROLES.CUSTOMER,
    avatar: null,
    phone: "+1 555-0101",
    address: "123 Main St, Springfield",
  },
  {
    id: "u2",
    name: "Bob Smith",
    email: "driver@demo.com",
    password: "demo123",
    role: ROLES.DRIVER,
    avatar: null,
    phone: "+1 555-0102",
    vehicleType: "Motorcycle",
    licensePlate: "DRV-2024",
    rating: 4.9,
    deliveries: 1250,
  },
  {
    id: "u3",
    name: "Carol Admin",
    email: "admin@demo.com",
    password: "demo123",
    role: ROLES.ADMIN,
    avatar: null,
    phone: "+1 555-0103",
  },
  {
    id: "u5",
    name: "Maria Garcia",
    email: "maria.driver@demo.com",
    password: "demo123",
    role: ROLES.DRIVER,
    avatar: null,
    phone: "+1 555-0104",
    vehicleType: "Bicycle",
    licensePlate: "BKE-202",
    rating: 4.6,
    deliveries: 218,
  },
  {
    id: "u6",
    name: "James Lee",
    email: "james.driver@demo.com",
    password: "demo123",
    role: ROLES.DRIVER,
    avatar: null,
    phone: "+1 555-0105",
    vehicleType: "Car",
    licensePlate: "CAR-303",
    rating: 4.9,
    deliveries: 510,
  },

  // Vendors own exactly one restaurant, declared explicitly via restaurantId.
  // Ownership is never inferred from a name or email domain.
  {
    id: "u7",
    name: "Grace Osei",
    email: "vendor@demo.com",
    password: "demo123",
    role: ROLES.VENDOR,
    avatar: null,
    phone: "+1 555-0301",
    restaurantId: "r1",
  },
  {
    id: "u8",
    name: "Marco Bianchi",
    email: "vendor.pizza@demo.com",
    password: "demo123",
    role: ROLES.VENDOR,
    avatar: null,
    phone: "+1 555-0303",
    restaurantId: "r3",
  },
];

// Accounts surfaced by the "Demo Accounts" shortcut on the login screen.
// Kept separate from the public signup path on purpose.
export const DEMO_ACCOUNTS = [
  { role: ROLES.CUSTOMER, label: "Customer", email: "customer@demo.com" },
  { role: ROLES.VENDOR, label: "Vendor", email: "vendor@demo.com" },
  { role: ROLES.DRIVER, label: "Driver", email: "driver@demo.com" },
  { role: ROLES.ADMIN, label: "Admin", email: "admin@demo.com" },
];

export const DEMO_PASSWORD = "demo123";
