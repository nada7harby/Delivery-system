import { useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowLeft } from "@/utils/icons";
import { useMarketplaceStore, useAppStore } from "@/store";
import { useVendorRestaurant } from "@/hooks";
import { Card, Button } from "@/components";
import { ForbiddenPage } from "@/pages/NotFoundPage";
import VendorShell from "./VendorShell";

const schema = yup.object({
  name: yup.string().trim().required("Give the dish a name.").max(60),
  category: yup.string().trim().required("Pick a category."),
  description: yup.string().trim().max(280).default(""),
  price: yup
    .number()
    .typeError("Enter a price.")
    .positive("Price must be more than zero.")
    .required("Enter a price."),
  prepTime: yup
    .number()
    .typeError("Enter preparation time in minutes.")
    .min(1, "At least 1 minute.")
    .max(180, "That seems too long.")
    .required("Enter preparation time."),
  calories: yup
    .number()
    .typeError("Enter calories, or 0 if unknown.")
    .min(0)
    .default(0),
  image: yup.string().trim().url("Enter a valid image URL.").default(""),
  isAvailable: yup.boolean().default(true),
});

const Field = ({ label, error, hint, required, children }) => (
  <div>
    <label className="input-label">
      {label}
      {required && <span className="text-red-500 ml-0.5">*</span>}
    </label>
    {children}
    {error ? (
      <p className="text-xs text-red-500 mt-1">{error}</p>
    ) : hint ? (
      <p className="text-xs text-[#9e7272] mt-1">{hint}</p>
    ) : null}
  </div>
);

const VendorMenuFormPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);

  const { restaurant, restaurantId, menu } = useVendorRestaurant();
  const { addMenuItem, updateMenuItem } = useMarketplaceStore();
  const { addToast } = useAppStore();

  const existing = isEdit ? menu.find((m) => m.id === id) : null;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: yupResolver(schema),
    defaultValues: {
      name: "",
      category: "",
      description: "",
      price: "",
      prepTime: 15,
      calories: 0,
      image: "",
      isAvailable: true,
    },
  });

  useEffect(() => {
    if (existing) {
      reset({
        name: existing.name,
        category: existing.category,
        description: existing.description || "",
        price: existing.price,
        prepTime: existing.prepTime || 15,
        calories: existing.calories || 0,
        image: existing.image || "",
        isAvailable: existing.isAvailable ?? true,
      });
    }
  }, [existing, reset]);

  if (!restaurant) return <VendorShell restaurant={null} />;

  // Editing an id that is not on this restaurant's menu is refused outright.
  if (isEdit && !existing) {
    const belongsElsewhere = useMarketplaceStore
      .getState()
      .products.some((p) => p.id === id);
    if (belongsElsewhere) return <ForbiddenPage />;
  }

  const onSubmit = async (data) => {
    const payload = { ...data, restaurantId };

    if (isEdit && existing) {
      updateMenuItem(existing.id, payload);
      addToast({ type: "success", title: `${data.name} updated` });
    } else {
      addMenuItem(restaurantId, payload);
      addToast({ type: "success", title: `${data.name} added to your menu` });
    }
    navigate("/vendor/menu");
  };

  return (
    <VendorShell restaurant={restaurant}>
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <Link
            to="/vendor/menu"
            aria-label="Back to menu"
            className="w-9 h-9 flex items-center justify-center rounded-lg text-[#6b4040] dark:text-[#c9a97a] hover:bg-[#E5D0AC]/50 dark:hover:bg-[#3d1a1a]/50"
          >
            <FontAwesomeIcon icon={faArrowLeft} />
          </Link>
          <h1 className="font-display text-2xl font-bold text-[#1a0a0a] dark:text-[#f8f8f8]">
            {isEdit ? `Edit ${existing?.name}` : "Add a menu item"}
          </h1>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <Card className="space-y-4">
            <Field label="Name" required error={errors.name?.message}>
              <input
                {...register("name")}
                className="input"
                placeholder="Smoked Double Burger"
                aria-invalid={Boolean(errors.name)}
              />
            </Field>

            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Category" required error={errors.category?.message}>
                <input
                  {...register("category")}
                  className="input"
                  list="vendor-menu-categories"
                  placeholder="Burgers"
                  aria-invalid={Boolean(errors.category)}
                />
                <datalist id="vendor-menu-categories">
                  {Array.from(new Set(menu.map((m) => m.category))).map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </Field>

              <Field label="Price (USD)" required error={errors.price?.message}>
                <input
                  {...register("price")}
                  type="number"
                  step="0.01"
                  min="0"
                  className="input"
                  placeholder="12.99"
                  aria-invalid={Boolean(errors.price)}
                />
              </Field>
            </div>

            <Field
              label="Description"
              error={errors.description?.message}
              hint="What's in it? Up to 280 characters."
            >
              <textarea
                {...register("description")}
                rows={3}
                className="input resize-none"
                placeholder="Two patties, smoked cheddar, house sauce."
              />
            </Field>

            <div className="grid sm:grid-cols-2 gap-4">
              <Field
                label="Preparation time (minutes)"
                required
                error={errors.prepTime?.message}
              >
                <input
                  {...register("prepTime")}
                  type="number"
                  min="1"
                  className="input"
                  aria-invalid={Boolean(errors.prepTime)}
                />
              </Field>

              <Field label="Calories" error={errors.calories?.message}>
                <input
                  {...register("calories")}
                  type="number"
                  min="0"
                  className="input"
                />
              </Field>
            </div>

            <Field
              label="Image URL"
              error={errors.image?.message}
              hint="Leave empty to use a placeholder."
            >
              <input
                {...register("image")}
                className="input"
                placeholder="https://…"
                aria-invalid={Boolean(errors.image)}
              />
            </Field>

            <label className="flex items-center gap-3 rounded-xl bg-[#f8f8f8] dark:bg-[#120606] p-3 cursor-pointer">
              <input
                {...register("isAvailable")}
                type="checkbox"
                className="w-4 h-4 accent-[#6D2323]"
              />
              <span className="text-sm">
                <span className="font-semibold text-[#1a0a0a] dark:text-[#f8f8f8]">
                  Available to order
                </span>
                <span className="block text-xs text-[#6b4040] dark:text-[#c9a97a]">
                  Uncheck to hide it from customers without deleting it.
                </span>
              </span>
            </label>
          </Card>

          <div className="flex gap-3 mt-5">
            <Button
              type="button"
              variant="ghost"
              className="flex-1"
              onClick={() => navigate("/vendor/menu")}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              className="flex-[2]"
              loading={isSubmitting}
            >
              {isEdit ? "Save changes" : "Add to menu"}
            </Button>
          </div>
        </form>
      </div>
    </VendorShell>
  );
};

export default VendorMenuFormPage;
