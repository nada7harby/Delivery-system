import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import clsx from "clsx";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faSearch, faPlus, faUtensils, faEdit, faTrash } from "@/utils/icons";
import { useMarketplaceStore, useAppStore } from "@/store";
import { useVendorRestaurant } from "@/hooks";
import { Card, Button, EmptyState, Modal } from "@/components";
import VendorShell from "./VendorShell";

const VendorMenuPage = () => {
  const { restaurant, restaurantId, menu } = useVendorRestaurant();
  const { updateMenuItem, deleteMenuItem } = useMarketplaceStore();
  const { addToast } = useAppStore();

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [pendingDelete, setPendingDelete] = useState(null);

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(menu.map((m) => m.category))).sort()],
    [menu],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menu.filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [menu, search, category]);

  const soldOutCount = menu.filter((m) => m.isAvailable === false).length;

  // Availability writes to the shared marketplace catalogue, so a sold-out item
  // disappears from the customer's menu immediately.
  const toggleAvailability = (item) => {
    if (item.restaurantId !== restaurantId) return;
    const next = !(item.isAvailable ?? true);
    updateMenuItem(item.id, { isAvailable: next });
    addToast({
      type: next ? "success" : "info",
      title: next ? `${item.name} is back on` : `${item.name} marked sold out`,
      message: next
        ? "Customers can order it again."
        : "Customers can no longer add it.",
    });
  };

  const confirmDelete = () => {
    if (!pendingDelete || pendingDelete.restaurantId !== restaurantId) return;
    deleteMenuItem(pendingDelete.id);
    addToast({ type: "info", title: `${pendingDelete.name} removed` });
    setPendingDelete(null);
  };

  return (
    <VendorShell restaurant={restaurant}>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#1a0a0a] dark:text-[#f8f8f8]">
            Menu
          </h1>
          <p className="text-sm text-[#6b4040] dark:text-[#c9a97a] mt-0.5">
            {menu.length} item{menu.length === 1 ? "" : "s"}
            {soldOutCount > 0 && ` · ${soldOutCount} sold out`}
          </p>
        </div>
        <Link to="/vendor/menu/create">
          <Button variant="primary" icon={<FontAwesomeIcon icon={faPlus} />}>
            Add item
          </Button>
        </Link>
      </div>

      <Card className="mb-5">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <FontAwesomeIcon
              icon={faSearch}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9e7272] text-sm pointer-events-none"
            />
            <label htmlFor="vendor-menu-search" className="sr-only">
              Search menu
            </label>
            <input
              id="vendor-menu-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search your menu…"
              className="input pl-9"
            />
          </div>
          <label htmlFor="vendor-menu-category" className="sr-only">
            Filter by category
          </label>
          <select
            id="vendor-menu-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="input w-full sm:w-48"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {visible.length === 0 ? (
        <EmptyState
          icon={faUtensils}
          title={search ? `Nothing matches "${search}"` : "No items yet"}
          description={
            search
              ? "Try a different name or category."
              : "Add your first dish so customers can order it."
          }
          action={
            <Link to="/vendor/menu/create">
              <Button variant="primary">Add item</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {visible.map((item) => {
            const available = item.isAvailable ?? true;
            return (
              <Card key={item.id} padding="p-0" className="overflow-hidden">
                <div className="relative h-36 bg-gray-100 dark:bg-gray-900">
                  {item.image && (
                    <img
                      src={item.image}
                      alt={item.name}
                      loading="lazy"
                      className={clsx(
                        "w-full h-full object-cover",
                        !available && "opacity-40",
                      )}
                    />
                  )}
                  {!available && (
                    <span className="absolute inset-0 flex items-center justify-center">
                      <span className="bg-white/95 text-[#1a0a0a] text-xs font-black px-3 py-1 rounded-full">
                        SOLD OUT
                      </span>
                    </span>
                  )}
                </div>

                <div className="p-4">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <h3 className="font-bold text-[#1a0a0a] dark:text-[#f8f8f8] leading-tight">
                      {item.name}
                    </h3>
                    <span className="font-black text-primary tabular-nums whitespace-nowrap">
                      ${Number(item.price).toFixed(2)}
                    </span>
                  </div>
                  <p className="text-xs text-[#9e7272] mb-3">
                    {item.category} · {item.prepTime || "—"} min
                  </p>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleAvailability(item)}
                      aria-pressed={available}
                      className={clsx(
                        "flex-1 text-xs font-bold py-2 rounded-lg transition-colors",
                        available
                          ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/25 dark:text-emerald-300"
                          : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300",
                      )}
                    >
                      {available ? "Available" : "Sold out"}
                    </button>
                    <Link to={`/vendor/menu/${item.id}/edit`}>
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Edit ${item.name}`}
                      >
                        <FontAwesomeIcon icon={faEdit} className="text-xs" />
                      </Button>
                    </Link>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete ${item.name}`}
                      className="text-red-600"
                      onClick={() => setPendingDelete(item)}
                    >
                      <FontAwesomeIcon icon={faTrash} className="text-xs" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        title="Remove this item?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPendingDelete(null)}>
              Keep it
            </Button>
            <Button variant="danger" onClick={confirmDelete}>
              Remove item
            </Button>
          </>
        }
      >
        <p className="text-sm text-[#6b4040] dark:text-[#c9a97a]">
          <strong className="text-[#1a0a0a] dark:text-white">
            {pendingDelete?.name}
          </strong>{" "}
          will be taken off your menu. Past orders keep their record. If you only
          want to pause it, mark it sold out instead.
        </p>
      </Modal>
    </VendorShell>
  );
};

export default VendorMenuPage;
