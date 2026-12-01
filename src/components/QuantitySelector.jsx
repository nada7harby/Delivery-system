import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPlus, faMinus } from "@/utils/icons";

/**
 * +/- stepper. Pass `itemName` so repeated selectors on one page have
 * distinguishable accessible names ("Increase quantity of Classic Burger").
 */
const QuantitySelector = ({
  value,
  onDecrement,
  onIncrement,
  compact = false,
  itemName = "",
}) => {
  const subject = itemName ? ` of ${itemName}` : "";

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-xl ${
        compact ? "p-1" : "p-1.5"
      } bg-[#f4e7d2]/60 dark:bg-[#3d1a1a]/60`}
    >
      <button
        type="button"
        onClick={onDecrement}
        aria-label={`Decrease quantity${subject}`}
        className={`${
          compact ? "w-7 h-7" : "w-8 h-8"
        } rounded-lg font-bold text-primary hover:bg-primary hover:text-white transition-colors`}
      >
        <FontAwesomeIcon icon={faMinus} className="text-xs" />
      </button>
      <span
        aria-live="polite"
        className={`${
          compact ? "w-5" : "w-6"
        } text-center font-bold text-[#1a0a0a] dark:text-[#f8f8f8]`}
      >
        <span className="sr-only">{itemName ? `${itemName} quantity: ` : "Quantity: "}</span>
        {value}
      </span>
      <button
        type="button"
        onClick={onIncrement}
        aria-label={`Increase quantity${subject}`}
        className={`${
          compact ? "w-7 h-7" : "w-8 h-8"
        } rounded-lg font-bold text-primary hover:bg-primary hover:text-white transition-colors`}
      >
        <FontAwesomeIcon icon={faPlus} className="text-xs" />
      </button>
    </div>
  );
};

export default QuantitySelector;
