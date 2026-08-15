import { create } from "zustand";
import { persist } from "zustand/middleware";
import { MOCK_USERS, ROLES } from "@/constants/roles";

// Bumping this invalidates older persisted shapes so a stale browser cannot
// crash the app with a structure the current code no longer understands.
const AUTH_PERSIST_VERSION = 2;

const stripPassword = (user) => {
  if (!user) return null;
  const { password: _password, ...safeUser } = user;
  return safeUser;
};

const normalizeEmail = (email) => String(email || "").trim().toLowerCase();

const useAuthStore = create(
  persist(
    (set, get) => ({
      // The demo's user table. Seeded from MOCK_USERS, then owned by this
      // store so registrations survive a logout.
      users: MOCK_USERS,
      user: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,

      login: async (email, password) => {
        set({ isLoading: true, error: null });
        await new Promise((r) => setTimeout(r, 600));

        const match = get().users.find(
          (u) =>
            normalizeEmail(u.email) === normalizeEmail(email) &&
            u.password === password,
        );

        if (!match) {
          const message = "Incorrect email or password.";
          set({ error: message, isLoading: false });
          return { success: false, error: message };
        }

        const safeUser = stripPassword(match);
        set({ user: safeUser, isAuthenticated: true, isLoading: false });
        return { success: true, user: safeUser };
      },

      register: async (data) => {
        set({ isLoading: true, error: null });
        await new Promise((r) => setTimeout(r, 600));

        const email = normalizeEmail(data.email);
        const exists = get().users.some((u) => normalizeEmail(u.email) === email);

        if (exists) {
          const message = "That email is already registered.";
          set({ error: message, isLoading: false });
          return { success: false, error: message };
        }

        // Public signup only ever creates customers. Driver and admin accounts
        // are provisioned from the admin panel.
        const newUser = {
          id: `u${Date.now().toString(36)}`,
          name: String(data.name || "").trim(),
          email,
          password: data.password,
          role: ROLES.CUSTOMER,
          avatar: null,
          phone: data.phone || "",
          address: data.address || "",
        };

        const safeUser = stripPassword(newUser);
        set((state) => ({
          users: [...state.users, newUser],
          user: safeUser,
          isAuthenticated: true,
          isLoading: false,
        }));

        return { success: true, user: safeUser };
      },

      // Persists profile edits back into the user table so they survive a
      // reload — the Profile page previously only faked a save.
      updateProfile: (patch) => {
        const current = get().user;
        if (!current) return { success: false, error: "Not signed in." };

        const nextUser = { ...current, ...patch, id: current.id };

        set((state) => ({
          user: nextUser,
          users: state.users.map((u) =>
            u.id === current.id ? { ...u, ...patch, id: u.id } : u,
          ),
        }));

        return { success: true, user: nextUser };
      },

      logout: () => set({ user: null, isAuthenticated: false, error: null }),

      clearError: () => set({ error: null }),

      getUserById: (id) => get().users.find((u) => u.id === id) || null,

      getCustomers: () =>
        get()
          .users.filter((u) => u.role === ROLES.CUSTOMER)
          .map(stripPassword),

      getRole: () => get().user?.role || null,
      isRole: (role) => get().user?.role === role,

      // Restores the seeded dataset. Wired to the admin-only "Reset demo data"
      // control, not exposed to customers.
      resetDemoUsers: () =>
        set({ users: MOCK_USERS, user: null, isAuthenticated: false }),
    }),
    {
      name: "delivery-auth",
      version: AUTH_PERSIST_VERSION,
      migrate: (persisted, version) => {
        // v1 persisted only { user, isAuthenticated } and read accounts from
        // the imported constant. Re-seed the table and keep the session.
        if (!persisted || version < AUTH_PERSIST_VERSION) {
          return {
            users: MOCK_USERS,
            user: persisted?.user ?? null,
            isAuthenticated: Boolean(persisted?.isAuthenticated),
          };
        }
        return persisted;
      },
      partialize: (state) => ({
        users: state.users,
        user: state.user,
        isAuthenticated: state.isAuthenticated,
      }),
    },
  ),
);

export default useAuthStore;
