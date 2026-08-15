import { useCallback, useState } from "react";
import { useCartStore, useAppStore, useMarketplaceStore } from "@/store";

/**
 * Single place where "put this product in the cart" is decided.
 *
 * The cart may only hold items from one restaurant. Every screen that adds
 * items (restaurant menu, dish browser, favourites, reorder) needs the same
 * conflict handling, so it lives here instead of being re-implemented — and
 * mis-implemented — per page.
 *
 * Returns a `pending` payload when the caller must confirm replacing the cart.
 */
const useCartActions = () => {
  const { addItem, clearCart, items } = useCartStore();
  const { getRestaurantById } = useMarketplaceStore();
  const { addToast } = useAppStore();

  // { products: [...], restaurantId } awaiting user confirmation
  const [pendingReplacement, setPendingReplacement] = useState(null);

  const commit = useCallback(
    (products) => {
      products.forEach(({ product, quantity }) =>
        addItem(product, quantity ?? 1),
      );
    },
    [addItem],
  );

  /**
   * @returns {{ status: "added" | "conflict" | "rejected", reason?: string }}
   */
  const addProduct = useCallback(
    (product, quantity = 1) => {
      if (!product) {
        return { status: "rejected", reason: "That item is no longer listed." };
      }
      if (!product.restaurantId) {
        return {
          status: "rejected",
          reason: "That item isn't linked to a restaurant.",
        };
      }
      if (product.isAvailable === false) {
        return {
          status: "rejected",
          reason: `${product.name} is currently unavailable.`,
        };
      }

      const restaurant = getRestaurantById(product.restaurantId);
      if (restaurant && (restaurant.isActive ?? restaurant.isOpen) === false) {
        return {
          status: "rejected",
          reason: `${restaurant.name} is closed right now.`,
        };
      }

      const result = addItem(product, quantity);

      if (result?.conflict) {
        setPendingReplacement({
          products: [{ product, quantity }],
          restaurantId: product.restaurantId,
          restaurantName: restaurant?.name,
        });
        return { status: "conflict" };
      }

      return { status: "added" };
    },
    [addItem, getRestaurantById],
  );

  /**
   * Reorder: validate the whole basket before touching the cart, so we never
   * report success while silently dropping items.
   */
  const addOrderItems = useCallback(
    (order) => {
      if (!order?.items?.length) {
        return { status: "rejected", reason: "This order has no items." };
      }

      const products = useMarketplaceStore.getState().products;
      const restaurantId = order.restaurantId;
      const restaurant = getRestaurantById(restaurantId);

      if (!restaurant) {
        return {
          status: "rejected",
          reason: "That restaurant is no longer available.",
        };
      }
      if ((restaurant.isActive ?? restaurant.isOpen) === false) {
        return {
          status: "rejected",
          reason: `${restaurant.name} is closed right now.`,
        };
      }

      // Re-resolve every line against the live catalogue: names, prices and
      // availability may have moved on since the order was placed.
      const resolved = [];
      const unavailable = [];

      order.items.forEach((line) => {
        const product = products.find((p) => p.id === line.id);
        if (!product || product.isAvailable === false) {
          unavailable.push(line.name);
          return;
        }
        resolved.push({ product, quantity: line.quantity || 1 });
      });

      if (!resolved.length) {
        return {
          status: "rejected",
          reason: "None of these items are available anymore.",
        };
      }

      const cartHasOtherRestaurant =
        items.length > 0 &&
        useCartStore.getState().restaurantId &&
        useCartStore.getState().restaurantId !== restaurantId;

      if (cartHasOtherRestaurant) {
        setPendingReplacement({
          products: resolved,
          restaurantId,
          restaurantName: restaurant.name,
          unavailable,
        });
        return { status: "conflict", unavailable };
      }

      commit(resolved);
      return { status: "added", unavailable, added: resolved.length };
    },
    [commit, getRestaurantById, items.length],
  );

  /** User accepted "start a new cart" — clear, then add the held items. */
  const confirmReplacement = useCallback(() => {
    if (!pendingReplacement) return;
    clearCart();
    commit(pendingReplacement.products);
    addToast({
      type: "success",
      title: "Cart replaced",
      message: `Now ordering from ${pendingReplacement.restaurantName || "this restaurant"}.`,
    });
    setPendingReplacement(null);
  }, [addToast, clearCart, commit, pendingReplacement]);

  const cancelReplacement = useCallback(() => setPendingReplacement(null), []);

  return {
    addProduct,
    addOrderItems,
    pendingReplacement,
    confirmReplacement,
    cancelReplacement,
  };
};

export default useCartActions;
