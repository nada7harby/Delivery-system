import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion as Motion } from "framer-motion";
import clsx from "clsx";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faStar,
  faShoppingCart,
  faHeart,
  faFire,
  faUtensils,
  faArrowTrendUp,
  faGem,
  faSearch,
  faTimes,
  faClock,
} from "@/utils/icons";
import { faHeart as faHeartRegular } from "@fortawesome/free-regular-svg-icons";
import { useMarketplaceStore, useAppStore, useWishlistStore } from "@/store";
import { useCartActions } from "@/hooks";
import { CustomerLayout } from "@/layouts";
import { Button, Card, Badge, Modal, CustomSelect, EmptyState } from "@/components";
import { PRODUCT_CATEGORIES } from "@/constants";

const SORT_OPTIONS = [
  { value: "popular", label: "Most popular", icon: faFire },
  { value: "rating", label: "Highest rated", icon: faStar },
  { value: "price-low", label: "Price: low to high", icon: faArrowTrendUp },
  { value: "price-high", label: "Price: high to low", icon: faGem },
];

const DishCard = ({ product, restaurant, onOpen, onAdd }) => {
  const { toggleWishlist, isInWishlist } = useWishlistStore();
  const { addToast } = useAppStore();
  const saved = isInWishlist(product.id);

  const handleWishlist = (event) => {
    event.stopPropagation();
    const added = toggleWishlist(product);
    addToast({
      type: added ? "success" : "info",
      title: added ? "Saved to favourites" : "Removed from favourites",
    });
  };

  return (
    <Card
      hover
      className="flex flex-col gap-4 group overflow-hidden cursor-pointer"
      onClick={() => onOpen(product)}
    >
      <div className="relative -mx-5 -mt-5 h-44 bg-gray-50 dark:bg-gray-800/50 rounded-t-xl overflow-hidden">
        <img
          src={product.image}
          alt={product.name}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
        {product.tags?.includes("popular") && (
          <span className="absolute top-3 left-3 bg-primary text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
            <FontAwesomeIcon icon={faFire} className="mr-1" /> Popular
          </span>
        )}
        {product.isAvailable === false && (
          <div className="absolute inset-0 bg-white/70 dark:bg-black/60 flex items-center justify-center">
            <span className="text-xs font-bold text-gray-600 bg-white/90 px-3 py-1 rounded-full">
              Unavailable
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={handleWishlist}
          aria-label={saved ? "Remove from favourites" : "Save to favourites"}
          aria-pressed={saved}
          className={clsx(
            "absolute top-3 right-3 w-8 h-8 rounded-full flex items-center justify-center transition-colors shadow-sm",
            saved
              ? "bg-red-500 text-white"
              : "bg-white/90 dark:bg-black/50 text-gray-400 hover:text-red-500",
          )}
        >
          <FontAwesomeIcon icon={saved ? faHeart : faHeartRegular} />
        </button>
      </div>

      <div className="flex flex-col flex-1 gap-2">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-bold text-[#1a0a0a] dark:text-[#fef9e1] leading-tight group-hover:text-primary transition-colors">
            {product.name}
          </h3>
          <span className="text-primary font-bold text-lg flex-shrink-0 tabular-nums">
            ${product.price.toFixed(2)}
          </span>
        </div>

        {restaurant && (
          <Link
            to={`/restaurant/${restaurant.id}`}
            onClick={(e) => e.stopPropagation()}
            className="text-xs font-semibold text-primary/80 hover:text-primary w-fit"
          >
            {restaurant.name}
          </Link>
        )}

        <p className="text-xs text-[#6b3030] dark:text-[#c9a97a] leading-relaxed line-clamp-2">
          {product.description}
        </p>

        <div className="flex items-center gap-3 text-xs text-gray-400 font-medium">
          <span className="flex items-center gap-1">
            <FontAwesomeIcon icon={faStar} className="text-amber-400" />
            <span className="text-[#1a0a0a] dark:text-[#fef9e1] tabular-nums">
              {product.rating}
            </span>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <FontAwesomeIcon icon={faClock} className="mr-1" />
            {product.prepTime} min
          </span>
        </div>
      </div>

      <Button
        variant="primary"
        size="sm"
        className="w-full"
        disabled={product.isAvailable === false}
        onClick={(e) => {
          e.stopPropagation();
          onAdd(product);
        }}
      >
        Add to cart
      </Button>
    </Card>
  );
};

const DishModal = ({ product, restaurant, isOpen, onClose, onAdd }) => {
  const { toggleWishlist, isInWishlist } = useWishlistStore();
  if (!product) return null;
  const saved = isInWishlist(product.id);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={product.name} size="lg">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="relative rounded-2xl overflow-hidden aspect-square bg-gray-100 dark:bg-gray-900">
          <img
            src={product.image}
            alt={product.name}
            className="w-full h-full object-cover"
          />
          <button
            type="button"
            onClick={() => toggleWishlist(product)}
            aria-label={saved ? "Remove from favourites" : "Save to favourites"}
            aria-pressed={saved}
            className={clsx(
              "absolute top-4 right-4 w-11 h-11 rounded-full flex items-center justify-center shadow-lg transition-colors",
              saved ? "bg-red-500 text-white" : "bg-white text-gray-400",
            )}
          >
            <FontAwesomeIcon icon={saved ? faHeart : faHeartRegular} />
          </button>
        </div>

        <div className="flex flex-col py-2">
          <div className="flex justify-between items-center mb-4">
            <Badge label={product.category} className="bg-primary/10 text-primary" />
            <span className="flex items-center gap-1 text-amber-500 font-bold">
              <FontAwesomeIcon icon={faStar} /> {product.rating}
              <span className="text-xs text-gray-400 font-medium ml-1">
                ({product.reviewsCount})
              </span>
            </span>
          </div>

          <h2 className="text-2xl font-black text-[#1a0a0a] dark:text-[#fef9e1] mb-2">
            {product.name}
          </h2>
          {restaurant && (
            <Link
              to={`/restaurant/${restaurant.id}`}
              className="text-sm font-semibold text-primary hover:underline mb-4 w-fit"
            >
              from {restaurant.name}
            </Link>
          )}

          <p className="text-2xl font-bold text-primary mb-4 tabular-nums">
            ${product.price.toFixed(2)}
          </p>
          <p className="text-[#6b4040] dark:text-[#c9a97a] mb-6 leading-relaxed">
            {product.description}
          </p>

          <dl className="grid grid-cols-2 gap-3 text-sm mb-6">
            <div className="rounded-xl bg-[#f8f3e8] dark:bg-[#2a1010] p-3">
              <dt className="text-xs text-[#9e7272] font-semibold">Prep time</dt>
              <dd className="font-bold text-[#1a0a0a] dark:text-white">
                {product.prepTime} min
              </dd>
            </div>
            <div className="rounded-xl bg-[#f8f3e8] dark:bg-[#2a1010] p-3">
              <dt className="text-xs text-[#9e7272] font-semibold">Calories</dt>
              <dd className="font-bold text-[#1a0a0a] dark:text-white">
                {product.calories} kcal
              </dd>
            </div>
          </dl>

          <div className="mt-auto">
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              disabled={product.isAvailable === false}
              onClick={() => onAdd(product)}
            >
              Add to cart{" "}
              <FontAwesomeIcon icon={faShoppingCart} className="ml-1" />
            </Button>
            {(product.sizes?.length > 0 || product.addons?.length > 0) && (
              <p className="text-xs text-[#9e7272] mt-2 text-center">
                Choose a size and add-ons on the restaurant page.
              </p>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
};

const MenuPage = () => {
  const { products, restaurants, getRestaurantById } = useMarketplaceStore();
  const { addToast } = useAppStore();
  const {
    addProduct,
    pendingReplacement,
    confirmReplacement,
    cancelReplacement,
  } = useCartActions();

  const [activeCategory, setActiveCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("popular");
  const [selected, setSelected] = useState(null);

  const openRestaurantIds = useMemo(
    () =>
      new Set(
        restaurants
          .filter((r) => (r.isActive ?? r.isOpen) !== false)
          .map((r) => r.id),
      ),
    [restaurants],
  );

  const results = useMemo(() => {
    const q = search.trim().toLowerCase();

    const filtered = products.filter((item) => {
      if (!openRestaurantIds.has(item.restaurantId)) return false;
      if (activeCategory !== "All" && item.category !== activeCategory)
        return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.tags || []).some((tag) => tag.toLowerCase().includes(q))
      );
    });

    const sorted = [...filtered];
    switch (sortBy) {
      case "price-low":
        sorted.sort((a, b) => a.price - b.price);
        break;
      case "price-high":
        sorted.sort((a, b) => b.price - a.price);
        break;
      case "rating":
        sorted.sort((a, b) => b.rating - a.rating);
        break;
      default:
        sorted.sort(
          (a, b) =>
            Number(b.tags?.includes("popular")) -
            Number(a.tags?.includes("popular")),
        );
    }
    return sorted;
  }, [products, openRestaurantIds, activeCategory, search, sortBy]);

  const handleAdd = (product) => {
    const result = addProduct(product);
    if (result.status === "added") {
      addToast({
        type: "success",
        title: "Added to cart",
        message: `${product.name} is in your cart.`,
      });
      setSelected(null);
    } else if (result.status === "rejected") {
      addToast({ type: "warning", title: "Can't add this", message: result.reason });
    }
  };

  const clearFilters = () => {
    setSearch("");
    setActiveCategory("All");
  };

  return (
    <CustomerLayout>
      <div className="max-w-7xl mx-auto px-4 py-8">
        <header className="mb-8">
          <h1 className="font-display text-3xl lg:text-4xl font-black text-[#1a0a0a] dark:text-white">
            All dishes
          </h1>
          <p className="text-[#6b4040] dark:text-[#c9a97a] mt-1">
            Everything available right now across {openRestaurantIds.size} open
            restaurants.
          </p>
        </header>

        {/* Search */}
        <div className="relative max-w-xl mb-6">
          <FontAwesomeIcon
            icon={faSearch}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-[#9e7272] pointer-events-none"
          />
          <label htmlFor="dish-search" className="sr-only">
            Search dishes
          </label>
          <input
            id="dish-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search dishes, categories or tags…"
            className="input pl-11 pr-11"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
              className="absolute right-4 top-1/2 -translate-y-1/2 text-[#9e7272] hover:text-primary"
            >
              <FontAwesomeIcon icon={faTimes} />
            </button>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-8">
          <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
            {PRODUCT_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                aria-pressed={activeCategory === cat}
                className={clsx(
                  "flex-shrink-0 px-4 py-2 rounded-full text-sm font-bold transition-colors border-2",
                  activeCategory === cat
                    ? "bg-primary text-white border-primary"
                    : "bg-white dark:bg-[#1a0a0a] text-[#6b4040] dark:text-[#c9a97a] border-[#E5D0AC] dark:border-[#3d1a1a] hover:border-primary/50",
                )}
              >
                {cat}
              </button>
            ))}
          </div>

          <CustomSelect
            value={sortBy}
            onChange={setSortBy}
            className="w-full lg:w-56"
            options={SORT_OPTIONS}
          />
        </div>

        {/* Results */}
        {results.length === 0 ? (
          <EmptyState
            icon={faUtensils}
            title={
              search
                ? `No dishes match "${search}"`
                : "No dishes in this category"
            }
            description={
              search
                ? "Try a different word, or clear the filters to see everything."
                : "Pick another category to keep browsing."
            }
            action={
              <Button variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <>
            <p className="text-sm text-[#9e7272] mb-4 tabular-nums">
              {results.length} dish{results.length === 1 ? "" : "es"}
            </p>
            <Motion.div
              initial="hidden"
              animate="visible"
              variants={{
                hidden: {},
                visible: { transition: { staggerChildren: 0.04 } },
              }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"
            >
              {results.map((item) => (
                <DishCard
                  key={item.id}
                  product={item}
                  restaurant={getRestaurantById(item.restaurantId)}
                  onOpen={setSelected}
                  onAdd={handleAdd}
                />
              ))}
            </Motion.div>
          </>
        )}
      </div>

      <DishModal
        product={selected}
        restaurant={selected ? getRestaurantById(selected.restaurantId) : null}
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        onAdd={handleAdd}
      />

      {/* Cart belongs to another restaurant */}
      <Modal
        isOpen={Boolean(pendingReplacement)}
        onClose={cancelReplacement}
        title="Start a new cart?"
        footer={
          <>
            <Button variant="ghost" onClick={cancelReplacement}>
              Keep current cart
            </Button>
            <Button variant="danger" onClick={confirmReplacement}>
              Clear and add
            </Button>
          </>
        }
      >
        <p className="text-sm text-[#6b4040] dark:text-[#c9a97a]">
          Your cart has items from another restaurant. Adding this will empty it
          first.
        </p>
      </Modal>
    </CustomerLayout>
  );
};

export default MenuPage;
