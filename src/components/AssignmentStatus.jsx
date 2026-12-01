import clsx from "clsx";

const TONE = {
  assigned_auto:
    "bg-emerald-100 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300",
  assigned_manual:
    "bg-amber-100 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300",
  stopped: "bg-gray-100 dark:bg-gray-800/60 text-gray-600 dark:text-gray-300",
};

/**
 * Renders the result of getAssignmentDisplay(). Pills for settled states
 * (assigned / stopped), quiet italic text for in-progress ones, and an em
 * dash with a screen-reader label when no driver was ever assigned.
 */
const AssignmentStatus = ({ display, score, size = "sm", className }) => {
  if (!display) return null;

  if (display.kind === "none") {
    return (
      <span className={clsx("text-sm text-[#9e7272]", className)} title={display.detail}>
        <span aria-hidden="true">—</span>
        <span className="sr-only">{display.srLabel}</span>
      </span>
    );
  }

  const pillTone =
    display.kind === "stopped"
      ? TONE.stopped
      : display.kind === "assigned"
      ? display.auto
        ? TONE.assigned_auto
        : TONE.assigned_manual
      : null;

  return (
    <div className={clsx("flex flex-col gap-1", className)}>
      {pillTone ? (
        <span
          className={clsx(
            "rounded-full font-semibold w-fit",
            size === "md" ? "text-[11px] px-2.5 py-1" : "text-[10px] px-2 py-0.5",
            pillTone,
          )}
          title={display.detail}
        >
          {display.label}
        </span>
      ) : (
        <span className="text-xs text-[#9e7272] italic" title={display.detail}>
          {display.label}
        </span>
      )}
      {display.kind === "assigned" && typeof score === "number" && (
        <span className="text-[11px] text-[#6b4040] dark:text-[#c9a97a]">
          Score: {score.toFixed(3)}
        </span>
      )}
    </div>
  );
};

export default AssignmentStatus;
