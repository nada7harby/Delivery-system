import { useMemo } from "react";
import { useAuthStore, useMarketplaceStore, useOrderStore } from "@/store";

/**
 * Resolves the restaurant the signed-in vendor owns, plus that restaurant's
 * orders and menu.
 *
 * Ownership comes from the explicit `user.restaurantId` link only. If an
 * account has no link, `restaurant` is null and every vendor page renders an
 * empty state — it never falls back to "the first restaurant".
 */
const useVendorRestaurant = () => {
  const { user } = useAuthStore();
  const { restaurants, products, getRestaurantByVendorUser } =
    useMarketplaceStore();
  const { orders } = useOrderStore();

  const restaurant = getRestaurantByVendorUser(user);
  const restaurantId = restaurant?.id ?? null;

  const restaurantOrders = useMemo(() => {
    if (!restaurantId) return [];
    return orders
      .filter((o) => o.restaurantId === restaurantId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [orders, restaurantId]);

  const menu = useMemo(() => {
    if (!restaurantId) return [];
    return products.filter((p) => p.restaurantId === restaurantId);
  }, [products, restaurantId]);

  /** Guards a single order against cross-restaurant access. */
  const ownsOrder = useMemo(
    () => (order) => Boolean(restaurantId) && order?.restaurantId === restaurantId,
    [restaurantId],
  );

  const ownsProduct = useMemo(
    () => (product) =>
      Boolean(restaurantId) && product?.restaurantId === restaurantId,
    [restaurantId],
  );

  return {
    user,
    restaurant,
    restaurantId,
    restaurantOrders,
    menu,
    ownsOrder,
    ownsProduct,
    // `restaurants` is exposed only so pages can tell "no link" from
    // "link points at a deleted restaurant".
    hasAnyRestaurants: restaurants.length > 0,
  };
};

export default useVendorRestaurant;
