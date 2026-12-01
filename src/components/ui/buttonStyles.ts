export type ButtonVariant = "primary" | "secondary" | "link" | "danger" | "ghost";
export type ButtonSize = "md" | "sm";

const BASE =
  "k-ui inline-flex items-center justify-center gap-2 rounded-[10px] border font-ui font-semibold tracking-[-0.005em] " +
  "transition-[background-color,border-color,color,transform,box-shadow] duration-200 ease-out select-none " +
  "focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-action " +
  "enabled:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 " +
  "[&_svg]:size-[1.15em] [&_svg]:shrink-0";

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "border-transparent bg-action text-on-action shadow-[inset_0_-1px_0_rgb(0_0_0/14%)] enabled:hover:bg-action-hover",
  secondary: "border-ink bg-transparent text-ink enabled:hover:bg-ink enabled:hover:text-paper",
  link:
    "border-transparent bg-transparent px-1 text-ink underline decoration-action decoration-2 underline-offset-[5px] " +
    "enabled:hover:text-action-ink",
  danger:
    "border-danger/40 bg-transparent text-danger enabled:hover:border-danger enabled:hover:bg-danger/10",
  ghost: "border-transparent bg-transparent text-ink enabled:hover:bg-ink/[0.07]",
};

const SIZES: Record<ButtonSize, string> = {
  md: "min-h-12 px-5 text-[15px]",
  sm: "min-h-11 px-4 text-sm",
};

export function buttonClasses(variant: ButtonVariant = "primary", size: ButtonSize = "md", block = false) {
  return `${BASE} ${VARIANTS[variant]} ${variant === "link" ? "min-h-11 text-[15px]" : SIZES[size]} ${block ? "w-full" : ""}`;
}
